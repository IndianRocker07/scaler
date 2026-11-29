"use client";

export interface MicHandle {
  stream: MediaStream;
  /** latest RMS (0..~1) of the most recent frame */
  getRms: () => number;
  stop: () => void;
}

/**
 * Opens the microphone and streams 16 kHz PCM16 LE ~100 ms frames to `onFrame`.
 * Must be invoked from a user gesture (AudioContext resume).
 */
export async function startMic(
  ctx: AudioContext,
  onFrame: (pcm: ArrayBuffer) => void,
  onRms?: (rms: number) => void,
): Promise<MicHandle> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
  });
  if (ctx.state !== "running") await ctx.resume();
  await ctx.audioWorklet.addModule("/pcm-worklet.js");
  const src = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, "pcm-processor", { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 1 });
  let rms = 0;
  node.port.onmessage = (e: MessageEvent<{ pcm?: ArrayBuffer; rms?: number }>) => {
    if (e.data.rms !== undefined) { rms = e.data.rms; onRms?.(rms); } // ~20 ms level updates
    if (e.data.pcm) onFrame(e.data.pcm); // ~100 ms frames
  };
  src.connect(node);
  return {
    stream,
    getRms: () => rms,
    stop: () => {
      try { node.port.onmessage = null; src.disconnect(); node.disconnect(); } catch { /* ignore */ }
      stream.getTracks().forEach((t) => t.stop());
    },
  };
}
