import { Component, ElementRef, OnDestroy, effect, inject, viewChild } from '@angular/core';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { ThemeService } from '../../../../core/services/theme.service';
import { PLACES, PlaceId } from '../../../../shared/terrain/places';
import { loadTerrain, toCell } from '../../../../shared/terrain/terrain';
import { Shot, TerrainRenderer, readPalette } from '../../../../shared/terrain/terrain-renderer';

gsap.registerPlugin(ScrollTrigger);

interface Job {
  place: PlaceId;
  period: string;
  role: string;
  context: string;
  description: string;
  tags: string[];
}

/** Desde dónde se mira cada lugar: siempre con el mar detrás del texto. */
const ANGLES: Record<PlaceId, Pick<Shot, 'yaw' | 'pitch' | 'dist'>> = {
  tech: { yaw: 2.75, pitch: 0.42, dist: 0.62 },
  stv: { yaw: 2.35, pitch: 0.45, dist: 0.62 },
  ies: { yaw: -0.6, pitch: 0.45, dist: 0.7 },
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = gsap.parseEase('power1.inOut');

/**
 * Experiencia: la trayectoria contada como un vuelo sobre la isla.
 *
 * En pantallas anchas no tiene mapa propio: sigue sobre el de la intro, que se
 * queda fijo detrás. En el móvil sí, porque los textos pasan por debajo de él.
 * Sin relieve o con movimiento reducido queda la lista.
 */
@Component({
  selector: 'app-experience',
  templateUrl: './experience.component.html',
  styleUrl: './experience.component.scss',
})
export class ExperienceComponent implements OnDestroy {
  private readonly theme = inject(ThemeService);

  private readonly journey = viewChild.required<ElementRef<HTMLElement>>('journey');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly markers = viewChild.required<ElementRef<HTMLElement>>('markers');
  private readonly stops = viewChild.required<ElementRef<HTMLElement>>('stops');

  jobs: Job[] = [
    {
      place: 'tech',
      period: 'Desde nov. de 2026',
      role: 'Becario en PMO',
      context: 'Tech Universidad',
      description:
        'Analizo tareas del equipo y desarrollo pequeñas aplicaciones que las resuelven: de una hoja de Excel a un ejecutable que hace el trabajo solo, o un generador de presentaciones.',
      tags: ['.NET', 'Azure', 'Angular'],
    },
    {
      place: 'stv',
      period: 'Feb. – ago. de 2026',
      role: 'Desarrollador',
      context: 'STV Canarias',
      description:
        'Desarrollé un sistema de rutas dinámicas con IA y un asistente virtual con un MCP propio sobre LibreChat, en trato directo con el cliente.',
      tags: ['TypeScript', 'Angular', 'React', 'NestJS'],
    },
    {
      place: 'ies',
      period: 'Sept. de 2024 – mayo de 2026',
      role: 'Estudiante de DAW',
      context: 'IES Domingo Pérez Minik',
      description:
        'Ciclo Superior en Desarrollo de Aplicaciones Web. Base formativa en desarrollo web.',
      tags: [],
    },
  ];

  private readonly cells = this.jobs.map(({ place }) => {
    const { lon, lat } = PLACES.find((p) => p.id === place)!;
    return toCell(lon, lat);
  });

  /** El mapa propio del móvil. Se crea una vez y se reaprovecha. */
  private own: TerrainRenderer | null = null;
  /** El mapa sobre el que se vuela ahora: el propio o el de la intro. */
  private map: TerrainRenderer | null = null;
  private joined = false;
  private ctx?: gsap.Context;
  private destroyed = false;

  /**
   * Lo que anima el scroll, todo de 0 a 1. `arrival` lleva de la vista de la
   * intro al primer lugar y cada `legs`, de un lugar al siguiente. Cada tramo
   * tiene su valor para que dé igual en qué orden se actualicen al saltar.
   */
  private readonly flight = { arrival: 0 };
  private readonly legs = this.jobs.slice(1).map(() => ({ done: 0 }));

  constructor() {
    effect(() => {
      this.theme.current();
      this.own?.setPalette(readPalette(document.documentElement));
    });
  }

  get journeyElement(): HTMLElement {
    return this.journey().nativeElement;
  }

  /** Prepara el recorrido. Con `shared`, sobre ese mapa; sin él, sobre uno propio. */
  open(shared: TerrainRenderer | null): void {
    this.joined = !!shared;
    this.map = shared ?? this.ownMap();
    if (!this.map) return;
    this.journeyElement.classList.add('has-map');
    this.journeyElement.classList.toggle('is-joined', this.joined);
    this.map.director = (intro) => this.direct(intro);
    this.map.onFrame.add(this.placeMarkers);
  }

  /** Vuelve a la lista. */
  close(): void {
    this.ctx?.revert();
    this.ctx = undefined;
    if (this.map) {
      this.map.director = null;
      this.map.departure = 0;
      this.map.onFrame.delete(this.placeMarkers);
      this.map = null;
    }
    this.journeyElement.classList.remove('has-map', 'is-joined');
  }

  private ownMap(): TerrainRenderer | null {
    if (this.own) return this.own;
    const renderer = TerrainRenderer.create(this.canvas().nativeElement);
    if (!renderer) return null;
    this.own = renderer;
    renderer.setPalette(readPalette(document.documentElement));
    Object.assign(renderer.state, { rise: 1, view: 1 });
    // Si falla, la intro también se entera y la portada cierra las dos.
    loadTerrain().then(
      (heights) => !this.destroyed && renderer.setTerrain(heights),
      () => undefined,
    );
    return renderer;
  }

  /** Liga el vuelo al scroll. Va después de fijar la intro. */
  fly(): void {
    if (!this.map) return;
    const { flight, joined } = this;
    const stops = Array.from(this.stops().nativeElement.children) as HTMLElement[];
    const onUpdate = () => {
      if (!this.map) return;
      this.map.departure = flight.arrival;
      this.map.invalidate();
    };

    this.ctx = gsap.context(() => {
      gsap.fromTo(
        flight,
        { arrival: 0 },
        {
          arrival: 1,
          ease: 'none',
          onUpdate,
          scrollTrigger: {
            trigger: joined ? stops[0] : this.journeyElement,
            start: 'top bottom',
            end: joined ? 'top 8%' : 'top top',
            scrub: 0.8,
          },
        },
      );

      stops.slice(1).forEach((stop, i) => {
        gsap.fromTo(
          this.legs[i],
          { done: 0 },
          {
            done: 1,
            ease: 'none',
            onUpdate,
            scrollTrigger: {
              trigger: stop,
              start: joined ? 'top 90%' : 'top 98%',
              end: joined ? 'top 12%' : 'top 58%',
              scrub: 0.8,
            },
          },
        );
      });

      // Aquí el texto comparte sitio con el mapa: se apaga en los vuelos.
      if (!joined) return;
      stops.forEach((stop, i) => {
        const body = stop.querySelector('.stop-body');
        gsap.fromTo(
          body,
          { opacity: 0 },
          {
            opacity: 1,
            ease: 'none',
            scrollTrigger: { trigger: stop, start: 'top 55%', end: 'top 18%', scrub: true },
          },
        );
        if (i === stops.length - 1) return;
        gsap.fromTo(
          body,
          { opacity: 1 },
          {
            opacity: 0,
            ease: 'none',
            immediateRender: false,
            scrollTrigger: { trigger: stop, start: 'bottom 85%', end: 'bottom 50%', scrub: true },
          },
        );
      });
    });
    onUpdate();
  }

  private shotOf(index: number): Shot {
    const [x, y] = this.cells[index];
    const angle = ANGLES[this.jobs[index].place];
    const base = { ...angle, x, y, height: 250, lens: [x, y] as [number, number] };
    return this.joined
      ? { ...base, shiftX: 0.36, shiftY: -0.08 }
      : { ...base, dist: angle.dist * 0.8, shiftX: 0.1, shiftY: -0.2 };
  }

  /** Por dónde va el vuelo: 0 es el primer lugar, 1 el segundo, 1.5 a medio camino… */
  private get leg(): number {
    return this.legs.reduce((sum, { done }) => sum + ease(done), 0);
  }

  /** Encuadre de este momento. Parte siempre del de la intro, vaya por donde vaya. */
  private direct(intro: Shot): Shot {
    const { arrival } = this.flight;
    const { leg } = this;
    if (arrival <= 0) return intro;
    const from = Math.min(Math.floor(leg), this.jobs.length - 2);
    const along = this.blend(this.shotOf(from), this.shotOf(from + 1), leg - from);
    // A mitad de cada tramo la cámara se eleva.
    const lift = Math.sin(Math.PI * (leg - from));
    along.dist += lift * 0.5;
    along.pitch += lift * 0.2;
    if (arrival >= 1) return along;
    const { state } = this.map!;
    return this.blend({ ...intro, lens: [state.lensX, state.lensY] }, along, ease(arrival));
  }

  private blend(a: Shot, b: Shot, t: number): Shot {
    return {
      x: mix(a.x, b.x, t),
      y: mix(a.y, b.y, t),
      height: mix(a.height, b.height, t),
      dist: mix(a.dist, b.dist, t),
      yaw: mix(a.yaw, b.yaw, t),
      pitch: mix(a.pitch, b.pitch, t),
      shiftX: mix(a.shiftX, b.shiftX, t),
      shiftY: mix(a.shiftY, b.shiftY, t),
      lens: [mix(a.lens![0], b.lens![0], t), mix(a.lens![1], b.lens![1], t)],
    };
  }

  /** Cada nombre se ve solo cuando la cámara está llegando a su sitio. */
  private readonly placeMarkers = (): void => {
    const { map, flight, leg } = this;
    if (!map) return;
    this.cells.forEach(([x, y], i) => {
      const marker = this.markers().nativeElement.children[i] as HTMLElement;
      const at = map.project(x, y);
      if (!at) return;
      const near = 1 - Math.abs(leg - i) * 4;
      const landed = gsap.utils.clamp(0, 1, flight.arrival * 4 - 3);
      marker.style.opacity = String(gsap.utils.clamp(0, 1, near) * landed);
      marker.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    });
  };

  ngOnDestroy(): void {
    this.destroyed = true;
    this.close();
    this.own?.destroy();
  }
}
