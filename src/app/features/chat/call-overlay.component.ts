import { Component, ElementRef, effect, inject, viewChild } from '@angular/core';
import { WebRtcService } from '../../core/services/webrtc.service';

@Component({
  selector: 'app-call-overlay',
  template: `
    @if (rtc.notice(); as n) { <div class="toast" role="status">{{ n }}</div> }

    @if (rtc.state() !== 'idle') {
      <div class="call" role="dialog" aria-modal="true" aria-label="Call">
        @if (rtc.callType() === 'video') {
          <video #remote class="remote" autoplay playsinline></video>
          <video #local class="local" autoplay playsinline muted></video>
        } @else {
          <audio #remote autoplay></audio>
        }

        <div class="call-info" [class.over-video]="rtc.callType() === 'video' && rtc.state() === 'connected'">
          @if (rtc.callType() === 'audio' || rtc.state() !== 'connected') {
            <span class="avatar xl">{{ rtc.remoteUser()?.username?.charAt(0)?.toUpperCase() }}</span>
          }
          <h2>{{ rtc.remoteUser()?.username }}</h2>
          <p>
            @switch (rtc.state()) {
              @case ('calling') { Calling… }
              @case ('ringing') { Incoming {{ rtc.callType() }} call }
              @default { {{ fmt(rtc.seconds()) }} }
            }
          </p>
        </div>

        <div class="call-controls">
          @if (rtc.state() === 'ringing') {
            <button class="round decline" (click)="rtc.reject()" aria-label="Decline">✕</button>
            <button class="round accept" (click)="rtc.accept()" aria-label="Accept">✓</button>
          } @else {
            <button class="round" [class.off]="rtc.micMuted()" (click)="rtc.toggleMic()"
                    [attr.aria-label]="rtc.micMuted() ? 'Unmute microphone' : 'Mute microphone'">{{ rtc.micMuted() ? '🔇' : '🎙' }}</button>
            @if (rtc.callType() === 'video') {
              <button class="round" [class.off]="rtc.camOff()" (click)="rtc.toggleCamera()"
                      [attr.aria-label]="rtc.camOff() ? 'Turn camera on' : 'Turn camera off'">{{ rtc.camOff() ? '🚫' : '📷' }}</button>
            }
            <button class="round decline" (click)="rtc.end()" aria-label="End call">✕</button>
          }
        </div>
      </div>
    }
  `,
})
export class CallOverlayComponent {
  protected rtc = inject(WebRtcService);
  remote = viewChild<ElementRef<HTMLMediaElement>>('remote');
  local = viewChild<ElementRef<HTMLVideoElement>>('local');

  constructor() {
    effect(() => { const el = this.remote()?.nativeElement; if (el) el.srcObject = this.rtc.remoteStream(); });
    effect(() => {
      const el = this.local()?.nativeElement;
      if (el) { el.muted = true; el.srcObject = this.rtc.localStream(); }
    });
  }

  fmt(s: number) { return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
}
