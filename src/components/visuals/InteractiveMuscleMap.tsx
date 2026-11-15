import React, { useState } from 'react';
import type { MuscleGroup } from '../../types';
import type { AnatomicalMuscle, BodyRegion } from '../../types/biomechanics';
import { ANATOMICAL_MUSCLES } from '../../data/biomechanicsData';
import { soundManager } from '../../utils/audio';
import {
  Sparkles,
  Activity,
  ArrowRight,
  ChevronRight,
  Search,
} from 'lucide-react';

interface InteractiveMuscleMapProps {
  onSelectMuscleGroup?: (muscle: MuscleGroup) => void;
  onNavigateToExercisesWithMuscle?: (muscleGroup: MuscleGroup) => void;
  className?: string;
  defaultSelectedGroup?: MuscleGroup | null;
}

const MUSCLE_SYNERGISTS: Record<MuscleGroup, MuscleGroup[]> = {
  peito: ['triceps', 'ombros'],
  costas: ['biceps', 'antebraco'],
  ombros: ['triceps', 'peito'],
  triceps: ['peito', 'ombros'],
  biceps: ['costas', 'antebraco'],
  quadriceps: ['gluteos', 'panturrilhas'],
  posteriores: ['gluteos', 'lombar'],
  gluteos: ['quadriceps', 'posteriores'],
  abdomen: ['lombar'],
  lombar: ['abdomen', 'gluteos'],
  antebraco: ['biceps'],
  panturrilhas: ['quadriceps'],
};

export const InteractiveMuscleMap: React.FC<InteractiveMuscleMapProps> = ({
  onSelectMuscleGroup,
  onNavigateToExercisesWithMuscle,
  className = '',
  defaultSelectedGroup = null,
}) => {
  const initialId = defaultSelectedGroup
    ? ANATOMICAL_MUSCLES.find(m => m.group === defaultSelectedGroup)?.id || 'peitoral-maior'
    : 'peitoral-maior';
  const [selectedMuscleId, setSelectedMuscleId] = useState<string>(initialId);
  const [viewMode, setViewMode] = useState<'both' | 'frontal' | 'posterior'>('both');
  const [regionFilter, setRegionFilter] = useState<'all' | BodyRegion>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');

  const selectedMuscle: AnatomicalMuscle =
    ANATOMICAL_MUSCLES.find(m => m.id === selectedMuscleId) || ANATOMICAL_MUSCLES[0];

  const handleSelectMuscle = (muscle: AnatomicalMuscle) => {
    soundManager.triggerHaptic([25]);
    setSelectedMuscleId(muscle.id);
    if (onSelectMuscleGroup) {
      onSelectMuscleGroup(muscle.group);
    }
  };

  const filteredMuscles = ANATOMICAL_MUSCLES.filter(m => {
    const matchesRegion = regionFilter === 'all' || m.region === regionFilter;
    const matchesSearch =
      searchTerm === '' ||
      m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.latinName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.primaryAction.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesRegion && matchesSearch;
  });

  const getMuscleHighlightClass = (group: MuscleGroup) => {
    // Agonista primário: Verde Neon (#00FF88)
    if (selectedMuscle.group === group) {
      return 'fill-[#00FF88] stroke-[#80FFAA] stroke-2 filter drop-shadow-[0_0_12px_rgba(0,255,136,0.9)] cursor-pointer';
    }
    // Sinergistas anatômicos: Azul-Ciano (#00E5FF)
    const synergists = MUSCLE_SYNERGISTS[selectedMuscle.group] || [];
    if (synergists.includes(group)) {
      return 'fill-[#00E5FF]/75 stroke-[#80F0FF] stroke-1.5 filter drop-shadow-[0_0_8px_rgba(0,229,255,0.7)] cursor-pointer hover:fill-[#00E5FF]';
    }
    return 'fill-slate-700/80 hover:fill-teal-500/70 cursor-pointer transition-all duration-200 stroke-slate-600/50 stroke-1';
  };

  return (
    <div className={`w-full flex flex-col space-y-5 text-slate-100 ${className}`}>
      {/* ── BARRA DE CONTROLE: VISÃO & FILTROS REGIONAIS ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl glass-card border border-white/10 bg-slate-900/60">
        <div className="flex items-center gap-1.5 bg-black/40 p-1 rounded-xl border border-white/5 text-xs font-bold">
          <button
            type="button"
            onClick={() => setViewMode('both')}
            className={`px-3 py-1.5 rounded-lg transition ${
              viewMode === 'both' ? 'bg-emerald-500 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            Frente & Costas
          </button>
          <button
            type="button"
            onClick={() => setViewMode('frontal')}
            className={`px-3 py-1.5 rounded-lg transition ${
              viewMode === 'frontal' ? 'bg-emerald-500 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            Frontal
          </button>
          <button
            type="button"
            onClick={() => setViewMode('posterior')}
            className={`px-3 py-1.5 rounded-lg transition ${
              viewMode === 'posterior' ? 'bg-emerald-500 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white'
            }`}
          >
            Posterior
          </button>
        </div>

        {/* Filtros Regionais */}
        <div className="flex items-center gap-1.5 text-xs font-semibold overflow-x-auto py-1">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'superior', label: 'Superiores' },
              { id: 'tronco', label: 'Tronco / Core' },
              { id: 'inferior', label: 'Inferiores' },
            ] as const
          ).map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                soundManager.triggerHaptic([15]);
                setRegionFilter(tab.id);
              }}
              className={`px-3 py-1 rounded-lg border transition ${
                regionFilter === tab.id
                  ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-300 font-bold'
                  : 'border-white/5 bg-white/[0.02] text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── ÁREA PRINCIPAL: SILHUETAS ANATÔMICAS + DETALHE LATERAL ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Silhueta Humana Vetorial SVG */}
        <div className={`lg:col-span-6 glass-card p-4 sm:p-5 rounded-3xl border border-white/10 shadow-2xl flex flex-col items-center bg-slate-950/70`}>
          <div className="flex items-center justify-between w-full mb-3 px-2">
            <span className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-emerald-400" />
              Mapa Anatômico Interativo
            </span>
            <span className="text-[11px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded-lg">
              Clique no músculo
            </span>
          </div>

          <div className={`w-full grid ${viewMode === 'both' ? 'grid-cols-2 gap-4' : 'grid-cols-1 max-w-[280px]'} justify-items-center py-2`}>
            {/* Vista Frontal */}
            {(viewMode === 'both' || viewMode === 'frontal') && (
              <div className="flex flex-col items-center w-full">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                  Vista Anterior
                </span>
                <svg
                  viewBox="0 0 100 200"
                  className="w-full max-w-[200px] h-auto drop-shadow-2xl select-none"
                  aria-label="Silhueta Frontal"
                >
                  {/* Cabeça & Pescoço */}
                  <circle cx="50" cy="18" r="9.5" fill="#334155" />
                  <rect x="47.5" y="27" width="5" height="7" rx="1.5" fill="#334155" />

                  {/* Ombros / Deltóide Anterior */}
                  <ellipse
                    cx="28"
                    cy="40"
                    rx="7.5"
                    ry="9"
                    className={getMuscleHighlightClass('ombros')}
                    onClick={() => {
                      const m = ANATOMICAL_MUSCLES.find(x => x.id === 'deltoide-anterior') || ANATOMICAL_MUSCLES[2];
                      handleSelectMuscle(m);
                    }}
                  >
                    <title>Deltóide Anterior (Ombros)</title>
                  </ellipse>
                  <ellipse
                    cx="72"
                    cy="40"
                    rx="7.5"
                    ry="9"
                    className={getMuscleHighlightClass('ombros')}
                    onClick={() => {
                      const m = ANATOMICAL_MUSCLES.find(x => x.id === 'deltoide-anterior') || ANATOMICAL_MUSCLES[2];
                      handleSelectMuscle(m);
                    }}
                  >
                    <title>Deltóide Anterior (Ombros)</title>
                  </ellipse>

                  {/* Peitoral Maior */}
                  <path
                    d="M36 36 Q50 38 64 36 Q64 54 51 55 Q36 54 36 36 Z"
                    className={getMuscleHighlightClass('peito')}
                    onClick={() => {
                      const m = ANATOMICAL_MUSCLES.find(x => x.id === 'peitoral-maior') || ANATOMICAL_MUSCLES[0];
                      handleSelectMuscle(m);
                    }}
                  >
                    <title>Peitoral Maior</title>
                  </path>
                  <line x1="50" y1="37" x2="50" y2="54" stroke="#090d16" strokeWidth="1.2" />

                  {/* Bíceps Braquial */}
                  <ellipse
                    cx="24"
                    cy="55"
                    rx="5"
                    ry="8"
                    className={getMuscleHighlightClass('biceps')}
                    onClick={() => {
                      const m = ANATOMICAL_MUSCLES.find(x => x.id === 'biceps-braquial') || ANATOMICAL_MUSCLES[7];
                      handleSelectMuscle(m);
                    }}
                  >
                    <title>Bíceps Braquial</title>
                  </ellipse>
                  <ellipse
                    cx="76"
                    cy="55"
                    rx="5"
                    ry="8"
                    className={getMuscleHighlightClass('biceps')}
                    onClick={() => {
                      const m = ANATOMICAL_MUSCLES.find(x => x.id === 'biceps-braquial') || ANATOMICAL_MUSCLES[7];
                      handleSelectMuscle(m);
                    }}
                  >
                    <title>Bíceps Braquial</title>
                  </ellipse>

                  {/* Antebraços */}
                  <ellipse
                    cx="20"
                    cy="74"
                    rx="4.5"
                    ry="10"
                    className={getMuscleHighlightClass('antebraco')}
                    onClick={() => {
                      const m = ANATOMICAL_MUSCLES.find(x => x.id === 'antebraço-flexores-extensores') || ANATOMICAL_MUSCLES[9];
                      handleSelectMuscle(m);
                    }}
                  >
                    <title>Flexores do Antebraço & Punhos</title>
                  </ellipse>
                  <ellipse
                    cx="80"
                    cy="74"
                    rx="4.5"
                    ry="10"
                    className={getMuscleHighlightClass('antebraco')}
                    onClick={() => {
                      const m = ANATOMICAL_MUSCLES.find(x => x.id === 'antebraço-flexores-extensores') || ANATOMICAL_MUSCLES[9];
                      handleSelectMuscle(m);
                    }}
                  >
                    <title>Flexores do Antebraço & Punhos</title>
                  </ellipse>

                  {/* Abdômen & Core */}
                  <g
                    className={getMuscleHighlightClass('abdomen')}
                    onClick={() => {
                      const m = ANATOMICAL_MUSCLES.find(x => x.id === 'reto-abdominal') || ANATOMICAL_MUSCLES[10];
                      handleSelectMuscle(m);
                    }}
                  >
                    <rect x="42" y="58" width="16" height="25" rx="3" />
                    <line x1="50" y1="58" x2="50" y2="83" stroke="#090d16" strokeWidth="1" />
                    <line x1="42" y1="66" x2="58" y2="66" stroke="#090d16" strokeWidth="0.8" />
                    <line x1="42" y1="74" x2="58" y2="74" stroke="#090d16" strokeWidth="0.8" />
                    <title>Reto Abdominal & Core</title>
                  </g>

                  {/* Pelve */}
                  <path d="M40 84 H60 L56 94 H44 Z" fill="#1e293b" />

                  {/* Quadríceps */}
                  <g
                    className={getMuscleHighlightClass('quadriceps')}
                    onClick={() => {
                      const m = ANATOMICAL_MUSCLES.find(x => x.id === 'quadriceps-femoral') || ANATOMICAL_MUSCLES[14];
                      handleSelectMuscle(m);
                    }}
                  >
                    <path d="M38 95 C38 95 34 116 37 132 C39 135 44 135 46 132 C47 116 48 95 48 95 Z" />
                    <path d="M52 95 C52 95 53 116 54 132 C56 135 61 135 63 132 C66 116 62 95 62 95 Z" />
                    <title>Quadríceps Femoral</title>
                  </g>

                  {/* Joelhos */}
                  <circle cx="41" cy="136" r="3.2" fill="#334155" />
                  <circle cx="59" cy="136" r="3.2" fill="#334155" />

                  {/* Panturrilhas Frontal (Tibial & Tríceps Sural) */}
                  <g
                    className={getMuscleHighlightClass('panturrilhas')}
                    onClick={() => {
                      const m = ANATOMICAL_MUSCLES.find(x => x.id === 'triceps-sural-panturrilha') || ANATOMICAL_MUSCLES[16];
                      handleSelectMuscle(m);
                    }}
                  >
                    <path d="M38 140 Q35 155 39 174 Q43 174 44 155 Q43 140 38 140 Z" />
                    <path d="M62 140 Q65 155 61 174 Q57 174 56 155 Q57 140 62 140 Z" />
                    <title>Tibial Anterior & Panturrilhas</title>
                  </g>

                  {/* Pés */}
                  <ellipse cx="37" cy="180" rx="4" ry="3.5" fill="#1e293b" />
                  <ellipse cx="63" cy="180" rx="4" ry="3.5" fill="#1e293b" />
                </svg>
              </div>
            )}

            {/* Vista Posterior */}
            {(viewMode === 'both' || viewMode === 'posterior') && (
              <div className="flex flex-col items-center w-full">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                  Vista Posterior
                </span>
                <svg
                  viewBox="0 0 100 200"
                  className="w-full max-w-[200px] h-auto drop-shadow-2xl select-none"
                  aria-label="Silhueta Posterior"
                >
                  <circle cx="50" cy="18" r="9.5" fill="#334155" />
                  <rect x="47.5" y="27" width="5" height="7" rx="1.5" fill="#334155" />

                  {/* Trapézio & Costas Superiores */}
                  <path
                    d="M45 28 L55 28 L64 38 L62 60 L50 66 L38 60 L36 38 Z"
                    className={getMuscleHighlightClass('costas')}
                    onClick={() => {
                      const m = ANATOMICAL_MUSCLES.find(x => x.id === 'latissimo-dorso') || ANATOMICAL_MUSCLES[5];
                      handleSelectMuscle(m);
                    }}
                  >
                    <title>Grande Dorsal & Trapézio</title>
                  </path>

                  {/* Deltóide Posterior */}
                  <ellipse
                    cx="28"
                    cy="40"
                    rx="7.5"
                    ry="8"
                    className={getMuscleHighlightClass('ombros')}
                    onClick={() => {
                      const m = ANATOMICAL_MUSCLES.find(x => x.id === 'deltoide-posterior') || ANATOMICAL_MUSCLES[4];
                      handleSelectMuscle(m);
                    }}
                  >
                    <title>Deltóide Posterior</title>
                  </ellipse>
                  <ellipse
                    cx="72"
                    cy="40"
                    rx="7.5"
                    ry="8"
                    className={getMuscleHighlightClass('ombros')}
                    onClick={() => {
                      const m = ANATOMICAL_MUSCLES.find(x => x.id === 'deltoide-posterior') || ANATOMICAL_MUSCLES[4];
                      handleSelectMuscle(m);
                    }}
                  >
                    <title>Deltóide Posterior</title>
                  </ellipse>

                  {/* Tríceps Braquial */}
                  <ellipse
                    cx="23"
                    cy="55"
                    rx="5"
                    ry="9"
                    className={getMuscleHighlightClass('triceps')}
                    onClick={() => {
                      const m = ANATOMICAL_MUSCLES.find(x => x.id === 'triceps-braquial') || ANATOMICAL_MUSCLES[8];
                      handleSelectMuscle(m);
                    }}
                  >
                    <title>Tríceps Braquial</title>
                  </ellipse>
                  <ellipse
                    cx="77"
                    cy="55"
                    rx="5"
                    ry="9"
                    className={getMuscleHighlightClass('triceps')}
                    onClick={() => {
                      const m = ANATOMICAL_MUSCLES.find(x => x.id === 'triceps-braquial') || ANATOMICAL_MUSCLES[8];
                      handleSelectMuscle(m);
                    }}
                  >
                    <title>Tríceps Braquial</title>
                  </ellipse>

                  {/* Antebraços Posterior */}
                  <ellipse
                    cx="20"
                    cy="74"
                    rx="4.5"
                    ry="10"
                    className={getMuscleHighlightClass('antebraco')}
                    onClick={() => {
                      const m = ANATOMICAL_MUSCLES.find(x => x.id === 'antebraço-flexores-extensores') || ANATOMICAL_MUSCLES[9];
                      handleSelectMuscle(m);
                    }}
                  >
                    <title>Extensores de Punho</title>
                  </ellipse>
                  <ellipse
                    cx="80"
                    cy="74"
                    rx="4.5"
                    ry="10"
                    className={getMuscleHighlightClass('antebraco')}
                    onClick={() => {
                      const m = ANATOMICAL_MUSCLES.find(x => x.id === 'antebraço-flexores-extensores') || ANATOMICAL_MUSCLES[9];
                      handleSelectMuscle(m);
                    }}
                  >
                    <title>Extensores de Punho</title>
                  </ellipse>

                  {/* Lombar / Eretores da Espinha */}
                  <path
                    d="M42 66 L58 66 L56 80 L44 80 Z"
                    className={getMuscleHighlightClass('lombar')}
                    onClick={() => {
                      const m = ANATOMICAL_MUSCLES.find(x => x.id === 'eretoresspinha-lombar') || ANATOMICAL_MUSCLES[12];
                      handleSelectMuscle(m);
                    }}
                  >
                    <title>Eretores da Espinha / Lombar</title>
                  </path>

                  {/* Glúteos */}
                  <g
                    className={getMuscleHighlightClass('gluteos')}
                    onClick={() => {
                      const m = ANATOMICAL_MUSCLES.find(x => x.id === 'gluteo-maximo') || ANATOMICAL_MUSCLES[13];
                      handleSelectMuscle(m);
                    }}
                  >
                    <ellipse cx="44" cy="88" rx="7.5" ry="9" />
                    <ellipse cx="56" cy="88" rx="7.5" ry="9" />
                    <title>Glúteo Máximo</title>
                  </g>

                  {/* Posteriores / Isquiotibiais */}
                  <g
                    className={getMuscleHighlightClass('posteriores')}
                    onClick={() => {
                      const m = ANATOMICAL_MUSCLES.find(x => x.id === 'isquiotibiais-posteriores') || ANATOMICAL_MUSCLES[15];
                      handleSelectMuscle(m);
                    }}
                  >
                    <path d="M37 99 C37 99 34 116 36 130 C38 133 44 133 46 130 C47 116 48 99 48 99 Z" />
                    <path d="M52 99 C52 99 53 116 54 130 C56 133 62 133 64 130 C66 116 63 99 63 99 Z" />
                    <title>Isquiotibiais (Posteriores de Coxa)</title>
                  </g>

                  {/* Panturrilhas / Sóleo & Gastrocnêmio */}
                  <g
                    className={getMuscleHighlightClass('panturrilhas')}
                    onClick={() => {
                      const m = ANATOMICAL_MUSCLES.find(x => x.id === 'triceps-sural-panturrilha') || ANATOMICAL_MUSCLES[16];
                      handleSelectMuscle(m);
                    }}
                  >
                    <ellipse cx="39" cy="154" rx="6" ry="13" />
                    <ellipse cx="61" cy="154" rx="6" ry="13" />
                    <title>Tríceps Sural (Panturrilhas)</title>
                  </g>

                  {/* Calcanhares */}
                  <ellipse cx="39" cy="177" rx="3.5" ry="4" fill="#1e293b" />
                  <ellipse cx="61" cy="177" rx="3.5" ry="4" fill="#1e293b" />
                </svg>
              </div>
            )}
          </div>

          {/* Legenda de Seleção */}
          <div className="w-full flex items-center justify-center gap-3 mt-3 pt-3 border-t border-white/5 text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-amber-400" /> Selecionado
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-slate-700" /> Disponível para Clique
            </span>
          </div>
        </div>

        {/* Ficha Anatômica do Músculo Selecionado */}
        <div className="lg:col-span-6 flex flex-col space-y-4">
          <div className="glass-card p-5 rounded-3xl border border-white/10 bg-slate-900/80 shadow-2xl relative overflow-hidden">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-0.5 rounded-full inline-block mb-1">
                  {selectedMuscle.region === 'superior' ? 'Membros Superiores' : selectedMuscle.region === 'tronco' ? 'Tronco & Core' : 'Membros Inferiores'}
                </span>
                <h3 className="text-xl font-black text-white tracking-tight">
                  {selectedMuscle.name}
                </h3>
                <p className="text-xs italic text-slate-400 font-mono">
                  {selectedMuscle.latinName}
                </p>
              </div>
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
            </div>

            {/* Ação Primária & Movimentos */}
            <div className="mt-4 space-y-3">
              <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Função Mecânica Principal
                </span>
                <p className="text-xs text-slate-200 leading-relaxed font-medium">
                  {selectedMuscle.primaryAction}
                </p>
              </div>

              {selectedMuscle.secondaryAction && (
                <div className="p-3 rounded-2xl bg-white/[0.02] border border-white/5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Ação Secundária & Estabilização
                  </span>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {selectedMuscle.secondaryAction}
                  </p>
                </div>
              )}

              {/* Origem e Inserção */}
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-2.5 rounded-xl bg-black/30 border border-white/5">
                  <span className="text-[9px] uppercase font-bold text-slate-400 block">Origem</span>
                  <span className="text-slate-300 block line-clamp-2">{selectedMuscle.origin}</span>
                </div>
                <div className="p-2.5 rounded-xl bg-black/30 border border-white/5">
                  <span className="text-[9px] uppercase font-bold text-slate-400 block">Inserção</span>
                  <span className="text-slate-300 block line-clamp-2">{selectedMuscle.insertion}</span>
                </div>
              </div>

              {/* Movimentos Articulares */}
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
                  Movimentos Articulares Produzidos
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {selectedMuscle.jointMovements.map(mov => (
                    <span
                      key={mov}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/10 text-emerald-300 border border-emerald-500/20"
                    >
                      {mov}
                    </span>
                  ))}
                </div>
              </div>

              {/* Classificação dos Exercícios de Calistenia */}
              <div className="pt-2 border-t border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 flex items-center gap-1.5 font-bold">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                    Motor Primário (Agonista)
                  </span>
                  <span className="text-emerald-400 font-extrabold">
                    {selectedMuscle.agonistExerciseIds.length} exercícios
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 flex items-center gap-1.5 font-bold">
                    <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
                    Sinergista (Auxiliar)
                  </span>
                  <span className="text-cyan-400 font-extrabold">
                    {selectedMuscle.synergistExerciseIds.length} exercícios
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 flex items-center gap-1.5 font-bold">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                    Estabilizador Isométrico
                  </span>
                  <span className="text-amber-400 font-extrabold">
                    {selectedMuscle.stabilizerExerciseIds.length} exercícios
                  </span>
                </div>
              </div>

              {/* Ação de Exploração no Catálogo */}
              {onNavigateToExercisesWithMuscle && (
                <button
                  type="button"
                  onClick={() => {
                    soundManager.triggerHaptic([35]);
                    onNavigateToExercisesWithMuscle(selectedMuscle.group);
                  }}
                  className="w-full mt-2 py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 hover:brightness-110 active:scale-98 transition"
                >
                  Ver Exercícios de {selectedMuscle.name} na Biblioteca
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Lista Rápida de Músculos Filtrados */}
          <div className="glass-card p-4 rounded-3xl border border-white/10 bg-slate-950/60 max-h-[240px] overflow-y-auto space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                Catálogo de Músculos ({filteredMuscles.length})
              </span>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                placeholder="Buscar músculo por nome ou ação..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-black/40 border border-white/5 text-[11px] text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>
            {filteredMuscles.map(m => (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSelectMuscle(m)}
                className={`w-full p-2.5 rounded-xl text-left flex items-center justify-between transition ${
                  m.id === selectedMuscleId
                    ? 'bg-amber-500/20 text-amber-300 font-bold border border-amber-500/30'
                    : 'text-slate-300 hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                <div>
                  <p className="text-xs font-bold leading-tight">{m.name}</p>
                  <span className="text-[10px] text-slate-400 font-mono">{m.latinName}</span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-500" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
