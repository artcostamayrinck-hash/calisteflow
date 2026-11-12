import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Lock,
  Unlock,
  Trash2,
  Download,
  Columns,
  ShieldCheck,
  AlertTriangle,
  Plus,
} from 'lucide-react';
import {
  PHOTO_ANGLE_LABELS,
  clearPhotoDiaryPin,
  compressPhotoFile,
  deleteAllProfilePhotos,
  deleteProgressPhoto,
  getPhotoDiaryPinConfig,
  listProfilePhotos,
  saveProgressPhoto,
  setPhotoDiaryPin,
  verifyPhotoDiaryPin,
  type PhotoAngle,
  type ProgressPhotoEntry,
} from '../../utils/photoDiaryStorage';
import { soundManager } from '../../utils/audio';

export const PhotoDiaryView = () => {
  const [photos, setPhotos] = useState<ProgressPhotoEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [angleFilter, setAngleFilter] = useState<PhotoAngle | 'todos'>('todos');
  const [uploadAngle, setUploadAngle] = useState<PhotoAngle>('frente');
  const [uploadDate, setUploadDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [uploadNote, setUploadNote] = useState('');
  const [statusMessage, setStatusMessage] = useState<{ type: 'error' | 'info' | 'success'; text: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Comparação lado a lado
  const [showCompare, setShowCompare] = useState(false);
  const [compareLeftId, setCompareLeftId] = useState('');
  const [compareRightId, setCompareRightId] = useState('');

  // Bloqueio por PIN opcional local
  const [pinConfig, setPinConfig] = useState(() => getPhotoDiaryPinConfig());
  const [isUnlocked, setIsUnlocked] = useState(() => !getPhotoDiaryPinConfig().enabled);
  const [pinInput, setPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [showPinSetup, setShowPinSetup] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const refreshPhotos = useCallback(async () => {
    setLoading(true);
    const list = await listProfilePhotos();
    setPhotos(list);
    if (list.length >= 2) {
      setCompareLeftId(prev => prev || list[list.length - 1].id);
      setCompareRightId(prev => prev || list[0].id);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    refreshPhotos();
  }, [refreshPhotos]);

  const filteredPhotos = useMemo(() => {
    if (angleFilter === 'todos') return photos;
    return photos.filter(p => p.angle === angleFilter);
  }, [photos, angleFilter]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsSaving(true);
    setStatusMessage(null);
    try {
      const compressed = await compressPhotoFile(file);
      const res = await saveProgressPhoto({
        date: uploadDate || new Date().toISOString().split('T')[0],
        angle: uploadAngle,
        note: uploadNote.trim() || undefined,
        dataUrl: compressed.dataUrl,
        width: compressed.width,
        height: compressed.height,
        bytes: compressed.bytes,
      });

      if (!res.success) {
        setStatusMessage({
          type: 'error',
          text: res.error || 'Falha ao salvar foto no aparelho.',
        });
      } else {
        soundManager.playSuccessChime();
        setUploadNote('');
        setStatusMessage({
          type: 'success',
          text: `Foto salva localmente (${Math.max(1, Math.round(compressed.bytes / 1024))} KB comprimida).`,
        });
        await refreshPhotos();
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao processar imagem no navegador.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleUnlockPin = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await verifyPhotoDiaryPin(pinInput);
    if (ok) {
      soundManager.triggerHaptic([20]);
      setIsUnlocked(true);
      setPinInput('');
      setStatusMessage(null);
    } else {
      setStatusMessage({ type: 'error', text: 'PIN incorreto.' });
    }
  };

  const handleEnablePin = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = newPinInput.replace(/\D/g, '');
    if (digits.length < 4) {
      setStatusMessage({ type: 'error', text: 'Informe um PIN numérico de pelo menos 4 dígitos.' });
      return;
    }
    await setPhotoDiaryPin(digits);
    setPinConfig(getPhotoDiaryPinConfig());
    setNewPinInput('');
    setShowPinSetup(false);
    setStatusMessage({ type: 'success', text: 'PIN local ativado para proteger seu diário de fotos.' });
  };

  const handleRemovePin = () => {
    clearPhotoDiaryPin();
    setPinConfig({ enabled: false });
    setIsUnlocked(true);
    setStatusMessage({ type: 'info', text: 'Bloqueio por PIN removido.' });
  };

  const handleDownloadPhoto = (entry: ProgressPhotoEntry) => {
    if (!entry.dataUrl) return;
    const a = document.createElement('a');
    a.href = entry.dataUrl;
    a.download = `calisteflow-foto-${entry.date}-${entry.angle}.jpg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleDeleteSingle = async (entry: ProgressPhotoEntry) => {
    if (!window.confirm(`Excluir esta foto de ${entry.date} (${PHOTO_ANGLE_LABELS[entry.angle]})?`)) {
      return;
    }
    await deleteProgressPhoto(entry.id);
    await refreshPhotos();
  };

  const handleDeleteAll = async () => {
    if (!window.confirm('Apagar TODAS as fotos deste perfil do aparelho?')) return;
    if (!window.confirm('Confirmação final: as fotos apagadas não podem ser recuperadas sem backup JSON. Continuar?')) {
      return;
    }
    await deleteAllProfilePhotos();
    await refreshPhotos();
    setStatusMessage({ type: 'info', text: 'Todas as fotos locais deste perfil foram excluídas.' });
  };

  if (pinConfig.enabled && !isUnlocked) {
    return (
      <div className="glass-card rounded-3xl p-6 border border-cyan-500/30 space-y-4 max-w-md mx-auto text-center">
        <div className="w-14 h-14 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <div>
          <h3 className="text-base font-black text-slate-100">Diário Fotográfico Protegido por PIN</h3>
          <p className="text-xs text-slate-300 mt-1">
            Suas imagens permanecem privadas no armazenamento local deste aparelho.
          </p>
        </div>
        {statusMessage?.type === 'error' && (
          <p className="text-xs font-bold text-rose-300">{statusMessage.text}</p>
        )}
        <form onSubmit={handleUnlockPin} className="space-y-3">
          <input
            type="password"
            inputMode="numeric"
            value={pinInput}
            onChange={e => setPinInput(e.target.value)}
            placeholder="Digite seu PIN numérico"
            className="w-full min-h-[48px] px-4 rounded-2xl bg-slate-950 border border-white/15 text-center font-mono text-base text-slate-100 tracking-widest"
          />
          <button
            type="submit"
            className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs"
          >
            Desbloquear Diário
          </button>
        </form>
      </div>
    );
  }

  const leftPhoto = photos.find(p => p.id === compareLeftId);
  const rightPhoto = photos.find(p => p.id === compareRightId);
  const daysBetweenComparison =
    leftPhoto && rightPhoto
      ? Math.abs(
          Math.round(
            (new Date(rightPhoto.date).getTime() - new Date(leftPhoto.date).getTime()) / 86400000
          )
        )
      : null;

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      {/* Aviso de Privacidade Local */}
      <div className="glass-card rounded-3xl p-5 border border-emerald-500/30 bg-emerald-500/5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-100">
                Diário Privado de Evolução Física
              </h3>
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                Fotos comprimidas e salvas apenas no IndexedDB deste aparelho. Nada é enviado para nuvem ou servidores.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {pinConfig.enabled ? (
              <>
                <button
                  type="button"
                  onClick={() => setIsUnlocked(false)}
                  className="min-h-[48px] px-3 rounded-xl bg-white/[0.06] border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1.5"
                >
                  <Lock className="w-3.5 h-3.5 text-cyan-400" /> Bloquear
                </button>
                <button
                  type="button"
                  onClick={handleRemovePin}
                  className="min-h-[48px] px-3 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-bold text-slate-300 flex items-center gap-1.5"
                >
                  <Unlock className="w-3.5 h-3.5 text-amber-400" /> Remover PIN
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setShowPinSetup(prev => !prev)}
                className="min-h-[48px] px-3 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-xs font-bold text-cyan-200 flex items-center gap-1.5"
              >
                <Lock className="w-3.5 h-3.5" /> Proteger com PIN
              </button>
            )}
          </div>
        </div>

        {showPinSetup && !pinConfig.enabled && (
          <form onSubmit={handleEnablePin} className="pt-3 border-t border-white/10 flex flex-col sm:flex-row gap-2">
            <input
              type="password"
              inputMode="numeric"
              value={newPinInput}
              onChange={e => setNewPinInput(e.target.value)}
              placeholder="PIN (4+ dígitos)"
              className="flex-1 min-h-[48px] px-3.5 rounded-xl bg-slate-950 border border-white/15 text-xs text-slate-100 font-mono"
            />
            <button
              type="submit"
              className="min-h-[48px] px-4 rounded-xl bg-cyan-500 text-slate-950 font-black text-xs"
            >
              Ativar PIN
            </button>
          </form>
        )}
      </div>

      {statusMessage && (
        <div
          className={`p-3.5 rounded-2xl border flex items-start gap-2.5 text-xs ${
            statusMessage.type === 'error'
              ? 'bg-rose-500/15 border-rose-500/30 text-rose-200'
              : statusMessage.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
                : 'bg-cyan-500/15 border-cyan-500/30 text-cyan-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Formulário de Nova Foto */}
      <div className="glass-card rounded-3xl p-4 sm:p-5 border border-white/10 space-y-3">
        <span className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-2">
          <Camera className="w-4 h-4 text-emerald-400" /> Adicionar Registro Fotográfico
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Ângulo</label>
            <select
              value={uploadAngle}
              onChange={e => setUploadAngle(e.target.value as PhotoAngle)}
              className="w-full min-h-[48px] px-3 rounded-xl bg-slate-900 border border-white/15 text-xs font-bold text-slate-100"
            >
              <option value="frente">Frente</option>
              <option value="perfil">Perfil</option>
              <option value="costas">Costas</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Data</label>
            <input
              type="date"
              value={uploadDate}
              onChange={e => setUploadDate(e.target.value)}
              className="w-full min-h-[48px] px-3 rounded-xl bg-slate-900 border border-white/15 text-xs font-mono text-slate-100"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Nota (opcional)</label>
            <input
              type="text"
              value={uploadNote}
              onChange={e => setUploadNote(e.target.value)}
              placeholder="Ex: Em jejum, pós-ciclo..."
              className="w-full min-h-[48px] px-3 rounded-xl bg-slate-900 border border-white/15 text-xs text-slate-100"
            />
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />

        <button
          type="button"
          disabled={isSaving}
          onClick={() => fileInputRef.current?.click()}
          className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg hover:brightness-110 active:scale-98 transition"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          {isSaving ? 'Comprimindo e salvando...' : 'Escolher Foto do Aparelho / Câmera'}
        </button>
      </div>

      {/* Filtros + Botões de Comparação & Limpeza */}
      {photos.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['todos', 'frente', 'perfil', 'costas'] as const).map(ang => (
              <button
                key={ang}
                type="button"
                onClick={() => setAngleFilter(ang)}
                className={`min-h-[48px] px-3 rounded-xl text-xs font-bold capitalize transition ${
                  angleFilter === ang
                    ? 'bg-emerald-500 text-slate-950 font-black'
                    : 'glass-card text-slate-300 border border-white/10'
                }`}
              >
                {ang === 'todos' ? `Todas (${photos.length})` : PHOTO_ANGLE_LABELS[ang]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {photos.length >= 2 && (
              <button
                type="button"
                onClick={() => setShowCompare(prev => !prev)}
                className={`min-h-[48px] px-3.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 ${
                  showCompare
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'glass-card border-white/10 text-slate-200'
                }`}
              >
                <Columns className="w-4 h-4" /> Comparar Antes/Depois
              </button>
            )}
            <button
              type="button"
              onClick={handleDeleteAll}
              className="min-h-[48px] px-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-bold flex items-center gap-1.5"
            >
              <Trash2 className="w-4 h-4" /> Apagar Tudo
            </button>
          </div>
        </div>
      )}

      {/* Comparação Lado a Lado */}
      {showCompare && photos.length >= 2 && (
        <div className="glass-card rounded-3xl p-4 sm:p-5 border border-cyan-500/30 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-cyan-300 uppercase tracking-wider">
              Comparação Lado a Lado
            </span>
            {daysBetweenComparison !== null && (
              <span className="text-xs font-mono font-bold text-slate-300">
                {daysBetweenComparison} dias de diferença
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: 'Foto A (Antes)', id: compareLeftId, setId: setCompareLeftId, photo: leftPhoto },
              { label: 'Foto B (Depois)', id: compareRightId, setId: setCompareRightId, photo: rightPhoto },
            ].map((slot, idx) => (
              <div key={idx} className="space-y-2">
                <select
                  aria-label={slot.label}
                  value={slot.id}
                  onChange={e => slot.setId(e.target.value)}
                  className="w-full min-h-[48px] px-2.5 rounded-xl bg-slate-900 border border-white/15 text-[11px] font-bold text-slate-100"
                >
                  {photos.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.date} • {PHOTO_ANGLE_LABELS[p.angle]}
                    </option>
                  ))}
                </select>
                {slot.photo?.dataUrl && (
                  <img
                    src={slot.photo.dataUrl}
                    alt={`${slot.label} em ${slot.photo.date}`}
                    className="w-full aspect-[3/4] object-cover rounded-2xl border border-white/10 bg-slate-950"
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Galeria Local */}
      {loading ? (
        <p className="text-xs text-slate-400 text-center py-6">Carregando fotos armazenadas localmente...</p>
      ) : filteredPhotos.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {filteredPhotos.map(entry => (
            <div
              key={entry.id}
              className="glass-card rounded-3xl border border-white/10 overflow-hidden flex flex-col"
            >
              {entry.dataUrl ? (
                <img
                  src={entry.dataUrl}
                  alt={`Registro ${PHOTO_ANGLE_LABELS[entry.angle]} de ${entry.date}`}
                  className="w-full aspect-[3/4] object-cover bg-slate-950"
                />
              ) : (
                <div className="w-full aspect-[3/4] bg-slate-900 flex items-center justify-center text-xs text-slate-500 p-4 text-center">
                  Imagem apenas em miniatura ou indisponível após restauração parcial.
                </div>
              )}
              <div className="p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-black uppercase">
                    {PHOTO_ANGLE_LABELS[entry.angle]}
                  </span>
                  <span className="text-xs font-mono text-slate-300">{entry.date}</span>
                </div>
                {entry.note && <p className="text-xs text-slate-300">{entry.note}</p>}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleDownloadPhoto(entry)}
                    className="flex-1 min-h-[48px] px-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-bold text-slate-200 flex items-center justify-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" /> Baixar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSingle(entry)}
                    aria-label="Excluir foto"
                    className="min-w-[48px] min-h-[48px] rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-8 text-center glass-card rounded-3xl border border-white/10 space-y-2">
          <Camera className="w-8 h-8 text-slate-500 mx-auto" />
          <p className="text-xs font-bold text-slate-200">Nenhuma foto registrada ainda.</p>
          <p className="text-[11px] text-slate-400">
            Tire fotos opcionais para acompanhar postura, simetria e evolução ao longo dos meses.
          </p>
        </div>
      )}
    </div>
  );
};

