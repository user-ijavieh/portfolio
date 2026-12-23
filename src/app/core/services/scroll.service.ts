import { Injectable } from '@angular/core';
import { gsap } from 'gsap';
import { ScrollToPlugin } from 'gsap/ScrollToPlugin';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);

/** Identifica el ScrollTrigger que desliza «Sobre mí» desde la derecha. */
export const ABOUT_SLIDE = 'about-slide';

@Injectable({ providedIn: 'root' })
export class ScrollService {
  readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** Tarjeta a la que volver en la portada después de ver la página de un proyecto. */
  returnTo: string | null = null;

  /**
   * Lleva a un elemento por su id y le pasa el foco, como haría un enlace
   * interno. El hueco que deja arriba es su `scroll-margin-top`.
   */
  toElement(id: string): void {
    const target = document.getElementById(id);
    if (!target) return;
    const y = this.positionOf(target);
    // Cruzar media web en un segundo marea: los saltos largos son un fundido.
    const far = Math.abs(y - window.scrollY) > window.innerHeight * 3;
    if (far && !this.reducedMotion && document.startViewTransition) {
      document.startViewTransition(() => this.jumpTo(id));
      return;
    }
    gsap.to(window, {
      duration: this.reducedMotion ? 0 : 1.2,
      ease: 'power3.inOut',
      scrollTo: { y },
      onComplete: () => this.focus(target),
    });
  }

  /** Igual, pero sin recorrido: para llegar desde otra página. */
  jumpTo(id: string): void {
    const target = document.getElementById(id);
    if (!target) return;
    window.scrollTo(0, this.positionOf(target));
    ScrollTrigger.update();
    // Las animaciones ligadas al scroll van con retraso: que lleguen ya.
    for (const trigger of ScrollTrigger.getAll()) {
      const tween = trigger.getTween?.(); // no todos tienen: puede no ser un tween
      if (tween instanceof gsap.core.Tween) tween.progress(1);
    }
    this.focus(target);
  }

  private focus(target: HTMLElement): void {
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }

  toTop(): void {
    gsap.to(window, {
      duration: this.reducedMotion ? 0 : 1.2,
      ease: 'power3.inOut',
      scrollTo: { y: 0 },
    });
  }

  /**
   * Dónde hay que poner el scroll para ver un elemento.
   *
   * Lo que está dentro de algo fijado se ve desplazado mientras dura el pin, y
   * eso hay que descontarlo. A «Sobre mí», además, se llega cuando ya ha
   * terminado de entrar de lado, no cuando empieza.
   */
  private positionOf(target: HTMLElement): number {
    const offset = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
    // Si aún está animándose, se cuenta con el sitio donde va a quedar.
    const moved = Number(gsap.getProperty(target, 'y')) || 0;
    let y = target.getBoundingClientRect().top + window.scrollY - offset - moved;
    for (const trigger of ScrollTrigger.getAll()) {
      if (!trigger.pin?.contains(target)) continue;
      const length = trigger.end - trigger.start;
      y -= gsap.utils.clamp(0, length, window.scrollY - trigger.start);
      if (trigger.vars.id === ABOUT_SLIDE) y = Math.max(trigger.end, y + length);
    }
    return y;
  }
}
