import { DatePipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { Message } from '../../core/models';
import { AudioPlayerComponent } from './audio-player.component';

@Component({
  selector: 'app-message-bubble',
  imports: [DatePipe, AudioPlayerComponent],
  template: `
    <div class="bubble-row" [class.mine]="mine()">
      <div class="bubble" [class.media]="message().type === 'image'">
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
  message = input.required<Message>();
  mine = input(false);
}
