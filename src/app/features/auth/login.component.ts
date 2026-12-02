import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

type Step = 'login' | 'register' | 'otp';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  template: `
    <main class="auth">
      <section class="auth-card">
        <h1 class="logo">Chatgram</h1>

        @switch (step()) {
          @case ('otp') {
            <p class="muted">Enter the 6-digit code sent to <strong>{{ auth.pendingEmail() }}</strong></p>
            <input class="input otp" inputmode="numeric" maxlength="6" autocomplete="one-time-code"
                   placeholder="••••••" [(ngModel)]="code" (keyup.enter)="verify()" />
            <button class="btn primary" [disabled]="loading() || code().length !== 6" (click)="verify()">Verify and continue</button>
            <button class="link" [disabled]="loading()" (click)="resend()">Send a new code</button>
            <button class="link" (click)="back()">Use a different email</button>
          }
          @default {
            <p class="muted">{{ step() === 'login' ? 'Log in with your email. We will send you a code.' : 'Pick a username and verify your email.' }}</p>
            <input class="input" type="email" placeholder="Email" autocomplete="email" [(ngModel)]="email" />
            @if (step() === 'register') {
              <input class="input" placeholder="Username" autocomplete="username" [(ngModel)]="username" (keyup.enter)="submit()" />
            }
            <button class="btn primary" [disabled]="loading()" (click)="submit()">
              {{ step() === 'login' ? 'Send code' : 'Create account' }}
            </button>
          }
        }

        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      </section>

      @if (step() !== 'otp') {
        <section class="auth-card alt">
          @if (step() === 'login') { New here? <button class="link inline" (click)="go('register')">Sign up</button> }
          @else { Have an account? <button class="link inline" (click)="go('login')">Log in</button> }
        </section>
      }
    </main>
  `,
})
export class LoginComponent {
  protected auth = inject(AuthService);
  private router = inject(Router);

  step = signal<Step>('login');
  email = signal('');
  username = signal('');
  code = signal('');
  loading = signal(false);
  error = signal<string | null>(null);

  go(s: Step) { this.step.set(s); this.error.set(null); }
  back() { this.auth.pendingEmail.set(null); this.code.set(''); this.go('login'); }

  async submit() {
    await this.run(async () => {
      if (this.step() === 'register') await this.auth.register(this.email(), this.username());
      else await this.auth.login(this.email());
      this.step.set('otp');
    });
  }

  async verify() {
    await this.run(async () => {
      await this.auth.verifyOtp(this.code());
      await this.router.navigateByUrl('/');
    });
  }

  async resend() { await this.run(() => this.auth.resendOtp()); }

  private async run(fn: () => Promise<void>) {
    this.loading.set(true); this.error.set(null);
    try { await fn(); }
    catch (e: any) { this.error.set(e?.error?.message ?? e?.message ?? 'Something went wrong'); }
    finally { this.loading.set(false); }
  }
}
