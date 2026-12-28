import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  effect,
  inject,
  output,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { ScrollService } from '../../../../core/services/scroll.service';
import { ThemeService } from '../../../../core/services/theme.service';
import { Legends } from './legends';
import { PLACES } from '../../../../shared/terrain/places';
import { TENERIFE } from '../../../../shared/terrain/tenerife';
import { loadTerrain, toCell } from '../../../../shared/terrain/terrain';
import { TerrainRenderer, readPalette } from '../../../../shared/terrain/terrain-renderer';

gsap.registerPlugin(ScrollTrigger);

/** Pantallas de scroll que dura el mapa. Se repite en home.component.scss (.is-joined). */
const MAP_SCROLL = 1.3;

/** Alto de la cabecera, en px. */
const HEADER = 72;

const SUMMIT_LABEL = 'Teide, 3715 m';

/**
 * Intro: el relieve de Tenerife en curvas de nivel.
 *
 * El texto está en el HTML y se ve desde el primer momento; el mapa llega
 * después y es un añadido. Sin WebGL2, o si falla la descarga, queda el texto.
 */
@Component({
  selector: 'app-intro',
  imports: [RouterLink],
  templateUrl: './intro.component.html',
  styleUrl: './intro.component.scss',
})
export class IntroComponent implements AfterViewInit, OnDestroy {
  /** Avisa de que no hay relieve y la página tiene que seguir sin él. */
  readonly mapLost = output<void>();

  private readonly scroll = inject(ScrollService);
  private readonly theme = inject(ThemeService);

  private readonly section = viewChild.required<ElementRef<HTMLElement>>('section');
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly legend = viewChild.required<ElementRef<HTMLElement>>('legend');
  private readonly sprite = viewChild.required<ElementRef<HTMLImageElement>>('sprite');
  private readonly altitude = viewChild.required<ElementRef<HTMLElement>>('altitude');
  private readonly copy = viewChild.required<ElementRef<HTMLElement>>('copy');
  private readonly places = viewChild.required<ElementRef<HTMLElement>>('places');
  private readonly route = viewChild.required<ElementRef<HTMLElement>>('route');
  private readonly credit = viewChild.required<ElementRef<HTMLElement>>('credit');

  protected readonly placeList = PLACES;
  private readonly placeCells = PLACES.map((p) => toCell(p.lon, p.lat));

  private readonly abort = new AbortController();
  private readonly reducedMotion = this.scroll.reducedMotion;
  private renderer: TerrainRenderer | null = null;
  private legends?: Legends;
  private ctx?: gsap.Context;
  private resize?: ResizeObserver;
  /** Altitud bajo el cursor; null cuando no está sobre la isla. */
  private reading: number | null = null;
  private measured = { width: 0, height: 0 };

  constructor() {
    effect(() => {
      this.theme.current();
      this.renderer?.setPalette(readPalette(document.documentElement));
    });
  }

  /** El mapa, para que Experiencia pueda seguir volando sobre él. */
  get map(): TerrainRenderer | null {
    return this.reducedMotion ? null : this.renderer;
  }

  /** Alto de la pantalla, sin contar lo que crece al esconderse la barra del navegador. */
  get height(): number {
    return this.section().nativeElement.offsetHeight;
  }

  ngAfterViewInit(): void {
    this.renderer = TerrainRenderer.create(this.canvas().nativeElement);
    if (!this.renderer) return;
    this.renderer.setPalette(readPalette(document.documentElement));

    const section = this.section().nativeElement;
    section.classList.add('has-map');
    this.resize = new ResizeObserver(() => this.measureRoom());
    for (const element of [section, this.copy(), this.route()]) {
      this.resize.observe('nativeElement' in element ? element.nativeElement : element);
    }
    void this.start(this.renderer, section);
  }

  protected goTo(event: Event, id: string): void {
    event.preventDefault();
    this.scroll.toElement(id);
  }

  /**
   * Deja la intro fija mientras la cámara sube a vista de mapa, y después hasta
   * que termine `until`, que pasa por encima.
   */
  pin(until: HTMLElement): void {
    if (!this.map) return;
    const { state } = this.map;
    const section = this.section().nativeElement;
    const caption = [this.route().nativeElement, this.credit().nativeElement];
    section.classList.add('is-pinned');
    this.ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: section,
        start: 'top top',
        endTrigger: until,
        // El alto de la sección no cambia al esconderse la barra del navegador.
        end: () => `bottom ${section.offsetHeight}px`,
        pinSpacing: false,
        pin: true,
        anticipatePin: 1,
      });
      // En esta línea de tiempo, 1 es una pantalla de scroll.
      const length = MAP_SCROLL + 0.35;
      gsap
        .timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            // En número: con 'top top' GSAP le sumaría el tramo del pin de arriba.
            start: 0,
            end: () => `+=${section.offsetHeight * length}`,
            scrub: 0.6,
          },
          onUpdate: () => this.renderer?.invalidate(),
        })
        .to(this.copy().nativeElement, { autoAlpha: 0, y: -40, duration: 0.24 }, 0.02)
        .to(state, { view: 1, duration: 0.65, ease: 'power2.inOut' }, 0)
        .fromTo(state, { route: 0 }, { route: 1, duration: 0.59 }, 0.43)
        .fromTo(
          caption,
          { autoAlpha: 0, y: 24 },
          { autoAlpha: 1, y: 0, duration: 0.19, ease: 'power2.out' },
          0.5,
        )
        // Antes de que la cámara baje, el texto de la ruta se retira.
        .to(caption, { autoAlpha: 0, y: -40, duration: 0.3 }, MAP_SCROLL)
        .set({}, {}, length);
    }, section);
    this.measureRoom();
  }

  unpin(): void {
    this.ctx?.revert();
    this.ctx = undefined;
    this.section().nativeElement.classList.remove('is-pinned');
    this.measureRoom();
  }

  /** En pantallas altas, el mapa ocupa lo que queda entre la cabecera y el texto. */
  private measureRoom(): void {
    const { renderer } = this;
    if (!renderer?.tall) return;
    const height = this.canvas().nativeElement.clientHeight;
    const copy = this.copy().nativeElement.offsetTop;
    const route = this.route().nativeElement.offsetTop;
    const pinned = this.section().nativeElement.classList.contains('is-pinned');
    // Los nombres de los lugares se apilan por encima de la isla.
    const names = this.labelHeight() * PLACES.filter((p) => p.label === 'above').length;
    renderer.room.copy = { top: (HEADER + names) / height, bottom: (copy - 20) / height };
    renderer.room.route = pinned
      ? { top: (HEADER + 16) / height, bottom: (route - 20) / height }
      : renderer.room.copy;
    renderer.invalidate();
  }

  private async start(renderer: TerrainRenderer, section: HTMLElement): Promise<void> {
    try {
      const heights = await loadTerrain();
      if (this.abort.signal.aborted) return;
      renderer.onFrame.add(() => this.placeLabels());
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
    if (!this.reducedMotion) {
      this.legends = new Legends(
        renderer,
        await loadTerrain(),
        this.legend().nativeElement,
        this.sprite().nativeElement,
      );
      section.addEventListener('click', this.onClick, { signal: this.abort.signal });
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
    // La única pista de que ahí se esconde algo.
    const wakes = !this.isText(event.target) && this.legends?.at(x, y);
    this.section().nativeElement.style.cursor = wakes ? 'pointer' : '';
    this.follow(hit?.x, hit?.y, (x / box.width) * 2 - 1, (y / box.height) * 2 - 1);
  };

  /** Los textos y sus enlaces no son mapa, aunque lo tengan detrás. */
  private isText(target: EventTarget | null): boolean {
    return !!(target as Element | null)?.closest('a, .intro-copy, .intro-route');
  }

  private readonly onClick = (event: MouseEvent): void => {
    if (this.isText(event.target)) return;
    const box = this.canvas().nativeElement.getBoundingClientRect();
    void this.legends?.wake(event.clientX - box.left, event.clientY - box.top);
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

  /** Coloca las etiquetas HTML sobre el punto del mapa que les toca. */
  private placeLabels(): void {
    const { renderer, reading } = this;
    if (!renderer) return;
    const { state } = renderer;
    const risen = Math.max(0, state.rise * 3 - 2);

    const label = this.altitude().nativeElement;
    label.textContent = reading === null ? SUMMIT_LABEL : `${Math.round(reading / 10) * 10} m`;
    label.style.opacity = String(risen * Math.max(0, 1 - state.view * 4));
    this.moveTo(
      label,
      reading === null
        ? renderer.project(...TENERIFE.summit)
        : renderer.project(state.lensX, state.lensY),
    );

    const places = this.places().nativeElement;
    // En pantallas altas no hay sitio para los nombres y la ruta a la vez.
    const clear = renderer.tall ? state.view * 3 : renderer.departure * 4;
    const shown = risen * Math.max(0, 1 - clear);
    places.style.opacity = String(shown);
    places.style.visibility = shown > 0 ? '' : 'hidden';
    // Más corto en pantallas bajas, para que quepan bajo la cabecera.
    const tall = Math.min(44, window.innerHeight * 0.045);
    const stem = tall + (Math.min(18, tall) - tall) * state.view;
    let ceiling = Infinity;
    this.placeCells.forEach((cell, i) => {
      const item = places.children[i] as HTMLElement;
      const at = renderer.project(...cell);
      if (!at) return;
      this.moveTo(item, at);
      if (PLACES[i].label !== 'above') return;
      // Las etiquetas de lugares cercanos se apilan: cada tallo salva la anterior.
      const length = Math.max(stem, at.y - ceiling);
      item.style.setProperty('--stem', `${length.toFixed(1)}px`);
      ceiling = at.y - length - this.labelHeight();
    });
  }

  /** Alto de las etiquetas apiladas. Solo cambia con el ancho de la ventana, así que se guarda. */
  private labelHeight(): number {
    if (this.measured.width !== window.innerWidth) {
      const label = this.places().nativeElement.querySelector<HTMLElement>(
        '.intro-place:not(.is-beside) a',
      );
      const height = (label?.offsetHeight ?? 0) + 4;
      this.measured = { width: window.innerWidth, height };
    }
    return this.measured.height;
  }

  private moveTo(element: HTMLElement, at: { x: number; y: number } | null): void {
    if (at) element.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
  }

  private removeMap(section: HTMLElement): void {
    this.unpin();
    this.renderer?.destroy();
    this.renderer = null;
    section.classList.remove('has-map');
    this.mapLost.emit();
  }

  ngOnDestroy(): void {
    this.abort.abort();
    this.resize?.disconnect();
    this.ctx?.revert();
    if (this.renderer) gsap.killTweensOf(this.renderer.state);
    this.legends?.destroy();
    this.renderer?.destroy();
  }
}
