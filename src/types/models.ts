export type Priority = 'low' | 'medium' | 'high';
export type ProjectStatus = 'active' | 'paused' | 'completed';
export type RecurrenceRule = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';
export type ThemePreference = 'system' | 'light' | 'dark';

export interface Project {
  id: string;
  name: string;
  description: string;
  color: string;
  status: ProjectStatus;
  priority: Priority;
  deadline: string | null; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
}

export interface Subtask {
  id: string;
  taskId: string;
  title: string;
  completed: boolean;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  projectId: string | null;
  title: string;
  notes: string;
  completed: boolean;
  completedAt: string | null;
  starred: boolean;
  priority: Priority;
  dueDate: string | null; // YYYY-MM-DD
  dueTime: string | null; // HH:mm
  recurrence: RecurrenceRule;
  reminderMinutesBefore: number;
  lastRemindedFor: string | null;
  snoozedUntil: string | null;
  position: number;
  createdAt: string;
  updatedAt: string;
  subtasks: Subtask[];
}

export interface ProjectNote {
  id: string;
  projectId: string;
  title: string;
  content: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MobileSettings {
  theme: ThemePreference;
  defaultReminderMinutes: number;
  notificationsEnabled: boolean;
}

export interface AppSnapshot {
  exportedAt?: string;
  projects: Project[];
  tasks: Task[];
  notes: ProjectNote[];
  settings: MobileSettings;
}

export interface TaskInput {
  projectId?: string | null;
  title: string;
  notes?: string;
  starred?: boolean;
  priority?: Priority;
  dueDate?: string | null;
  dueTime?: string | null;
  recurrence?: RecurrenceRule;
  reminderMinutesBefore?: number;
}

export interface TaskPatch {
  projectId?: string | null;
  title?: string;
  notes?: string;
  completed?: boolean;
  starred?: boolean;
  priority?: Priority;
  dueDate?: string | null;
  dueTime?: string | null;
  recurrence?: RecurrenceRule;
  reminderMinutesBefore?: number;
  snoozedUntil?: string | null;
}

export interface ProjectInput {
  name: string;
  description?: string;
  color?: string;
  status?: ProjectStatus;
  priority?: Priority;
  deadline?: string | null;
}

export interface NoteInput {
  projectId: string;
  title: string;
  content?: string;
  pinned?: boolean;
}

export interface NotePatch {
  title?: string;
  content?: string;
  pinned?: boolean;
}

export interface CaveTimerState {
  active: boolean;
  paused: boolean;
  label: string;
  durationSec: number;
  remainingSec: number;
  endAtMs: number | null; // Timestamp alvo enquanto rodando
  startedAtIso: string | null;
}
