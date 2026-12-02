import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Conversation, User } from '../../core/models';
import { AuthService } from '../../core/services/auth.service';
import { ChatService } from '../../core/services/chat.service';
import { SocketService } from '../../core/services/socket.service';
import { ThemeService } from '../../core/services/theme.service';

@Component({
  selector: 'app-sidebar',
  template: `
    <aside class="sidebar">
      <header class="side-head">
        <strong class="me">{{ auth.user()?.username }}</strong>
        <span class="spacer"></span>
        <button class="icon-btn" (click)="theme.toggle()" [attr.aria-label]="'Switch to ' + (theme.theme() === 'dark' ? 'light' : 'dark') + ' mode'">
          {{ theme.theme() === 'dark' ? '☀' : '☾' }}
        </button>
        <button class="icon-btn" (click)="logout()" aria-label="Log out">⎋</button>
      </header>

      <input class="input search" type="search" placeholder="Search by username or exact email"
             [value]="query()" (input)="onSearch($any($event.target).value)" />

      <div class="list">
        @if (query().trim().length >= 2) {
          @for (u of results(); track u._id) {
            <button class="row" (click)="start(u)">
              <span class="avatar" [class.on]="chat.isOnline(u._id)">{{ initial(u.username) }}</span>
              <span class="meta"><span class="name">{{ u.username }}</span><span class="sub">Start a chat</span></span>
            </button>
          } @empty {
            <p class="empty">{{ searching() ? 'Searching…' : 'No one found. Try the exact email.' }}</p>
          }
        } @else {
          @for (c of chat.sortedConversations(); track c._id) {
            <button class="row" [class.active]="c._id === chat.activeId()" (click)="chat.select(c._id)">
              <span class="avatar" [class.on]="chat.isOnline(chat.peerOf(c)._id)">{{ initial(chat.peerOf(c).username) }}</span>
              <span class="meta">
                <span class="name">{{ chat.peerOf(c).username }}</span>
                <span class="sub" [class.bold]="chat.unreadOf(c) > 0">{{ preview(c) }}</span>
              </span>
              @if (chat.unreadOf(c) > 0) { <span class="badge">{{ chat.unreadOf(c) }}</span> }
            </button>
          } @empty {
            <p class="empty">No chats yet. Search for someone to say hello.</p>
          }
        }
      </div>
    </aside>
  `,
})
export class SidebarComponent {
  protected auth = inject(AuthService);
  protected chat = inject(ChatService);
  protected theme = inject(ThemeService);
  private socket = inject(SocketService);
  private router = inject(Router);

  query = signal('');
  results = signal<User[]>([]);
  searching = signal(false);
  private timer?: ReturnType<typeof setTimeout>;

  initial(name: string) { return name.charAt(0).toUpperCase(); }

  preview(c: Conversation) {
    const m = c.lastMessage;
    if (!m) return '';
    const mine = m.sender === this.chat.meId() ? 'You: ' : '';
    return mine + (m.type === 'text' ? m.text : m.type === 'image' ? 'Sent a photo' : 'Sent a voice message');
  }

  onSearch(value: string) {
    this.query.set(value);
    clearTimeout(this.timer);
    if (value.trim().length < 2) return this.results.set([]);
    this.searching.set(true);
    this.timer = setTimeout(async () => {
      try { this.results.set(await this.chat.searchUsers(value.trim())); }
      finally { this.searching.set(false); }
    }, 300);
  }

  async start(u: User) {
    await this.chat.openWithUser(u._id);
    this.query.set(''); this.results.set([]);
  }

  logout() {
    this.socket.disconnect();
    this.auth.logout();
    this.router.navigateByUrl('/login');
  }
}
