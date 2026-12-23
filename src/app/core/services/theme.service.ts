import { Injectable, signal } from '@angular/core';

export type Theme = 'dark' | 'light';

const STORAGE_KEY = 'theme';

/**
 * Tema claro u oscuro. index.html ya lo ha puesto en <html data-theme> antes
 * del primer pintado; aquí solo se lee, se cambia y se recuerda.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly theme = signal<Theme>(
    document.documentElement.dataset['theme'] === 'light' ? 'light' : 'dark',
  );
  readonly current = this.theme.asReadonly();

  toggle(): void {
    const next: Theme = this.theme() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset['theme'] = next;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Sin almacenamiento, el cambio dura lo que dure la visita.
    }
    this.theme.set(next);
  }
}
