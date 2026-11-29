import { useCallback, useEffect, useMemo, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  Flame,
  FolderKanban,
  Plus,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import type {
  AppSnapshot,
  CaveTimerState,
  MobileSettings,
  NoteInput,
  NotePatch,
  Project,
  ProjectInput,
  Task,
  TaskInput,
  TaskPatch,
} from './types/models';
import { formatCountdown, todayKey } from './utils/dates';
import {
  DEFAULT_CAVE_TIMER,
  createNoteInSnapshot,
  createSubtaskInSnapshot,
  createTaskInSnapshot,
  deleteNoteInSnapshot,
  deleteProjectInSnapshot,
  deleteSubtaskInSnapshot,
  deleteTaskInSnapshot,
  exportSnapshotJson,
  importSnapshotJson,
  loadCaveTimer,
  loadSnapshot,
  resetToDesktopSeed,
  saveCaveTimer,
  saveProjectInSnapshot,
  snoozeTaskInSnapshot,
  toggleSubtaskInSnapshot,
  toggleTaskInSnapshot,
  updateNoteInSnapshot,
  updateSettingsInSnapshot,
  updateTaskInSnapshot,
} from './services/storage';
import {
  cancelCaveTimerNotification,
  hapticTap,
  scheduleCaveTimerNotification,
  sendTestNotification,
  syncStatusBarTheme,
  syncTaskNotifications,
} from './services/notifications';
import { TaskRow } from './components/TaskRow';
import { QuickAddSheet } from './components/QuickAddSheet';
import { TaskDetailModal } from './components/TaskDetailModal';
import { ProjectModal } from './components/ProjectModal';
import { ProjectsView } from './components/ProjectsView';
import { CalendarView } from './components/CalendarView';
import { CaveModeView } from './components/CaveModeView';
import { SettingsView } from './components/SettingsView';

type TabKind = 'today' | 'upcoming' | 'projects' | 'calendar' | 'cave' | 'settings';

export function App() {
  const [snapshot, setSnapshot] = useState<AppSnapshot>(() => loadSnapshot());
  const [tab, setTab] = useState<TabKind>('today');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showCompleted, setShowCompleted] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [caveTimer, setCaveTimer] = useState<CaveTimerState>(() => loadCaveTimer());

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3000);
  }, []);

  // Sincroniza tema com <meta name="color-scheme">, localStorage e StatusBar do Android
  useEffect(() => {
    const theme = snapshot.settings.theme;
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute('content', theme === 'system' ? 'light dark' : theme);
    }
    try {
      if (theme === 'system') localStorage.removeItem('color-scheme');
      else localStorage.setItem('color-scheme', theme);
    } catch {
      // Ignora
    }
    syncStatusBarTheme(theme);
  }, [snapshot.settings.theme]);

  // Agenda notificações locais no Android sempre que tarefas ou preferência mudam
  useEffect(() => {
    syncTaskNotifications(snapshot.tasks, snapshot.settings.notificationsEnabled);
  }, [snapshot.tasks, snapshot.settings.notificationsEnabled]);

  // Tick do cronômetro Modo Caverna baseado em timestamp real (preciso após bloqueio de tela)
  useEffect(() => {
    saveCaveTimer(caveTimer);
    if (!caveTimer.active || caveTimer.paused || !caveTimer.endAtMs) return;

    const id = window.setInterval(() => {
      setCaveTimer((curr) => {
        if (!curr.active || curr.paused || !curr.endAtMs) return curr;
        const left = Math.max(0, Math.round((curr.endAtMs - Date.now()) / 1000));
        if (left <= 0) {
          hapticTap('medium');
          showToast('Modo Caverna concluído! Registre seus erros.');
          return { ...curr, active: false, paused: false, remainingSec: 0, endAtMs: null };
        }
        return { ...curr, remainingSec: left };
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [caveTimer.active, caveTimer.paused, caveTimer.endAtMs, showToast]);

  // Botão voltar físico/gesto do Android
  useEffect(() => {
    let listener: { remove: () => Promise<void> } | null = null;
    CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      if (selectedTaskId) {
        setSelectedTaskId(null);
      } else if (quickAddOpen) {
        setQuickAddOpen(false);
      } else if (projectModalOpen) {
        setProjectModalOpen(false);
      } else if (tab === 'projects' && selectedProjectId) {
        setSelectedProjectId(null);
      } else if (tab !== 'today') {
        setTab('today');
      } else if (!canGoBack) {
        CapacitorApp.minimizeApp();
      }
    })
      .then((h) => {
        listener = h;
      })
      .catch(() => {});

    return () => {
      listener?.remove();
    };
  }, [selectedTaskId, quickAddOpen, projectModalOpen, tab, selectedProjectId]);

  const today = todayKey();
  const projectMap = useMemo(
    () => new Map(snapshot.projects.map((p) => [p.id, p])),
    [snapshot.projects]
  );

  const counts = useMemo(() => {
    const active = snapshot.tasks.filter((t) => !t.completed);
    return {
      today: active.filter((t) => t.dueDate !== null && t.dueDate <= today).length,
      upcoming: active.filter((t) => t.dueDate !== null && t.dueDate > today).length,
      open: active.length,
    };
  }, [snapshot.tasks, today]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snapshot.tasks
      .filter((t) => {
        if (!showCompleted && t.completed) return false;
        if (q) {
          if (!t.title.toLowerCase().includes(q) && !t.notes.toLowerCase().includes(q)) {
            return false;
          }
        }
        if (tab === 'today') return t.dueDate !== null && t.dueDate <= today;
        if (tab === 'upcoming') return t.dueDate !== null && t.dueDate >= today;
        return true;
      })
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        const da = `${a.dueDate ?? '9999-99-99'} ${a.dueTime ?? '99:99'}`;
        const db = `${b.dueDate ?? '9999-99-99'} ${b.dueTime ?? '99:99'}`;
        return da.localeCompare(db) || a.position - b.position;
      });
  }, [snapshot.tasks, tab, searchQuery, showCompleted, today]);

  const selectedTask = useMemo(
    () => snapshot.tasks.find((t) => t.id === selectedTaskId) ?? null,
    [snapshot.tasks, selectedTaskId]
  );

  // Handlers de tarefas
  const handleCreateTask = (input: TaskInput) => {
    setSnapshot((prev) => createTaskInSnapshot(prev, input));
    hapticTap('light');
    showToast('Tarefa adicionada.');
  };

  const handleUpdateTask = (id: string, patch: TaskPatch) => {
    setSnapshot((prev) => updateTaskInSnapshot(prev, id, patch));
  };

  const handleToggleTask = (id: string) => {
    let feedback: string | null = null;
    setSnapshot((prev) => {
      const res = toggleTaskInSnapshot(prev, id);
      if (res.completedNow && res.spawnedDate) {
        feedback = `Concluída! Próxima agendada para ${res.spawnedDate}.`;
      }
      return res.snapshot;
    });
    hapticTap('medium');
    if (feedback) showToast(feedback);
  };

  const handleDeleteTask = (id: string) => {
    setSnapshot((prev) => deleteTaskInSnapshot(prev, id));
    showToast('Tarefa excluída.');
  };

  const handleSnoozeTask = (id: string, minutes: number) => {
    setSnapshot((prev) => snoozeTaskInSnapshot(prev, id, minutes));
    showToast(`Lembrete adiado em ${minutes} min.`);
  };

  const handleAddSubtask = (taskId: string, title: string) => {
    setSnapshot((prev) => createSubtaskInSnapshot(prev, taskId, title));
  };

  const handleToggleSubtask = (id: string) => {
    setSnapshot((prev) => toggleSubtaskInSnapshot(prev, id));
    hapticTap('light');
  };

  const handleDeleteSubtask = (id: string) => {
    setSnapshot((prev) => deleteSubtaskInSnapshot(prev, id));
  };

  const handleSaveProject = (data: ProjectInput, editingId?: string) => {
    setSnapshot((prev) => {
      const res = saveProjectInSnapshot(prev, data, editingId);
      if (!editingId) setSelectedProjectId(res.project.id);
      return res.snapshot;
    });
    showToast(editingId ? 'Projeto atualizado.' : 'Projeto criado.');
  };

  const handleDeleteProject = (id: string) => {
    setSnapshot((prev) => deleteProjectInSnapshot(prev, id));
    if (selectedProjectId === id) setSelectedProjectId(null);
    showToast('Projeto excluído.');
  };

  const handleCreateNote = (input: NoteInput) => {
    let created = createNoteInSnapshot(snapshot, input);
    setSnapshot(created.snapshot);
    return created.note;
  };

  const handleUpdateNote = (id: string, patch: NotePatch) => {
    setSnapshot((prev) => updateNoteInSnapshot(prev, id, patch));
  };

  const handleDeleteNote = (id: string) => {
    setSnapshot((prev) => deleteNoteInSnapshot(prev, id));
    showToast('Anotação excluída.');
  };

  const handleUpdateSettings = (patch: Partial<MobileSettings>) => {
    setSnapshot((prev) => updateSettingsInSnapshot(prev, patch));
  };

  // Handlers do Modo Caverna
  const handleStartCavePreset = (label: string, minutes: number) => {
    const durationSec = minutes * 60;
    const endAtMs = Date.now() + durationSec * 1000;
    const next: CaveTimerState = {
      active: true,
      paused: false,
      label,
      durationSec,
      remainingSec: durationSec,
      endAtMs,
      startedAtIso: new Date().toISOString(),
    };
    setCaveTimer(next);
    saveCaveTimer(next);
    scheduleCaveTimerNotification(label, endAtMs);
    hapticTap('medium');
    showToast(`Modo Caverna iniciado (${minutes} min).`);
  };

  const handleToggleCavePause = () => {
    setCaveTimer((curr) => {
      if (!curr.active) return curr;
      if (curr.paused) {
        const endAtMs = Date.now() + curr.remainingSec * 1000;
        scheduleCaveTimerNotification(curr.label, endAtMs);
        hapticTap('light');
        return { ...curr, paused: false, endAtMs };
      } else {
        const left = curr.endAtMs
          ? Math.max(0, Math.round((curr.endAtMs - Date.now()) / 1000))
          : curr.remainingSec;
        cancelCaveTimerNotification();
        hapticTap('light');
        return { ...curr, paused: true, remainingSec: left, endAtMs: null };
      }
    });
  };

  const handleResetCave = () => {
    cancelCaveTimerNotification();
    const next: CaveTimerState = {
      ...DEFAULT_CAVE_TIMER,
      label: caveTimer.label,
      durationSec: caveTimer.durationSec,
      remainingSec: caveTimer.durationSec,
    };
    setCaveTimer(next);
    saveCaveTimer(next);
    showToast('Cronômetro reiniciado.');
  };

  const handleAdjustCaveMinutes = (delta: number) => {
    setCaveTimer((curr) => {
      const nextRem = Math.max(60, curr.remainingSec + delta * 60);
      const nextDur = curr.active ? Math.max(curr.durationSec, nextRem) : nextRem;
      const nextEnd = curr.active && !curr.paused ? Date.now() + nextRem * 1000 : null;
      if (nextEnd) scheduleCaveTimerNotification(curr.label, nextEnd);
      return {
        ...curr,
        durationSec: nextDur,
        remainingSec: nextRem,
        endAtMs: nextEnd,
      };
    });
  };

  const handleExportBackup = () => {
    const json = exportSnapshotJson(snapshot);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `taskhub-backup-${todayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON exportado.');
  };

  const handleImportBackup = (jsonText: string) => {
    try {
      const next = importSnapshotJson(jsonText);
      setSnapshot(next);
      showToast('Backup importado com sucesso!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao importar JSON.');
    }
  };

  const handleResetSeed = () => {
    setSnapshot(resetToDesktopSeed());
    showToast('Dados originais do PC restaurados.');
  };

  const headerTitle =
    tab === 'today'
      ? 'Hoje'
      : tab === 'upcoming'
        ? 'Em breve'
        : tab === 'projects'
          ? 'Projetos'
          : tab === 'calendar'
            ? 'Calendário'
            : tab === 'cave'
              ? 'Modo Caverna'
              : 'Configurações';

  const caveRunning = caveTimer.active && !caveTimer.paused;

  return (
    <div className="flex h-full w-full flex-col" style={{ backgroundColor: 'var(--bg)' }}>
      {/* Cabeçalho superior com botão Modo Caverna sempre à mão */}
      <header
        className="safe-top shrink-0 px-4 pb-3"
        style={{
          backgroundColor: 'var(--surface)',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              <CheckCircle2 size={18} aria-hidden="true" />
            </span>
            <h1 className="m-0 truncate text-lg font-bold tracking-tight">{headerTitle}</h1>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {/* Botão Modo Caverna sempre visível no topo */}
            <button
              type="button"
              onClick={() => setTab('cave')}
              aria-label="Abrir Modo Caverna"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-0 px-3 text-xs font-bold cursor-pointer"
              style={{
                backgroundColor:
                  tab === 'cave' || caveRunning ? 'var(--cave)' : 'var(--cave-soft)',
                color: tab === 'cave' || caveRunning ? '#ffffff' : 'var(--cave)',
              }}
            >
              <Flame size={15} aria-hidden="true" />
              {caveRunning ? (
                <span className="font-mono-num">{formatCountdown(caveTimer.remainingSec)}</span>
              ) : (
                <span>Modo Caverna</span>
              )}
            </button>

            {(tab === 'today' || tab === 'upcoming') && (
              <button
                type="button"
                onClick={() => {
                  setSearchOpen((v) => !v);
                  if (searchOpen) setSearchQuery('');
                }}
                aria-label={searchOpen ? 'Fechar busca' : 'Buscar tarefas'}
                className="tap-target inline-flex items-center justify-center rounded-xl border-0 bg-transparent text-inherit cursor-pointer"
              >
                {searchOpen ? <X size={19} aria-hidden="true" /> : <Search size={19} aria-hidden="true" />}
              </button>
            )}
          </div>
        </div>

        {(tab === 'today' || tab === 'upcoming') && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            {searchOpen ? (
              <div className="flex w-full items-center gap-2">
                <label htmlFor="mobile-search" className="visually-hidden">
                  Buscar tarefas
                </label>
                <input
                  id="mobile-search"
                  type="search"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar tarefas..."
                  className="flex-1 px-3 py-2 text-sm"
                />
              </div>
            ) : (
              <>
                <span className="font-mono-num text-xs" style={{ color: 'var(--ink-muted)' }}>
                  {filteredTasks.filter((t) => !t.completed).length} pendente(s)
                </span>
                <button
                  type="button"
                  onClick={() => setShowCompleted((v) => !v)}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: showCompleted ? 'var(--accent-soft)' : 'var(--surface-alt)',
                    color: showCompleted ? 'var(--accent)' : 'var(--ink-muted)',
                    border: '1px solid var(--border)',
                  }}
                >
                  {showCompleted ? 'Ocultar concluídas' : 'Mostrar concluídas'}
                </button>
              </>
            )}
          </div>
        )}
      </header>

      {/* Conteúdo rolável */}
      <main className="scroller min-h-0 flex-1 overflow-y-auto">
        {(tab === 'today' || tab === 'upcoming') && (
          <div className="pb-24">
            {filteredTasks.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center">
                <p className="m-0 text-sm font-semibold">Nenhuma tarefa por aqui</p>
                <p className="m-0 text-xs" style={{ color: 'var(--ink-muted)' }}>
                  Toque no botão + abaixo para criar uma nova tarefa.
                </p>
              </div>
            ) : (
              filteredTasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  project={task.projectId ? projectMap.get(task.projectId) : undefined}
                  onSelect={(id) => setSelectedTaskId(id)}
                  onToggleTask={handleToggleTask}
                  onToggleStar={(t) => handleUpdateTask(t.id, { starred: !t.starred })}
                  onToggleSubtask={handleToggleSubtask}
                  onAddSubtask={handleAddSubtask}
                />
              ))
            )}
          </div>
        )}

        {tab === 'projects' && (
          <ProjectsView
            projects={snapshot.projects}
            tasks={snapshot.tasks}
            notes={snapshot.notes}
            selectedProjectId={selectedProjectId}
            showCompleted={showCompleted}
            onSelectProject={setSelectedProjectId}
            onOpenNewProject={() => {
              setEditingProject(null);
              setProjectModalOpen(true);
            }}
            onEditProject={(p) => {
              setEditingProject(p);
              setProjectModalOpen(true);
            }}
            onSelectTask={(id) => setSelectedTaskId(id)}
            onToggleTask={handleToggleTask}
            onToggleStar={(t) => handleUpdateTask(t.id, { starred: !t.starred })}
            onToggleSubtask={handleToggleSubtask}
            onAddSubtask={handleAddSubtask}
            onCreateNote={handleCreateNote}
            onUpdateNote={handleUpdateNote}
            onDeleteNote={handleDeleteNote}
          />
        )}

        {tab === 'calendar' && (
          <CalendarView
            tasks={snapshot.tasks}
            projects={snapshot.projects}
            onSelectTask={(id) => setSelectedTaskId(id)}
            onToggleTask={handleToggleTask}
            onCreateTask={handleCreateTask}
          />
        )}

        {tab === 'cave' && (
          <CaveModeView
            timer={caveTimer}
            tasks={snapshot.tasks}
            onStartPreset={handleStartCavePreset}
            onTogglePause={handleToggleCavePause}
            onReset={handleResetCave}
            onAdjustMinutes={handleAdjustCaveMinutes}
            onToggleTask={handleToggleTask}
            onToggleSubtask={handleToggleSubtask}
            onSelectTask={(id) => setSelectedTaskId(id)}
          />
        )}

        {tab === 'settings' && (
          <SettingsView
            settings={snapshot.settings}
            stats={{
              projects: snapshot.projects.length,
              tasks: snapshot.tasks.length,
              openTasks: counts.open,
              notes: snapshot.notes.length,
              exportedAt: snapshot.exportedAt,
            }}
            onUpdateSettings={handleUpdateSettings}
            onTestNotification={async () => {
              const ok = await sendTestNotification();
              showToast(
                ok
                  ? 'Notificação agendada para daqui a 2 segundos!'
                  : 'Permita notificações nas configurações do Android.'
              );
            }}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onResetToSeed={handleResetSeed}
          />
        )}
      </main>

      {/* Botão flutuante (+) para adicionar tarefa */}
      {(tab === 'today' || tab === 'upcoming' || tab === 'projects') && (
        <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          aria-label="Adicionar nova tarefa"
          className="fixed right-4 z-30 flex h-14 w-14 items-center justify-center rounded-2xl border-0 shadow-lg cursor-pointer"
          style={{
            bottom: 'calc(4.75rem + env(safe-area-inset-bottom, 0px))',
            backgroundColor: 'var(--accent)',
            color: 'var(--accent-ink)',
          }}
        >
          <Plus size={26} aria-hidden="true" />
        </button>
      )}

      {/* Barra de navegação inferior */}
      <nav
        aria-label="Navegação principal"
        className="safe-bottom shrink-0 grid grid-cols-5 pt-1.5"
        style={{
          backgroundColor: 'var(--surface)',
          borderTop: '1px solid var(--border)',
        }}
      >
        {(
          [
            { id: 'today', label: 'Hoje', icon: Sun, badge: counts.today },
            { id: 'upcoming', label: 'Em breve', icon: CalendarClock, badge: counts.upcoming },
            { id: 'projects', label: 'Projetos', icon: FolderKanban, badge: 0 },
            { id: 'calendar', label: 'Agenda', icon: Calendar, badge: 0 },
            { id: 'settings', label: 'Ajustes', icon: Settings, badge: 0 },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className="relative flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-xl border-0 bg-transparent px-1 py-1 text-[11px] font-semibold cursor-pointer"
              style={{ color: active ? 'var(--accent)' : 'var(--ink-muted)' }}
            >
              <span className="relative">
                <Icon size={20} aria-hidden="true" />
                {item.badge > 0 && (
                  <span
                    className="absolute -right-2.5 -top-1.5 rounded-full px-1.5 font-mono-num text-[10px] font-bold"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                  >
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modais nativos <dialog> */}
      <QuickAddSheet
        open={quickAddOpen}
        projects={snapshot.projects}
        defaultProjectId={tab === 'projects' ? selectedProjectId : null}
        defaultDate={tab === 'today' ? today : null}
        onClose={() => setQuickAddOpen(false)}
        onCreate={handleCreateTask}
      />

      <TaskDetailModal
        task={selectedTask}
        projects={snapshot.projects}
        onClose={() => setSelectedTaskId(null)}
        onUpdateTask={handleUpdateTask}
        onDeleteTask={handleDeleteTask}
        onSnoozeTask={handleSnoozeTask}
        onCreateSubtask={handleAddSubtask}
        onToggleSubtask={handleToggleSubtask}
        onDeleteSubtask={handleDeleteSubtask}
      />

      <ProjectModal
        open={projectModalOpen}
        editingProject={editingProject}
        onClose={() => setProjectModalOpen(false)}
        onSave={handleSaveProject}
        onDelete={handleDeleteProject}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 z-50 w-max max-w-[calc(100vw-32px)] -translate-x-1/2 rounded-xl px-4 py-2.5 text-center text-xs font-semibold shadow-lg"
          style={{
            bottom: 'calc(5rem + env(safe-area-inset-bottom, 0px))',
            backgroundColor: 'var(--ink)',
            color: 'var(--bg)',
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
