import { useRef, useState } from 'react';
import { Bell, Download, Monitor, Moon, RotateCcw, Sun, Upload } from 'lucide-react';
import type { MobileSettings, ThemePreference } from '../types/models';

interface SettingsViewProps {
  settings: MobileSettings;
  stats: { projects: number; tasks: number; openTasks: number; notes: number; exportedAt?: string };
  onUpdateSettings: (patch: Partial<MobileSettings>) => void;
  onTestNotification: () => Promise<void>;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => void;
  onResetToSeed: () => void;
}

export function SettingsView({
  settings,
  stats,
  onUpdateSettings,
  onTestNotification,
  onExportBackup,
  onImportBackup,
  onResetToSeed,
}: SettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const systemIsDark =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportBackup(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="flex flex-col gap-4 p-4 pb-24">
      {/* Aparência (3 estados conforme dark-mode-toggle) */}
      <section
        className="rounded-2xl p-4"
        style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
      >
        <h2 className="m-0 mb-1 text-sm font-bold">Aparência</h2>
        <p className="m-0 mb-3 text-xs" style={{ color: 'var(--ink-muted)' }}>
          Escolha seguir o tema do Android ou fixar um esquema.
        </p>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              {
                value: 'system',
                label: 'Sistema',
                sub: systemIsDark ? 'Escuro' : 'Claro',
                icon: Monitor,
              },
              { value: 'light', label: 'Claro', sub: 'Papel', icon: Sun },
              { value: 'dark', label: 'Escuro', sub: 'Grafite', icon: Moon },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const active = settings.theme === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onUpdateSettings({ theme: opt.value as ThemePreference })}
                className="flex flex-col items-center gap-1 rounded-xl p-3 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg)',
                  color: active ? 'var(--accent)' : 'var(--ink)',
                  border: `1.5px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                }}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{opt.label}</span>
                <span className="text-[10px] font-normal" style={{ color: 'var(--ink-muted)' }}>
                  {opt.sub}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Lembretes Android */}
      <section
        className="flex flex-col gap-3 rounded-2xl p-4"
        style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
      >
        <h2 className="m-0 text-sm font-bold">Lembretes no Android</h2>

        <label className="flex min-h-[44px] items-center justify-between gap-3 cursor-pointer">
          <span className="text-sm">Ativar notificações locais</span>
          <input
            type="checkbox"
            checked={settings.notificationsEnabled}
            onChange={(e) => onUpdateSettings({ notificationsEnabled: e.target.checked })}
            className="h-5 w-5 accent-[var(--accent)]"
          />
        </label>

        <div>
          <label
            htmlFor="set-default-rem"
            className="mb-1 block text-xs"
            style={{ color: 'var(--ink-muted)' }}
          >
            Antecedência padrão
          </label>
          <select
            id="set-default-rem"
            value={settings.defaultReminderMinutes}
            onChange={(e) =>
              onUpdateSettings({ defaultReminderMinutes: Number(e.target.value) })
            }
            className="w-full px-3 py-2 text-sm"
          >
            <option value={0}>Na hora exata</option>
            <option value={5}>5 minutos antes</option>
            <option value={10}>10 minutos antes</option>
            <option value={15}>15 minutos antes</option>
            <option value={30}>30 minutos antes</option>
          </select>
        </div>

        <button
          type="button"
          onClick={onTestNotification}
          className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold cursor-pointer"
          style={{
            backgroundColor: 'var(--surface-alt)',
            border: '1px solid var(--border-strong)',
            color: 'var(--ink)',
          }}
        >
          <Bell size={15} aria-hidden="true" />
          Testar notificação agora
        </button>
      </section>

      {/* Dados & Backup */}
      <section
        className="flex flex-col gap-3 rounded-2xl p-4"
        style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
      >
        <h2 className="m-0 text-sm font-bold">Dados & Backup (PC ↔ Celular)</h2>
        <div
          className="rounded-xl p-3 font-mono-num text-xs"
          style={{ backgroundColor: 'var(--bg)', color: 'var(--ink-muted)' }}
        >
          <div>
            {stats.projects} projetos · {stats.openTasks}/{stats.tasks} tarefas abertas · {stats.notes} notas
          </div>
          {stats.exportedAt && (
            <div className="mt-1">Carga inicial do PC: {stats.exportedAt.slice(0, 10)}</div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border-0 py-3 text-xs font-bold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
          >
            <Download size={15} aria-hidden="true" />
            Exportar JSON
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl py-3 text-xs font-bold cursor-pointer"
            style={{
              backgroundColor: 'var(--surface-alt)',
              border: '1px solid var(--border-strong)',
              color: 'var(--ink)',
            }}
          >
            <Upload size={15} aria-hidden="true" />
            Importar JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        <div className="pt-2" style={{ borderTop: '1px solid var(--border)' }}>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border-0 py-3 text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
            >
              <RotateCcw size={15} aria-hidden="true" />
              Restaurar snapshot original do PC
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetToSeed();
                  setConfirmReset(false);
                }}
                className="flex-1 rounded-xl border-0 py-3 text-xs font-bold cursor-pointer"
                style={{ backgroundColor: 'var(--danger)', color: '#ffffff' }}
              >
                Confirmar restauração
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-xl px-4 py-3 text-xs font-semibold cursor-pointer"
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
      </section>
    </div>
  );
}
