import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { Task, ThemePreference } from '../types/models';

const CAVE_NOTIFICATION_ID = 990001;
const TEST_NOTIFICATION_ID = 990002;

function hashTaskId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (Math.imul(31, h) + id.charCodeAt(i)) | 0;
  }
  return Math.abs(h % 800000) + 1000;
}

export function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
}

export async function hapticTap(style: 'light' | 'medium' = 'light'): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await Haptics.impact({
      style: style === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light,
    });
  } catch {
    // Ignora em dispositivos sem motor háptico
  }
}

export async function syncStatusBarTheme(theme: ThemePreference): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    const prefersDark =
      theme === 'dark' ||
      (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    await StatusBar.setStyle({ style: prefersDark ? Style.Dark : Style.Light });
    await StatusBar.setBackgroundColor({ color: prefersDark ? '#1b1d20' : '#fdfcf9' });
  } catch {
    // Ignora se StatusBar não estiver disponível
  }
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (!isNativePlatform()) return false;
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display === 'granted') return true;
    const req = await LocalNotifications.requestPermissions();
    return req.display === 'granted';
  } catch {
    return false;
  }
}

export async function syncTaskNotifications(tasks: Task[], enabled: boolean): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    const pending = await LocalNotifications.getPending();
    const toCancel = pending.notifications
      .filter((n) => n.id !== CAVE_NOTIFICATION_ID && n.id !== TEST_NOTIFICATION_ID)
      .map((n) => ({ id: n.id }));

    if (toCancel.length > 0) {
      await LocalNotifications.cancel({ notifications: toCancel });
    }

    if (!enabled) return;
    const granted = await ensureNotificationPermission();
    if (!granted) return;

    const now = Date.now();
    const notifications = [];

    for (const task of tasks) {
      if (task.completed) continue;

      let fireAt: Date | null = null;
      if (task.snoozedUntil) {
        const dt = new Date(task.snoozedUntil);
        if (dt.getTime() > now) fireAt = dt;
      } else if (task.dueDate && task.dueTime) {
        const [y, m, d] = task.dueDate.split('-').map(Number);
        const [hh, mm] = task.dueTime.split(':').map(Number);
        const target = new Date(y, m - 1, d, hh, mm, 0, 0);
        const remindMs = target.getTime() - (task.reminderMinutesBefore ?? 10) * 60_000;
        if (remindMs > now) {
          fireAt = new Date(remindMs);
        }
      }

      if (fireAt) {
        notifications.push({
          id: hashTaskId(task.id),
          title: `TaskHub · ${task.dueTime ?? 'Lembrete'}`,
          body: task.title,
          schedule: { at: fireAt, allowWhileIdle: true },
          extra: { taskId: task.id },
        });
      }
    }

    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications: notifications.slice(0, 50) });
    }
  } catch {
    // Não interrompe uso offline
  }
}

export async function scheduleCaveTimerNotification(label: string, endAtMs: number): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    const granted = await ensureNotificationPermission();
    if (!granted) return;
    await LocalNotifications.cancel({ notifications: [{ id: CAVE_NOTIFICATION_ID }] });
    if (endAtMs <= Date.now()) return;
    await LocalNotifications.schedule({
      notifications: [
        {
          id: CAVE_NOTIFICATION_ID,
          title: 'Modo Caverna concluído!',
          body: `${label} finalizado. Registre seus erros no Caderno e marque suas tarefas.`,
          schedule: { at: new Date(endAtMs), allowWhileIdle: true },
        },
      ],
    });
  } catch {
    // Ignora
  }
}

export async function cancelCaveTimerNotification(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: CAVE_NOTIFICATION_ID }] });
  } catch {
    // Ignora
  }
}

export async function sendTestNotification(): Promise<boolean> {
  if (!isNativePlatform()) return false;
  try {
    const granted = await ensureNotificationPermission();
    if (!granted) return false;
    await LocalNotifications.schedule({
      notifications: [
        {
          id: TEST_NOTIFICATION_ID,
          title: 'TaskHub Mobile',
          body: 'Notificações locais do Android estão funcionando!',
          schedule: { at: new Date(Date.now() + 2000) },
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}
