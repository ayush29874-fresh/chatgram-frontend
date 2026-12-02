import { Injectable, signal } from '@angular/core';

export interface VoiceNote { blob: Blob; duration: number; waveform: number[] }

@Injectable({ providedIn: 'root' })
export class VoiceRecorderService {
  readonly recording = signal(false);
  readonly seconds = signal(0);

  private recorder?: MediaRecorder;
  private stream?: MediaStream;
  private chunks: Blob[] = [];
  private timer?: ReturnType<typeof setInterval>;

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((m) => MediaRecorder.isTypeSupported(m));
    this.recorder = new MediaRecorder(this.stream, mime ? { mimeType: mime } : undefined);
    this.chunks = [];
    this.recorder.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.recorder.start();
    this.seconds.set(0);
    this.recording.set(true);
    this.timer = setInterval(() => this.seconds.update((s) => s + 1), 1000);
  }

  /** Stop and return the finished note (with waveform peaks) */
  stop(): Promise<VoiceNote | null> {
    const rec = this.recorder;
    if (!rec || rec.state === 'inactive') return Promise.resolve(null);
    const duration = Math.max(1, this.seconds());
    return new Promise((resolve) => {
      rec.onstop = async () => {
        const blob = new Blob(this.chunks, { type: rec.mimeType || 'audio/webm' });
        this.cleanup();
        resolve({ blob, duration, waveform: await this.peaks(blob) });
      };
      rec.stop();
    });
  }

  cancel() {
    if (this.recorder && this.recorder.state !== 'inactive') {
      this.recorder.onstop = null;
      this.recorder.stop();
    }
    this.cleanup();
  }

  private cleanup() {
    clearInterval(this.timer);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.recording.set(false);
  }

  /** Decode the clip and reduce it to `bars` normalised peak values (0..1) */
  private async peaks(blob: Blob, bars = 40): Promise<number[]> {
    try {
      const ctx = new AudioContext();
      const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
      await ctx.close();
      const data = buf.getChannelData(0);
      const size = Math.floor(data.length / bars) || 1;
      const out = Array.from({ length: bars }, (_, i) => {
        let sum = 0;
        for (let j = 0; j < size; j++) sum += Math.abs(data[i * size + j] ?? 0);
        return sum / size;
      });
      const max = Math.max(...out) || 1;
      return out.map((v) => Math.round((v / max) * 100) / 100);
    } catch {
      return Array(bars).fill(0.5);
    }
  }
}
