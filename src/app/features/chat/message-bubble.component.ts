import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { Message } from '../../core/models';
import { ChatService } from '../../core/services/chat.service';
import { AudioPlayerComponent } from './audio-player.component';

@Component({
  selector: 'app-message-bubble',
  imports: [DatePipe, AudioPlayerComponent],
  template: `
    <div class="bubble-row" [class.mine]="mine()" (keydown.escape)="picking.set(false)">
      <div class="bubble-line">
        <div class="bubble" [class.media]="message().type === 'image'" (dblclick)="pick('❤️')">
          @switch (message().type) {
            @case ('image') {
              <a [href]="message().mediaUrl" target="_blank" rel="noopener">
                <img [src]="message().mediaUrl" alt="Photo" loading="lazy" />
              </a>
            }
            @case ('audio') {
              <app-audio-player [src]="message().mediaUrl!" [waveform]="message().waveform ?? []" [duration]="message().duration ?? 0" />
            }
            @default { <span class="txt">{{ message().text }}</span> }
          }
        </div>

        <button class="react-btn" (click)="picking.set(!picking())" aria-label="React to message"
                [attr.aria-expanded]="picking()">☺</button>

        @if (picking()) {
          <div class="picker" role="menu" aria-label="Choose a reaction">
            @for (e of emojis; track e) {
              <button role="menuitem" [class.sel]="myReaction() === e" (click)="pick(e)" [attr.aria-label]="'React ' + e">{{ e }}</button>
            }
          </div>
        }
      </div>

      @if (groups().length) {
        <div class="chips">
          @for (g of groups(); track g.emoji) {
            <button class="chip" [class.mine]="g.mine" (click)="pick(g.emoji)"
                    [attr.aria-label]="g.emoji + ' ' + g.count">{{ g.emoji }}@if (g.count > 1) { <span>{{ g.count }}</span> }</button>
          }
        </div>
      }

      <span class="stamp">
        {{ message().createdAt | date: 'shortTime' }}
        @if (mine()) {
          <span class="ticks" [class.read]="message().status === 'read'"
                [attr.aria-label]="message().status">{{ message().status === 'sent' ? '✓' : '✓✓' }}</span>
        }
      </span>
    </div>
  `,
})
export class MessageBubbleComponent {
  private chat = inject(ChatService);

  message = input.required<Message>();
  mine = input(false);

  readonly emojis = ['❤️', '😂', '😮', '😢', '👍', '🔥'];
  picking = signal(false);

  myReaction = computed(() => this.message().reactions?.find((r) => r.user === this.chat.meId())?.emoji);

  /** reactions grouped by emoji, e.g. [{ emoji: '❤️', count: 2, mine: true }] */
  groups = computed(() => {
    const counts = new Map<string, number>();
    for (const r of this.message().reactions ?? []) counts.set(r.emoji, (counts.get(r.emoji) ?? 0) + 1);
    const mine = this.myReaction();
    return [...counts].map(([emoji, count]) => ({ emoji, count, mine: emoji === mine }));
  });

  pick(emoji: string) {
    this.picking.set(false);
    this.chat.react(this.message(), emoji);
  }
}
