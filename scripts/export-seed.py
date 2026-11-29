#!/usr/bin/env python3
"""Exporta snapshot atual do TaskHub desktop (~/.config/task-hub/taskhub.db) para seed JSON do app Android."""
import json
import os
import sqlite3
from datetime import datetime, timezone

DB_PATH = os.path.expanduser("~/.config/task-hub/taskhub.db")
OUT_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "src", "data", "seedSnapshot.json")

def main() -> None:
    if not os.path.exists(DB_PATH):
        raise FileNotFoundError(f"Banco TaskHub não encontrado em {DB_PATH}")

    conn = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True)
    conn.row_factory = sqlite3.Row

    projects = []
    for row in conn.execute("SELECT * FROM projects ORDER BY created_at ASC"):
        projects.append({
            "id": row["id"],
            "name": row["name"],
            "description": row["description"] or "",
            "color": row["color"] or "#1D5B9B",
            "status": row["status"] or "active",
            "priority": row["priority"] or "medium",
            "deadline": row["deadline"],
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
        })

    subtasks_by_task: dict[str, list[dict]] = {}
    for row in conn.execute("SELECT * FROM subtasks ORDER BY position ASC, created_at ASC"):
        subtasks_by_task.setdefault(row["task_id"], []).append({
            "id": row["id"],
            "taskId": row["task_id"],
            "title": row["title"],
            "completed": bool(row["completed"]),
            "position": row["position"],
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
        })

    tasks = []
    for row in conn.execute("SELECT * FROM tasks ORDER BY position ASC, created_at ASC"):
        tasks.append({
            "id": row["id"],
            "projectId": row["project_id"],
            "title": row["title"],
            "notes": row["notes"] or "",
            "completed": bool(row["completed"]),
            "completedAt": row["completed_at"],
            "starred": bool(row["starred"]),
            "priority": row["priority"] or "medium",
            "dueDate": row["due_date"],
            "dueTime": row["due_time"],
            "recurrence": row["recurrence"] or "none",
            "reminderMinutesBefore": row["reminder_minutes_before"] if row["reminder_minutes_before"] is not None else 10,
            "lastRemindedFor": row["last_reminded_for"],
            "snoozedUntil": row["snoozed_until"],
            "position": row["position"] if row["position"] is not None else 0,
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
            "subtasks": subtasks_by_task.get(row["id"], []),
        })

    notes = []
    for row in conn.execute("SELECT * FROM project_notes ORDER BY pinned DESC, updated_at DESC"):
        notes.append({
            "id": row["id"],
            "projectId": row["project_id"],
            "title": row["title"],
            "content": row["content"] or "",
            "pinned": bool(row["pinned"]),
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
        })

    kv = {row["key"]: row["value"] for row in conn.execute("SELECT key, value FROM kv_settings")}
    conn.close()

    snapshot = {
        "exportedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z",
        "projects": projects,
        "tasks": tasks,
        "notes": notes,
        "settings": {
            "theme": kv.get("theme", "system"),
            "defaultReminderMinutes": int(kv.get("default_reminder_minutes", "10")),
            "notificationsEnabled": True,
        },
    }

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(snapshot, f, ensure_ascii=False, indent=2)

    total_subs = sum(len(t["subtasks"]) for t in tasks)
    print(f"Exportado seedSnapshot.json: {len(projects)} projetos, {len(tasks)} tarefas, {total_subs} subtarefas, {len(notes)} notas.")

if __name__ == "__main__":
    main()
