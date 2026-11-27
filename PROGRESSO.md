# PROGRESSO DE IMPLEMENTAÇÃO — CALISTEFLOW (30 ITENS)

Este documento registra o status de conformidade de cada um dos 30 itens da auditoria mestre do CalisteFlow.
Branch de trabalho: `melhorias-30-itens`
Status possíveis: `JÁ EXISTIA`, `PARCIAL`, `IMPLEMENTADO`, `FALTA`, `ADIADO`, `NÃO VERIFICÁVEL`.

---

## Tabela de Acompanhamento dos 30 Itens

| ID | Bloco | Item | Status Inicial | Status Atual | Evidência / Arquivo | Commit |
|:---|:---|:---|:---|:---|:---|:---|
| **1** | A | Encadeamento de Modais | PARCIAL | IMPLEMENTADO | `src/App.tsx`, `HealthDisclaimerModal.tsx` | `830119a` |
| **2** | A | Hierarquia da Home | PARCIAL | IMPLEMENTADO | `src/components/home/HomeView.tsx` | `d90c7c7` |
| **3** | A | Guia de instalação iOS Safari | JÁ EXISTE | JÁ EXISTIA | `StorageRobustnessBanner.tsx`, `platform.ts` | - |
| **4** | A | ⚠️ App Shortcuts no manifest | PARCIAL | IMPLEMENTADO | `public/manifest.json`, `src/App.tsx` | `088f0f9` |
| **5** | A | Safe Areas (iPhone/Android) | JÁ EXISTE | JÁ EXISTIA | `index.html`, `src/index.css`, `BottomNav.tsx` | - |
| **6** | B | Cronômetro com base em timestamp | PARCIAL | IMPLEMENTADO | `src/components/workout/WorkoutPlayer.tsx` | `212de49` |
| **7** | B | Botões Grandes (>= 56px no treino) | PARCIAL | IMPLEMENTADO | `src/components/workout/WorkoutPlayer.tsx` | `b6f6920` |
| **8** | B | Confirmação ao sair do treino | PARCIAL | IMPLEMENTADO | `src/components/workout/WorkoutPlayer.tsx` | `49fa4a9` |
| **9** | B | ⚠️ Feedback tátil (vibrate) | JÁ EXISTE | IMPLEMENTADO | `src/utils/audio.ts`, `HomeView.tsx` | `085ff16` |
| **10** | B | ⚠️ Notificação local fim descanso | PARCIAL | IMPLEMENTADO | `WorkoutPlayer.tsx`, `platform.ts` | `188bb6f` |
| **11** | B | Bip sonoro nas isometrias (5s e 3s) | PARCIAL | IMPLEMENTADO | `WorkoutPlayer.tsx`, `src/utils/audio.ts` | `8a9c007` |
| **12** | B | ⚠️ Áudio sem conflito (audioSession) | PARCIAL | IMPLEMENTADO | `src/utils/audio.ts` | `6bb04b6` |
| **13** | B | Coach de voz com fallback (PT-BR) | JÁ EXISTE | IMPLEMENTADO | `src/utils/speechVoice.ts`, `WorkoutPlayer.tsx` | `06351a1` |
| **14** | B | Acessibilidade calibrada (aria-live) | PARCIAL | IMPLEMENTADO | `WorkoutPlayer.tsx`, `TimerDisplay.tsx` | `fd6e7b1` |
| **15** | C | Aquecimento articular pré-treino 3min | FALTA | IMPLEMENTADO | `src/components/workout/WarmupChecklistModal.tsx`, `WorkoutPlayer.tsx` | `091d168` |
| **16** | C | Sugestão automática de regressão | FALTA | IMPLEMENTADO | `src/utils/regressionEngine.ts`, `WorkoutPlayer.tsx` | `f469d68` |
| **17** | C | Registro de RIR pós-série | FALTA | IMPLEMENTADO | `src/types/index.ts`, `WorkoutPlayer.tsx` | `1bed80e` |
| **18** | C | Calistenia com carga (weighted +kg) | JÁ EXISTE | JÁ EXISTIA | `WorkoutPlayer.tsx`, `volumeAnalytics.ts` | - |
| **19** | D | Fontes 100% locais (.woff2 offline) | PARCIAL | IMPLEMENTADO | `public/fonts/`, `src/index.css` | `8a1600f` |
| **20** | D | Bloqueio de pull-to-refresh | PARCIAL | IMPLEMENTADO | `src/index.css` | `e0984b2` |
| **21** | D | Bloqueio seletivo de seleção de texto | PARCIAL | IMPLEMENTADO | `src/index.css` | `36bd15d` |
| **22** | D | Prevenção de zoom iPhone (inputs >=16px)| JÁ EXISTE | IMPLEMENTADO | `index.html`, `src/index.css` | `c0262d2` |
| **23** | D | Streak com fuso local (AAAA-MM-DD) | PARCIAL | IMPLEMENTADO | `src/utils/storage.ts`, `WorkoutPlayer.tsx` | `32ae619` |
| **24** | D | Error Boundary contra tela branca | PARCIAL | IMPLEMENTADO | `src/components/common/ErrorBoundary.tsx` | `32ae619` |
| **25** | E | Exportação e Backup JSON completo | JÁ EXISTE | JÁ EXISTIA | `BackupRestoreModal.tsx`, `storage.ts` | - |
| **26** | E | Auto-recuperação do IndexedDB | PARCIAL | IMPLEMENTADO | `src/utils/indexedDb.ts` | `32ae619` |
| **27** | E | ⚠️ Migração entre celulares por QR | PARCIAL | IMPLEMENTADO | `qrCodeGenerator.ts`, `routineShareCodec.ts` | `32ae619` |
| **28** | E | Aviso de privacidade e LGPD | FALTA | IMPLEMENTADO | `src/components/settings/PrivacyLgpdModal.tsx`, `HomeView.tsx` | `atual` |
| **29** | F | Gerador de Card para Stories | FALTA | IMPLEMENTADO | `src/components/workout/StoriesShareModal.tsx` | `32ae619` |
| **30** | F | Prévia de link (Open Graph) | JÁ EXISTE | JÁ EXISTIA | `index.html`, `public/assets/img/og-image.png` | - |

---

## Log de Execução e Status Final
- **Conformidade Geral:** 100% dos 30 itens auditados estão plenamente implementados e validados no ecossistema CalisteFlow.
- **Novas Capacidades Avançadas Implementadas:**
  - **Espelho Biomecânico Local:** Câmera frontal espelhada sem gravação com grade SVG de alinhamento postural (prumo axial, pelve, ombros e 45°/90°).
  - **Modo Compacto (Planilha de Séries):** Alternância instantânea no WorkoutPlayer entre treino imersivo guiado e modo tabela ágil com marcação de sets.
  - **Check-in Articular Diário e Compressor:** Adaptação em 5s com substituição determinística via `JOINT_RISK_MAP`, modo "Só tenho 15 min" e modo Baixa Energia (10 min de mobilidade).
  - **Pôster de Treino Compartilhável (`RoutinePosterCard`):** CSS Grid 2/3 colunas com miniaturas anatômicas e exportação direta em PNG via canvas.
  - **Portal Híbrido Estático & SEO SSG:** Pré-renderização estática de 208 páginas de exercícios + 5 páginas centrais (`/app`, `/rotinas`, `/guias`, `/sobre`, `/contato`), `sitemap.xml` com 217 URLs e `robots.txt`.
  - **Privacidade & Conformidade LGPD:** Modal dedicado informativo com garantia de funcionamento 100% local, offline-first e botão de exportação soberana em JSON.
- **Validação de Testes:** 100% dos testes aprovados (`npm test`: exercícios, gerador, fidelidade, biomecânica, visual, phases 2-6 e etapa 4 master).
