import { AfterViewInit, Component, ElementRef, OnDestroy, viewChild } from '@angular/core';
import { gsap } from 'gsap';
import { ScrollToPlugin } from 'gsap/ScrollToPlugin';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { TENERIFE } from './tenerife';
import { loadTerrain } from './terrain';
import { TerrainRenderer } from './terrain-renderer';

gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);

const SUMMIT_LABEL = 'Teide, 3715 m';

/**
 * Intro: el relieve de Tenerife en curvas de nivel.
 *
 * El texto está en el HTML y se ve desde el primer momento; el mapa llega
 * después y es un añadido. Sin WebGL2, o si falla la descarga, queda el texto.
 */
@Component({
  selector: 'app-intro',
  templateUrl: './intro.component.html',
  styleUrl: './intro.component.scss',
})
export class IntroComponent implements AfterViewInit, OnDestroy {
  private readonly section = viewChild.required<ElementRef<HTMLElement>>('section');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly altitude = viewChild.required<ElementRef<HTMLElement>>('altitude');
  private readonly copy = viewChild.required<ElementRef<HTMLElement>>('copy');
  private readonly route = viewChild.required<ElementRef<HTMLElement>>('route');

  private readonly abort = new AbortController();
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private renderer: TerrainRenderer | null = null;
  private ctx?: gsap.Context;
  /** Altitud bajo el cursor; null cuando no está sobre la isla. */
  private reading: number | null = null;

  ngAfterViewInit(): void {
    this.renderer = TerrainRenderer.create(this.canvas().nativeElement);
    if (!this.renderer) return;

    const section = this.section().nativeElement;
    section.classList.add('has-map');
    // El pin se crea ya, antes que los ScrollTrigger de las demás secciones:
    // así todas calculan su posición contando con él.
    if (!this.reducedMotion) this.pinToScroll(section);
    void this.start(this.renderer, section);
  }

  protected goTo(event: Event, id: string, offsetY: number): void {
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    gsap.to(window, {
      duration: this.reducedMotion ? 0 : 1.2,
      scrollTo: { y: target, offsetY },
      ease: 'power3.inOut',
    });
  }

  private pinToScroll(section: HTMLElement): void {
    const { state } = this.renderer!;
    section.classList.add('is-pinned');
    this.ctx = gsap.context(() => {
      gsap
        .timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            trigger: section,
            start: 'top top',
            end: '+=130%',
            pin: true,
            scrub: 0.6,
            anticipatePin: 1,
          },
          onUpdate: () => this.renderer?.invalidate(),
        })
        .to(this.copy().nativeElement, { autoAlpha: 0, y: -40, duration: 0.2 }, 0.02)
        .to(state, { view: 1, duration: 0.55, ease: 'power2.inOut' }, 0)
        .fromTo(state, { route: 0 }, { route: 1, duration: 0.5 }, 0.36)
        .fromTo(
          this.route().nativeElement,
          { autoAlpha: 0, y: 24 },
          { autoAlpha: 1, y: 0, duration: 0.16, ease: 'power2.out' },
          0.42,
        )
        .to({}, { duration: 0.1 });
    }, section);
  }

  private async start(renderer: TerrainRenderer, section: HTMLElement): Promise<void> {
    try {
      const heights = await loadTerrain(this.abort.signal);
      renderer.onFrame = () => this.placeAltitude();
      if (this.reducedMotion) Object.assign(renderer.state, { rise: 1, route: 1 });
      renderer.setTerrain(heights);
    } catch (error) {
      if (this.abort.signal.aborted) return;
      console.warn('La intro se muestra sin mapa:', error);
      this.removeMap(section);
      return;
    }

    if (!this.reducedMotion) {
      gsap.to(renderer.state, {
        rise: 1,
        duration: 2.4,
        ease: 'power2.out',
        onUpdate: () => renderer.invalidate(),
      });
    }
    section.addEventListener('pointermove', this.onPointerMove, { signal: this.abort.signal });
    section.addEventListener('pointerleave', this.onPointerLeave, { signal: this.abort.signal });
  }

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (event.pointerType === 'touch' || !this.renderer) return;
    const box = this.canvas().nativeElement.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const hit = this.renderer.pick(x, y);
    this.reading = hit && hit.meters;
    this.follow(hit?.x, hit?.y, (x / box.width) * 2 - 1, (y / box.height) * 2 - 1);
  };

  private readonly onPointerLeave = (): void => {
    this.reading = null;
    this.follow();
  };

  /** Lleva la lente (y un poco la cámara) hacia el cursor; sin él, vuelve al Teide. */
  private follow(
    lensX = TENERIFE.summit[0],
    lensY = TENERIFE.summit[1],
    tiltX = 0,
    tiltY = 0,
  ): void {
    const { renderer } = this;
    if (!renderer) return;
    const still = this.reducedMotion;
    gsap.to(renderer.state, {
      lensX,
      lensY,
      tiltX: still ? 0 : tiltX,
      tiltY: still ? 0 : tiltY,
      duration: still ? 0 : 0.6,
      ease: 'power3.out',
      overwrite: 'auto',
      onUpdate: () => renderer.invalidate(),
    });
  }

  private placeAltitude(): void {
    const { renderer, reading } = this;
    if (!renderer) return;
    const { state } = renderer;
    const label = this.altitude().nativeElement;
    const at =
      reading === null
        ? renderer.project(TENERIFE.summit[0], TENERIFE.summit[1])
        : renderer.project(state.lensX, state.lensY);
    if (!at) return;
    label.textContent = reading === null ? SUMMIT_LABEL : `${Math.round(reading / 10) * 10} m`;
    label.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    label.style.opacity = String(Math.max(0, state.rise * 3 - 2) * Math.max(0, 1 - state.view * 4));
  }

  private removeMap(section: HTMLElement): void {
    this.ctx?.revert();
    this.renderer?.destroy();
    this.renderer = null;
    section.classList.remove('has-map', 'is-pinned');
    ScrollTrigger.refresh();
  }

  ngOnDestroy(): void {
    this.abort.abort();
    this.ctx?.revert();
    if (this.renderer) gsap.killTweensOf(this.renderer.state);
    this.renderer?.destroy();
  }
}
