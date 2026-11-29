import seedData from '../data/seedSnapshot.json';
import type {
  AppSnapshot,
  CaveTimerState,
  MobileSettings,
  NoteInput,
  NotePatch,
  Project,
  ProjectInput,
  ProjectNote,
  Task,
  TaskInput,
  TaskPatch,
} from '../types/models';
import { computeNextDueDate } from '../utils/dates';

const STORAGE_KEY = 'taskhub_mobile_snapshot_v1';
const CAVE_KEY = 'taskhub_mobile_cave_timer_v1';

function uuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function nowIso(): string {
  return new Date().toISOString();
}

function cloneSeed(): AppSnapshot {
  return JSON.parse(JSON.stringify(seedData)) as AppSnapshot;
}

export function loadSnapshot(): AppSnapshot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppSnapshot;
      if (parsed && Array.isArray(parsed.projects) && Array.isArray(parsed.tasks)) {
        return {
          exportedAt: parsed.exportedAt,
          projects: parsed.projects,
          tasks: parsed.tasks,
          notes: Array.isArray(parsed.notes) ? parsed.notes : [],
          settings: {
            theme: parsed.settings?.theme ?? 'system',
            defaultReminderMinutes: parsed.settings?.defaultReminderMinutes ?? 10,
            notificationsEnabled: parsed.settings?.notificationsEnabled ?? true,
          },
        };
      }
    }
  } catch {
    // Recai para o snapshot embutido do TaskHub desktop
  }

  const initial = cloneSeed();
  saveSnapshot(initial);
  return initial;
}

export function saveSnapshot(snapshot: AppSnapshot): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignora falha de cota
  }
}

export function resetToDesktopSeed(): AppSnapshot {
  const fresh = cloneSeed();
  saveSnapshot(fresh);
  return fresh;
}

export function importSnapshotJson(jsonText: string): AppSnapshot {
  const parsed = JSON.parse(jsonText) as Partial<AppSnapshot>;
  if (!parsed || !Array.isArray(parsed.projects) || !Array.isArray(parsed.tasks)) {
    throw new Error('Arquivo JSON inválido: faltam listas de projetos/tarefas.');
  }
  const normalized: AppSnapshot = {
    exportedAt: parsed.exportedAt ?? nowIso(),
    projects: parsed.projects,
    tasks: parsed.tasks,
    notes: Array.isArray(parsed.notes) ? parsed.notes : [],
    settings: {
      theme: parsed.settings?.theme ?? 'system',
      defaultReminderMinutes: parsed.settings?.defaultReminderMinutes ?? 10,
      notificationsEnabled: parsed.settings?.notificationsEnabled ?? true,
    },
  };
  saveSnapshot(normalized);
  return normalized;
}

export function exportSnapshotJson(snapshot: AppSnapshot): string {
  return JSON.stringify(
    {
      ...snapshot,
      exportedAt: nowIso(),
    },
    null,
    2
  );
}

export function createTaskInSnapshot(snapshot: AppSnapshot, input: TaskInput): AppSnapshot {
  const now = nowIso();
  const maxPos = snapshot.tasks.reduce((acc, t) => Math.max(acc, t.position), -1);
  const task: Task = {
    id: uuid(),
    projectId: input.projectId ?? null,
    title: input.title.trim(),
    notes: input.notes ?? '',
    completed: false,
    completedAt: null,
    starred: input.starred ?? false,
    priority: input.priority ?? 'medium',
    dueDate: input.dueDate ?? null,
    dueTime: input.dueTime ?? null,
    recurrence: input.recurrence ?? 'none',
    reminderMinutesBefore: input.reminderMinutesBefore ?? snapshot.settings.defaultReminderMinutes,
    lastRemindedFor: null,
    snoozedUntil: null,
    position: maxPos + 1,
    createdAt: now,
    updatedAt: now,
    subtasks: [],
  };
  const next = { ...snapshot, tasks: [...snapshot.tasks, task] };
  saveSnapshot(next);
  return next;
}

export function updateTaskInSnapshot(snapshot: AppSnapshot, id: string, patch: TaskPatch): AppSnapshot {
  const now = nowIso();
  const tasks = snapshot.tasks.map((t) => {
    if (t.id !== id) return t;
    const completed = patch.completed !== undefined ? patch.completed : t.completed;
    return {
      ...t,
      projectId: patch.projectId !== undefined ? patch.projectId : t.projectId,
      title: patch.title !== undefined ? patch.title : t.title,
      notes: patch.notes !== undefined ? patch.notes : t.notes,
      completed,
      completedAt:
        patch.completed !== undefined ? (completed ? now : null) : t.completedAt,
      starred: patch.starred !== undefined ? patch.starred : t.starred,
      priority: patch.priority !== undefined ? patch.priority : t.priority,
      dueDate: patch.dueDate !== undefined ? patch.dueDate : t.dueDate,
      dueTime: patch.dueTime !== undefined ? patch.dueTime : t.dueTime,
      recurrence: patch.recurrence !== undefined ? patch.recurrence : t.recurrence,
      reminderMinutesBefore:
        patch.reminderMinutesBefore !== undefined
          ? patch.reminderMinutesBefore
          : t.reminderMinutesBefore,
      snoozedUntil: patch.snoozedUntil !== undefined ? patch.snoozedUntil : t.snoozedUntil,
      updatedAt: now,
    };
  });
  const next = { ...snapshot, tasks };
  saveSnapshot(next);
  return next;
}

export function toggleTaskInSnapshot(snapshot: AppSnapshot, id: string): {
  snapshot: AppSnapshot;
  completedNow: boolean;
  spawnedDate: string | null;
} {
  const existing = snapshot.tasks.find((t) => t.id === id);
  if (!existing) return { snapshot, completedNow: false, spawnedDate: null };

  const nextCompleted = !existing.completed;
  let next = updateTaskInSnapshot(snapshot, id, { completed: nextCompleted, snoozedUntil: null });
  let spawnedDate: string | null = null;

  // Replica exatamente a lógica do TaskHub desktop: cria a próxima ocorrência com subtarefas zeradas
  if (nextCompleted && existing.recurrence !== 'none' && existing.dueDate) {
    const nextDue = computeNextDueDate(existing.dueDate, existing.recurrence);
    if (nextDue) {
      spawnedDate = nextDue;
      const now = nowIso();
      const maxPos = next.tasks.reduce((acc, t) => Math.max(acc, t.position), -1);
      const newTaskId = uuid();
      const nextTask: Task = {
        id: newTaskId,
        projectId: existing.projectId,
        title: existing.title,
        notes: existing.notes,
        completed: false,
        completedAt: null,
        starred: existing.starred,
        priority: existing.priority,
        dueDate: nextDue,
        dueTime: existing.dueTime,
        recurrence: existing.recurrence,
        reminderMinutesBefore: existing.reminderMinutesBefore,
        lastRemindedFor: null,
        snoozedUntil: null,
        position: maxPos + 1,
        createdAt: now,
        updatedAt: now,
        subtasks: existing.subtasks.map((sub, idx) => ({
          id: uuid(),
          taskId: newTaskId,
          title: sub.title,
          completed: false,
          position: idx,
          createdAt: now,
          updatedAt: now,
        })),
      };
      next = { ...next, tasks: [...next.tasks, nextTask] };
      saveSnapshot(next);
    }
  }

  return { snapshot: next, completedNow: nextCompleted, spawnedDate };
}

export function deleteTaskInSnapshot(snapshot: AppSnapshot, id: string): AppSnapshot {
  const next = { ...snapshot, tasks: snapshot.tasks.filter((t) => t.id !== id) };
  saveSnapshot(next);
  return next;
}

export function snoozeTaskInSnapshot(snapshot: AppSnapshot, id: string, minutes: number): AppSnapshot {
  const until = new Date(Date.now() + minutes * 60_000).toISOString();
  return updateTaskInSnapshot(snapshot, id, { snoozedUntil: until });
}

export function createSubtaskInSnapshot(snapshot: AppSnapshot, taskId: string, title: string): AppSnapshot {
  const now = nowIso();
  const tasks = snapshot.tasks.map((t) => {
    if (t.id !== taskId) return t;
    const maxPos = t.subtasks.reduce((acc, s) => Math.max(acc, s.position), -1);
    return {
      ...t,
      updatedAt: now,
      subtasks: [
        ...t.subtasks,
        {
          id: uuid(),
          taskId,
          title: title.trim(),
          completed: false,
          position: maxPos + 1,
          createdAt: now,
          updatedAt: now,
        },
      ],
    };
  });
  const next = { ...snapshot, tasks };
  saveSnapshot(next);
  return next;
}

export function toggleSubtaskInSnapshot(snapshot: AppSnapshot, subtaskId: string): AppSnapshot {
  const now = nowIso();
  const tasks = snapshot.tasks.map((t) => {
    if (!t.subtasks.some((s) => s.id === subtaskId)) return t;
    return {
      ...t,
      updatedAt: now,
      subtasks: t.subtasks.map((s) =>
        s.id === subtaskId ? { ...s, completed: !s.completed, updatedAt: now } : s
      ),
    };
  });
  const next = { ...snapshot, tasks };
  saveSnapshot(next);
  return next;
}

export function deleteSubtaskInSnapshot(snapshot: AppSnapshot, subtaskId: string): AppSnapshot {
  const now = nowIso();
  const tasks = snapshot.tasks.map((t) => {
    if (!t.subtasks.some((s) => s.id === subtaskId)) return t;
    return {
      ...t,
      updatedAt: now,
      subtasks: t.subtasks.filter((s) => s.id !== subtaskId),
    };
  });
  const next = { ...snapshot, tasks };
  saveSnapshot(next);
  return next;
}

export function saveProjectInSnapshot(
  snapshot: AppSnapshot,
  input: ProjectInput,
  editingId?: string
): { snapshot: AppSnapshot; project: Project } {
  const now = nowIso();
  if (editingId) {
    let updatedProj: Project | null = null;
    const projects = snapshot.projects.map((p) => {
      if (p.id !== editingId) return p;
      updatedProj = {
        ...p,
        name: input.name.trim(),
        description: input.description ?? p.description,
        color: input.color ?? p.color,
        status: input.status ?? p.status,
        priority: input.priority ?? p.priority,
        deadline: input.deadline !== undefined ? input.deadline : p.deadline,
        updatedAt: now,
      };
      return updatedProj;
    });
    const next = { ...snapshot, projects };
    saveSnapshot(next);
    return { snapshot: next, project: updatedProj! };
  }

  const created: Project = {
    id: uuid(),
    name: input.name.trim(),
    description: input.description ?? '',
    color: input.color ?? '#1D5B9B',
    status: input.status ?? 'active',
    priority: input.priority ?? 'medium',
    deadline: input.deadline ?? null,
    createdAt: now,
    updatedAt: now,
  };
  const next = { ...snapshot, projects: [...snapshot.projects, created] };
  saveSnapshot(next);
  return { snapshot: next, project: created };
}

export function deleteProjectInSnapshot(snapshot: AppSnapshot, id: string): AppSnapshot {
  const next: AppSnapshot = {
    ...snapshot,
    projects: snapshot.projects.filter((p) => p.id !== id),
    tasks: snapshot.tasks.map((t) => (t.projectId === id ? { ...t, projectId: null } : t)),
    notes: snapshot.notes.filter((n) => n.projectId !== id),
  };
  saveSnapshot(next);
  return next;
}

export function createNoteInSnapshot(
  snapshot: AppSnapshot,
  input: NoteInput
): { snapshot: AppSnapshot; note: ProjectNote } {
  const now = nowIso();
  const note: ProjectNote = {
    id: uuid(),
    projectId: input.projectId,
    title: input.title.trim() || 'Nova anotação',
    content: input.content ?? '',
    pinned: input.pinned ?? false,
    createdAt: now,
    updatedAt: now,
  };
  const next = { ...snapshot, notes: [note, ...snapshot.notes] };
  saveSnapshot(next);
  return { snapshot: next, note };
}

export function updateNoteInSnapshot(snapshot: AppSnapshot, id: string, patch: NotePatch): AppSnapshot {
  const now = nowIso();
  const notes = snapshot.notes.map((n) =>
    n.id === id
      ? {
          ...n,
          title: patch.title !== undefined ? patch.title : n.title,
          content: patch.content !== undefined ? patch.content : n.content,
          pinned: patch.pinned !== undefined ? patch.pinned : n.pinned,
          updatedAt: now,
        }
      : n
  );
  const next = { ...snapshot, notes };
  saveSnapshot(next);
  return next;
}

export function deleteNoteInSnapshot(snapshot: AppSnapshot, id: string): AppSnapshot {
  const next = { ...snapshot, notes: snapshot.notes.filter((n) => n.id !== id) };
  saveSnapshot(next);
  return next;
}

export function updateSettingsInSnapshot(
  snapshot: AppSnapshot,
  patch: Partial<MobileSettings>
): AppSnapshot {
  const next: AppSnapshot = {
    ...snapshot,
    settings: {
      ...snapshot.settings,
      ...patch,
    },
  };
  saveSnapshot(next);
  return next;
}

// Estado persistente do cronômetro Modo Caverna (sobrevive a bloqueio de tela e reinício)
export const DEFAULT_CAVE_TIMER: CaveTimerState = {
  active: false,
  paused: false,
  label: 'Bloco Sagrado TCE',
  durationSec: 75 * 60,
  remainingSec: 75 * 60,
  endAtMs: null,
  startedAtIso: null,
};

export function loadCaveTimer(): CaveTimerState {
  try {
    const raw = localStorage.getItem(CAVE_KEY);
    if (!raw) return DEFAULT_CAVE_TIMER;
    const parsed = JSON.parse(raw) as CaveTimerState;
    if (parsed.active && !parsed.paused && parsed.endAtMs) {
      const left = Math.max(0, Math.round((parsed.endAtMs - Date.now()) / 1000));
      return { ...parsed, remainingSec: left };
    }
    return parsed;
  } catch {
    return DEFAULT_CAVE_TIMER;
  }
}

export function saveCaveTimer(state: CaveTimerState): void {
  try {
    localStorage.setItem(CAVE_KEY, JSON.stringify(state));
  } catch {
    // Ignora falha
  }
}
