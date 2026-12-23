import {
  Component,
  ElementRef,
  Injector,
  OnDestroy,
  afterNextRender,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

import { ScrollService } from '../../../core/services/scroll.service';
import { ThemeService } from '../../../core/services/theme.service';

@Component({
  selector: 'app-navigation',
  templateUrl: './navigation.component.html',
  styleUrl: './navigation.component.scss',
  host: {
    '(document:keydown.escape)': 'closeWithEscape()',
    '(document:click)': 'closeFromOutside($event)',
  },
})
export class NavigationComponent implements OnDestroy {
  protected readonly theme = inject(ThemeService);
  private readonly scroll = inject(ScrollService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly sections = [
    { id: 'experience', label: 'Experiencia' },
    { id: 'about', label: 'Sobre mí' },
    { id: 'works', label: 'Proyectos' },
    { id: 'contact', label: 'Contacto' },
  ];
  protected readonly menuOpen = signal(false);
  /** Sección que cruza el centro de la pantalla. */
  protected readonly active = signal<string | null>(null);

  private observer?: IntersectionObserver;

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => afterNextRender(() => this.watchSections(), { injector: this.injector }));
  }

  /** Cada página tiene sus secciones: se vuelve a mirar al cambiar de página. */
  private watchSections(): void {
    this.observer?.disconnect();
    this.active.set(null);
    if (this.router.url.startsWith('/proyectos/')) {
      this.active.set('works');
      return;
    }
    // Una sección puede marcar con data-nav qué partes cuentan como suyas.
    const owner = new Map<Element, string>();
    for (const { id } of this.sections) {
      const section = document.getElementById(id);
      if (!section) continue;
      const parts = section.querySelectorAll('[data-nav]');
      for (const part of parts.length ? parts : [section]) owner.set(part, id);
    }

    const crossing = new Set<Element>();
    this.observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (isIntersecting) crossing.add(target);
          else crossing.delete(target);
        }
        // Si se solapan dos, cuenta la de más abajo: es la que está encima.
        const last = [...owner.keys()].filter((part) => crossing.has(part)).at(-1);
        this.active.set(last ? owner.get(last)! : null);
      },
      // Un píxel menos a los lados: el panel de «Sobre mí» espera pegado al borde.
      { rootMargin: '-50% -1px -50% -1px' },
    );
    owner.forEach((_, part) => this.observer!.observe(part));
  }

  protected goTo(event: Event, id: string): void {
    event.preventDefault();
    this.menuOpen.set(false);
    // Desde la página de un proyecto, la portada se encarga de bajar a la sección.
    if (document.getElementById(id)) this.scroll.toElement(id);
    else void this.router.navigate(['/'], { fragment: id });
  }

  protected toTop(event: Event): void {
    event.preventDefault();
    this.menuOpen.set(false);
    if (this.router.url.startsWith('/proyectos/')) {
      this.scroll.returnTo = null;
      void this.router.navigate(['/']);
    } else this.scroll.toTop();
  }

  protected closeWithEscape(): void {
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    this.host.nativeElement.querySelector<HTMLElement>('.nav-toggle')?.focus();
  }

  protected closeFromOutside(event: Event): void {
    if (!this.host.nativeElement.contains(event.target as Node)) this.menuOpen.set(false);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }
}
