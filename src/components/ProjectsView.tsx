import { useState } from 'react';
import {
  ArrowLeft,
  FileText,
  FolderKanban,
  Pencil,
  Pin,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  NoteInput,
  NotePatch,
  Project,
  ProjectNote,
  Task,
} from '../types/models';
import { formatShortDate } from '../utils/dates';
import { TaskRow } from './TaskRow';

interface ProjectsViewProps {
  projects: Project[];
  tasks: Task[];
  notes: ProjectNote[];
  selectedProjectId: string | null;
  showCompleted: boolean;
  onSelectProject: (id: string | null) => void;
  onOpenNewProject: () => void;
  onEditProject: (p: Project) => void;
  onSelectTask: (id: string) => void;
  onToggleTask: (id: string) => void;
  onToggleStar: (t: Task) => void;
  onToggleSubtask: (id: string) => void;
  onAddSubtask: (taskId: string, title: string) => void;
  onCreateNote: (input: NoteInput) => ProjectNote;
  onUpdateNote: (id: string, patch: NotePatch) => void;
  onDeleteNote: (id: string) => void;
}

export function ProjectsView({
  projects,
  tasks,
  notes,
  selectedProjectId,
  showCompleted,
  onSelectProject,
  onOpenNewProject,
  onEditProject,
  onSelectTask,
  onToggleTask,
  onToggleStar,
  onToggleSubtask,
  onAddSubtask,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
}: ProjectsViewProps) {
  const [tab, setTab] = useState<'tasks' | 'notes'>('tasks');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');

  const activeProject = projects.find((p) => p.id === selectedProjectId) ?? null;

  if (!activeProject) {
    return (
      <div className="flex flex-col gap-3 p-4 pb-24">
        <div className="flex items-center justify-between">
          <p className="m-0 text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
            {projects.length} projeto(s) ativo(s)
          </p>
          <button
            type="button"
            onClick={onOpenNewProject}
            className="inline-flex items-center gap-1.5 rounded-xl border-0 px-3.5 py-2 text-xs font-bold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            <Plus size={15} aria-hidden="true" />
            Novo projeto
          </button>
        </div>

        {projects.map((project) => {
          const all = tasks.filter((t) => t.projectId === project.id);
          const done = all.filter((t) => t.completed).length;
          const pct = all.length === 0 ? 0 : Math.round((done / all.length) * 100);
          const openCount = all.length - done;

          return (
            <button
              key={project.id}
              type="button"
              onClick={() => {
                onSelectProject(project.id);
                setTab('tasks');
                setEditingNoteId(null);
              }}
              className="flex flex-col gap-2.5 rounded-2xl p-4 text-left cursor-pointer"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
                borderLeft: `4px solid ${project.color}`,
                color: 'var(--ink)',
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-base font-bold">{project.name}</div>
                  {project.description && (
                    <p className="mt-0.5 mb-0 line-clamp-2 text-xs" style={{ color: 'var(--ink-muted)' }}>
                      {project.description}
                    </p>
                  )}
                </div>
                <span
                  className="shrink-0 rounded-lg px-2 py-1 font-mono-num text-xs font-semibold"
                  style={{ backgroundColor: 'var(--surface-alt)', color: 'var(--ink)' }}
                >
                  {openCount} aberta(s)
                </span>
              </div>

              <div className="flex items-center gap-3">
                <div
                  className="h-2 flex-1 overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--surface-alt)' }}
                >
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${pct}%`, backgroundColor: project.color }}
                  />
                </div>
                <span className="font-mono-num text-xs" style={{ color: 'var(--ink-muted)' }}>
                  {done}/{all.length} ({pct}%)
                </span>
              </div>

              {project.deadline && (
                <div className="font-mono-num text-xs" style={{ color: 'var(--ink-muted)' }}>
                  Prazo: {formatShortDate(project.deadline)} ({project.deadline})
                </div>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  const projTasks = tasks.filter(
    (t) => t.projectId === activeProject.id && (showCompleted || !t.completed)
  );
  const allProjTasks = tasks.filter((t) => t.projectId === activeProject.id);
  const doneCount = allProjTasks.filter((t) => t.completed).length;
  const pct = allProjTasks.length === 0 ? 0 : Math.round((doneCount / allProjTasks.length) * 100);
  const projNotes = notes.filter((n) => n.projectId === activeProject.id);
  const activeNote = projNotes.find((n) => n.id === editingNoteId) ?? null;

  return (
    <div className="flex flex-col pb-24">
      <div
        className="flex flex-col gap-3 px-4 py-3"
        style={{
          backgroundColor: 'var(--surface)',
          borderBottom: '1px solid var(--border)',
          borderLeft: `4px solid ${activeProject.color}`,
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onSelectProject(null);
              setEditingNoteId(null);
            }}
            className="tap-target inline-flex items-center gap-1.5 border-0 bg-transparent p-0 text-sm font-semibold cursor-pointer"
            style={{ color: 'var(--accent)' }}
          >
            <ArrowLeft size={18} aria-hidden="true" />
            Projetos
          </button>

          <button
            type="button"
            onClick={() => onEditProject(activeProject)}
            aria-label="Editar projeto"
            className="tap-target inline-flex items-center justify-center rounded-lg border-0 bg-transparent cursor-pointer"
            style={{ color: 'var(--ink-muted)' }}
          >
            <Pencil size={17} aria-hidden="true" />
          </button>
        </div>

        <div>
          <h2 className="m-0 text-lg font-bold">{activeProject.name}</h2>
          {activeProject.description && (
            <p className="mt-0.5 mb-0 text-xs" style={{ color: 'var(--ink-muted)' }}>
              {activeProject.description}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <div className="h-2 flex-1 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--surface-alt)' }}>
            <div
              className="h-full rounded-full"
              style={{ width: `${pct}%`, backgroundColor: activeProject.color }}
            />
          </div>
          <span className="font-mono-num text-xs" style={{ color: 'var(--ink-muted)' }}>
            {doneCount}/{allProjTasks.length} ({pct}%)
          </span>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('tasks')}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border-0 py-2.5 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: tab === 'tasks' ? 'var(--accent-soft)' : 'var(--surface-alt)',
              color: tab === 'tasks' ? 'var(--accent)' : 'var(--ink-muted)',
            }}
          >
            <FolderKanban size={15} aria-hidden="true" />
            Tarefas ({allProjTasks.length - doneCount})
          </button>
          <button
            type="button"
            onClick={() => setTab('notes')}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border-0 py-2.5 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: tab === 'notes' ? 'var(--accent-soft)' : 'var(--surface-alt)',
              color: tab === 'notes' ? 'var(--accent)' : 'var(--ink-muted)',
            }}
          >
            <FileText size={15} aria-hidden="true" />
            Anotações ({projNotes.length})
          </button>
        </div>
      </div>

      {tab === 'tasks' ? (
        projTasks.length === 0 ? (
          <div className="p-8 text-center text-sm" style={{ color: 'var(--ink-muted)' }}>
            Nenhuma tarefa pendente neste projeto.
          </div>
        ) : (
          <div>
            {projTasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                onSelect={onSelectTask}
                onToggleTask={onToggleTask}
                onToggleStar={onToggleStar}
                onToggleSubtask={onToggleSubtask}
                onAddSubtask={onAddSubtask}
              />
            ))}
          </div>
        )
      ) : activeNote ? (
        <div className="flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onUpdateNote(activeNote.id, {
                  title: draftTitle.trim() || 'Sem título',
                  content: draftContent,
                });
                setEditingNoteId(null);
              }}
              className="tap-target inline-flex items-center gap-1 border-0 bg-transparent p-0 text-xs font-semibold cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Voltar às notas
            </button>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onUpdateNote(activeNote.id, { pinned: !activeNote.pinned })}
                aria-label={activeNote.pinned ? 'Desafixar nota' : 'Fixar nota'}
                className="tap-target inline-flex items-center justify-center rounded-lg border-0 cursor-pointer"
                style={{
                  backgroundColor: activeNote.pinned ? 'var(--accent-soft)' : 'var(--surface-alt)',
                  color: activeNote.pinned ? 'var(--accent)' : 'var(--ink-muted)',
                }}
              >
                <Pin size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteNote(activeNote.id);
                  setEditingNoteId(null);
                }}
                aria-label="Excluir anotação"
                className="tap-target inline-flex items-center justify-center rounded-lg border-0 cursor-pointer"
                style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
              >
                <Trash2 size={16} aria-hidden="true" />
              </button>
            </div>
          </div>

          <input
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            onBlur={() => onUpdateNote(activeNote.id, { title: draftTitle.trim() || 'Sem título' })}
            className="w-full px-3 py-2.5 text-base font-bold"
          />
          <textarea
            rows={10}
            value={draftContent}
            onChange={(e) => setDraftContent(e.target.value)}
            onBlur={() => onUpdateNote(activeNote.id, { content: draftContent })}
            placeholder="Escreva suas anotações..."
            className="w-full p-3 text-sm leading-relaxed"
          />
          <button
            type="button"
            onClick={() => {
              onUpdateNote(activeNote.id, {
                title: draftTitle.trim() || 'Sem título',
                content: draftContent,
              });
              setEditingNoteId(null);
            }}
            className="rounded-xl border-0 py-3 text-sm font-bold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            Salvar anotação
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3 p-4">
          <button
            type="button"
            onClick={() => {
              const created = onCreateNote({
                projectId: activeProject.id,
                title: 'Nova anotação',
                content: '',
              });
              setEditingNoteId(created.id);
              setDraftTitle(created.title);
              setDraftContent(created.content);
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border-0 py-3 text-xs font-bold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            <Plus size={15} aria-hidden="true" />
            Nova anotação
          </button>

          {projNotes.length === 0 ? (
            <p className="text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
              Nenhuma anotação neste projeto ainda.
            </p>
          ) : (
            projNotes.map((note) => (
              <button
                key={note.id}
                type="button"
                onClick={() => {
                  setEditingNoteId(note.id);
                  setDraftTitle(note.title);
                  setDraftContent(note.content);
                }}
                className="flex flex-col gap-1 rounded-xl p-3.5 text-left cursor-pointer"
                style={{
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--border)',
                  color: 'var(--ink)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{note.title}</span>
                  {note.pinned && <Pin size={14} style={{ color: 'var(--accent)' }} aria-hidden="true" />}
                </div>
                <span className="line-clamp-2 text-xs" style={{ color: 'var(--ink-muted)' }}>
                  {note.content.trim() || 'Nota vazia'}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
