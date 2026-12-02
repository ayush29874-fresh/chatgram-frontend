import { Injectable, inject, signal } from '@angular/core';
import { Socket, io } from 'socket.io-client';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class SocketService {
  private auth = inject(AuthService);
  private _socket?: Socket;
  readonly connected = signal(false);

  get socket(): Socket {
    if (!this._socket) throw new Error('Socket not connected');
    return this._socket;
  }

  connect(): Socket {
    if (this._socket) return this._socket;
    this._socket = io(environment.socketUrl, {
      auth: (cb) => cb({ token: this.auth.token() }), // re-read on every reconnect
      transports: ['websocket'],
    });
    this._socket.on('connect', () => this.connected.set(true));
    this._socket.on('disconnect', () => this.connected.set(false));
    return this._socket;
  }

  disconnect() {
    this._socket?.disconnect();
    this._socket = undefined;
    this.connected.set(false);
  }
}
