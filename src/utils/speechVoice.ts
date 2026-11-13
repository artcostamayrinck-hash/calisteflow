import { getAppSettings, saveAppSettings } from './appSettings';
import { isFeatureEnabled } from './featureFlags';

/**
 * Utilitário de narração por voz (Audio Coach via Web Speech API) para comandos de treino em português.
 * Permite treinar com o celular afastado ouvindo instruções claras de séries, repetições e descanso.
 */
class SpeechVoiceService {
  private isSupported: boolean;
  private selectedVoice: SpeechSynthesisVoice | null = null;
  private lastSpokenText: string = '';
  private currentRate: number = 1.0;

  constructor() {
    this.isSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
    if (this.isSupported) {
      this.initVoices();
      if (typeof window !== 'undefined' && window.speechSynthesis.onvoiceschanged !== undefined) {
        window.speechSynthesis.onvoiceschanged = () => this.initVoices();
      }
    }
  }

  private initVoices(): void {
    if (!this.isSupported) return;
    try {
      const voices = window.speechSynthesis.getVoices();
      // Priorizar pt-BR nativo
      const ptVoice =
        voices.find(v => v.lang === 'pt-BR' || v.lang === 'pt_BR') ||
        voices.find(v => v.lang.startsWith('pt')) ||
        voices[0] ||
        null;
      this.selectedVoice = ptVoice;
    } catch {
      this.selectedVoice = null;
    }
  }

  public getAvailableVoices(): SpeechSynthesisVoice[] {
    if (!this.isSupported) return [];
    try {
      const voices = window.speechSynthesis.getVoices();
      return [...voices].sort((a, b) => {
        const aPt = a.lang.toLowerCase().startsWith('pt') ? 0 : 1;
        const bPt = b.lang.toLowerCase().startsWith('pt') ? 0 : 1;
        return aPt - bPt || a.name.localeCompare(b.name);
      });
    } catch {
      return [];
    }
  }

  private resolveActiveVoice(): SpeechSynthesisVoice | null {
    if (!this.isSupported) return null;
    try {
      const voices = window.speechSynthesis.getVoices();
      const preferredUri = getAppSettings().ttsVoiceURI;
      if (preferredUri) {
        const chosen = voices.find(v => v.voiceURI === preferredUri || v.name === preferredUri);
        if (chosen) return chosen;
      }
      return (
        voices.find(v => v.lang === 'pt-BR' || v.lang === 'pt_BR') ||
        voices.find(v => v.lang.startsWith('pt')) ||
        this.selectedVoice ||
        voices[0] ||
        null
      );
    } catch {
      return this.selectedVoice;
    }
  }

  public speak(text: string, force = false): void {
    if (!this.isSupported || !text) return;
    if (!isFeatureEnabled('audioCoach') && !force) return;

    const settings = getAppSettings();
    if (!settings.voiceEnabled && !force) return;

    this.lastSpokenText = text;

    try {
      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      const voice = this.resolveActiveVoice();
      utterance.lang = voice?.lang || 'pt-BR';
      utterance.rate = this.currentRate || 1.0;
      utterance.pitch = 1.0;
      utterance.volume = Math.max(0.1, settings.soundVolume ?? 0.8);

      if (voice) {
        utterance.voice = voice;
      }

      window.speechSynthesis.speak(utterance);
    } catch (err) {
      console.warn('[SpeechVoice] Fala não executada:', err);
    }
  }

  /**
   * Repete a última instrução falada imediatamente
   */
  public repeatLastSpeech(): void {
    if (this.lastSpokenText) {
      this.speak(this.lastSpokenText, true);
    }
  }

  /**
   * Anuncia o início de uma nova série e exercício
   */
  public speakExerciseIntro(
    name: string,
    isIsometric: boolean,
    target: number,
    setNum: number,
    totalSets: number
  ): void {
    const targetPhrase = isIsometric
      ? `Sustente a isometria por ${target} segundos.`
      : `Faça ${target} repetições.`;
    const text = `Série ${setNum} de ${totalSets}. Próximo exercício: ${name}. ${targetPhrase} Inicie agora!`;
    this.speak(text);
  }

  /**
   * Anuncia o início do período de descanso
   */
  public speakRestStart(seconds: number, nextExerciseName?: string): void {
    const nextPhrase = nextExerciseName ? ` Próximo exercício: ${nextExerciseName}.` : '';
    const text = `Série concluída! Descanse por ${seconds} segundos.${nextPhrase}`;
    this.speak(text);
  }

  /**
   * Anuncia contagem regressiva final do descanso
   */
  public speakRestEnding(): void {
    this.speak('Atenção: 3, 2, 1, prepare-se para iniciar a próxima série!');
  }

  /**
   * Anuncia a troca de lado em exercícios unilaterais (ex: perna/braço esquerdo/direito)
   */
  public speakSwitchSide(side?: string): void {
    const text = side
      ? `Atenção: Troque de lado! Agora lado ${side}.`
      : 'Metade da sustentação concluída! Troque de lado agora.';
    this.speak(text);
  }

  public pause(): void {
    if (!this.isSupported) return;
    try {
      window.speechSynthesis.pause();
    } catch {
      // ignore
    }
  }

  public resume(): void {
    if (!this.isSupported) return;
    try {
      window.speechSynthesis.resume();
    } catch {
      // ignore
    }
  }

  public cancel(): void {
    if (!this.isSupported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }

  public setSpeed(rate: number): void {
    this.currentRate = Math.max(0.7, Math.min(1.5, rate));
  }

  public getSpeed(): number {
    return this.currentRate;
  }

  public toggleVoice(): boolean {
    const s = getAppSettings();
    const next = !s.voiceEnabled;
    saveAppSettings({ ...s, voiceEnabled: next });
    if (next) {
      this.speak('Modo guiado por áudio ativado. Instruções habilitadas.', true);
    } else {
      this.cancel();
    }
    return next;
  }
}

export const speechVoice = new SpeechVoiceService();

/**
 * Detecta se o exercício atual requer execução unilateral ou troca de lado
 */
export function isUnilateralExercise(exercise?: { id?: string; name?: string; executionTips?: string[]; targetMetric?: string }): boolean {
  if (!exercise) return false;
  const str = `${exercise.id || ''} ${exercise.name || ''} ${(exercise.executionTips || []).join(' ')} ${exercise.targetMetric || ''}`.toLowerCase();
  return (
    str.includes('unilateral') ||
    str.includes('/lado') ||
    str.includes('cada lado') ||
    str.includes('arqueiro') ||
    str.includes('single leg') ||
    str.includes('one arm')
  );
}
