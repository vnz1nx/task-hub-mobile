import { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type { Project, Task, TaskInput } from '../types/models';
import {
  formatLongDate,
  formatMonthYear,
  getMonthGridDates,
  toDateKey,
  todayKey,
} from '../utils/dates';

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

interface CalendarViewProps {
  tasks: Task[];
  projects: Project[];
  onSelectTask: (id: string) => void;
  onToggleTask: (id: string) => void;
  onCreateTask: (input: TaskInput) => void;
}

export function CalendarView({
  tasks,
  projects,
  onSelectTask,
  onToggleTask,
  onCreateTask,
}: CalendarViewProps) {
  const [cursor, setCursor] = useState<Date>(() => new Date());
  const [selectedDate, setSelectedDate] = useState<string>(() => todayKey());
  const [quickTitle, setQuickTitle] = useState('');
  const [quickTime, setQuickTime] = useState('05:35');

  const today = todayKey();
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of tasks) {
      if (!t.dueDate) continue;
      const list = map.get(t.dueDate) ?? [];
      list.push(t);
      map.set(t.dueDate, list);
    }
    return map;
  }, [tasks]);

  const cells = useMemo(
    () => getMonthGridDates(cursor.getFullYear(), cursor.getMonth()),
    [cursor]
  );

  const dayTasks = tasksByDate.get(selectedDate) ?? [];

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    onCreateTask({
      title: quickTitle.trim(),
      dueDate: selectedDate,
      dueTime: quickTime || null,
    });
    setQuickTitle('');
  };

  return (
    <div className="flex flex-col pb-24">
      <div
        className="px-3 py-3"
        style={{ backgroundColor: 'var(--surface)', borderBottom: '1px solid var(--border)' }}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="m-0 text-base font-bold capitalize">{formatMonthYear(cursor)}</h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
              aria-label="Mês anterior"
              className="tap-target inline-flex items-center justify-center rounded-lg border-0 bg-transparent text-inherit cursor-pointer"
            >
              <ChevronLeft size={19} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setCursor(now);
                setSelectedDate(toDateKey(now));
              }}
              className="rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--surface-alt)',
                border: '1px solid var(--border)',
                color: 'var(--ink)',
              }}
            >
              Hoje
            </button>
            <button
              type="button"
              onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
              aria-label="Próximo mês"
              className="tap-target inline-flex items-center justify-center rounded-lg border-0 bg-transparent text-inherit cursor-pointer"
            >
              <ChevronRight size={19} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 text-center">
          {WEEKDAYS.map((w, idx) => (
            <div key={idx} className="py-1 text-[11px] font-semibold" style={{ color: 'var(--ink-muted)' }}>
              {w}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {cells.map((dt) => {
            const key = toDateKey(dt);
            const inMonth = dt.getMonth() === cursor.getMonth();
            const isToday = key === today;
            const isSelected = key === selectedDate;
            const cellTasks = tasksByDate.get(key) ?? [];
            const openTasks = cellTasks.filter((t) => !t.completed);

            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedDate(key)}
                className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl border-0 p-1 cursor-pointer"
                style={{
                  backgroundColor: isSelected
                    ? 'var(--accent-soft)'
                    : isToday
                      ? 'var(--surface-alt)'
                      : 'transparent',
                  opacity: inMonth ? 1 : 0.4,
                  color: 'var(--ink)',
                }}
              >
                <span
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full font-mono-num text-xs font-semibold"
                  style={{
                    backgroundColor: isToday ? 'var(--accent)' : 'transparent',
                    color: isToday ? 'var(--accent-ink)' : 'var(--ink)',
                  }}
                >
                  {dt.getDate()}
                </span>
                <div className="flex h-1.5 items-center gap-0.5">
                  {openTasks.slice(0, 3).map((t) => {
                    const p = t.projectId ? projectMap.get(t.projectId) : undefined;
                    return (
                      <span
                        key={t.id}
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: p?.color ?? 'var(--accent)' }}
                      />
                    );
                  })}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Lista do dia selecionado */}
      <div className="flex flex-col gap-3 p-4">
        <div>
          <div className="font-mono-num text-xs" style={{ color: 'var(--ink-muted)' }}>
            {selectedDate}
          </div>
          <h3 className="m-0 text-base font-bold capitalize">{formatLongDate(selectedDate)}</h3>
        </div>

        <form onSubmit={handleQuickAdd} className="flex gap-2">
          <label htmlFor="cal-mobile-title" className="visually-hidden">
            Nova tarefa neste dia
          </label>
          <input
            id="cal-mobile-title"
            type="text"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder="Agendar neste dia..."
            className="min-w-0 flex-1 px-3 py-2 text-sm"
          />
          <input
            type="time"
            aria-label="Horário"
            value={quickTime}
            onChange={(e) => setQuickTime(e.target.value)}
            className="w-24 px-2 py-2 font-mono-num text-xs"
          />
          <button
            type="submit"
            disabled={!quickTitle.trim()}
            aria-label="Agendar tarefa"
            className="tap-target inline-flex items-center justify-center rounded-xl border-0 px-3 cursor-pointer disabled:opacity-45"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            <Plus size={18} aria-hidden="true" />
          </button>
        </form>

        {dayTasks.length === 0 ? (
          <div
            className="rounded-xl p-5 text-center text-xs"
            style={{ border: '1px dashed var(--border-strong)', color: 'var(--ink-muted)' }}
          >
            Nenhuma tarefa agendada para esta data.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {dayTasks.map((t) => {
              const p = t.projectId ? projectMap.get(t.projectId) : undefined;
              return (
                <div
                  key={t.id}
                  className="flex items-center gap-2 rounded-xl px-2.5 py-2"
                  style={{
                    backgroundColor: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderLeft: `3px solid ${p?.color ?? 'var(--accent)'}`,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onToggleTask(t.id)}
                    aria-label={t.completed ? `Desmarcar ${t.title}` : `Concluir ${t.title}`}
                    className="tap-target flex shrink-0 items-center justify-center border-0 bg-transparent p-0 cursor-pointer"
                  >
                    <span
                      className="flex h-5 w-5 items-center justify-center rounded-full border-2"
                      style={{
                        borderColor: t.completed ? 'var(--ok)' : 'var(--border-strong)',
                        backgroundColor: t.completed ? 'var(--ok)' : 'transparent',
                        color: t.completed ? '#ffffff' : 'transparent',
                      }}
                    >
                      <Check size={11} strokeWidth={3} aria-hidden="true" />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectTask(t.id)}
                    className="min-w-0 flex-1 border-0 bg-transparent p-0 text-left text-sm font-medium text-inherit cursor-pointer"
                    style={{
                      textDecoration: t.completed ? 'line-through' : 'none',
                      opacity: t.completed ? 0.55 : 1,
                    }}
                  >
                    <div className="truncate">{t.title}</div>
                    {t.dueTime && (
                      <div className="font-mono-num text-xs" style={{ color: 'var(--ink-muted)' }}>
                        {t.dueTime}
                      </div>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
