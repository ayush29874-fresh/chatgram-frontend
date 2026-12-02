import { Injectable, inject, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { User } from '../models';
import { SocketService } from './socket.service';

export type CallState = 'idle' | 'calling' | 'ringing' | 'connected';
export type CallType = 'audio' | 'video';

@Injectable({ providedIn: 'root' })
export class WebRtcService {
  private socketSvc = inject(SocketService);

  readonly state = signal<CallState>('idle');
  readonly callType = signal<CallType>('audio');
  readonly remoteUser = signal<User | null>(null);
  readonly localStream = signal<MediaStream | null>(null);
  readonly remoteStream = signal<MediaStream | null>(null);
  readonly micMuted = signal(false);
  readonly camOff = signal(false);
  readonly seconds = signal(0);
  readonly notice = signal<string | null>(null);

  private pc?: RTCPeerConnection;
  private pendingOffer?: RTCSessionDescriptionInit;
  private queuedIce: RTCIceCandidateInit[] = [];
  private tick?: ReturnType<typeof setInterval>;
  private initialised = false;

  private get socket() { return this.socketSvc.socket; }

  /** Call once after the socket is connected */
  init() {
    if (this.initialised) return;
    this.initialised = true;
    const s = this.socket;

    s.on('call:incoming', (e: { from: User; offer: RTCSessionDescriptionInit; callType: CallType }) => {
      this.remoteUser.set(e.from);
      this.callType.set(e.callType);
      this.pendingOffer = e.offer;
      this.queuedIce = [];
      this.state.set('ringing');
    });

    s.on('call:answered', async (e: { answer: RTCSessionDescriptionInit }) => {
      await this.pc?.setRemoteDescription(e.answer);
      await this.flushIce();
    });

    s.on('call:ice', async (e: { candidate: RTCIceCandidateInit }) => {
      if (this.pc?.remoteDescription) await this.pc.addIceCandidate(e.candidate).catch(() => {});
      else this.queuedIce.push(e.candidate);
    });

    s.on('call:rejected', () => this.finish('Call declined'));
    s.on('call:ended', () => this.finish('Call ended'));
    s.on('call:busy', () => this.finish('User is on another call'));
    s.on('call:unavailable', () => this.finish('User is offline'));
  }

  // ---- caller ----
  async startCall(peer: User, type: CallType) {
    if (this.state() !== 'idle') return;
    this.remoteUser.set(peer);
    this.callType.set(type);
    this.state.set('calling');
    try {
      const stream = await this.getMedia(type);
      this.createPeer(peer._id, stream);
      const offer = await this.pc!.createOffer();
      await this.pc!.setLocalDescription(offer);
      this.socket.emit('call:offer', { to: peer._id, offer, callType: type });
    } catch {
      this.finish('Could not access microphone/camera');
    }
  }

  // ---- callee ----
  async accept() {
    const peer = this.remoteUser(); const offer = this.pendingOffer;
    if (!peer || !offer) return;
    try {
      const stream = await this.getMedia(this.callType());
      this.createPeer(peer._id, stream);
      await this.pc!.setRemoteDescription(offer);
      await this.flushIce();
      const answer = await this.pc!.createAnswer();
      await this.pc!.setLocalDescription(answer);
      this.socket.emit('call:answer', { to: peer._id, answer });
    } catch {
      this.reject();
      this.notice.set('Could not access microphone/camera');
    }
  }

  reject() {
    const peer = this.remoteUser();
    if (peer) this.socket.emit('call:reject', { to: peer._id });
    this.finish();
  }

  end() {
    const peer = this.remoteUser();
    if (peer) this.socket.emit('call:end', { to: peer._id });
    this.finish();
  }

  // ---- controls ----
  toggleMic() {
    const tracks = this.localStream()?.getAudioTracks() ?? [];
    const enable = this.micMuted(); // currently muted -> enable
    tracks.forEach((t) => (t.enabled = enable));
    this.micMuted.set(!enable);
  }

  toggleCamera() {
    const tracks = this.localStream()?.getVideoTracks() ?? [];
    const enable = this.camOff();
    tracks.forEach((t) => (t.enabled = enable));
    this.camOff.set(!enable);
  }

  // ---- internals ----
  private getMedia(type: CallType) {
    return navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
      video: type === 'video' ? { facingMode: 'user' } : false,
    });
  }

  private createPeer(peerId: string, stream: MediaStream) {
    this.localStream.set(stream);
    const pc = new RTCPeerConnection({ iceServers: environment.iceServers });
    this.pc = pc;
    stream.getTracks().forEach((t) => pc.addTrack(t, stream));
    pc.onicecandidate = (e) => e.candidate && this.socket.emit('call:ice', { to: peerId, candidate: e.candidate.toJSON() });
    pc.ontrack = (e) => this.remoteStream.set(e.streams[0]);
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') this.onConnected();
      if (['failed', 'closed'].includes(pc.connectionState) && this.state() !== 'idle') this.end();
    };
  }

  private onConnected() {
    this.state.set('connected');
    this.seconds.set(0);
    clearInterval(this.tick);
    this.tick = setInterval(() => this.seconds.update((s) => s + 1), 1000);
  }

  private async flushIce() {
    for (const c of this.queuedIce) await this.pc?.addIceCandidate(c).catch(() => {});
    this.queuedIce = [];
  }

  private finish(message?: string) {
    clearInterval(this.tick);
    this.pc?.close();
    this.pc = undefined;
    this.localStream()?.getTracks().forEach((t) => t.stop());
    this.localStream.set(null);
    this.remoteStream.set(null);
    this.pendingOffer = undefined;
    this.queuedIce = [];
    this.micMuted.set(false);
    this.camOff.set(false);
    this.state.set('idle');
    this.remoteUser.set(null);
    if (message) {
      this.notice.set(message);
      setTimeout(() => this.notice.set(null), 3000);
    }
  }
}
