"use client";

/** Gapless PCM16 mono playback with instant stop. */
export class PcmPlayer {
  private ctx: AudioContext;
  private sampleRate = 24000;
  private nextStart = 0;
  private sources = new Set<AudioBufferSourceNode>();
  private analyser: AnalyserNode;
  private gain: GainNode;
  private buf: Uint8Array<ArrayBuffer>;
  private carry: Uint8Array | null = null;
  /** turn whose binary frames we accept; null = drop everything */
  currentTurnId: string | null = null;
  onIdle?: () => void;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.gain = ctx.createGain();
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.buf = new Uint8Array(this.analyser.fftSize);
    this.gain.connect(this.analyser);
    this.analyser.connect(ctx.destination);
  }

  setSampleRate(r: number) { this.sampleRate = r; }

  /** Begin accepting audio for a turn. */
  beginTurn(turnId: string, sampleRate: number) {
    this.stop();
    this.currentTurnId = turnId;
    this.sampleRate = sampleRate;
  }

  /** Cancel a turn: stop output and drop subsequent frames. */
  cancelTurn(turnId?: string) {
    if (turnId && this.currentTurnId && turnId !== this.currentTurnId) return;
    this.currentTurnId = null;
    this.stop();
  }

  push(data: ArrayBuffer) {
    if (!this.currentTurnId) return;
    let bytes = new Uint8Array(data);
    if (this.carry) {
      const m = new Uint8Array(this.carry.length + bytes.length);
      m.set(this.carry); m.set(bytes, this.carry.length);
      bytes = m; this.carry = null;
    }
    if (bytes.length & 1) { this.carry = bytes.slice(bytes.length - 1); bytes = bytes.subarray(0, bytes.length - 1); }
    const n = bytes.length >> 1;
    if (!n) return;
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const ab = this.ctx.createBuffer(1, n, this.sampleRate);
    const ch = ab.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = dv.getInt16(i * 2, true) / 32768;
    const src = this.ctx.createBufferSource();
    src.buffer = ab;
    src.connect(this.gain);
    const t = Math.max(this.ctx.currentTime + 0.02, this.nextStart);
    src.start(t);
    this.nextStart = t + ab.duration;
    this.sources.add(src);
    src.onended = () => {
      this.sources.delete(src);
      if (this.sources.size === 0) this.onIdle?.();
    };
  }

  stop() {
    for (const s of this.sources) {
      s.onended = null;
      try { s.stop(); } catch { /* already stopped */ }
      try { s.disconnect(); } catch { /* ignore */ }
    }
    this.sources.clear();
    this.nextStart = 0;
    this.carry = null;
  }

  isPlaying(): boolean {
    return this.sources.size > 0 && this.nextStart > this.ctx.currentTime;
  }

  /** 0..1 */
  getLevel(): number {
    this.analyser.getByteTimeDomainData(this.buf);
    let sum = 0;
    for (let i = 0; i < this.buf.length; i++) { const v = (this.buf[i] - 128) / 128; sum += v * v; }
    return Math.min(1, Math.sqrt(sum / this.buf.length) * 3);
  }

  close() { this.stop(); this.currentTurnId = null; try { this.gain.disconnect(); this.analyser.disconnect(); } catch { /* ignore */ } }
}
