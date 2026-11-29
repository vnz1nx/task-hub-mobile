import { useState } from 'react';
import {
  Bell,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Plus,
  Repeat,
  Star,
} from 'lucide-react';
import type { Project, Task } from '../types/models';
import { formatShortDate, isOverdue, recurrenceLabel } from '../utils/dates';

interface TaskRowProps {
  task: Task;
  project?: Project;
  onSelect: (taskId: string) => void;
  onToggleTask: (taskId: string) => void;
  onToggleStar: (task: Task) => void;
  onToggleSubtask: (subtaskId: string) => void;
  onAddSubtask: (taskId: string, title: string) => void;
}

export function TaskRow({
  task,
  project,
  onSelect,
  onToggleTask,
  onToggleStar,
  onToggleSubtask,
  onAddSubtask,
}: TaskRowProps) {
  const [expanded, setExpanded] = useState(false);
  const [addingSub, setAddingSub] = useState(false);
  const [subTitle, setSubTitle] = useState('');

  const overdue = isOverdue(task.dueDate, task.dueTime, task.completed);
  const completedSubs = task.subtasks.filter((s) => s.completed).length;

  const submitSubtask = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = subTitle.trim();
    if (!trimmed) return;
    onAddSubtask(task.id, trimmed);
    setSubTitle('');
    setExpanded(true);
  };

  return (
    <div
      className="transition-colors"
      style={{
        borderBottom: '1px solid var(--border)',
        backgroundColor: 'var(--surface)',
      }}
    >
      <div className="flex items-start gap-2 px-3 py-2.5">
        <button
          type="button"
          onClick={() => onToggleTask(task.id)}
          aria-label={task.completed ? `Desmarcar tarefa ${task.title}` : `Concluir tarefa ${task.title}`}
          className="tap-target flex shrink-0 items-center justify-center border-0 bg-transparent p-0 cursor-pointer"
        >
          <span
            className="flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors"
            style={{
              borderColor: task.completed
                ? 'var(--ok)'
                : task.priority === 'high'
                  ? 'var(--danger)'
                  : 'var(--border-strong)',
              backgroundColor: task.completed ? 'var(--ok)' : 'transparent',
              color: task.completed ? '#ffffff' : 'transparent',
            }}
          >
            <Check size={14} strokeWidth={3} aria-hidden="true" />
          </span>
        </button>

        <div className="min-w-0 flex-1 pt-2.5">
          <div className="flex items-start justify-between gap-1">
            <button
              type="button"
              onClick={() => onSelect(task.id)}
              className="min-w-0 flex-1 border-0 bg-transparent p-0 text-left text-[15px] font-medium leading-snug text-inherit cursor-pointer"
              style={{
                textDecoration: task.completed ? 'line-through' : 'none',
                opacity: task.completed ? 0.56 : 1,
              }}
            >
              {task.title}
            </button>

            <button
              type="button"
              onClick={() => onToggleStar(task)}
              aria-label={task.starred ? 'Remover destaque' : 'Destacar tarefa'}
              className="tap-target -mt-2.5 -mr-1 inline-flex shrink-0 items-center justify-center rounded-lg border-0 bg-transparent cursor-pointer"
              style={{ color: task.starred ? 'var(--warn)' : 'var(--ink-muted)' }}
            >
              <Star size={18} fill={task.starred ? 'currentColor' : 'none'} aria-hidden="true" />
            </button>
          </div>

          {task.notes.trim() && (
            <p className="mt-1 mb-0 line-clamp-2 text-xs" style={{ color: 'var(--ink-muted)' }}>
              {task.notes}
            </p>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            {project && (
              <span
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5"
                style={{ backgroundColor: 'var(--surface-alt)', color: 'var(--ink-muted)' }}
              >
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: project.color }}
                />
                {project.name}
              </span>
            )}

            {task.dueDate && (
              <span
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono-num"
                style={{
                  backgroundColor: overdue ? 'var(--danger-soft)' : 'var(--surface-alt)',
                  color: overdue ? 'var(--danger)' : 'var(--ink-muted)',
                }}
              >
                <Calendar size={12} aria-hidden="true" />
                {formatShortDate(task.dueDate)}
                {task.dueTime ? ` · ${task.dueTime}` : ''}
              </span>
            )}

            {task.recurrence !== 'none' && (
              <span
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5"
                style={{ backgroundColor: 'var(--surface-alt)', color: 'var(--ink-muted)' }}
              >
                <Repeat size={12} aria-hidden="true" />
                {recurrenceLabel(task.recurrence)}
              </span>
            )}

            {task.snoozedUntil && !task.completed && (
              <span
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono-num"
                style={{ backgroundColor: 'var(--warn-soft)', color: 'var(--warn)' }}
              >
                <Bell size={12} aria-hidden="true" />
                Adiada
              </span>
            )}

            {task.subtasks.length > 0 && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-label={expanded ? 'Recolher subtarefas' : 'Expandir subtarefas'}
                className="inline-flex items-center gap-1 rounded-md border-0 px-2 py-1 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: expanded ? 'var(--accent-soft)' : 'var(--surface-alt)',
                  color: expanded ? 'var(--accent)' : 'var(--ink-muted)',
                }}
              >
                {expanded ? (
                  <ChevronDown size={14} aria-hidden="true" />
                ) : (
                  <ChevronRight size={14} aria-hidden="true" />
                )}
                <span className="font-mono-num">
                  {completedSubs}/{task.subtasks.length}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {(expanded || addingSub) && (
        <div
          className="px-4 pb-3 pt-1"
          style={{ borderTop: '1px dashed var(--border)', backgroundColor: 'var(--bg)' }}
        >
          {task.subtasks.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => onToggleSubtask(sub.id)}
              className="flex min-h-[42px] w-full items-center gap-3 border-0 bg-transparent py-1.5 text-left text-inherit cursor-pointer"
            >
              <span
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2"
                style={{
                  borderColor: sub.completed ? 'var(--ok)' : 'var(--border-strong)',
                  backgroundColor: sub.completed ? 'var(--ok)' : 'transparent',
                  color: sub.completed ? '#ffffff' : 'transparent',
                }}
              >
                <Check size={11} strokeWidth={3} aria-hidden="true" />
              </span>
              <span
                className="text-[13.5px] leading-snug"
                style={{
                  textDecoration: sub.completed ? 'line-through' : 'none',
                  color: sub.completed ? 'var(--ink-muted)' : 'var(--ink)',
                }}
              >
                {sub.title}
              </span>
            </button>
          ))}

          {!addingSub ? (
            <button
              type="button"
              onClick={() => setAddingSub(true)}
              className="mt-1 inline-flex items-center gap-1.5 border-0 bg-transparent px-1 py-2 text-xs font-semibold cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              <Plus size={14} aria-hidden="true" />
              Adicionar subtarefa
            </button>
          ) : (
            <form onSubmit={submitSubtask} className="mt-2 flex items-center gap-2">
              <label htmlFor={`sub-${task.id}`} className="visually-hidden">
                Nova subtarefa
              </label>
              <input
                id={`sub-${task.id}`}
                type="text"
                value={subTitle}
                onChange={(e) => setSubTitle(e.target.value)}
                placeholder="Digite a subtarefa..."
                className="min-w-0 flex-1 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="tap-target rounded-lg border-0 px-3 text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
              >
                Salvar
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
