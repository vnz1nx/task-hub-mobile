import { useEffect, useState } from 'react';
import type { Priority, Project, RecurrenceRule, TaskInput } from '../types/models';
import { addDaysKey, todayKey } from '../utils/dates';
import { ModalDialog } from './ModalDialog';

interface QuickAddSheetProps {
  open: boolean;
  projects: Project[];
  defaultProjectId?: string | null;
  defaultDate?: string | null;
  onClose: () => void;
  onCreate: (input: TaskInput) => void;
}

export function QuickAddSheet({
  open,
  projects,
  defaultProjectId = null,
  defaultDate = null,
  onClose,
  onCreate,
}: QuickAddSheetProps) {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dueDate, setDueDate] = useState(defaultDate ?? todayKey());
  const [dueTime, setDueTime] = useState('');
  const [projectId, setProjectId] = useState(defaultProjectId ?? '');
  const [priority, setPriority] = useState<Priority>('medium');
  const [recurrence, setRecurrence] = useState<RecurrenceRule>('none');

  useEffect(() => {
    if (open) {
      setTitle('');
      setNotes('');
      setDueDate(defaultDate ?? todayKey());
      setDueTime('');
      setProjectId(defaultProjectId ?? '');
      setPriority('medium');
      setRecurrence('none');
    }
  }, [open, defaultDate, defaultProjectId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    onCreate({
      title: trimmed,
      notes: notes.trim(),
      projectId: projectId || null,
      dueDate: dueDate || null,
      dueTime: dueTime || null,
      priority,
      recurrence,
    });
    onClose();
  };

  return (
    <ModalDialog open={open} title="Nova tarefa" onClose={onClose} sheet>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        <div>
          <label htmlFor="qa-title" className="mb-1 block text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
            O que você precisa fazer?
          </label>
          <input
            id="qa-title"
            type="text"
            required
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex.: Resolver 15 questões FCC de BD..."
            className="w-full px-3 py-2.5"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { label: 'Hoje', value: todayKey() },
            { label: 'Amanhã', value: addDaysKey(todayKey(), 1) },
            { label: 'Sem data', value: '' },
          ].map((chip) => {
            const active = dueDate === chip.value;
            return (
              <button
                key={chip.label}
                type="button"
                onClick={() => setDueDate(chip.value)}
                className="rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--surface-alt)',
                  color: active ? 'var(--accent)' : 'var(--ink-muted)',
                  border: '1px solid var(--border)',
                }}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="min-w-0">
            <label htmlFor="qa-date" className="mb-1 block text-xs" style={{ color: 'var(--ink-muted)' }}>
              Data
            </label>
            <input
              id="qa-date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full px-2.5 py-2 font-mono-num text-sm"
            />
          </div>
          <div className="min-w-0">
            <label htmlFor="qa-time" className="mb-1 block text-xs" style={{ color: 'var(--ink-muted)' }}>
              Horário (lembrete)
            </label>
            <input
              id="qa-time"
              type="time"
              value={dueTime}
              onChange={(e) => setDueTime(e.target.value)}
              className="w-full px-2.5 py-2 font-mono-num text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="min-w-0">
            <label htmlFor="qa-project" className="mb-1 block text-xs" style={{ color: 'var(--ink-muted)' }}>
              Projeto
            </label>
            <select
              id="qa-project"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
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
            <label htmlFor="qa-recurrence" className="mb-1 block text-xs" style={{ color: 'var(--ink-muted)' }}>
              Repetição
            </label>
            <select
              id="qa-recurrence"
              value={recurrence}
              onChange={(e) => setRecurrence(e.target.value as RecurrenceRule)}
              className="w-full px-2.5 py-2 text-sm"
            >
              <option value="none">Não repetir</option>
              <option value="daily">Todo dia</option>
              <option value="weekdays">Dias úteis</option>
              <option value="weekly">Toda semana</option>
              <option value="monthly">Todo mês</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="qa-priority" className="mb-1 block text-xs" style={{ color: 'var(--ink-muted)' }}>
            Prioridade
          </label>
          <select
            id="qa-priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value as Priority)}
            className="w-full px-2.5 py-2 text-sm"
          >
            <option value="low">Baixa</option>
            <option value="medium">Média</option>
            <option value="high">Alta</option>
          </select>
        </div>

        <div>
          <label htmlFor="qa-notes" className="mb-1 block text-xs" style={{ color: 'var(--ink-muted)' }}>
            Observações
          </label>
          <textarea
            id="qa-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Detalhes opcionais..."
            className="w-full px-3 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={!title.trim()}
          className="mt-1 w-full rounded-xl border-0 py-3 text-sm font-bold cursor-pointer disabled:opacity-45"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
        >
          Criar tarefa
        </button>
      </form>
    </ModalDialog>
  );
}
