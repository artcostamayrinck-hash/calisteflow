import React, { useState } from 'react';
import type { PersonalRecord, Routine, WorkoutSession } from '../../types';
import {
  createLocalProfile,
  deleteLocalProfile,
  getProfilesRegistry,
  setOrRemoveProfilePin,
  switchActiveProfile,
  updateProfileMeta,
  validatePinFormat,
  type LocalProfileMeta,
  type LocalProfileRole,
} from '../../utils/profileManager';
import {
  buildStudentConsultoriaReport,
  decodeSharedRoutine,
  downloadStudentConsultoriaReportJSON,
  encodeSharedRoutine,
  exportSharedRoutineJSON,
  parseStudentConsultoriaReport,
  type StudentConsultoriaReport,
} from '../../utils/routineShareCodec';
import { getStoredUserProfile, saveSingleRoutine } from '../../utils/storage';
import { QrCodeSvg } from '../common/QrCodeSvg';
import { soundManager } from '../../utils/audio';
import { useBodyScrollLock } from '../../utils/useBodyScrollLock';
import {
  Users,
  X,
  Plus,
  Lock,
  Unlock,
  Trash2,
  Check,
  QrCode,
  Copy,
  Share2,
  Download,
  Upload,
  Printer,
  FileJson,
  ShieldAlert,
  ClipboardCheck,
  AlertTriangle,
  Edit3,
} from 'lucide-react';

interface ProfilesAndConsultoriaModalProps {
  isOpen: boolean;
  onClose: () => void;
  routines: Routine[];
  history: WorkoutSession[];
  personalRecords: Record<string, PersonalRecord>;
  initialTab?: 'perfis' | 'consultoria_coach' | 'consultoria_aluno';
  onProfileSwitched: () => void;
  onRoutineImported: (routine: Routine) => void;
}

const ROLE_LABELS: Record<LocalProfileRole, string> = {
  pessoal: 'Uso Pessoal',
  aluno: 'Aluno',
  personal: 'Profissional / CREF',
};

const EMOJI_OPTIONS = ['🤸', '💪', '📋', '🔥', '🏋️', '🧘'];

export const ProfilesAndConsultoriaModal: React.FC<ProfilesAndConsultoriaModalProps> = ({
  isOpen,
  onClose,
  routines,
  history,
  personalRecords,
  initialTab = 'perfis',
  onProfileSwitched,
  onRoutineImported,
}) => {
  useBodyScrollLock(isOpen, onClose);

  const [tab, setTab] = useState<'perfis' | 'consultoria_coach' | 'consultoria_aluno'>(initialTab);
  const [registry, setRegistry] = useState(getProfilesRegistry);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Criação de perfil
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<LocalProfileRole>('pessoal');
  const [newEmoji, setNewEmoji] = useState('🤸');
  const [newPin, setNewPin] = useState('');

  // Troca / PIN / Edição / Exclusão de perfil
  const [pinPrompt, setPinPrompt] = useState<{
    action: 'switch' | 'delete';
    profile: LocalProfileMeta;
    inputPin: string;
    error?: string;
  } | null>(null);
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [pinEditProfile, setPinEditProfile] = useState<LocalProfileMeta | null>(null);
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [nextPinInput, setNextPinInput] = useState('');

  // Consultoria Profissional (Enviar Ficha & Ler Relatório do Aluno)
  const [selectedRoutineId, setSelectedRoutineId] = useState<string>(routines[0]?.id || '');
  const [coachName, setCoachName] = useState('');
  const [coachCref, setCoachCref] = useState('');
  const [studentNameTarget, setStudentNameTarget] = useState('');
  const [coachNotes, setCoachNotes] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [loadedCoachReport, setLoadedCoachReport] = useState<StudentConsultoriaReport | null>(null);

  // Consultoria Aluno (Importar Ficha & Gerar Relatório)
  const [importInput, setImportInput] = useState('');
  const [importPreview, setImportPreview] = useState<ReturnType<typeof decodeSharedRoutine> | null>(null);
  const [reportPeriodDays, setReportPeriodDays] = useState<7 | 30 | 90 | 'all'>(30);
  const [studentNotesForCoach, setStudentNotesForCoach] = useState('');
  const [coachNameForReport, setCoachNameForReport] = useState('');

  if (!isOpen) return null;

  const activeProfile =
    registry.profiles.find(p => p.id === registry.activeProfileId) || registry.profiles[0];

  const selectedRoutine = routines.find(r => r.id === selectedRoutineId) || routines[0];
  const encodedConsultoria = selectedRoutine
    ? encodeSharedRoutine(selectedRoutine, {
        coachName: coachName || activeProfile.name,
        coachCref,
        studentName: studentNameTarget,
        notes: coachNotes,
      })
    : null;

  const userProfile = getStoredUserProfile();
  const studentReport = buildStudentConsultoriaReport({
    studentName: activeProfile.name,
    studentLevel: userProfile?.level,
    history,
    personalRecords,
    periodDays: reportPeriodDays,
    coachName: coachNameForReport,
    studentNotes: studentNotesForCoach,
  });

  const refreshRegistry = () => setRegistry(getProfilesRegistry());

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    soundManager.triggerHaptic([25]);
    const res = await createLocalProfile({
      name: newName,
      role: newRole,
      avatarEmoji: newEmoji,
      pin: newPin,
      switchToNew: true,
    });
    if (!res.success) {
      setFeedback({ type: 'error', text: res.error || 'Não foi possível criar o perfil.' });
      return;
    }
    soundManager.playSuccessChime();
    setNewName('');
    setNewPin('');
    setShowCreateForm(false);
    refreshRegistry();
    onProfileSwitched();
    setFeedback({ type: 'success', text: `Perfil "${res.profile?.name}" criado e ativado neste aparelho.` });
  };

  const handleSwitchProfile = async (target: LocalProfileMeta, pinAttempt?: string) => {
    soundManager.triggerHaptic([20]);
    const res = await switchActiveProfile(target.id, pinAttempt);
    if (!res.success) {
      if (res.requiresPin) {
        setPinPrompt({
          action: 'switch',
          profile: target,
          inputPin: '',
          error: pinAttempt ? res.error : undefined,
        });
      } else {
        setFeedback({ type: 'error', text: res.error || 'Erro ao trocar de perfil.' });
      }
      return;
    }
    soundManager.playSuccessChime();
    setPinPrompt(null);
    refreshRegistry();
    onProfileSwitched();
    setFeedback({ type: 'success', text: `Perfil alterado para "${target.name}".` });
  };

  const handleDeleteProfileClick = (target: LocalProfileMeta) => {
    if (registry.profiles.length <= 1) {
      setFeedback({ type: 'error', text: 'Mantenha pelo menos 1 perfil ativo no aparelho.' });
      return;
    }
    const ok = window.confirm(
      `Excluir o perfil "${target.name}"? Todo o histórico, rotinas e recordes exclusivos desse perfil serão apagados deste aparelho.`
    );
    if (!ok) return;

    if (target.pinHash) {
      setPinPrompt({ action: 'delete', profile: target, inputPin: '' });
      return;
    }
    void executeDeleteProfile(target);
  };

  const executeDeleteProfile = async (target: LocalProfileMeta, pinAttempt?: string) => {
    const res = await deleteLocalProfile(target.id, pinAttempt);
    if (!res.success) {
      if (pinPrompt) {
        setPinPrompt({ ...pinPrompt, error: res.error });
      } else {
        setFeedback({ type: 'error', text: res.error || 'Falha ao excluir perfil.' });
      }
      return;
    }
    soundManager.triggerHaptic([30]);
    setPinPrompt(null);
    refreshRegistry();
    onProfileSwitched();
    setFeedback({ type: 'success', text: `Perfil "${target.name}" removido.` });
  };

  const handleSaveRename = (profileId: string) => {
    const res = updateProfileMeta(profileId, { name: editingName });
    if (!res.success) {
      setFeedback({ type: 'error', text: res.error || 'Nome inválido.' });
      return;
    }
    setEditingProfileId(null);
    refreshRegistry();
    onProfileSwitched();
    setFeedback({ type: 'success', text: 'Nome do perfil atualizado.' });
  };

  const handleSavePinConfig = async (removePin: boolean) => {
    if (!pinEditProfile) return;
    if (!removePin && !validatePinFormat(nextPinInput)) {
      setFeedback({ type: 'error', text: 'Informe um novo PIN numérico com 4 a 6 dígitos.' });
      return;
    }
    const res = await setOrRemoveProfilePin(pinEditProfile.id, {
      currentPin: currentPinInput,
      newPin: removePin ? null : nextPinInput,
    });
    if (!res.success) {
      setFeedback({ type: 'error', text: res.error || 'Não foi possível atualizar o PIN.' });
      return;
    }
    soundManager.playSuccessChime();
    setPinEditProfile(null);
    setCurrentPinInput('');
    setNextPinInput('');
    refreshRegistry();
    setFeedback({
      type: 'success',
      text: removePin ? 'PIN removido do perfil.' : 'PIN simples ativado com sucesso.',
    });
  };

  const handleCopyConsultoriaLink = async () => {
    if (!encodedConsultoria) return;
    soundManager.triggerHaptic([20]);
    try {
      await navigator.clipboard.writeText(encodedConsultoria.url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setFeedback({ type: 'error', text: 'Copie o link manualmente pela caixa abaixo.' });
    }
  };

  const handleNativeShareConsultoria = async () => {
    if (!encodedConsultoria || !selectedRoutine) return;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `Ficha CalisteFlow: ${selectedRoutine.title}`,
          text: `Ficha de treino${studentNameTarget ? ` para ${studentNameTarget}` : ''} via CalisteFlow (100% offline):`,
          url: encodedConsultoria.url,
        });
        return;
      } catch {
        // Fallback para copiar link
      }
    }
    await handleCopyConsultoriaLink();
  };

  const handlePreviewImportedText = (raw: string) => {
    setImportInput(raw);
    if (!raw.trim()) {
      setImportPreview(null);
      return;
    }
    const decoded = decodeSharedRoutine(raw);
    setImportPreview(decoded);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const content = String(ev.target?.result || '');
      handlePreviewImportedText(content);
    };
    reader.readAsText(file);
  };

  const handleConfirmImportRoutine = () => {
    if (!importPreview || !importPreview.valid) return;
    soundManager.triggerHaptic([35]);
    const savedList = saveSingleRoutine(importPreview.routine);
    const saved = savedList.find(r => r.id === importPreview.routine.id) || importPreview.routine;
    onRoutineImported(saved);
    soundManager.playSuccessChime();
    setImportPreview(null);
    setImportInput('');
    setFeedback({ type: 'success', text: `Ficha "${saved.title}" importada para o perfil ${activeProfile.name}!` });
  };

  const handleCoachLoadStudentReport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const parsed = parseStudentConsultoriaReport(String(ev.target?.result || ''));
      if (!parsed.valid || !parsed.report) {
        setFeedback({ type: 'error', text: parsed.error || 'Arquivo inválido.' });
        return;
      }
      setLoadedCoachReport(parsed.report);
      setFeedback({ type: 'success', text: `Relatório de ${parsed.report.studentName} carregado localmente.` });
    };
    reader.readAsText(file);
  };

  const handlePrintStudentPdf = () => {
    soundManager.triggerHaptic([25]);
    window.print();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profiles-consultoria-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[min(94dvh,calc(100dvh-1rem))] sm:max-h-[90dvh] glass-panel border border-white/10 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between shrink-0 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="profiles-consultoria-title" className="text-base sm:text-lg font-black text-slate-100 truncate">
                Perfis Locais & Consultoria
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                Ativo: {activeProfile.avatarEmoji} {activeProfile.name} ({ROLE_LABELS[activeProfile.role]})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar perfis e consultoria"
            className="min-h-[48px] min-w-[48px] rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-300 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 pt-3 pb-2 border-b border-white/10 flex items-center gap-1.5 shrink-0 no-print">
          {[
            { id: 'perfis' as const, label: `Perfis (${registry.profiles.length})` },
            { id: 'consultoria_coach' as const, label: 'Profissional' },
            { id: 'consultoria_aluno' as const, label: 'Aluno & Relatório' },
          ].map(item => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                soundManager.triggerHaptic([15]);
                setTab(item.id);
              }}
              className={`flex-1 min-h-[48px] px-2.5 rounded-2xl text-xs font-bold transition ${
                tab === item.id
                  ? 'bg-emerald-500 text-slate-950 font-black shadow-md'
                  : 'bg-white/[0.03] text-slate-300 hover:text-white border border-white/10'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {feedback && (
            <div
              className={`p-3 rounded-2xl border text-xs flex items-center justify-between gap-2 no-print ${
                feedback.type === 'success'
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
              }`}
            >
              <span>{feedback.text}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="Fechar aviso"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-white/10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* MODAL INLINE DE PIN (Troca ou Exclusão) */}
          {pinPrompt && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/35 space-y-3 no-print">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
                <Lock className="w-4 h-4 text-amber-400" />
                <span>
                  {pinPrompt.action === 'delete'
                    ? `Digite o PIN de "${pinPrompt.profile.name}" para confirmar a exclusão`
                    : `Digite o PIN para acessar "${pinPrompt.profile.name}"`}
                </span>
              </div>
              {pinPrompt.error && <p className="text-xs text-rose-300 font-bold">{pinPrompt.error}</p>}
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinPrompt.inputPin}
                  onChange={e =>
                    setPinPrompt({ ...pinPrompt, inputPin: e.target.value.replace(/\D/g, '') })
                  }
                  placeholder="PIN (4-6 dígitos)"
                  className="flex-1 min-h-[48px] px-3 rounded-xl bg-slate-900 border border-white/15 text-slate-100 text-sm font-mono tracking-widest outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (pinPrompt.action === 'delete') {
                      void executeDeleteProfile(pinPrompt.profile, pinPrompt.inputPin);
                    } else {
                      void handleSwitchProfile(pinPrompt.profile, pinPrompt.inputPin);
                    }
                  }}
                  className="min-h-[48px] px-4 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setPinPrompt(null)}
                  className="min-h-[48px] px-3 rounded-xl bg-white/5 text-slate-300 text-xs font-bold"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {/* TAB 1: PERFIS LOCAIS */}
          {tab === 'perfis' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-300 leading-relaxed">
                  Cada perfil guarda histórico, rotinas, recordes e preferências separados neste celular, 100% offline.
                </p>
                <button
                  type="button"
                  onClick={() => setShowCreateForm(prev => !prev)}
                  className="min-h-[48px] px-3.5 rounded-2xl bg-emerald-500 text-slate-950 font-black text-xs flex items-center gap-1.5 shrink-0"
                >
                  <Plus className="w-4 h-4 stroke-[3]" />
                  <span>Novo Perfil</span>
                </button>
              </div>

              {showCreateForm && (
                <form
                  onSubmit={handleCreateProfile}
                  className="p-4 rounded-2xl glass-card border border-emerald-500/30 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-300 block mb-1">
                        Nome do Perfil
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={40}
                        value={newName}
                        onChange={e => setNewName(e.target.value)}
                        placeholder="Ex.: Aluno João, Treino Casa..."
                        className="w-full min-h-[48px] px-3 rounded-xl bg-slate-900 border border-white/15 text-slate-100 text-xs outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-300 block mb-1">
                        Tipo de Perfil
                      </label>
                      <select
                        value={newRole}
                        onChange={e => setNewRole(e.target.value as LocalProfileRole)}
                        className="w-full min-h-[48px] px-3 rounded-xl bg-slate-900 border border-white/15 text-slate-100 text-xs outline-none focus:border-emerald-500"
                      >
                        <option value="pessoal">Uso Pessoal</option>
                        <option value="aluno">Aluno (Consultoria)</option>
                        <option value="personal">Profissional / CREF</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                    <div>
                      <span className="text-[11px] font-bold text-slate-300 block mb-1">Ícone</span>
                      <div className="flex gap-1.5">
                        {EMOJI_OPTIONS.map(em => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => setNewEmoji(em)}
                            className={`min-h-[48px] min-w-[48px] rounded-xl text-lg flex items-center justify-center border transition ${
                              newEmoji === em
                                ? 'border-emerald-400 bg-emerald-500/20'
                                : 'border-white/10 bg-white/[0.03]'
                            }`}
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-300 block mb-1">
                        PIN Opcional (4-6 dígitos)
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={newPin}
                        onChange={e => setNewPin(e.target.value.replace(/\D/g, ''))}
                        placeholder="Deixe vazio para sem PIN"
                        className="w-full min-h-[48px] px-3 rounded-xl bg-slate-900 border border-white/15 text-slate-100 text-xs font-mono outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCreateForm(false)}
                      className="min-h-[48px] px-4 rounded-xl bg-white/5 text-slate-300 text-xs font-bold"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="min-h-[48px] px-4 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs"
                    >
                      Criar e Ativar
                    </button>
                  </div>
                </form>
              )}

              {/* Lista de perfis */}
              <div className="space-y-2.5">
                {registry.profiles.map(p => {
                  const isActive = p.id === registry.activeProfileId;
                  const isEditingThis = editingProfileId === p.id;
                  return (
                    <div
                      key={p.id}
                      className={`p-3.5 rounded-2xl border space-y-2.5 ${
                        isActive
                          ? 'bg-emerald-500/10 border-emerald-500/40'
                          : 'glass-card border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-11 h-11 rounded-2xl bg-slate-900 border border-white/10 flex items-center justify-center text-xl shrink-0">
                            {p.avatarEmoji}
                          </span>
                          <div className="min-w-0">
                            {isEditingThis ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={editingName}
                                  onChange={e => setEditingName(e.target.value)}
                                  className="min-h-[40px] px-2.5 rounded-lg bg-slate-950 border border-emerald-500/50 text-xs text-slate-100"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveRename(p.id)}
                                  className="min-h-[40px] px-2.5 rounded-lg bg-emerald-500 text-slate-950 font-black text-xs"
                                >
                                  Salvar
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-sm font-black text-slate-100 truncate">{p.name}</span>
                                {isActive && (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-black">
                                    Ativo
                                  </span>
                                )}
                                {p.pinHash && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-300 font-bold">
                                    <Lock className="w-3 h-3" /> PIN
                                  </span>
                                )}
                              </div>
                            )}
                            <span className="text-[11px] text-slate-300 block">
                              {ROLE_LABELS[p.role]}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {!isActive && (
                            <button
                              type="button"
                              onClick={() => void handleSwitchProfile(p)}
                              className="min-h-[48px] px-3.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 font-black text-xs"
                            >
                              Trocar
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProfileId(isEditingThis ? null : p.id);
                              setEditingName(p.name);
                            }}
                            aria-label={`Renomear perfil ${p.name}`}
                            className="min-h-[48px] min-w-[48px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPinEditProfile(pinEditProfile?.id === p.id ? null : p);
                              setCurrentPinInput('');
                              setNextPinInput('');
                            }}
                            aria-label={`Configurar PIN de ${p.name}`}
                            className="min-h-[48px] min-w-[48px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center"
                          >
                            {p.pinHash ? <Lock className="w-4 h-4 text-amber-400" /> : <Unlock className="w-4 h-4" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProfileClick(p)}
                            disabled={registry.profiles.length <= 1}
                            aria-label={`Excluir perfil ${p.name}`}
                            className="min-h-[48px] min-w-[48px] rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 flex items-center justify-center disabled:opacity-35"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {pinEditProfile?.id === p.id && (
                        <div className="p-3 rounded-xl bg-slate-950/70 border border-white/10 space-y-2.5">
                          <span className="text-xs font-bold text-slate-200 block">
                            PIN de Proteção Local ({p.name})
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {p.pinHash && (
                              <input
                                type="password"
                                inputMode="numeric"
                                maxLength={6}
                                value={currentPinInput}
                                onChange={e => setCurrentPinInput(e.target.value.replace(/\D/g, ''))}
                                placeholder="PIN atual"
                                className="min-h-[48px] px-3 rounded-xl bg-slate-900 border border-white/15 text-xs text-slate-100 font-mono"
                              />
                            )}
                            <input
                              type="password"
                              inputMode="numeric"
                              maxLength={6}
                              value={nextPinInput}
                              onChange={e => setNextPinInput(e.target.value.replace(/\D/g, ''))}
                              placeholder="Novo PIN (4-6 dígitos)"
                              className="flex-1 min-h-[48px] px-3 rounded-xl bg-slate-900 border border-white/15 text-xs text-slate-100 font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSavePinConfig(false)}
                              className="min-h-[48px] px-3.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs"
                            >
                              Salvar PIN
                            </button>
                            {p.pinHash && (
                              <button
                                type="button"
                                onClick={() => void handleSavePinConfig(true)}
                                className="min-h-[48px] px-3.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 font-bold text-xs"
                              >
                                Remover PIN
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: MODO CONSULTORIA — PROFISSIONAL */}
          {tab === 'consultoria_coach' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-xs text-cyan-100 leading-relaxed">
                <strong>Modo Consultoria (100% sem servidor):</strong> monte uma ficha e envie para o aluno por{' '}
                <strong>Link, QR Code escaneável offline ou arquivo .json</strong>.
              </div>

              {selectedRoutine ? (
                <div className="p-4 rounded-2xl glass-card border border-white/10 space-y-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-300 block mb-1">
                      Ficha para Enviar ao Aluno
                    </label>
                    <select
                      value={selectedRoutine.id}
                      onChange={e => setSelectedRoutineId(e.target.value)}
                      className="w-full min-h-[48px] px-3 rounded-xl bg-slate-900 border border-white/15 text-slate-100 text-xs font-bold"
                    >
                      {routines.map(r => (
                        <option key={r.id} value={r.id}>
                          {r.title} ({r.exercises.length} ex. • {r.difficulty})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={coachName}
                      onChange={e => setCoachName(e.target.value)}
                      placeholder="Seu nome (Profissional)"
                      className="min-h-[48px] px-3 rounded-xl bg-slate-900 border border-white/15 text-xs text-slate-100"
                    />
                    <input
                      type="text"
                      value={coachCref}
                      onChange={e => setCoachCref(e.target.value)}
                      placeholder="CREF (opcional)"
                      className="min-h-[48px] px-3 rounded-xl bg-slate-900 border border-white/15 text-xs text-slate-100"
                    />
                    <input
                      type="text"
                      value={studentNameTarget}
                      onChange={e => setStudentNameTarget(e.target.value)}
                      placeholder="Nome do aluno (opcional)"
                      className="min-h-[48px] px-3 rounded-xl bg-slate-900 border border-white/15 text-xs text-slate-100"
                    />
                  </div>

                  <input
                    type="text"
                    value={coachNotes}
                    onChange={e => setCoachNotes(e.target.value)}
                    placeholder="Orientações (ex.: foco em escápula, RIR 2, pare se sentir dor aguda)"
                    className="w-full min-h-[48px] px-3 rounded-xl bg-slate-900 border border-white/15 text-xs text-slate-100"
                  />

                  {encodedConsultoria && (
                    <div className="pt-2 space-y-3">
                      <div className="flex flex-col items-center justify-center p-4 rounded-2xl bg-slate-950/60 border border-white/10">
                        <QrCodeSvg
                          value={encodedConsultoria.url}
                          sizePx={184}
                          label={`QR Code da ficha ${selectedRoutine.title}`}
                        />
                        {!encodedConsultoria.qrSuitable && (
                          <p className="text-[11px] text-amber-300 mt-2 text-center">
                            Link muito longo ({encodedConsultoria.length} caracteres). Use Copiar Link ou Baixar Ficha (.json).
                          </p>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={handleCopyConsultoriaLink}
                          className="min-h-[48px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-slate-100 flex items-center justify-center gap-1.5"
                        >
                          {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-cyan-400" />}
                          <span>{copiedLink ? 'Link Copiado!' : 'Copiar Link'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleNativeShareConsultoria}
                          className="min-h-[48px] px-3 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5"
                        >
                          <Share2 className="w-4 h-4" />
                          <span>Compartilhar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            exportSharedRoutineJSON(selectedRoutine, {
                              coachName: coachName || activeProfile.name,
                              coachCref,
                              studentName: studentNameTarget,
                              notes: coachNotes,
                            })
                          }
                          className="min-h-[48px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-slate-100 flex items-center justify-center gap-1.5"
                        >
                          <Download className="w-4 h-4 text-emerald-400" />
                          <span>Ficha .json</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : null}

              {/* Profissional abre relatório devolvido pelo aluno */}
              <div className="p-4 rounded-2xl glass-card border border-white/10 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-slate-100 flex items-center gap-2">
                      <ClipboardCheck className="w-4 h-4 text-emerald-400" />
                      <span>Ler Relatório do Aluno (.json)</span>
                    </h3>
                    <p className="text-[11px] text-slate-300">
                      Abra o relatório em JSON enviado pelo aluno para acompanhar adesão e RPE localmente.
                    </p>
                  </div>
                  <label className="min-h-[48px] px-3.5 rounded-xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
                    <Upload className="w-4 h-4" />
                    <span>Abrir JSON do Aluno</span>
                    <input type="file" accept=".json,application/json" onChange={handleCoachLoadStudentReport} className="hidden" />
                  </label>
                </div>

                {loadedCoachReport && (
                  <div className="p-3.5 rounded-2xl bg-slate-950/75 border border-emerald-500/30 space-y-2 text-xs">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <strong className="text-emerald-300 text-sm">
                        Aluno: {loadedCoachReport.studentName}
                      </strong>
                      <span className="text-[11px] text-slate-300">{loadedCoachReport.periodLabel}</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                      <div className="p-2 rounded-xl bg-white/5">
                        <div className="font-mono font-black text-base text-slate-100">{loadedCoachReport.summary.workoutsCount}</div>
                        <div className="text-[10px] text-slate-300">Treinos</div>
                      </div>
                      <div className="p-2 rounded-xl bg-white/5">
                        <div className="font-mono font-black text-base text-slate-100">{loadedCoachReport.summary.totalMinutes}m</div>
                        <div className="text-[10px] text-slate-300">Duração est.</div>
                      </div>
                      <div className="p-2 rounded-xl bg-white/5">
                        <div className="font-mono font-black text-base text-slate-100">{loadedCoachReport.summary.totalSets}</div>
                        <div className="text-[10px] text-slate-300">Séries</div>
                      </div>
                      <div className="p-2 rounded-xl bg-white/5">
                        <div className="font-mono font-black text-base text-amber-300">
                          {loadedCoachReport.summary.avgRpe ?? '-'}
                        </div>
                        <div className="text-[10px] text-slate-300">RPE Médio</div>
                      </div>
                    </div>
                    {Object.keys(loadedCoachReport.summary.painJointCounts).length > 0 && (
                      <p className="text-[11px] text-amber-200">
                        Desconfortos informados pelo aluno:{' '}
                        {Object.entries(loadedCoachReport.summary.painJointCounts)
                          .map(([j, c]) => `${j} (${c}x)`)
                          .join(', ')}
                      </p>
                    )}
                    {loadedCoachReport.studentNotes && (
                      <p className="text-[11px] text-slate-200 italic">Nota do aluno: "{loadedCoachReport.studentNotes}"</p>
                    )}
                    <p className="text-[10px] text-slate-400">{loadedCoachReport.disclaimer}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: MODO CONSULTORIA — ALUNO (IMPORTAR FICHA + RELATÓRIO JSON/PDF) */}
          {tab === 'consultoria_aluno' && (
            <div className="space-y-4">
              {/* Importar ficha */}
              <div className="p-4 rounded-2xl glass-card border border-white/10 space-y-3 no-print">
                <h3 className="text-xs sm:text-sm font-black text-slate-100 flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-cyan-400" />
                  <span>Importar Ficha de Consultoria / Link / .json</span>
                </h3>
                <textarea
                  rows={2}
                  value={importInput}
                  onChange={e => handlePreviewImportedText(e.target.value)}
                  placeholder="Cole aqui o link (?consultoria=...) ou código recebido..."
                  className="w-full p-3 rounded-xl bg-slate-900 border border-white/15 text-xs text-slate-100 outline-none focus:border-emerald-500"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <label className="min-h-[48px] px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-4 h-4 text-cyan-400" />
                    <span>Selecionar Arquivo .json</span>
                    <input type="file" accept=".json,application/json" onChange={handleImportFile} className="hidden" />
                  </label>
                </div>

                {importPreview && (
                  <div className="p-3.5 rounded-2xl bg-slate-950/75 border border-white/15 space-y-2.5 text-xs">
                    {!importPreview.valid ? (
                      <div className="flex items-center gap-2 text-rose-300">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>{importPreview.error}</span>
                      </div>
                    ) : (
                      <>
                        <div>
                          <span className="text-[10px] font-black uppercase text-emerald-400 block">
                            Prévia antes de confirmar
                          </span>
                          <h4 className="text-sm font-black text-slate-100">{importPreview.routine.title}</h4>
                          <p className="text-[11px] text-slate-300">
                            {importPreview.routine.exercises.length} exercícios • ~{importPreview.routine.estimatedMinutes} min •{' '}
                            {importPreview.routine.difficulty}
                          </p>
                          {importPreview.consultoria?.coachName && (
                            <p className="text-[11px] text-cyan-300 mt-1">
                              Profissional: {importPreview.consultoria.coachName}
                              {importPreview.consultoria.coachCref ? ` (${importPreview.consultoria.coachCref})` : ''}
                            </p>
                          )}
                        </div>
                        {importPreview.missingExerciseIds.length > 0 && (
                          <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-200 text-[11px]">
                            Atenção: exercícios não encontrados no catálogo atual: {importPreview.missingExerciseIds.join(', ')}.
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={handleConfirmImportRoutine}
                          className="w-full min-h-[48px] rounded-xl bg-emerald-500 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5"
                        >
                          <Check className="w-4 h-4 stroke-[3]" />
                          <span>Confirmar e Salvar Ficha em Rotinas</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Gerar Relatório do Aluno (JSON / PDF) */}
              <div
                id="consultoria-print-report"
                className="p-4 rounded-2xl glass-card border border-emerald-500/30 space-y-3 print-sheet"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h3 className="text-sm font-black text-slate-100">
                      Relatório do Aluno — {activeProfile.name}
                    </h3>
                    <p className="text-[11px] text-slate-300">
                      Exporte seu progresso em JSON ou PDF A4 para enviar ao seu profissional.
                    </p>
                  </div>
                  <select
                    value={String(reportPeriodDays)}
                    onChange={e => {
                      const val = e.target.value;
                      setReportPeriodDays(val === 'all' ? 'all' : (Number(val) as 7 | 30 | 90));
                    }}
                    aria-label="Período do relatório"
                    className="min-h-[48px] px-3 rounded-xl bg-slate-900 border border-white/15 text-xs text-slate-100 no-print"
                  >
                    <option value="7">Últimos 7 dias</option>
                    <option value="30">Últimos 30 dias</option>
                    <option value="90">Últimos 90 dias</option>
                    <option value="all">Todo o histórico</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 no-print">
                  <input
                    type="text"
                    value={coachNameForReport}
                    onChange={e => setCoachNameForReport(e.target.value)}
                    placeholder="Nome do profissional (opcional)"
                    className="min-h-[48px] px-3 rounded-xl bg-slate-900 border border-white/15 text-xs text-slate-100"
                  />
                  <input
                    type="text"
                    value={studentNotesForCoach}
                    onChange={e => setStudentNotesForCoach(e.target.value)}
                    placeholder="Como se sentiu? (opcional)"
                    className="min-h-[48px] px-3 rounded-xl bg-slate-900 border border-white/15 text-xs text-slate-100"
                  />
                </div>

                {/* Resumo imprimível em PDF & visível na tela */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
                    <div className="font-mono font-black text-lg text-emerald-400">{studentReport.summary.workoutsCount}</div>
                    <div className="text-[10px] text-slate-300">Sessões</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
                    <div className="font-mono font-black text-lg text-slate-100">{studentReport.summary.totalMinutes} min</div>
                    <div className="text-[10px] text-slate-300">Tempo est.</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
                    <div className="font-mono font-black text-lg text-slate-100">{studentReport.summary.totalSets}</div>
                    <div className="text-[10px] text-slate-300">Séries</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
                    <div className="font-mono font-black text-lg text-amber-300">{studentReport.summary.avgRpe ?? '-'}</div>
                    <div className="text-[10px] text-slate-300">RPE Médio</div>
                  </div>
                </div>

                {studentReport.sessions.length > 0 && (
                  <div className="space-y-1.5 text-[11px]">
                    <span className="font-bold text-slate-200 block">Sessões recentes no período:</span>
                    {studentReport.sessions.slice(0, 6).map((s, idx) => (
                      <div
                        key={idx}
                        className="p-2 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between gap-2"
                      >
                        <span className="text-slate-100 font-semibold truncate">
                          {new Date(s.date).toLocaleDateString('pt-BR')} • {s.routineTitle}
                        </span>
                        <span className="font-mono text-emerald-300 shrink-0">
                          {s.setsCompleted}s / {s.durationMinutes}m{s.rpe ? ` • RPE ${s.rpe}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-2 text-[10px] text-amber-200">
                  <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>{studentReport.disclaimer}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 no-print">
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.triggerHaptic([25]);
                      downloadStudentConsultoriaReportJSON(studentReport);
                      setFeedback({ type: 'success', text: 'Relatório do aluno baixado em JSON!' });
                    }}
                    className="min-h-[48px] px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2"
                  >
                    <FileJson className="w-4 h-4" />
                    <span>Baixar Relatório (.json)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePrintStudentPdf}
                    className="min-h-[48px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-100 font-bold text-xs flex items-center justify-center gap-2"
                  >
                    <Printer className="w-4 h-4 text-cyan-400" />
                    <span>Salvar PDF / Imprimir A4</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

