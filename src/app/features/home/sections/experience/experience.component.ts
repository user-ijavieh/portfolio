import { Component, ElementRef, OnDestroy, viewChild } from '@angular/core';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { PLACES, PlaceId } from '../../../../shared/terrain/places';
import { toCell } from '../../../../shared/terrain/terrain';
import { Room, Shot, TerrainRenderer } from '../../../../shared/terrain/terrain-renderer';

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

/** En pantallas altas, cuánto terreno se ve a lo ancho (la malla mide 1). */
const TALL_WIDTH = 0.34;
/** Alto de la cabecera y de la etiqueta del lugar con su tallo, en px. */
const HEADER = 72;
const MARKER = 48;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = gsap.parseEase('power1.inOut');

/**
 * Experiencia: la trayectoria contada como un vuelo sobre la isla.
 *
 * No tiene mapa propio: sigue sobre el de la intro, que se queda fijo detrás. El
 * texto va a un lado o, en pantallas altas, debajo. Sin relieve o con movimiento
 * reducido queda la lista.
 */
@Component({
  selector: 'app-experience',
  templateUrl: './experience.component.html',
  styleUrl: './experience.component.scss',
})
export class ExperienceComponent implements OnDestroy {
  private readonly journey = viewChild.required<ElementRef<HTMLElement>>('journey');
  private readonly markers = viewChild.required<ElementRef<HTMLElement>>('markers');
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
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

  /** El mapa de la intro, mientras se vuela sobre él. */
  private map: TerrainRenderer | null = null;
  /** En pantallas altas, el hueco que deja el texto de cada puesto, de 0 a 1. */
  private rooms: Room[] = [];
  private resize?: ResizeObserver;
  private ctx?: gsap.Context;

  /**
   * Lo que anima el scroll, todo de 0 a 1. `arrival` lleva de la vista de la
   * intro al primer lugar y cada `legs`, de un lugar al siguiente. Cada tramo
   * tiene su valor para que dé igual en qué orden se actualicen al saltar.
   */
  private readonly flight = { arrival: 0 };
  private readonly legs = this.jobs.slice(1).map(() => ({ done: 0 }));

  get journeyElement(): HTMLElement {
    return this.journey().nativeElement;
  }

  /** Prepara el recorrido sobre el mapa de la intro. */
  open(map: TerrainRenderer): void {
    this.map = map;
    this.journeyElement.classList.add('has-map');
    map.director = (intro) => this.direct(intro);
    map.onFrame.add(this.placeMarkers);
    if (!map.tall) return;
    this.resize = new ResizeObserver(() => this.measure());
    this.stopElements.forEach((stop) => this.resize!.observe(stop.querySelector('.stop-body')!));
  }

  /** Vuelve a la lista. */
  close(): void {
    this.ctx?.revert();
    this.ctx = undefined;
    this.resize?.disconnect();
    if (this.map) {
      this.map.director = null;
      this.map.departure = 0;
      this.map.onFrame.delete(this.placeMarkers);
      this.map = null;
    }
    this.journeyElement.classList.remove('has-map');
  }

  private get stopElements(): HTMLElement[] {
    return Array.from(this.stops().nativeElement.children) as HTMLElement[];
  }

  private measure(): void {
    const box = (element: Element) => element.getBoundingClientRect();
    this.rooms = this.stopElements.map((stop, i) => {
      const frame = box(stop.querySelector('.stop-frame')!);
      const body = box(stop.querySelector('.stop-body')!);
      // El primero lleva encima el título de la sección.
      const title = i ? 0 : box(this.title().nativeElement).bottom - box(stop).top;
      return {
        top: (Math.max(HEADER, title) + MARKER) / frame.height,
        bottom: (body.top - frame.top) / frame.height,
      };
    });
    this.map?.invalidate();
  }

  /** Liga el vuelo al scroll. Va después de fijar la intro. */
  fly(): void {
    if (!this.map) return;
    const { flight, stopElements: stops } = this;
    const { tall } = this.map;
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
            trigger: stops[0],
            start: 'top bottom',
            end: 'top 8%',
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
              start: 'top 90%',
              end: 'top 12%',
              scrub: 0.8,
            },
          },
        );
      });

      // En pantallas altas, el título aparece casi en su sitio: si no, cruzaría la isla.
      const title = this.title().nativeElement;
      if (tall && title.offsetTop > stops[0].offsetTop) {
        gsap.fromTo(
          title,
          { opacity: 0 },
          {
            opacity: 1,
            ease: 'none',
            scrollTrigger: { trigger: stops[0], start: 'top 22%', end: 'top 3%', scrub: true },
          },
        );
      }

      // El texto comparte sitio con el mapa: se apaga en los vuelos. En pantallas
      // altas, antes de subir hasta donde está el lugar.
      const [enter, entered] = tall ? ['top 40%', 'top 6%'] : ['top 55%', 'top 18%'];
      const [leave, left] = tall ? ['bottom 99%', 'bottom 84%'] : ['bottom 85%', 'bottom 50%'];
      stops.forEach((stop, i) => {
        const body = stop.querySelector('.stop-body');
        gsap.fromTo(
          body,
          { opacity: 0 },
          {
            opacity: 1,
            ease: 'none',
            scrollTrigger: { trigger: stop, start: enter, end: entered, scrub: true },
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
            scrollTrigger: { trigger: stop, start: leave, end: left, scrub: true },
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
    if (!this.map!.tall) return { ...base, shiftX: 0.36, shiftY: -0.08, floor: 1 };
    // El lugar queda en medio del hueco que hay entre la cabecera y su texto.
    const { top, bottom } = this.rooms[index] ?? { top: 0.15, bottom: 0.5 };
    const dist = (TALL_WIDTH * 2) / this.map!.aspect;
    const pitch = angle.pitch + 0.15;
    return { ...base, dist, pitch, shiftX: 0, shiftY: 1 - (top + bottom), floor: bottom };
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
      floor: mix(a.floor, b.floor, t),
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
    this.close();
  }
}
