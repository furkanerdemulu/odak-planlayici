import { Injectable, computed, signal } from '@angular/core';

export type ColorSchemePreference = 'system' | 'light' | 'dark';

const COLOR_SCHEME_KEY = 'color-scheme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly preference = signal<ColorSchemePreference>(this.readStoredPreference());
  private readonly systemDark = signal<boolean>(this.readSystemDark());

  readonly resolvedTheme = computed<'light' | 'dark'>(() => {
    const pref = this.preference();
    if (pref === 'light' || pref === 'dark') return pref;
    return this.systemDark() ? 'dark' : 'light';
  });

  constructor() {
    this.applyToDocument(this.preference(), this.resolvedTheme());

    if (typeof window !== 'undefined') {
      const mql = window.matchMedia?.('(prefers-color-scheme: dark)');
      mql?.addEventListener('change', (e) => {
        this.systemDark.set(e.matches);
        this.applyToDocument(this.preference(), this.resolvedTheme());
      });

      window.addEventListener('storage', (e) => {
        if (e.key === COLOR_SCHEME_KEY) {
          const next = this.readStoredPreference();
          this.preference.set(next);
          this.applyToDocument(next, this.resolvedTheme());
        }
      });
    }
  }

  /** Hızlı iki durumlu geçiş (Sistem veya mevcut görünümün tersi — Modern Web Guidance). */
  toggleLightDark(): void {
    const currentRendered = this.resolvedTheme();
    const target: 'light' | 'dark' = currentRendered === 'dark' ? 'light' : 'dark';
    const systemVal: 'light' | 'dark' = this.systemDark() ? 'dark' : 'light';

    if (target === systemVal) {
      this.setPreference('system');
    } else {
      this.setPreference(target);
    }
  }

  setPreference(pref: ColorSchemePreference): void {
    this.preference.set(pref);
    try {
      if (pref === 'system') {
        localStorage.removeItem(COLOR_SCHEME_KEY);
      } else {
        localStorage.setItem(COLOR_SCHEME_KEY, pref);
      }
    } catch {
      // yoksay
    }
    this.applyToDocument(pref, this.resolvedTheme());
  }

  private applyToDocument(pref: ColorSchemePreference, resolved: 'light' | 'dark'): void {
    if (typeof document === 'undefined') return;
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute('content', pref === 'system' ? 'light dark' : pref);
    }
    document.documentElement.dataset['theme'] = resolved;
  }

  private readStoredPreference(): ColorSchemePreference {
    try {
      const val = localStorage.getItem(COLOR_SCHEME_KEY);
      if (val === 'light' || val === 'dark') return val;
    } catch {
      // yoksay
    }
    return 'system';
  }

  private readSystemDark(): boolean {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
}
