import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { User } from '../models';

const TOKEN_KEY = 'cg_token';
const USER_KEY = 'cg_user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private api = environment.apiUrl;

  private _token = signal<string | null>(localStorage.getItem(TOKEN_KEY));
  private _user = signal<User | null>(JSON.parse(localStorage.getItem(USER_KEY) ?? 'null'));

  readonly token = this._token.asReadonly();
  readonly user = this._user.asReadonly();
  readonly isAuthenticated = computed(() => !!this._token() && !!this._user());
  /** Email awaiting OTP verification (drives the OTP step in the login screen) */
  readonly pendingEmail = signal<string | null>(null);

  async register(email: string, username: string) {
    await firstValueFrom(this.http.post(`${this.api}/auth/register`, { email, username }));
    this.pendingEmail.set(email.toLowerCase().trim());
  }

  async login(email: string) {
    await firstValueFrom(this.http.post(`${this.api}/auth/login`, { email }));
    this.pendingEmail.set(email.toLowerCase().trim());
  }

  async resendOtp() {
    const email = this.pendingEmail();
    if (email) await firstValueFrom(this.http.post(`${this.api}/auth/login`, { email }));
  }

  async verifyOtp(code: string) {
    const email = this.pendingEmail();
    if (!email) throw new Error('No pending verification');
    const res = await firstValueFrom(
      this.http.post<{ token: string; user: User }>(`${this.api}/auth/verify-otp`, { email, code })
    );
    localStorage.setItem(TOKEN_KEY, res.token);
    localStorage.setItem(USER_KEY, JSON.stringify(res.user));
    this._token.set(res.token);
    this._user.set(res.user);
    this.pendingEmail.set(null);
  }

  logout() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this._token.set(null);
    this._user.set(null);
  }
}
