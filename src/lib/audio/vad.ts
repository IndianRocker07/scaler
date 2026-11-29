import { MODE_CONFIGS, type Mode } from "@shared/rubric";

export interface VadEvents {
  /** user speech sustained >= bargeMs while the player is playing */
  onBargeIn?: () => void;
  onSpeechStart?: () => void;
  /** gap since previous speech end (ms) when speech resumes within the same answer */
  onHesitation?: () => void;
  onTalk?: (ms: number) => void;
}

/** Energy VAD with adaptive noise floor and hangover. Feed one RMS value per ~20 ms. */
export class Vad {
  private floor = 0.005;
  private speaking = false;
  private speechMs = 0;
  private lastSpeechEnd = 0;
  private lastFrameAt = 0;
  private hangMs = 0;
  private bargeFired = false;
  private answerActive = false;
  private hesitationMs: number;
  constructor(mode: Mode, private ev: VadEvents, private isPlaying: () => boolean, private bargeMs = 120) {
    this.hesitationMs = MODE_CONFIGS[mode].hesitationMs;
  }

  /** call when examiner finishes/starts a new question so hesitation tracking restarts */
  resetAnswer() { this.answerActive = false; this.lastSpeechEnd = 0; }

  feed(rms: number, now = performance.now(), frameMs = 20) {
    const dt = this.lastFrameAt ? Math.min(now - this.lastFrameAt, 250) : frameMs;
    this.lastFrameAt = now;
    const playing = this.isPlaying();
    const margin = playing ? 4 : 2.5;
    const thr = Math.max(this.floor * margin, playing ? 0.04 : 0.012);
    const voiced = rms > thr;
    if (voiced) {
      if (!this.speaking) {
        this.speaking = true;
        this.speechMs = 0;
        this.bargeFired = false;
        if (this.answerActive && this.lastSpeechEnd && now - this.lastSpeechEnd > this.hesitationMs) this.ev.onHesitation?.();
        this.ev.onSpeechStart?.();
      }
      this.hangMs = 0;
      this.speechMs += dt;
      this.ev.onTalk?.(dt);
      if (playing && !this.bargeFired && this.speechMs >= this.bargeMs) {
        this.bargeFired = true;
        this.ev.onBargeIn?.();
      }
      this.answerActive = true;
    } else {
      // adapt floor only on non-speech (fast down, slow up)
      this.floor += (rms - this.floor) * (rms < this.floor ? 0.2 : 0.03);
      if (this.speaking) {
        this.hangMs += dt;
        if (this.hangMs >= 250) {
          this.speaking = false;
          this.lastSpeechEnd = now - this.hangMs;
        }
      }
    }
  }
}
