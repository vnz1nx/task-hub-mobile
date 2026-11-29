import { useEffect, useState } from 'react';
import { Bell, Check, Plus, Trash2 } from 'lucide-react';
import type { Priority, Project, RecurrenceRule, Task, TaskPatch } from '../types/models';
import { ModalDialog } from './ModalDialog';

interface TaskDetailModalProps {
  task: Task | null;
  projects: Project[];
  onClose: () => void;
  onUpdateTask: (id: string, patch: TaskPatch) => void;
  onDeleteTask: (id: string) => void;
  onSnoozeTask: (id: string, minutes: number) => void;
  onCreateSubtask: (taskId: string, title: string) => void;
  onToggleSubtask: (id: string) => void;
  onDeleteSubtask: (id: string) => void;
}

export function TaskDetailModal({
  task,
  projects,
  onClose,
  onUpdateTask,
  onDeleteTask,
  onSnoozeTask,
  onCreateSubtask,
  onToggleSubtask,
  onDeleteSubtask,
}: TaskDetailModalProps) {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [newSub, setNewSub] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setNotes(task.notes);
      setNewSub('');
      setConfirmDelete(false);
    }
  }, [task?.id, task?.title, task?.notes]);

  if (!task) {
    return (
      <ModalDialog open={false} title="Detalhes" onClose={onClose} sheet>
        <div />
      </ModalDialog>
    );
  }

  const commitTitle = () => {
    const trimmed = title.trim();
    if (trimmed && trimmed !== task.title) {
      onUpdateTask(task.id, { title: trimmed });
    }
  };

  const commitNotes = () => {
    if (notes !== task.notes) {
      onUpdateTask(task.id, { notes });
    }
  };

  const handleClose = () => {
    commitTitle();
    commitNotes();
    onClose();
  };

  const handleAddSub = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSub.trim();
    if (!trimmed) return;
    onCreateSubtask(task.id, trimmed);
    setNewSub('');
  };

  return (
    <ModalDialog open={true} title="Detalhes da tarefa" onClose={handleClose} sheet>
      <div className="flex flex-col gap-4">
        <div>
          <label htmlFor="detail-title" className="visually-hidden">
            Título da tarefa
          </label>
          <input
            id="detail-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={commitTitle}
            className="w-full px-3 py-2.5 text-base font-semibold"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="min-w-0">
            <label htmlFor="detail-date" className="mb-1 block text-xs" style={{ color: 'var(--ink-muted)' }}>
              Data
            </label>
            <input
              id="detail-date"
              type="date"
              value={task.dueDate ?? ''}
              onChange={(e) => onUpdateTask(task.id, { dueDate: e.target.value || null })}
              className="w-full px-2.5 py-2 font-mono-num text-sm"
            />
          </div>
          <div className="min-w-0">
            <label htmlFor="detail-time" className="mb-1 block text-xs" style={{ color: 'var(--ink-muted)' }}>
              Horário
            </label>
            <input
              id="detail-time"
              type="time"
              value={task.dueTime ?? ''}
              onChange={(e) => onUpdateTask(task.id, { dueTime: e.target.value || null })}
              className="w-full px-2.5 py-2 font-mono-num text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="min-w-0">
            <label htmlFor="detail-recurrence" className="mb-1 block text-xs" style={{ color: 'var(--ink-muted)' }}>
              Repetição
            </label>
            <select
              id="detail-recurrence"
              value={task.recurrence}
              onChange={(e) =>
                onUpdateTask(task.id, { recurrence: e.target.value as RecurrenceRule })
              }
              className="w-full px-2.5 py-2 text-sm"
            >
              <option value="none">Não repetir</option>
              <option value="daily">Todo dia</option>
              <option value="weekdays">Dias úteis</option>
              <option value="weekly">Toda semana</option>
              <option value="monthly">Todo mês</option>
            </select>
          </div>
          <div className="min-w-0">
            <label htmlFor="detail-reminder" className="mb-1 block text-xs" style={{ color: 'var(--ink-muted)' }}>
              Avisar antes
            </label>
            <select
              id="detail-reminder"
              value={task.reminderMinutesBefore}
              onChange={(e) =>
                onUpdateTask(task.id, { reminderMinutesBefore: Number(e.target.value) })
              }
              className="w-full px-2.5 py-2 text-sm"
            >
              <option value={0}>Na hora exata</option>
              <option value={5}>5 min antes</option>
              <option value={10}>10 min antes</option>
              <option value={15}>15 min antes</option>
              <option value={30}>30 min antes</option>
              <option value={60}>1 hora antes</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="min-w-0">
            <label htmlFor="detail-project" className="mb-1 block text-xs" style={{ color: 'var(--ink-muted)' }}>
              Projeto
            </label>
            <select
              id="detail-project"
              value={task.projectId ?? ''}
              onChange={(e) => onUpdateTask(task.id, { projectId: e.target.value || null })}
              className="w-full px-2.5 py-2 text-sm"
            >
              <option value="">Sem projeto</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0">
            <label htmlFor="detail-priority" className="mb-1 block text-xs" style={{ color: 'var(--ink-muted)' }}>
              Prioridade
            </label>
            <select
              id="detail-priority"
              value={task.priority}
              onChange={(e) => onUpdateTask(task.id, { priority: e.target.value as Priority })}
              className="w-full px-2.5 py-2 text-sm"
            >
              <option value="low">Baixa</option>
              <option value="medium">Média</option>
              <option value="high">Alta</option>
            </select>
          </div>
        </div>

        {!task.completed && (
          <div
            className="rounded-xl p-3"
            style={{ backgroundColor: 'var(--surface-alt)', border: '1px solid var(--border)' }}
          >
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold">
              <Bell size={14} aria-hidden="true" />
              Adiar lembrete rápido
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                { label: '+10 min', mins: 10 },
                { label: '+30 min', mins: 30 },
                { label: '+1 hora', mins: 60 },
              ].map((opt) => (
                <button
                  key={opt.mins}
                  type="button"
                  onClick={() => onSnoozeTask(task.id, opt.mins)}
                  className="rounded-lg px-3 py-2 font-mono-num text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--surface)',
                    border: '1px solid var(--border-strong)',
                    color: 'var(--ink)',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <label htmlFor="detail-notes" className="mb-1 block text-xs" style={{ color: 'var(--ink-muted)' }}>
            Detalhes / Observações
          </label>
          <textarea
            id="detail-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={commitNotes}
            placeholder="Anotações ou links..."
            className="w-full px-3 py-2 text-sm"
          />
        </div>

        <div>
          <div className="mb-2 text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
            Subtarefas ({task.subtasks.filter((s) => s.completed).length}/{task.subtasks.length})
          </div>
          <div className="flex flex-col gap-1">
            {task.subtasks.map((sub) => (
              <div
                key={sub.id}
                className="flex items-center gap-2 rounded-lg px-2 py-1.5"
                style={{ backgroundColor: 'var(--bg)' }}
              >
                <button
                  type="button"
                  onClick={() => onToggleSubtask(sub.id)}
                  aria-label={sub.completed ? `Desmarcar ${sub.title}` : `Concluir ${sub.title}`}
                  className="tap-target flex shrink-0 items-center justify-center border-0 bg-transparent p-0 cursor-pointer"
                >
                  <span
                    className="flex h-5 w-5 items-center justify-center rounded-full border-2"
                    style={{
                      borderColor: sub.completed ? 'var(--ok)' : 'var(--border-strong)',
                      backgroundColor: sub.completed ? 'var(--ok)' : 'transparent',
                      color: sub.completed ? '#ffffff' : 'transparent',
                    }}
                  >
                    <Check size={11} strokeWidth={3} aria-hidden="true" />
                  </span>
                </button>
                <span
                  className="flex-1 text-sm"
                  style={{
                    textDecoration: sub.completed ? 'line-through' : 'none',
                    color: sub.completed ? 'var(--ink-muted)' : 'var(--ink)',
                  }}
                >
                  {sub.title}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteSubtask(sub.id)}
                  aria-label={`Remover subtarefa ${sub.title}`}
                  className="tap-target inline-flex items-center justify-center rounded-lg border-0 bg-transparent cursor-pointer"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddSub} className="mt-2.5 flex gap-2">
            <label htmlFor="detail-new-sub" className="visually-hidden">
              Adicionar subtarefa
            </label>
            <input
              id="detail-new-sub"
              type="text"
              value={newSub}
              onChange={(e) => setNewSub(e.target.value)}
              placeholder="Nova subtarefa..."
              className="min-w-0 flex-1 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              aria-label="Adicionar subtarefa"
              className="tap-target inline-flex items-center justify-center rounded-lg border-0 px-3 cursor-pointer"
              style={{ backgroundColor: 'var(--surface-alt)', color: 'var(--ink)' }}
            >
              <Plus size={18} aria-hidden="true" />
            </button>
          </form>
        </div>

        <div className="pt-2" style={{ borderTop: '1px solid var(--border)' }}>
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border-0 py-3 text-sm font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
            >
              <Trash2 size={16} aria-hidden="true" />
              Excluir tarefa
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onDeleteTask(task.id);
                  onClose();
                }}
                className="flex-1 rounded-xl border-0 py-3 text-sm font-bold cursor-pointer"
                style={{ backgroundColor: 'var(--danger)', color: '#ffffff' }}
              >
                Confirmar exclusão
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-xl px-4 py-3 text-sm font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--surface-alt)',
                  border: '1px solid var(--border-strong)',
                  color: 'var(--ink)',
                }}
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
