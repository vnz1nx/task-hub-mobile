import type { RecurrenceRule } from '../types/models';

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayKey(): string {
  return toDateKey(new Date());
}

export function addDaysKey(baseKey: string, days: number): string {
  const [y, m, d] = baseKey.split('-').map(Number);
  return toDateKey(new Date(y, m - 1, d + days));
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function computeNextDueDate(dateStr: string, rule: RecurrenceRule): string | null {
  if (rule === 'none') return null;
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);

  if (rule === 'daily') {
    d.setDate(d.getDate() + 1);
  } else if (rule === 'weekdays') {
    do {
      d.setDate(d.getDate() + 1);
    } while (d.getDay() === 0 || d.getDay() === 6);
  } else if (rule === 'weekly') {
    d.setDate(d.getDate() + 7);
  } else if (rule === 'monthly') {
    const day = d.getDate();
    d.setMonth(d.getMonth() + 1, 1);
    const lastDayOfMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, lastDayOfMonth));
  }

  return toDateKey(d);
}

export function formatShortDate(dateKey: string | null): string {
  if (!dateKey) return '';
  const today = todayKey();
  const tomorrow = addDaysKey(today, 1);
  const yesterday = addDaysKey(today, -1);

  if (dateKey === today) return 'Hoje';
  if (dateKey === tomorrow) return 'Amanhã';
  if (dateKey === yesterday) return 'Ontem';

  const dt = parseDateKey(dateKey);
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
  })
    .format(dt)
    .replace('.', '');
}

export function formatLongDate(dateKey: string): string {
  const dt = parseDateKey(dateKey);
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(dt);
}

export function formatMonthYear(date: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function isOverdue(dueDate: string | null, dueTime: string | null, completed: boolean): boolean {
  if (completed || !dueDate) return false;
  const today = todayKey();
  if (dueDate < today) return true;
  if (dueDate > today) return false;
  if (!dueTime) return false;

  const now = new Date();
  const [hh, mm] = dueTime.split(':').map(Number);
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm);
  return target.getTime() < now.getTime();
}

export function recurrenceLabel(rule: RecurrenceRule): string {
  switch (rule) {
    case 'daily':
      return 'Diária';
    case 'weekdays':
      return 'Dias úteis';
    case 'weekly':
      return 'Semanal';
    case 'monthly':
      return 'Mensal';
    default:
      return 'Sem repetição';
  }
}

export function getMonthGridDates(year: number, monthIndex: number): Date[] {
  const firstDay = new Date(year, monthIndex, 1);
  const startOffset = firstDay.getDay();
  const startDate = new Date(year, monthIndex, 1 - startOffset);
  const dates: Date[] = [];
  for (let i = 0; i < 42; i++) {
    dates.push(new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i));
  }
  return dates;
}

export function formatCountdown(totalSec: number): string {
  const clamped = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}
