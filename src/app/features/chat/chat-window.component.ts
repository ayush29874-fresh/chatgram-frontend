import { Component, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { ChatService } from '../../core/services/chat.service';
import { VoiceRecorderService } from '../../core/services/voice-recorder.service';
import { CallType, WebRtcService } from '../../core/services/webrtc.service';
import { MessageBubbleComponent } from './message-bubble.component';

@Component({
  selector: 'app-chat-window',
  imports: [MessageBubbleComponent],
  template: `
    @if (chat.activePeer(); as peer) {
      <section class="window">
        <header class="win-head">
          <button class="icon-btn back" (click)="chat.activeId.set(null)" aria-label="Back to chats">‹</button>
          <span class="avatar" [class.on]="chat.isOnline(peer._id)">{{ peer.username.charAt(0).toUpperCase() }}</span>
          <span class="meta">
            <span class="name">{{ peer.username }}</span>
            <span class="sub">{{ chat.isOnline(peer._id) ? 'Active now' : lastSeen(peer.lastSeen) }}</span>
          </span>
          <span class="spacer"></span>
          <button class="icon-btn" (click)="call('audio')" aria-label="Voice call">📞</button>
          <button class="icon-btn" (click)="call('video')" aria-label="Video call">🎥</button>
        </header>

        <div class="messages" #scroller>
          @for (m of chat.activeMessages(); track m._id) {
            <app-message-bubble [message]="m" [mine]="m.sender === chat.meId()" />
          } @empty {
            <p class="empty">Say hi to {{ peer.username }}.</p>
          }
          @if (chat.peerTyping()) { <div class="typing" aria-live="polite"><i></i><i></i><i></i></div> }
        </div>

        @if (chat.error(); as err) { <p class="error bar" role="alert">{{ err }}</p> }

        <footer class="composer">
          @if (rec.recording()) {
            <button class="icon-btn" (click)="rec.cancel()" aria-label="Discard recording">🗑</button>
            <span class="rec"><i class="dot"></i> Recording {{ fmt(rec.seconds()) }}</span>
            <button class="btn primary sm" (click)="sendVoice()">Send</button>
          } @else {
            <button class="icon-btn" (click)="file.click()" aria-label="Attach image">🖼</button>
            <input #file type="file" accept="image/*" hidden (change)="onFile($event)" />
            <input class="input grow" placeholder="Message…" [value]="text()"
                   (input)="onInput($any($event.target).value)" (keydown.enter)="send()" />
            @if (text().trim()) {
              <button class="btn link-btn" [disabled]="chat.sending()" (click)="send()">Send</button>
            } @else {
              <button class="icon-btn" [disabled]="chat.sending()" (click)="record()" aria-label="Record voice message">🎤</button>
            }
          }
        </footer>
      </section>
    } @else {
      <section class="window placeholder">
        <h2>Your messages</h2>
        <p class="muted">Pick a chat or search for someone to start one.</p>
      </section>
    }
  `,
})
export class ChatWindowComponent {
  protected chat = inject(ChatService);
  protected rec = inject(VoiceRecorderService);
  private rtc = inject(WebRtcService);
  scroller = viewChild<ElementRef<HTMLDivElement>>('scroller');
  text = signal('');

  constructor() {
    // keep the thread pinned to the newest message / typing bubble
    effect(() => {
      this.chat.activeMessages(); this.chat.peerTyping(); this.scroller();
      setTimeout(() => { const el = this.scroller()?.nativeElement; if (el) el.scrollTop = el.scrollHeight; });
    });
    // clear the draft when switching conversations
    effect(() => { this.chat.activeId(); this.text.set(''); this.rec.cancel(); });
  }

  onInput(v: string) { this.text.set(v); this.chat.notifyTyping(); }

  async send() {
    const t = this.text();
    if (!t.trim()) return;
    this.text.set('');
    await this.chat.sendText(t);
  }

  async onFile(e: Event) {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (f) await this.chat.sendImage(f);
  }

  async record() {
    try { await this.rec.start(); }
    catch { this.chat.error.set('Microphone access was blocked. Allow it in your browser settings.'); }
  }

  async sendVoice() {
    const note = await this.rec.stop();
    if (note) await this.chat.sendVoice(note.blob, note.duration, note.waveform);
  }

  call(type: CallType) {
    const peer = this.chat.activePeer();
    if (peer) this.rtc.startCall(peer, type);
  }

  fmt(s: number) { return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

  lastSeen(iso?: string) {
    if (!iso) return 'Offline';
    const mins = Math.round((Date.now() - +new Date(iso)) / 60000);
    if (mins < 1) return 'Active just now';
    if (mins < 60) return `Active ${mins}m ago`;
    if (mins < 1440) return `Active ${Math.round(mins / 60)}h ago`;
    return `Active ${Math.round(mins / 1440)}d ago`;
  }
}
