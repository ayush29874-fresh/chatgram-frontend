import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Conversation, Message, MessageType, Reaction, User } from '../models';
import { compressImage } from '../utils/image-compress';
import { AuthService } from './auth.service';
import { SocketService } from './socket.service';

interface SendPayload {
  type: MessageType; text?: string; mediaUrl?: string; duration?: number; waveform?: number[];
}

@Injectable({ providedIn: 'root' })
export class ChatService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private socketSvc = inject(SocketService);
  private api = environment.apiUrl;
  private typingTimer?: ReturnType<typeof setTimeout>;
  private iAmTyping = false;
  private started = false;

  // ---- state ----
  readonly conversations = signal<Conversation[]>([]);
  readonly activeId = signal<string | null>(null);
  readonly messagesByConv = signal<Record<string, Message[]>>({});
  readonly onlineIds = signal<ReadonlySet<string>>(new Set());
  readonly typingByConv = signal<Record<string, boolean>>({});
  readonly sending = signal(false);
  readonly error = signal<string | null>(null);

  // ---- derived ----
  readonly meId = computed(() => this.auth.user()?._id ?? '');
  readonly sortedConversations = computed(() =>
    [...this.conversations()].sort((a, b) => +new Date(b.lastMessageAt) - +new Date(a.lastMessageAt))
  );
  readonly active = computed(() => this.conversations().find((c) => c._id === this.activeId()) ?? null);
  readonly activePeer = computed(() => { const c = this.active(); return c ? this.peerOf(c) : null; });
  readonly activeMessages = computed(() => this.messagesByConv()[this.activeId() ?? ''] ?? []);
  readonly peerTyping = computed(() => !!this.typingByConv()[this.activeId() ?? '']);
  readonly totalUnread = computed(() =>
    this.conversations().reduce((n, c) => n + this.unreadOf(c), 0)
  );

  peerOf(c: Conversation): User { return c.participants.find((p) => p._id !== this.meId())!; }
  unreadOf(c: Conversation): number { return c.unread?.[this.meId()] ?? 0; }
  isOnline(userId: string): boolean { return this.onlineIds().has(userId); }

  // ---- lifecycle ----
  async init() {
    if (this.started) return;
    this.started = true;
    const s = this.socketSvc.connect();

    s.on('presence:list', (ids: string[]) => this.onlineIds.set(new Set(ids)));
    s.on('presence:update', (e: { userId: string; online: boolean; lastSeen?: string }) => {
      this.onlineIds.update((set) => {
        const next = new Set(set);
        e.online ? next.add(e.userId) : next.delete(e.userId);
        return next;
      });
      if (!e.online && e.lastSeen) {
        this.conversations.update((list) => list.map((c) => ({
          ...c, participants: c.participants.map((p) => (p._id === e.userId ? { ...p, lastSeen: e.lastSeen } : p)),
        })));
      }
    });
    s.on('message:new', (m: Message) => this.receive(m));
    s.on('message:read', (e: { conversationId: string; readerId: string; readAt: string }) => {
      this.messagesByConv.update((all) => {
        const list = all[e.conversationId];
        if (!list) return all;
        return { ...all, [e.conversationId]: list.map((m) => (m.sender === this.meId() ? { ...m, status: 'read', readAt: e.readAt } : m)) };
      });
    });
        s.on('message:reaction', (e: { messageId: string; conversationId: string; reactions: Reaction[] }) =>
      this.messagesByConv.update((all) => {
        const list = all[e.conversationId];
        if (!list) return all;
        return { ...all, [e.conversationId]: list.map((m) => (m._id === e.messageId ? { ...m, reactions: e.reactions } : m)) };
      })
    );
    s.on('typing', (e: { conversationId: string; isTyping: boolean }) =>
      this.typingByConv.update((t) => ({ ...t, [e.conversationId]: e.isTyping }))
    );

    await this.loadConversations();
  }

  async loadConversations() {
    const res = await firstValueFrom(this.http.get<{ conversations: Conversation[] }>(`${this.api}/conversations`));
    this.conversations.set(res.conversations);
  }

  // ---- discovery ----
  async searchUsers(q: string): Promise<User[]> {
    const res = await firstValueFrom(this.http.get<{ users: User[] }>(`${this.api}/users/search`, { params: { q } }));
    return res.users;
  }

  async openWithUser(userId: string) {
    const { conversation } = await firstValueFrom(
      this.http.post<{ conversation: Conversation }>(`${this.api}/conversations`, { userId })
    );
    this.conversations.update((list) => (list.some((c) => c._id === conversation._id) ? list : [conversation, ...list]));
    await this.select(conversation._id);
  }

  async select(id: string) {
    this.stopTyping();
    this.activeId.set(id);
    if (!this.messagesByConv()[id]) {
      const res = await firstValueFrom(this.http.get<{ messages: Message[] }>(`${this.api}/conversations/${id}/messages`));
      this.messagesByConv.update((all) => ({ ...all, [id]: res.messages }));
    }
    this.markRead(id);
  }

  private markRead(id: string) {
    this.socketSvc.socket.emit('message:read', { conversationId: id });
    this.conversations.update((list) =>
      list.map((c) => (c._id === id ? { ...c, unread: { ...c.unread, [this.meId()]: 0 } } : c))
    );
  }

  // ---- incoming ----
  private receive(m: Message) {
    this.messagesByConv.update((all) => (all[m.conversation] ? { ...all, [m.conversation]: [...all[m.conversation], m] } : all));
    const known = this.conversations().some((c) => c._id === m.conversation);
    if (!known) return void this.loadConversations();

    const fromMe = m.sender === this.meId();
    const isActive = this.activeId() === m.conversation;
    this.conversations.update((list) => list.map((c) => c._id !== m.conversation ? c : {
      ...c, lastMessage: m, lastMessageAt: m.createdAt,
      unread: fromMe || isActive ? c.unread : { ...c.unread, [this.meId()]: (c.unread?.[this.meId()] ?? 0) + 1 },
    }));
    this.typingByConv.update((t) => ({ ...t, [m.conversation]: false }));
    if (isActive && !fromMe) this.markRead(m.conversation);
  }

  // ---- sending ----
  private emitMessage(payload: SendPayload): Promise<void> {
    const conversationId = this.activeId();
    if (!conversationId) return Promise.resolve();
    return new Promise((resolve, reject) => {
      this.socketSvc.socket.emit('message:send', { conversationId, ...payload },
        (res: { ok: boolean; message?: Message; error?: string }) => {
          if (!res.ok || !res.message) return reject(new Error(res.error ?? 'Send failed'));
          this.receive(res.message);
          resolve();
        });
    });
  }

  async sendText(text: string) {
    if (!text.trim()) return;
    this.stopTyping();
    await this.run(() => this.emitMessage({ type: 'text', text }));
  }

  async sendImage(file: File) {
    await this.run(async () => {
      const small = await compressImage(file);
      const { url } = await this.upload(small);
      await this.emitMessage({ type: 'image', mediaUrl: url });
    });
  }

  async sendVoice(blob: Blob, duration: number, waveform: number[]) {
    await this.run(async () => {
      const ext = blob.type.includes('mp4') ? 'm4a' : 'webm';
      const { url } = await this.upload(new File([blob], `voice.${ext}`, { type: blob.type }));
      await this.emitMessage({ type: 'audio', mediaUrl: url, duration, waveform });
    });
  }

  private upload(file: File) {
    const form = new FormData();
    form.append('file', file);
    return firstValueFrom(this.http.post<{ url: string }>(`${this.api}/uploads`, form));
  }

  private async run(fn: () => Promise<void>) {
    this.sending.set(true);
    this.error.set(null);
    try { await fn(); }
    catch (e: any) { this.error.set(e?.error?.message ?? e?.message ?? 'Something went wrong'); }    finally { this.sending.set(false); }
  }

    // ---- reactions ----
  /** Same emoji again removes your reaction; a different emoji replaces it (handled on the server) */
  react(message: Message, emoji: string) {
    this.socketSvc.socket.emit('message:react', { messageId: message._id, emoji },
      (res: { ok: boolean; error?: string }) => { if (!res?.ok) this.error.set(res?.error ?? 'Could not react'); });
  }

  // ---- typing indicator ----
  notifyTyping() {
    const peer = this.activePeer(); const conversationId = this.activeId();
    if (!peer || !conversationId) return;
    if (!this.iAmTyping) {
      this.iAmTyping = true;
      this.socketSvc.socket.emit('typing', { to: peer._id, conversationId, isTyping: true });
    }
    clearTimeout(this.typingTimer);
    this.typingTimer = setTimeout(() => this.stopTyping(), 1500);
  }

  stopTyping() {
    clearTimeout(this.typingTimer);
    const peer = this.activePeer(); const conversationId = this.activeId();
    if (this.iAmTyping && peer && conversationId) {
      this.socketSvc.socket.emit('typing', { to: peer._id, conversationId, isTyping: false });
    }
    this.iAmTyping = false;
  }
}
