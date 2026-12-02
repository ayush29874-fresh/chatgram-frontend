import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ChatService } from '../../core/services/chat.service';
import { SocketService } from '../../core/services/socket.service';
import { WebRtcService } from '../../core/services/webrtc.service';
import { CallOverlayComponent } from './call-overlay.component';
import { ChatWindowComponent } from './chat-window.component';
import { SidebarComponent } from './sidebar.component';

@Component({
  selector: 'app-chat-shell',
  imports: [SidebarComponent, ChatWindowComponent, CallOverlayComponent],
  template: `
    <div class="shell" [class.has-active]="chat.activeId()">
      <app-sidebar />
      <app-chat-window />
    </div>
    <app-call-overlay />
  `,
})
export class ChatShellComponent implements OnInit, OnDestroy {
  protected chat = inject(ChatService);
  private rtc = inject(WebRtcService);
  private socket = inject(SocketService);

  async ngOnInit() {
    await this.chat.init();   // connects the socket + registers chat listeners
    this.rtc.init();          // registers call signaling listeners on the same socket
  }

  ngOnDestroy() { this.socket.disconnect(); }
}
