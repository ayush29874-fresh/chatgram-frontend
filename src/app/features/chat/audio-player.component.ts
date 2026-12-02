import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';

@Component({
  selector: 'app-audio-player',
  template: `
    <div class="audio">
      <button class="play" (click)="toggle()" [attr.aria-label]="playing() ? 'Pause voice message' : 'Play voice message'">
        {{ playing() ? '❚❚' : '▶' }}
      </button>
      <div class="wave" aria-hidden="true">
        @for (h of bars(); track $index) {
          <i [style.height.%]="h" [class.done]="$index / bars().length < progress()"></i>
        }
      </div>
      <span class="dur">{{ label() }}</span>
    </div>
  `,
})
export class AudioPlayerComponent {
  src = input.required<string>();
  waveform = input<number[]>([]);
  duration = input(0);

  playing = signal(false);
  progress = signal(0);
  current = signal(0);

  bars = computed(() => (this.waveform().length ? this.waveform() : Array(40).fill(0.4)).map((v) => 15 + v * 85));
  label = computed(() => {
    const s = this.playing() || this.current() ? this.current() : this.duration();
    return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  });

  private audio?: HTMLAudioElement;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.audio?.pause());
  }

  toggle() {
    if (!this.audio) {
      const a = (this.audio = new Audio(this.src()));
      a.ontimeupdate = () => {
        this.current.set(a.currentTime);
        const total = isFinite(a.duration) ? a.duration : this.duration();
        this.progress.set(total ? a.currentTime / total : 0);
      };
      a.onended = () => { this.playing.set(false); this.progress.set(0); this.current.set(0); };
    }
    if (this.playing()) { this.audio.pause(); this.playing.set(false); }
    else { this.audio.play(); this.playing.set(true); }
  }
}
