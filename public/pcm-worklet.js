// AudioWorklet: downsample to 16 kHz, Int16 LE, 1600-sample frames + RMS level.
class PcmProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.target = 16000;
    this.ratio = sampleRate / this.target; // input samples per output sample
    this.pos = 0; // fractional read position relative to start of current block (carries across blocks)
    this.prev = 0; // last sample of previous block
    this.frame = new Int16Array(1600);
    this.fi = 0;
    this.sumSq = 0;
    this.cnt = 0;
    this.s2 = 0;
    this.c2 = 0;
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    const n = ch.length;
    if (sampleRate === this.target) {
      for (let i = 0; i < n; i++) this.push(ch[i]);
      return true;
    }
    // Linear interpolation over a box-averaged window (averaging acts as a cheap anti-alias filter).
    // pos indexes into [prev, ch[0..n-1]] where index 0 = prev, index k = ch[k-1].
    const r = this.ratio;
    const at = (k) => (k <= 0 ? this.prev : ch[k - 1]);
    while (this.pos + r <= n) {
      const a = this.pos, b = this.pos + r;
      // average samples in [a,b) with linear-interpolated edges: integrate piecewise-linear signal
      let acc = 0;
      let x = a;
      while (x < b) {
        const k = Math.floor(x);
        const nx = Math.min(k + 1, b);
        const y0 = at(k) + (at(k + 1) - at(k)) * (x - k);
        const y1 = at(k) + (at(k + 1) - at(k)) * (nx - k);
        acc += (y0 + y1) * 0.5 * (nx - x);
        x = nx;
      }
      this.push(acc / r);
      this.pos += r;
    }
    this.pos -= n;
    this.prev = ch[n - 1];
    return true;
  }
  push(s) {
    if (s > 1) s = 1; else if (s < -1) s = -1;
    this.frame[this.fi++] = s < 0 ? s * 32768 : s * 32767;
    this.sumSq += s * s;
    this.cnt++;
    this.s2 += s * s;
    if (++this.c2 === 320) { this.port.postMessage({ rms: Math.sqrt(this.s2 / 320) }); this.s2 = 0; this.c2 = 0; }
    if (this.fi === 1600) {
      const rms = Math.sqrt(this.sumSq / this.cnt);
      const buf = this.frame.buffer;
      this.port.postMessage({ pcm: buf, frameRms: rms }, [buf]);
      this.frame = new Int16Array(1600);
      this.fi = 0; this.sumSq = 0; this.cnt = 0;
    }
  }
}
registerProcessor("pcm-processor", PcmProcessor);
