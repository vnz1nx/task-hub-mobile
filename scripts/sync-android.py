#!/usr/bin/env python3
"""Sincronização bidirecional entre o TaskHub desktop (SQLite) e o TaskHub Mobile (Android via ADB)."""
from __future__ import annotations

import argparse
import base64
import json
import os
import shutil
import socket
import sqlite3
import struct
import subprocess
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

PACKAGE_NAME = "com.marco.taskhub"
MAIN_ACTIVITY = f"{PACKAGE_NAME}/.MainActivity"
STORAGE_KEY = "taskhub_mobile_snapshot_v1"

CONFIG_DIR = Path.home() / ".config" / "task-hub"
DB_PATH = CONFIG_DIR / "taskhub.db"
SYNC_STATE_PATH = CONFIG_DIR / "sync-state.json"
BACKUP_ROOT = CONFIG_DIR / "sync-backups"
SEED_PATH = Path(__file__).resolve().parent.parent / "src" / "data" / "seedSnapshot.json"


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def find_adb() -> str:
    found = shutil.which("adb")
    if found:
        return found
    candidate = Path.home() / "Android" / "Sdk" / "platform-tools" / "adb"
    if candidate.exists():
        return str(candidate)
    raise RuntimeError("Executável 'adb' não encontrado no PATH nem em ~/Android/Sdk/platform-tools/adb.")


def run_adb(adb: str, *args: str, check: bool = True) -> str:
    proc = subprocess.run([adb, *args], capture_output=True, text=True)
    if check and proc.returncode != 0:
        raise RuntimeError(f"Erro ADB ({' '.join(args)}): {proc.stderr.strip() or proc.stdout.strip()}")
    return proc.stdout.strip()


def ensure_device_connected(adb: str) -> str:
    out = run_adb(adb, "devices")
    devices = [
        line.split("\t")[0]
        for line in out.splitlines()[1:]
        if "\tdevice" in line
    ]
    if not devices:
        raise RuntimeError(
            "Nenhum dispositivo Android conectado/autorizado via ADB. "
            "Conecte o cabo USB (ou ADB Wi-Fi) com Depuração USB ativa e tente novamente."
        )
    return devices[0]


def ensure_webview_socket(adb: str, timeout_sec: float = 12.0) -> str:
    def find_socket() -> str | None:
        pid = run_adb(adb, "shell", "pidof", PACKAGE_NAME, check=False).strip()
        if not pid:
            return None
        pid = pid.split()[0]
        unix_sockets = run_adb(adb, "shell", "cat", "/proc/net/unix", check=False)
        target = f"webview_devtools_remote_{pid}"
        if target in unix_sockets:
            return target
        return None

    sock = find_socket()
    if sock:
        return sock

    # Abre o TaskHub Mobile automaticamente para inicializar o WebView
    print("Abrindo TaskHub Mobile no Android para conectar ao WebView...")
    run_adb(adb, "shell", "am", "start", "-n", MAIN_ACTIVITY, check=False)
    deadline = time.time() + timeout_sec
    while time.time() < deadline:
        sock = find_socket()
        if sock:
            return sock
        time.sleep(0.5)

    raise RuntimeError(
        "Não foi possível encontrar o socket DevTools do WebView do TaskHub Mobile. "
        "Verifique se o app está aberto na tela do celular."
    )


def pick_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


class SimpleCdpClient:
    """Cliente WebSocket RFC 6455 mínimo (apenas stdlib) para falar com o WebView do Android."""

    def __init__(self, ws_url: str, timeout: float = 15.0) -> None:
        host_port, path = ws_url.replace("ws://", "", 1).split("/", 1)
        host, port_s = host_port.split(":")
        self.sock = socket.create_connection((host, int(port_s)), timeout=timeout)
        key = base64.b64encode(os.urandom(16)).decode("ascii")
        req = (
            f"GET /{path} HTTP/1.1\r\n"
            f"Host: {host_port}\r\n"
            f"Upgrade: websocket\r\n"
            f"Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\n"
            f"Sec-WebSocket-Version: 13\r\n\r\n"
        )
        self.sock.sendall(req.encode("ascii"))
        resp = b""
        while b"\r\n\r\n" not in resp:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise RuntimeError("Conexão WebSocket encerrada durante handshake.")
            resp += chunk
        if b"101" not in resp.splitlines()[0]:
            raise RuntimeError(f"Handshake WebSocket falhou: {resp.splitlines()[0]!r}")
        self._next_id = 1

    def _recvn(self, n: int) -> bytes:
        buf = bytearray()
        while len(buf) < n:
            chunk = self.sock.recv(n - len(buf))
            if not chunk:
                raise RuntimeError("Conexão WebSocket interrompida.")
            buf.extend(chunk)
        return bytes(buf)

    def _send_text(self, text: str) -> None:
        data = text.encode("utf-8")
        mask = os.urandom(4)
        header = bytearray([0x81])
        length = len(data)
        if length < 126:
            header.append(0x80 | length)
        elif length < 65536:
            header.append(0x80 | 126)
            header.extend(struct.pack("!H", length))
        else:
            header.append(0x80 | 127)
            header.extend(struct.pack("!Q", length))
        header.extend(mask)
        masked = bytes(b ^ mask[i % 4] for i, b in enumerate(data))
        self.sock.sendall(bytes(header) + masked)

    def _recv_frame(self) -> tuple[int, bytes]:
        b1, b2 = self._recvn(2)
        opcode = b1 & 0x0F
        masked = bool(b2 & 0x80)
        length = b2 & 0x7F
        if length == 126:
            length = struct.unpack("!H", self._recvn(2))[0]
        elif length == 127:
            length = struct.unpack("!Q", self._recvn(8))[0]
        mask_key = self._recvn(4) if masked else b""
        payload = self._recvn(length)
        if masked:
            payload = bytes(b ^ mask_key[i % 4] for i, b in enumerate(payload))
        return opcode, payload

    def _recv_message(self) -> dict[str, Any]:
        chunks = bytearray()
        while True:
            b1, b2 = self._recvn(2)
            fin = bool(b1 & 0x80)
            opcode = b1 & 0x0F
            masked = bool(b2 & 0x80)
            length = b2 & 0x7F
            if length == 126:
                length = struct.unpack("!H", self._recvn(2))[0]
            elif length == 127:
                length = struct.unpack("!Q", self._recvn(8))[0]
            mask_key = self._recvn(4) if masked else b""
            payload = self._recvn(length)
            if masked:
                payload = bytes(b ^ mask_key[i % 4] for i, b in enumerate(payload))
            if opcode == 0x9:  # ping -> pong
                self.sock.sendall(bytes([0x8A, 0x80]) + os.urandom(4))
                continue
            if opcode == 0x8:  # close
                raise RuntimeError("WebView fechou a sessão DevTools.")
            chunks.extend(payload)
            if fin:
                return json.loads(chunks.decode("utf-8"))

    def evaluate(self, expression: str) -> Any:
        req_id = self._next_id
        self._next_id += 1
        self._send_text(
            json.dumps(
                {
                    "id": req_id,
                    "method": "Runtime.evaluate",
                    "params": {"expression": expression, "returnByValue": True},
                }
            )
        )
        while True:
            msg = self._recv_message()
            if msg.get("id") == req_id:
                if "error" in msg:
                    raise RuntimeError(f"Erro CDP: {msg['error']}")
                res = msg.get("result", {})
                if "exceptionDetails" in res:
                    raise RuntimeError(f"Exceção JS no Android: {res['exceptionDetails']}")
                return res.get("result", {}).get("value")

    def close(self) -> None:
        try:
            self.sock.close()
        except OSError:
            pass


def read_pc_snapshot(db_path: Path) -> dict[str, Any]:
    if not db_path.exists():
        raise FileNotFoundError(f"Banco TaskHub desktop não encontrado em {db_path}")

    conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True, timeout=15)
    conn.row_factory = sqlite3.Row
    try:
        projects = [
            {
                "id": r["id"],
                "name": r["name"],
                "description": r["description"] or "",
                "color": r["color"] or "#1D5B9B",
                "status": r["status"] or "active",
                "priority": r["priority"] or "medium",
                "deadline": r["deadline"],
                "createdAt": r["created_at"],
                "updatedAt": r["updated_at"],
            }
            for r in conn.execute("SELECT * FROM projects ORDER BY created_at ASC")
        ]

        subtasks_by_task: dict[str, list[dict[str, Any]]] = {}
        for r in conn.execute("SELECT * FROM subtasks ORDER BY position ASC, created_at ASC"):
            subtasks_by_task.setdefault(r["task_id"], []).append(
                {
                    "id": r["id"],
                    "taskId": r["task_id"],
                    "title": r["title"],
                    "completed": bool(r["completed"]),
                    "position": r["position"] if r["position"] is not None else 0,
                    "createdAt": r["created_at"],
                    "updatedAt": r["updated_at"],
                }
            )

        tasks = [
            {
                "id": r["id"],
                "projectId": r["project_id"],
                "title": r["title"],
                "notes": r["notes"] or "",
                "completed": bool(r["completed"]),
                "completedAt": r["completed_at"],
                "starred": bool(r["starred"]),
                "priority": r["priority"] or "medium",
                "dueDate": r["due_date"],
                "dueTime": r["due_time"],
                "recurrence": r["recurrence"] or "none",
                "reminderMinutesBefore": (
                    r["reminder_minutes_before"] if r["reminder_minutes_before"] is not None else 10
                ),
                "lastRemindedFor": r["last_reminded_for"],
                "snoozedUntil": r["snoozed_until"],
                "position": r["position"] if r["position"] is not None else 0,
                "createdAt": r["created_at"],
                "updatedAt": r["updated_at"],
                "subtasks": subtasks_by_task.get(r["id"], []),
            }
            for r in conn.execute("SELECT * FROM tasks ORDER BY position ASC, created_at ASC")
        ]

        notes = [
            {
                "id": r["id"],
                "projectId": r["project_id"],
                "title": r["title"],
                "content": r["content"] or "",
                "pinned": bool(r["pinned"]),
                "createdAt": r["created_at"],
                "updatedAt": r["updated_at"],
            }
            for r in conn.execute("SELECT * FROM project_notes ORDER BY pinned DESC, updated_at DESC")
        ]

        kv = {r["key"]: r["value"] for r in conn.execute("SELECT key, value FROM kv_settings")}
        return {
            "exportedAt": now_iso(),
            "projects": projects,
            "tasks": tasks,
            "notes": notes,
            "settings": {
                "theme": kv.get("theme", "system"),
                "defaultReminderMinutes": int(kv.get("default_reminder_minutes", "10")),
                "notificationsEnabled": True,
            },
        }
    finally:
        conn.close()


def ts(val: str | None) -> str:
    return val or ""


def load_sync_state() -> dict[str, set[str]]:
    if not SYNC_STATE_PATH.exists():
        return {"projects": set(), "tasks": set(), "subtasks": set(), "notes": set(), "initialized": set()}
    raw = json.loads(SYNC_STATE_PATH.read_text(encoding="utf-8"))
    return {
        "projects": set(raw.get("projects", [])),
        "tasks": set(raw.get("tasks", [])),
        "subtasks": set(raw.get("subtasks", [])),
        "notes": set(raw.get("notes", [])),
        "initialized": {"1"},
    }


def save_sync_state(snapshot: dict[str, Any]) -> None:
    sub_ids = [s["id"] for t in snapshot["tasks"] for s in t.get("subtasks", [])]
    payload = {
        "lastSyncedAt": now_iso(),
        "projects": sorted(p["id"] for p in snapshot["projects"]),
        "tasks": sorted(t["id"] for t in snapshot["tasks"]),
        "subtasks": sorted(sub_ids),
        "notes": sorted(n["id"] for n in snapshot["notes"]),
    }
    SYNC_STATE_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def merge_snapshots(
    pc: dict[str, Any],
    android: dict[str, Any],
    prev_state: dict[str, set[str]],
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Executa merge bidirecional com last-write-wins por item, merge independente de subtarefas e deduplicação."""
    has_prev = bool(prev_state["initialized"])
    log: dict[str, list[str]] = {
        "to_pc": [],
        "to_android": [],
        "deduplicated": [],
        "deleted": [],
    }

    # 1. Projetos
    pc_projs = {p["id"]: p for p in pc["projects"]}
    and_projs = {p["id"]: p for p in android["projects"]}
    merged_projs: dict[str, dict[str, Any]] = {}
    for pid in sorted(set(pc_projs) | set(and_projs)):
        pp, ap = pc_projs.get(pid), and_projs.get(pid)
        if pp and ap:
            if ts(ap["updatedAt"]) > ts(pp["updatedAt"]):
                merged_projs[pid] = dict(ap)
                if ap != pp:
                    log["to_pc"].append(f"Projeto atualizado: {ap['name']}")
            else:
                merged_projs[pid] = dict(pp)
                if ap != pp:
                    log["to_android"].append(f"Projeto atualizado: {pp['name']}")
        elif ap and not pp:
            if has_prev and pid in prev_state["projects"]:
                log["deleted"].append(f"Projeto removido (deletado no PC): {ap['name']}")
            else:
                merged_projs[pid] = dict(ap)
                log["to_pc"].append(f"Novo projeto: {ap['name']}")
        elif pp and not ap:
            if has_prev and pid in prev_state["projects"]:
                log["deleted"].append(f"Projeto removido (deletado no Android): {pp['name']}")
            else:
                merged_projs[pid] = dict(pp)
                log["to_android"].append(f"Novo projeto: {pp['name']}")

    # 2. Deduplicação de ocorrências recorrentes abertas criadas offline em ambos os aparelhos
    pc_tasks = {t["id"]: t for t in pc["tasks"]}
    and_tasks = {t["id"]: t for t in android["tasks"]}

    pc_open_recurrence_keys = {
        (t.get("projectId"), t["title"].strip(), t.get("dueDate"), t.get("dueTime"), t.get("recurrence"))
        for t in pc_tasks.values()
        if not t["completed"] and t.get("recurrence", "none") != "none"
    }
    dedup_and_ids: set[str] = set()
    for tid, at in list(and_tasks.items()):
        if tid in pc_tasks:
            continue
        if not at["completed"] and at.get("recurrence", "none") != "none":
            sig = (at.get("projectId"), at["title"].strip(), at.get("dueDate"), at.get("dueTime"), at.get("recurrence"))
            if sig in pc_open_recurrence_keys:
                dedup_and_ids.add(tid)
                log["deduplicated"].append(
                    f"Ocorrência recorrente duplicada unificada: {at['title']} ({at.get('dueDate')} {at.get('dueTime') or ''})".strip()
                )

    # 3. Tarefas + subtarefas
    merged_tasks: dict[str, dict[str, Any]] = {}
    for tid in sorted(set(pc_tasks) | (set(and_tasks) - dedup_and_ids)):
        pt, at = pc_tasks.get(tid), and_tasks.get(tid)
        if pt and at:
            # Campos principais da tarefa: last-write-wins por updatedAt
            if ts(at["updatedAt"]) > ts(pt["updatedAt"]):
                winner = dict(at)
                if (at["completed"] != pt["completed"]) or (at["notes"] != pt["notes"]) or (at["dueDate"] != pt["dueDate"]) or (at["title"] != pt["title"]):
                    status_msg = "confirmada" if at["completed"] and not pt["completed"] else "atualizada"
                    log["to_pc"].append(f"Tarefa {status_msg}: {at['title']}")
            else:
                winner = dict(pt)
                if (at["completed"] != pt["completed"]) or (at["notes"] != pt["notes"]) or (at["dueDate"] != pt["dueDate"]) or (at["title"] != pt["title"]):
                    status_msg = "confirmada" if pt["completed"] and not at["completed"] else "atualizada"
                    log["to_android"].append(f"Tarefa {status_msg}: {pt['title']}")

            # Merge independente de subtarefas por id e updatedAt
            psubs = {s["id"]: s for s in pt.get("subtasks", [])}
            asubs = {s["id"]: s for s in at.get("subtasks", [])}
            merged_subs: list[dict[str, Any]] = []
            for sid in sorted(set(psubs) | set(asubs)):
                ps, as_ = psubs.get(sid), asubs.get(sid)
                if ps and as_:
                    if ts(as_["updatedAt"]) > ts(ps["updatedAt"]):
                        merged_subs.append(dict(as_))
                        if as_["completed"] != ps["completed"] or as_["title"] != ps["title"]:
                            log["to_pc"].append(f"Subtarefa atualizada ({winner['title']}): {as_['title']} -> {'concluída' if as_['completed'] else 'pendente'}")
                    else:
                        merged_subs.append(dict(ps))
                        if as_["completed"] != ps["completed"] or as_["title"] != ps["title"]:
                            log["to_android"].append(f"Subtarefa atualizada ({winner['title']}): {ps['title']} -> {'concluída' if ps['completed'] else 'pendente'}")
                elif as_ and not ps:
                    if has_prev and sid in prev_state["subtasks"]:
                        log["deleted"].append(f"Subtarefa removida (deletada no PC): {as_['title']}")
                    else:
                        merged_subs.append(dict(as_))
                        log["to_pc"].append(f"Nova subtarefa ({winner['title']}): {as_['title']}")
                elif ps and not as_:
                    if has_prev and sid in prev_state["subtasks"]:
                        log["deleted"].append(f"Subtarefa removida (deletada no Android): {ps['title']}")
                    else:
                        merged_subs.append(dict(ps))
                        log["to_android"].append(f"Nova subtarefa ({winner['title']}): {ps['title']}")

            merged_subs.sort(key=lambda s: (s.get("position", 0), s.get("createdAt", "")))
            winner["subtasks"] = merged_subs
            merged_tasks[tid] = winner

        elif at and not pt:
            if has_prev and tid in prev_state["tasks"]:
                log["deleted"].append(f"Tarefa removida (deletada no PC): {at['title']}")
            else:
                merged_tasks[tid] = dict(at)
                log["to_pc"].append(f"Nova tarefa: {at['title']}")

        elif pt and not at:
            if has_prev and tid in prev_state["tasks"]:
                log["deleted"].append(f"Tarefa removida (deletada no Android): {pt['title']}")
            else:
                merged_tasks[tid] = dict(pt)
                log["to_android"].append(f"Nova tarefa: {pt['title']}")

    # Garante que nenhuma tarefa aponte para projeto inexistente
    for t in merged_tasks.values():
        if t.get("projectId") and t["projectId"] not in merged_projs:
            t["projectId"] = None

    # 4. Notas de projeto
    pc_notes = {n["id"]: n for n in pc["notes"]}
    and_notes = {n["id"]: n for n in android["notes"]}
    merged_notes: dict[str, dict[str, Any]] = {}
    for nid in sorted(set(pc_notes) | set(and_notes)):
        pn, an = pc_notes.get(nid), and_notes.get(nid)
        if pn and an:
            if ts(an["updatedAt"]) > ts(pn["updatedAt"]):
                merged_notes[nid] = dict(an)
                if an != pn:
                    log["to_pc"].append(f"Nota atualizada: {an['title']}")
            else:
                merged_notes[nid] = dict(pn)
                if an != pn:
                    log["to_android"].append(f"Nota atualizada: {pn['title']}")
        elif an and not pn:
            if has_prev and nid in prev_state["notes"]:
                log["deleted"].append(f"Nota removida (deletada no PC): {an['title']}")
            elif an.get("projectId") in merged_projs:
                merged_notes[nid] = dict(an)
                log["to_pc"].append(f"Nova nota: {an['title']}")
        elif pn and not an:
            if has_prev and nid in prev_state["notes"]:
                log["deleted"].append(f"Nota removida (deletada no Android): {pn['title']}")
            elif pn.get("projectId") in merged_projs:
                merged_notes[nid] = dict(pn)
                log["to_android"].append(f"Nova nota: {pn['title']}")

    projects_list = sorted(merged_projs.values(), key=lambda p: p.get("createdAt", ""))
    tasks_list = sorted(merged_tasks.values(), key=lambda t: (t.get("position", 0), t.get("createdAt", "")))
    notes_list = sorted(merged_notes.values(), key=lambda n: (not n.get("pinned", False), ts(n.get("updatedAt"))), reverse=False)

    merged = {
        "exportedAt": now_iso(),
        "projects": projects_list,
        "tasks": tasks_list,
        "notes": notes_list,
        "settings": android.get("settings") or pc.get("settings") or {
            "theme": "system",
            "defaultReminderMinutes": 10,
            "notificationsEnabled": True,
        },
    }
    return merged, log


def backup_both(db_path: Path, android_snapshot: dict[str, Any]) -> Path:
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    bdir = BACKUP_ROOT / stamp
    bdir.mkdir(parents=True, exist_ok=True)

    # Backup SQLite consistente incluindo WAL
    src = sqlite3.connect(str(db_path), timeout=15)
    dst = sqlite3.connect(str(bdir / "taskhub-pc.sqlite"))
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()

    (bdir / "taskhub-android.json").write_text(
        json.dumps(android_snapshot, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return bdir


def write_pc_snapshot(db_path: Path, merged: dict[str, Any]) -> None:
    conn = sqlite3.connect(str(db_path), timeout=15)
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        with conn:
            # Projetos: upsert mantendo google_task_list_id e removendo apenas os deletados
            existing_proj_ids = {r[0] for r in conn.execute("SELECT id FROM projects")}
            merged_proj_ids = {p["id"] for p in merged["projects"]}
            for p in merged["projects"]:
                conn.execute(
                    """
                    INSERT INTO projects (id, name, description, color, status, priority, deadline, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET
                        name = excluded.name,
                        description = excluded.description,
                        color = excluded.color,
                        status = excluded.status,
                        priority = excluded.priority,
                        deadline = excluded.deadline,
                        updated_at = excluded.updated_at
                    """,
                    (
                        p["id"],
                        p["name"],
                        p.get("description", ""),
                        p.get("color", "#1D5B9B"),
                        p.get("status", "active"),
                        p.get("priority", "medium"),
                        p.get("deadline"),
                        p["createdAt"],
                        p["updatedAt"],
                    ),
                )
            for gone_pid in existing_proj_ids - merged_proj_ids:
                conn.execute("DELETE FROM projects WHERE id = ?", (gone_pid,))

            # Tarefas: upsert mantendo colunas google_* do desktop
            existing_task_ids = {r[0] for r in conn.execute("SELECT id FROM tasks")}
            merged_task_ids = {t["id"] for t in merged["tasks"]}
            for t in merged["tasks"]:
                conn.execute(
                    """
                    INSERT INTO tasks (
                        id, project_id, title, notes, completed, completed_at, starred, priority,
                        due_date, due_time, recurrence, reminder_minutes_before, last_reminded_for,
                        snoozed_until, position, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET
                        project_id = excluded.project_id,
                        title = excluded.title,
                        notes = excluded.notes,
                        completed = excluded.completed,
                        completed_at = excluded.completed_at,
                        starred = excluded.starred,
                        priority = excluded.priority,
                        due_date = excluded.due_date,
                        due_time = excluded.due_time,
                        recurrence = excluded.recurrence,
                        reminder_minutes_before = excluded.reminder_minutes_before,
                        last_reminded_for = excluded.last_reminded_for,
                        snoozed_until = excluded.snoozed_until,
                        position = excluded.position,
                        updated_at = excluded.updated_at
                    """,
                    (
                        t["id"],
                        t.get("projectId"),
                        t["title"],
                        t.get("notes", ""),
                        1 if t.get("completed") else 0,
                        t.get("completedAt"),
                        1 if t.get("starred") else 0,
                        t.get("priority", "medium"),
                        t.get("dueDate"),
                        t.get("dueTime"),
                        t.get("recurrence", "none"),
                        t.get("reminderMinutesBefore", 10),
                        t.get("lastRemindedFor"),
                        t.get("snoozedUntil"),
                        t.get("position", 0),
                        t["createdAt"],
                        t["updatedAt"],
                    ),
                )
            for gone_tid in existing_task_ids - merged_task_ids:
                conn.execute("DELETE FROM tasks WHERE id = ?", (gone_tid,))

            # Subtarefas: upsert mantendo google_task_id
            existing_sub_ids = {r[0] for r in conn.execute("SELECT id FROM subtasks")}
            merged_sub_ids: set[str] = set()
            for t in merged["tasks"]:
                for s in t.get("subtasks", []):
                    merged_sub_ids.add(s["id"])
                    conn.execute(
                        """
                        INSERT INTO subtasks (id, task_id, title, completed, position, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        ON CONFLICT(id) DO UPDATE SET
                            task_id = excluded.task_id,
                            title = excluded.title,
                            completed = excluded.completed,
                            position = excluded.position,
                            updated_at = excluded.updated_at
                        """,
                        (
                            s["id"],
                            t["id"],
                            s["title"],
                            1 if s.get("completed") else 0,
                            s.get("position", 0),
                            s["createdAt"],
                            s["updatedAt"],
                        ),
                    )
            for gone_sid in existing_sub_ids - merged_sub_ids:
                conn.execute("DELETE FROM subtasks WHERE id = ?", (gone_sid,))

            # Notas
            existing_note_ids = {r[0] for r in conn.execute("SELECT id FROM project_notes")}
            merged_note_ids = {n["id"] for n in merged["notes"]}
            for n in merged["notes"]:
                conn.execute(
                    """
                    INSERT INTO project_notes (id, project_id, title, content, pinned, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET
                        project_id = excluded.project_id,
                        title = excluded.title,
                        content = excluded.content,
                        pinned = excluded.pinned,
                        updated_at = excluded.updated_at
                    """,
                    (
                        n["id"],
                        n["projectId"],
                        n["title"],
                        n.get("content", ""),
                        1 if n.get("pinned") else 0,
                        n["createdAt"],
                        n["updatedAt"],
                    ),
                )
            for gone_nid in existing_note_ids - merged_note_ids:
                conn.execute("DELETE FROM project_notes WHERE id = ?", (gone_nid,))
    finally:
        conn.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="Sincroniza TaskHub Desktop (PC) <-> TaskHub Mobile (Android via ADB).")
    parser.add_argument("--dry-run", action="store_true", help="Mostra as diferenças sem alterar PC nem Android.")
    parser.add_argument("--no-seed", action="store_true", help="Não atualiza src/data/seedSnapshot.json.")
    args = parser.parse_args()

    adb = find_adb()
    serial = ensure_device_connected(adb)
    print(f"Android conectado: {serial}")

    sock_name = ensure_webview_socket(adb)
    port = pick_free_port()
    run_adb(adb, "forward", f"tcp:{port}", f"localabstract:{sock_name}")

    client: SimpleCdpClient | None = None
    try:
        pages = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{port}/json", timeout=5).read())
        target_page = next((p for p in pages if "localhost" in (p.get("url") or "")), pages[0])
        client = SimpleCdpClient(target_page["webSocketDebuggerUrl"])

        raw_android = client.evaluate(f"localStorage.getItem({json.dumps(STORAGE_KEY)})")
        if not raw_android:
            raise RuntimeError("Snapshot do TaskHub Mobile não encontrado no localStorage do Android.")
        android_snap = json.loads(raw_android)

        pc_snap = read_pc_snapshot(DB_PATH)
        prev_state = load_sync_state()

        merged, log = merge_snapshots(pc_snap, android_snap, prev_state)

        print("\n=== Resumo da Sincronização ===")
        print(f"Android -> PC ({len(log['to_pc'])}):")
        for item in log["to_pc"]:
            print(f"  + {item}")
        print(f"PC -> Android ({len(log['to_android'])}):")
        for item in log["to_android"]:
            print(f"  + {item}")
        if log["deduplicated"]:
            print(f"Deduplicações ({len(log['deduplicated'])}):")
            for item in log["deduplicated"]:
                print(f"  ~ {item}")
        if log["deleted"]:
            print(f"Remoções propagadas ({len(log['deleted'])}):")
            for item in log["deleted"]:
                print(f"  - {item}")

        total_subs = sum(len(t.get("subtasks", [])) for t in merged["tasks"])
        print(
            f"\nEstado unificado: {len(merged['projects'])} projetos | "
            f"{len(merged['tasks'])} tarefas | {total_subs} subtarefas | {len(merged['notes'])} notas."
        )

        if args.dry_run:
            print("\n[--dry-run] Nenhuma alteração foi gravada.")
            return 0

        backup_dir = backup_both(DB_PATH, android_snap)
        print(f"Backups salvos em: {backup_dir}")

        # 1. Grava no PC
        write_pc_snapshot(DB_PATH, merged)

        # 2. Grava no Android via localStorage + valida + recarrega app
        merged_str = json.dumps(merged, ensure_ascii=False)
        js_write = f"(() => {{ localStorage.setItem({json.dumps(STORAGE_KEY)}, {json.dumps(merged_str)}); return localStorage.getItem({json.dumps(STORAGE_KEY)}).length; }})()"
        written_len = client.evaluate(js_write)
        if written_len != len(merged_str):
            raise RuntimeError(f"Falha ao validar gravação no Android (esperado {len(merged_str)}, lido {written_len}).")

        # Recarrega a interface do app Android para refletir na hora
        client.evaluate("window.location.reload()")

        # 3. Atualiza sync-state e seedSnapshot.json
        save_sync_state(merged)
        if not args.no_seed and SEED_PATH.parent.exists():
            SEED_PATH.write_text(json.dumps(merged, ensure_ascii=False, indent=2), encoding="utf-8")

        # 4. Validação final lendo o PC de volta
        verify_pc = read_pc_snapshot(DB_PATH)
        verify_subs = sum(len(t.get("subtasks", [])) for t in verify_pc["tasks"])
        print(
            f"Validado no PC:   {len(verify_pc['projects'])} projetos | "
            f"{len(verify_pc['tasks'])} tarefas | {verify_subs} subtarefas | {len(verify_pc['notes'])} notas."
        )
        print("Sincronização concluída com sucesso!")
        return 0
    finally:
        if client is not None:
            client.close()
        run_adb(adb, "forward", "--remove", f"tcp:{port}", check=False)


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"ERRO: {exc}", file=sys.stderr)
        raise SystemExit(1)
