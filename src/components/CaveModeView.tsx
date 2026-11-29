import { useState } from 'react';
import {
  BellOff,
  Check,
  Flame,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
} from 'lucide-react';
import type { CaveTimerState, Task } from '../types/models';
import { formatCountdown, todayKey } from '../utils/dates';

const PRESETS = [
  { label: 'Bloco Sagrado', minutes: 75 },
  { label: 'Ajuste Manhã', minutes: 50 },
  { label: 'Bônus Almoço', minutes: 25 },
  { label: 'Sáb / Dom', minutes: 90 },
];

const RITUAL_STEPS = [
  '10 min — Revisar erros de ontem e de 7 dias atrás',
  '30 min — Resolver 12–15 questões FCC antes da teoria',
  '25 min — Corrigir erro/chute direto na teoria do PDF',
  '10 min — Registrar regras perdidas no Caderno de Erros',
];

interface CaveModeViewProps {
  timer: CaveTimerState;
  tasks: Task[];
  onStartPreset: (label: string, minutes: number) => void;
  onTogglePause: () => void;
  onReset: () => void;
  onAdjustMinutes: (delta: number) => void;
  onToggleTask: (id: string) => void;
  onToggleSubtask: (id: string) => void;
  onSelectTask: (id: string) => void;
}

const RITUAL_STORAGE_KEY = 'taskhub_mobile_cave_ritual_v1';

function loadRitualDone(today: string): boolean[] {
  try {
    const raw = localStorage.getItem(RITUAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { date?: string; steps?: boolean[] };
      if (
        parsed.date === today &&
        Array.isArray(parsed.steps) &&
        parsed.steps.length === RITUAL_STEPS.length
      ) {
        return parsed.steps.map(Boolean);
      }
    }
  } catch {
    // Ignora erro de leitura
  }
  return RITUAL_STEPS.map(() => false);
}

function saveRitualDone(today: string, steps: boolean[]): void {
  try {
    localStorage.setItem(RITUAL_STORAGE_KEY, JSON.stringify({ date: today, steps }));
  } catch {
    // Ignora falha de cota
  }
}

export function CaveModeView({
  timer,
  tasks,
  onStartPreset,
  onTogglePause,
  onReset,
  onAdjustMinutes,
  onToggleTask,
  onToggleSubtask,
  onSelectTask,
}: CaveModeViewProps) {
  const today = todayKey();
  const [ritualDone, setRitualDone] = useState<boolean[]>(() => loadRitualDone(today));

  const updateRitual = (updater: (prev: boolean[]) => boolean[]) => {
    setRitualDone((prev) => {
      const next = updater(prev);
      saveRitualDone(today, next);
      return next;
    });
  };
  const todayTasks = tasks.filter(
    (t) => !t.completed && t.dueDate !== null && t.dueDate <= today
  );

  const progressPct =
    timer.durationSec > 0
      ? Math.min(100, Math.max(0, Math.round(((timer.durationSec - timer.remainingSec) / timer.durationSec) * 100)))
      : 0;

  return (
    <div className="flex flex-col gap-4 p-4 pb-24">
      {/* Cartão principal do cronômetro */}
      <section
        aria-label="Cronômetro Modo Caverna"
        className="flex flex-col gap-4 rounded-2xl p-5"
        style={{
          backgroundColor: 'var(--surface)',
          border: `1.5px solid ${timer.active && !timer.paused ? 'var(--cave)' : 'var(--border-strong)'}`,
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--cave-soft)', color: 'var(--cave)' }}
            >
              <Flame size={20} aria-hidden="true" />
            </span>
            <div>
              <div className="text-sm font-bold">{timer.label}</div>
              <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                {timer.active
                  ? timer.paused
                    ? 'Pausado'
                    : 'Foco blindado em andamento'
                  : 'Pronto para iniciar'}
              </div>
            </div>
          </div>

          <span
            className="rounded-lg px-2.5 py-1 font-mono-num text-xs font-semibold"
            style={{ backgroundColor: 'var(--cave-soft)', color: 'var(--cave)' }}
          >
            {progressPct}%
          </span>
        </div>

        {/* Display do tempo */}
        <div className="flex flex-col items-center gap-2 py-2">
          <div className="font-mono-num text-5xl font-bold tracking-tight">
            {formatCountdown(timer.remainingSec)}
          </div>
          <div
            className="h-2.5 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: 'var(--surface-alt)' }}
          >
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${progressPct}%`, backgroundColor: 'var(--cave)' }}
            />
          </div>
        </div>

        {/* Ajuste fino +/- 5 min */}
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onAdjustMinutes(-5)}
            aria-label="Diminuir 5 minutos"
            className="tap-target inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--surface-alt)',
              border: '1px solid var(--border)',
              color: 'var(--ink)',
            }}
          >
            <Minus size={14} aria-hidden="true" />
            5 min
          </button>
          <button
            type="button"
            onClick={() => onAdjustMinutes(5)}
            aria-label="Adicionar 5 minutos"
            className="tap-target inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--surface-alt)',
              border: '1px solid var(--border)',
              color: 'var(--ink)',
            }}
          >
            <Plus size={14} aria-hidden="true" />
            5 min
          </button>
        </div>

        {/* Controles Play / Pause / Reset */}
        <div className="flex items-center gap-2.5">
          {!timer.active ? (
            <button
              type="button"
              onClick={() =>
                onStartPreset(timer.label, Math.max(1, Math.round(timer.remainingSec / 60)))
              }
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border-0 py-3.5 text-sm font-bold cursor-pointer"
              style={{ backgroundColor: 'var(--cave)', color: '#ffffff' }}
            >
              <Play size={18} aria-hidden="true" />
              Iniciar Modo Caverna
            </button>
          ) : (
            <button
              type="button"
              onClick={onTogglePause}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border-0 py-3.5 text-sm font-bold cursor-pointer"
              style={{
                backgroundColor: timer.paused ? 'var(--cave)' : 'var(--surface-alt)',
                color: timer.paused ? '#ffffff' : 'var(--ink)',
              }}
            >
              {timer.paused ? (
                <>
                  <Play size={18} aria-hidden="true" />
                  Retomar foco
                </>
              ) : (
                <>
                  <Pause size={18} aria-hidden="true" />
                  Pausar
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onReset}
            aria-label="Reiniciar cronômetro"
            className="tap-target inline-flex items-center justify-center rounded-xl px-4 py-3.5 cursor-pointer"
            style={{
              backgroundColor: 'var(--surface-alt)',
              border: '1px solid var(--border)',
              color: 'var(--ink)',
            }}
          >
            <RotateCcw size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Presets do Protocolo */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          {PRESETS.map((p) => {
            const active = timer.label === p.label && Math.round(timer.durationSec / 60) === p.minutes;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => onStartPreset(p.label, p.minutes)}
                className="flex items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--cave-soft)' : 'var(--bg)',
                  color: active ? 'var(--cave)' : 'var(--ink)',
                  border: '1px solid var(--border)',
                }}
              >
                <span>{p.label}</span>
                <span className="font-mono-num">{p.minutes}m</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Lembrete de blindagem */}
      <div
        className="flex items-start gap-3 rounded-xl px-3.5 py-3 text-xs"
        style={{ backgroundColor: 'var(--surface-alt)', color: 'var(--ink-muted)' }}
      >
        <BellOff size={18} className="mt-0.5 shrink-0" style={{ color: 'var(--cave)' }} aria-hidden="true" />
        <p className="m-0">
          Ative o <strong>Não Perturbe</strong> do Android antes de começar. Quando o tempo encerrar,
          o app dispara uma notificação local mesmo com a tela bloqueada.
        </p>
      </div>

      {/* Checklist do Ritual Ativo */}
      <section
        className="rounded-2xl p-4"
        style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
      >
        <div className="mb-2 flex items-center justify-between">
          <h3 className="m-0 text-sm font-bold">Ritual do Bloco (100% Ativo)</h3>
          <button
            type="button"
            onClick={() => updateRitual(() => RITUAL_STEPS.map(() => false))}
            className="border-0 bg-transparent text-xs font-semibold cursor-pointer"
            style={{ color: 'var(--accent)' }}
          >
            Zerar
          </button>
        </div>
        <div className="flex flex-col gap-1">
          {RITUAL_STEPS.map((step, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() =>
                updateRitual((prev) => prev.map((v, i) => (i === idx ? !v : v)))
              }
              className="flex min-h-[44px] w-full items-center gap-3 border-0 bg-transparent py-1.5 text-left text-inherit cursor-pointer"
            >
              <span
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2"
                style={{
                  borderColor: ritualDone[idx] ? 'var(--ok)' : 'var(--border-strong)',
                  backgroundColor: ritualDone[idx] ? 'var(--ok)' : 'transparent',
                  color: ritualDone[idx] ? '#ffffff' : 'transparent',
                }}
              >
                <Check size={11} strokeWidth={3} aria-hidden="true" />
              </span>
              <span
                className="text-xs leading-snug"
                style={{
                  textDecoration: ritualDone[idx] ? 'line-through' : 'none',
                  color: ritualDone[idx] ? 'var(--ink-muted)' : 'var(--ink)',
                }}
              >
                {step}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Tarefas de Hoje direto no Modo Caverna */}
      <section
        className="rounded-2xl p-4"
        style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
      >
        <h3 className="m-0 mb-2 text-sm font-bold">
          Checklist de Hoje ({todayTasks.length} pendentes)
        </h3>
        {todayTasks.length === 0 ? (
          <p className="m-0 text-xs" style={{ color: 'var(--ink-muted)' }}>
            Tudo concluído por hoje! Excelente disciplina.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {todayTasks.map((t) => (
              <div
                key={t.id}
                className="rounded-xl p-2.5"
                style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--border)' }}
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleTask(t.id)}
                    aria-label={`Concluir ${t.title}`}
                    className="tap-target flex shrink-0 items-center justify-center border-0 bg-transparent p-0 cursor-pointer"
                  >
                    <span
                      className="flex h-5 w-5 items-center justify-center rounded-full border-2"
                      style={{ borderColor: 'var(--border-strong)' }}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectTask(t.id)}
                    className="min-w-0 flex-1 border-0 bg-transparent p-0 text-left text-xs font-semibold text-inherit cursor-pointer"
                  >
                    <div>{t.title}</div>
                    {t.dueTime && (
                      <span className="font-mono-num text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                        {t.dueTime}
                      </span>
                    )}
                  </button>
                </div>

                {t.subtasks.length > 0 && (
                  <div className="mt-1.5 flex flex-col gap-0.5 pl-8">
                    {t.subtasks.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => onToggleSubtask(sub.id)}
                        className="flex min-h-[36px] items-center gap-2 border-0 bg-transparent py-1 text-left text-xs text-inherit cursor-pointer"
                      >
                        <span
                          className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border"
                          style={{
                            borderColor: sub.completed ? 'var(--ok)' : 'var(--border-strong)',
                            backgroundColor: sub.completed ? 'var(--ok)' : 'transparent',
                            color: sub.completed ? '#ffffff' : 'transparent',
                          }}
                        >
                          <Check size={9} strokeWidth={3} aria-hidden="true" />
                        </span>
                        <span
                          style={{
                            textDecoration: sub.completed ? 'line-through' : 'none',
                            color: sub.completed ? 'var(--ink-muted)' : 'var(--ink)',
                          }}
                        >
                          {sub.title}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
