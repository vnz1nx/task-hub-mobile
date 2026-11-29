import { useEffect, useState } from 'react';
import type { Priority, Project, ProjectInput, ProjectStatus } from '../types/models';
import { ModalDialog } from './ModalDialog';

const PROJECT_COLORS = ['#1D5B9B', '#1E7E54', '#B4690E', '#9A344B', '#5B4B8A', '#2E7D8A'];

interface ProjectModalProps {
  open: boolean;
  editingProject: Project | null;
  onClose: () => void;
  onSave: (data: ProjectInput, editingId?: string) => void;
  onDelete?: (id: string) => void;
}

export function ProjectModal({
  open,
  editingProject,
  onClose,
  onSave,
  onDelete,
}: ProjectModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(PROJECT_COLORS[0]);
  const [priority, setPriority] = useState<Priority>('medium');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [deadline, setDeadline] = useState('');

  useEffect(() => {
    if (editingProject) {
      setName(editingProject.name);
      setDescription(editingProject.description);
      setColor(editingProject.color);
      setPriority(editingProject.priority);
      setStatus(editingProject.status);
      setDeadline(editingProject.deadline ?? '');
    } else {
      setName('');
      setDescription('');
      setColor(PROJECT_COLORS[0]);
      setPriority('medium');
      setStatus('active');
      setDeadline('');
    }
  }, [editingProject, open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave(
      {
        name: name.trim(),
        description: description.trim(),
        color,
        priority,
        status,
        deadline: deadline || null,
      },
      editingProject?.id
    );
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      title={editingProject ? 'Editar projeto' : 'Novo projeto'}
      onClose={onClose}
      sheet
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        <div>
          <label htmlFor="proj-name" className="mb-1 block text-xs font-medium">
            Nome do projeto
          </label>
          <input
            id="proj-name"
            type="text"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: TCE, Faculdade..."
            className="w-full px-3 py-2.5"
          />
        </div>

        <div>
          <label htmlFor="proj-desc" className="mb-1 block text-xs font-medium">
            Objetivo / resumo
          </label>
          <textarea
            id="proj-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="min-w-0">
            <label htmlFor="proj-priority" className="mb-1 block text-xs font-medium">
              Prioridade
            </label>
            <select
              id="proj-priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as Priority)}
              className="w-full px-2.5 py-2 text-sm"
            >
              <option value="low">Baixa</option>
              <option value="medium">Média</option>
              <option value="high">Alta</option>
            </select>
          </div>
          <div className="min-w-0">
            <label htmlFor="proj-deadline" className="mb-1 block text-xs font-medium">
              Prazo
            </label>
            <input
              id="proj-deadline"
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full px-2.5 py-2 font-mono-num text-sm"
            />
          </div>
        </div>

        <div>
          <span className="mb-2 block text-xs font-medium">Cor identificadora</span>
          <div className="flex flex-wrap items-center gap-3">
            {PROJECT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={`Selecionar cor ${c}`}
                className="h-9 w-9 rounded-full border-2 cursor-pointer"
                style={{
                  backgroundColor: c,
                  borderColor: color === c ? 'var(--ink)' : 'transparent',
                }}
              />
            ))}
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
          {editingProject && onDelete ? (
            <button
              type="button"
              onClick={() => {
                onDelete(editingProject.id);
                onClose();
              }}
              className="rounded-xl border-0 px-3.5 py-2.5 text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
            >
              Excluir
            </button>
          ) : (
            <span />
          )}

          <button
            type="submit"
            className="rounded-xl border-0 px-5 py-2.5 text-sm font-bold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            {editingProject ? 'Salvar' : 'Criar projeto'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
