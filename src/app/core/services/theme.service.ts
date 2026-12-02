import { Injectable, effect, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly theme = signal<'dark' | 'light'>(
    (localStorage.getItem('cg_theme') as 'dark' | 'light') ??
      (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
  );

  constructor() {
    effect(() => {
      document.documentElement.dataset['theme'] = this.theme();
      localStorage.setItem('cg_theme', this.theme());
    });
  }

  toggle() { this.theme.update((t) => (t === 'dark' ? 'light' : 'dark')); }
}
