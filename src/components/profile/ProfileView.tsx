import React, { useState } from 'react';
import type { FitnessGoal } from '../../types';
import { getAppSettings, saveAppSettings, type AppSettings } from '../../utils/appSettings';
import { getStoredUserProfile, clearAllLocalAppData } from '../../utils/storage';
import { soundManager } from '../../utils/audio';
import { TrainingProfileModal } from './TrainingProfileModal';
import { BackupRestoreModal } from '../pwa/BackupRestoreModal';
import { InstallGuideModal } from '../pwa/InstallGuideModal';
import { ThemeSelector } from '../layout/ThemeSelector';
import { ChevronRight, ShieldCheck, Timer, Download, Database, Trash2 } from 'lucide-react';

interface ProfileViewProps {
  workoutCount: number;
  onOpenSafety: () => void;
  onOpenTimer: () => void;
}

const GOAL_LABELS: Record<FitnessGoal, string> = {
  forca: 'Força máxima',
  hipertrofia: 'Hipertrofia',
  resistencia: 'Resistência muscular',
  perda_gordura: 'Perda de gordura',
  skills: 'Skills de calistenia',
  condicionamento: 'Condicionamento',
  mobilidade: 'Mobilidade e saúde articular',
};

export const ProfileView: React.FC<ProfileViewProps> = ({ workoutCount, onOpenSafety, onOpenTimer }) => {
  const [settings, setSettings] = useState<AppSettings>(getAppSettings);
  const [showTrainingProfile, setShowTrainingProfile] = useState(false);
  const [showBackup, setShowBackup] = useState(false);
  const [showInstall, setShowInstall] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const storedProfile = getStoredUserProfile();
  const goalLabel = storedProfile ? GOAL_LABELS[storedProfile.goal] ?? storedProfile.goal : 'Não informado';

  const updateSetting = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    soundManager.triggerHaptic([20]);
    const next = { ...settings, [key]: value };
    setSettings(next);
    saveAppSettings(next);
  };

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setDeleteError(null);
    const result = await clearAllLocalAppData();
    if (!result.success) {
      setDeleteError(result.error || 'Não foi possível excluir os dados locais.');
      setConfirmDelete(false);
      return;
    }
    window.location.reload();
  };

  return (
    <section data-view="perfil" className="cf-body">
      <h1 className="cf-display text-[25px] leading-tight font-bold tracking-tight text-[var(--cf-text)]">
        Perfil
      </h1>
      <p className="text-[13px] leading-snug text-[var(--cf-muted)] mb-4">
        Seus dados, preferências e cópias de segurança.
      </p>

      <h2 className="cf-display text-[15px] font-bold text-[var(--cf-text)] mb-1.5">Dados e objetivo</h2>
      <div className="rounded-[15px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3 mb-4">
        <label className="block text-[12px] text-[var(--cf-muted)] mb-1" htmlFor="cf-user-name">
          Nome
        </label>
        <input
          id="cf-user-name"
          type="text"
          value={settings.userName}
          onChange={e => updateSetting('userName', e.target.value)}
          placeholder="Como quer ser chamado"
          className="w-full min-h-11 rounded-xl bg-[var(--cf-bg)] border border-[var(--cf-border)] px-3 text-[14px] text-[var(--cf-text)] outline-none focus:border-[var(--cf-accent)]"
        />
        <div className="flex items-baseline justify-between text-[13px] py-1.5 mt-2 border-t border-[var(--cf-border)]">
          <span className="text-[var(--cf-muted)]">Objetivo</span>
          <span className="font-bold text-[var(--cf-text)] text-right">{goalLabel}</span>
        </div>
        <div className="flex items-baseline justify-between text-[13px] py-1.5 border-t border-[var(--cf-border)]">
          <span className="text-[var(--cf-muted)]">Altura e peso</span>
          <span className="text-[var(--cf-text)] text-right text-[12px]">Não informados</span>
        </div>
        <p className="text-[11.5px] leading-snug text-[var(--cf-muted)] mt-2">
          Altura, peso e medidas entram na fase de dados, com migração versionada. Nada é estimado sem método.
        </p>
        <button
          type="button"
          onClick={() => setShowTrainingProfile(true)}
          className="w-full min-h-11 mt-2 rounded-xl border border-[var(--cf-green-line)] text-[var(--cf-accent)] cf-display text-[13px] font-bold"
        >
          Editar dados e objetivo
        </button>
      </div>

      <h2 className="cf-display text-[15px] font-bold text-[var(--cf-text)] mb-1.5">Preferências</h2>
      <div className="rounded-[15px] border border-[var(--cf-border)] bg-[var(--cf-surface)] p-3 mb-4">
        <p className="text-[12px] text-[var(--cf-muted)] mb-2">Tema</p>
        <ThemeSelector />

        <div className="mt-3 border-t border-[var(--cf-border)] pt-2">
          <p className="text-[12px] text-[var(--cf-muted)] mb-1">Semana começa em</p>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Início da semana">
            {([['monday', 'Segunda'], ['sunday', 'Domingo']] as Array<['monday' | 'sunday', string]>).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={settings.weekStartsOn === value}
                onClick={() => updateSetting('weekStartsOn', value)}
                className={`min-h-11 rounded-xl border text-[13px] font-bold ${
                  settings.weekStartsOn === value
                    ? 'border-[var(--cf-green-line)] bg-[var(--cf-green-bg)] text-[var(--cf-accent)]'
                    : 'border-[var(--cf-border)] text-[var(--cf-text)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 border-t border-[var(--cf-border)] pt-2">
          <p className="text-[12px] text-[var(--cf-muted)] mb-1">Unidade de carga</p>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Unidade de carga">
            {(['kg', 'lb'] as const).map(value => (
              <button
                key={value}
                type="button"
                aria-pressed={settings.weightUnit === value}
                onClick={() => updateSetting('weightUnit', value)}
                className={`min-h-11 rounded-xl border text-[13px] font-bold ${
                  settings.weightUnit === value
                    ? 'border-[var(--cf-green-line)] bg-[var(--cf-green-bg)] text-[var(--cf-accent)]'
                    : 'border-[var(--cf-border)] text-[var(--cf-text)]'
                }`}
              >
                {value}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3">
          {([
            ['soundEnabled', 'Som'],
            ['hapticsEnabled', 'Vibração'],
            ['largeText', 'Texto grande'],
            ['reducedMotion', 'Reduzir movimento'],
          ] as Array<[keyof AppSettings, string]>).map(([key, label]) => (
            <label key={key} className="flex items-center justify-between min-h-11 text-[13px] text-[var(--cf-text)] border-t border-[var(--cf-border)] first:border-t-0 cursor-pointer">
              <span>{label}</span>
              <input
                type="checkbox"
                checked={Boolean(settings[key])}
                onChange={e => updateSetting(key, e.target.checked as AppSettings[typeof key])}
                className="w-11 h-11 accent-[var(--cf-accent)]"
              />
            </label>
          ))}
        </div>
      </div>

      <h2 className="cf-display text-[15px] font-bold text-[var(--cf-text)] mb-1.5">Aplicativo e dados</h2>
      <div className="rounded-[15px] border border-[var(--cf-border)] bg-[var(--cf-surface)] mb-4 overflow-hidden">
        {[
          { label: 'Instalar aplicativo', detail: 'Guia para Android e iPhone', Icon: Download, onClick: () => setShowInstall(true) },
          { label: 'Backup e dados', detail: `${workoutCount} treino(s) registrado(s)`, Icon: Database, onClick: () => setShowBackup(true) },
          { label: 'Cronômetro de intervalos', detail: 'Trabalho, preparo e descanso', Icon: Timer, onClick: onOpenTimer },
          { label: 'Sobre e segurança', detail: 'Execução segura e privacidade', Icon: ShieldCheck, onClick: onOpenSafety },
        ].map(({ label, detail, Icon, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={onClick}
            className="w-full min-h-14 flex items-center gap-3 px-3 py-2 text-left border-t border-[var(--cf-border)] first:border-t-0 active:bg-[var(--cf-surface-2)]"
          >
            <span className="w-9 h-9 min-w-9 rounded-[10px] bg-[var(--cf-green-bg)] text-[var(--cf-accent)] flex items-center justify-center" aria-hidden="true">
              <Icon className="w-[18px] h-[18px]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] font-bold cf-display text-[var(--cf-text)]">{label}</span>
              <span className="block text-[12px] text-[var(--cf-muted)]">{detail}</span>
            </span>
            <ChevronRight className="w-4 h-4 text-[var(--cf-muted)]" aria-hidden="true" />
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={handleDelete}
        className="w-full min-h-11 flex items-center justify-center gap-2 rounded-xl border border-[#7f1d1d] text-[#f87171] text-[13px] font-bold"
      >
        <Trash2 className="w-4 h-4" aria-hidden="true" />
        {confirmDelete ? 'Confirmar exclusão de todos os dados locais' : 'Apagar dados locais'}
      </button>
      {confirmDelete && (
        <button
          type="button"
          onClick={() => setConfirmDelete(false)}
          className="w-full min-h-11 mt-2 text-[12px] font-semibold text-[var(--cf-muted)]"
        >
          Cancelar
        </button>
      )}
      {deleteError && <p className="text-[12px] text-[#f87171] mt-2">{deleteError}</p>}

      <p className="text-[11px] text-[var(--cf-muted)] mt-4 px-1">
        Os dados ficam neste dispositivo. Nada é enviado para servidor.
      </p>

      <TrainingProfileModal
        isOpen={showTrainingProfile}
        onClose={() => setShowTrainingProfile(false)}
      />
      <BackupRestoreModal
        isOpen={showBackup}
        onClose={() => setShowBackup(false)}
        onDataRestored={() => window.location.reload()}
      />
      {showInstall && <InstallGuideModal onClose={() => setShowInstall(false)} />}
    </section>
  );
};