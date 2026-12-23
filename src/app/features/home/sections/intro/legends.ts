import { gsap } from 'gsap';

import { TENERIFE } from '../../../../shared/terrain/tenerife';
import { SEA_SCALE, heightAt } from '../../../../shared/terrain/terrain';
import { TerrainRenderer } from '../../../../shared/terrain/terrain-renderer';

/**
 * Los tres legendarios escondidos en el mapa. No salen solos:
 *
 * - Al pulsar el Teide, Rayquaza cruza el cielo y su sombra recorre las laderas.
 * - Al pulsar el mar, Groudon hace nacer una isla; la siguiente vez, Kyogre pasa
 *   nadando bajo el agua y asoma. Se van turnando.
 *
 * Nunca hay dos a la vez, y con movimiento reducido no existen.
 */

type Cell = [number, number];

const SPRITES = 'assets/easter-eggs/pokemon/';
const [SUMMIT_X, SUMMIT_Y] = TENERIFE.summit;
/** Centro de la isla, para saber qué es alejarse de ella. */
const CENTER: Cell = [350, 308];
/** Lo que se considera pulsar el Teide, en celdas alrededor de la cumbre. */
const SUMMIT_REACH = 26;
const ISLE = { radius: 26, smallest: 14, peak: 1000, margin: 58 };

/** Celdas que hay hasta la costa; 0 en tierra. */
const offshore = (heights: Float32Array, x: number, y: number) =>
  Math.max(0, -heightAt(heights, x, y) / SEA_SCALE);

/**
 * Dónde y de qué tamaño puede nacer una isla cerca de un punto del mar. Si queda
 * pegada a la costa se va alejando, y nunca se sale del mapa.
 */
export function isleSpot(
  heights: Float32Array,
  x: number,
  y: number,
): { x: number; y: number; radius: number } | null {
  const clampX = gsap.utils.clamp(ISLE.margin, TENERIFE.width - ISLE.margin);
  const clampY = gsap.utils.clamp(ISLE.margin, TENERIFE.height - ISLE.margin);
  const away = Math.atan2(y - CENTER[1], x - CENTER[0]);
  let best: { x: number; y: number; radius: number } | null = null;
  for (let step = 0; step <= 60; step += 3) {
    const cx = clampX(x + Math.cos(away) * step);
    const cy = clampY(y + Math.sin(away) * step);
    // La costa de la isla nueva se ondula: hay que dejarle un tercio más de sitio.
    const radius = Math.min(ISLE.radius, (offshore(heights, cx, cy) - 5) / 1.3);
    if (!best || radius > best.radius) best = { x: cx, y: cy, radius };
    if (radius >= ISLE.radius) break;
  }
  return best && best.radius >= ISLE.smallest ? best : null;
}

/** Recorrido alrededor de la isla a una distancia fija de la costa. */
export function swimPath(heights: Float32Array, distance: number, points = 72): Cell[] {
  const raw = Array.from({ length: points }, (_, i): Cell => {
    const angle = (i / points) * Math.PI * 2;
    const at = (r: number): Cell => [
      CENTER[0] + Math.cos(angle) * r,
      CENTER[1] + Math.sin(angle) * r,
    ];
    // De fuera hacia dentro, para no colarse en las bahías.
    let r = 420;
    while (r > 0 && offshore(heights, ...at(r)) > distance) r -= 2;
    return at(r);
  });
  // La costa tiene picos; quien nada, no.
  return raw.map((_, i) => {
    const near = [-3, -2, -1, 0, 1, 2, 3].map((k) => raw[(i + k + points) % points]);
    return [0, 1].map((axis) => near.reduce((sum, p) => sum + p[axis], 0) / 7) as Cell;
  });
}

/** Punto del recorrido en un ángulo: 0 es el este, π/2 el sur. */
function along(path: Cell[], angle: number): Cell {
  const at = ((((angle / (Math.PI * 2)) % 1) + 1) % 1) * path.length;
  const [a, b] = [path[Math.floor(at)], path[(Math.floor(at) + 1) % path.length]];
  const t = at % 1;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

export class Legends {
  private show: gsap.core.Timeline | null = null;
  private busy = false;
  private nextAtSea: 'groudon' | 'kyogre' = 'groudon';
  private path?: Cell[];
  /** Dónde está el sprite: celda y metros. `out` es cuánto asoma, de 0 a 1. */
  private readonly actor = { x: 0, y: 0, meters: 0, out: 0, tilt: 0, scale: 1, clip: true };

  constructor(
    private readonly map: TerrainRenderer,
    private readonly heights: Float32Array,
    private readonly holder: HTMLElement,
    private readonly sprite: HTMLImageElement,
  ) {
    map.onFrame.add(this.place);
  }

  /** Qué hay bajo un punto del lienzo que se pueda despertar. */
  at(px: number, py: number): 'summit' | 'sea' | null {
    if (this.map.departure > 0 || this.map.state.rise < 1) return null;
    const land = this.map.pick(px, py);
    if (land) {
      return Math.hypot(land.x - SUMMIT_X, land.y - SUMMIT_Y) < SUMMIT_REACH ? 'summit' : null;
    }
    const sea = this.map.pickSea(px, py);
    return sea && offshore(this.heights, sea.x, sea.y) > 4 ? 'sea' : null;
  }

  async wake(px: number, py: number): Promise<void> {
    const where = this.at(px, py);
    if (!where || this.busy) return;
    this.busy = true;
    try {
      if (where === 'summit') await this.rayquaza();
      else {
        const { x, y } = this.map.pickSea(px, py)!;
        if (this.nextAtSea === 'groudon') {
          this.nextAtSea = 'kyogre';
          await this.groudon(x, y);
        } else {
          this.nextAtSea = 'groudon';
          await this.kyogre(x, y);
        }
      }
    } catch {
      // Sin sprite no hay función; el mapa sigue igual.
    } finally {
      this.rest();
    }
  }

  destroy(): void {
    this.map.onFrame.delete(this.place);
    this.show?.kill();
    this.rest();
  }

  /** Deja el mapa como estaba. */
  private rest(): void {
    const { isle, swim, ripple, shadow } = this.map.effects;
    isle.radius = swim.presence = ripple.alpha = shadow.alpha = this.map.effects.shake = 0;
    this.holder.style.visibility = 'hidden';
    this.show = null;
    this.busy = false;
    this.map.invalidate();
  }

  /** El GIF no se descarga hasta que alguien lo despierta. */
  private async load(name: string): Promise<void> {
    this.sprite.src = `${SPRITES}${name}_NB.gif`;
    await this.sprite.decode();
  }

  /** En el móvil la isla es más pequeña, y ellos también. */
  private size(wide: number): number {
    return window.innerWidth < 768 ? 0.65 : wide;
  }

  private timeline(): gsap.core.Timeline {
    this.show = gsap.timeline({ onUpdate: () => this.map.invalidate() });
    return this.show;
  }

  /** Onda que se abre en el agua desde un punto. */
  private splash(timeline: gsap.core.Timeline, x: number, y: number, at: number): void {
    const { ripple } = this.map.effects;
    timeline
      .set(ripple, { x, y, radius: 0, alpha: 1 }, at)
      .to(ripple, { radius: 62, duration: 1.8, ease: 'power2.out' }, at)
      .to(ripple, { alpha: 0, duration: 1.2, ease: 'power1.in' }, at + 0.6);
  }

  private async groudon(x: number, y: number): Promise<void> {
    const spot = isleSpot(this.heights, x, y);
    if (!spot) return;
    await this.load('Groudon');
    const { effects } = this.map;
    const { isle } = effects;
    const growth = { value: 0 };
    const grow = () => {
      isle.radius = spot.radius * growth.value;
      isle.peak = ISLE.peak * (spot.radius / ISLE.radius) * growth.value ** 1.3;
      this.actor.meters = isle.peak * 0.6; // dentro del cráter, no en el borde
    };
    Object.assign(isle, { x: spot.x, y: spot.y });
    Object.assign(this.actor, {
      x: spot.x,
      y: spot.y,
      out: 0,
      tilt: 0,
      scale: this.size(1),
      clip: true,
    });

    const timeline = this.timeline();
    this.splash(timeline, spot.x, spot.y, 0);
    timeline
      .to(growth, { value: 1, duration: 2.6, ease: 'power2.out', onUpdate: grow }, 0.2)
      .to(effects, { shake: 0.0035, duration: 0.05, ease: 'none', yoyo: true, repeat: 35 }, 0.2)
      .to(this.actor, { out: 1, duration: 0.9, ease: 'back.out(1.2)' }, 1.6)
      .to(this.actor, { out: 0, duration: 0.6, ease: 'power2.in' }, 8)
      .to(growth, { value: 0, duration: 2, ease: 'power2.in', onUpdate: grow }, 8.4);
    this.splash(timeline, spot.x, spot.y, 9.8);
    await timeline;
  }

  private async kyogre(x: number, y: number): Promise<void> {
    await this.load('Kyogre');
    this.path ??= swimPath(this.heights, 36);
    const path = this.path;
    const { swim } = this.map.effects;
    // Por delante de la isla y hacia la izquierda, que es hacia donde mira.
    const route = { angle: -0.45 };
    const follow = () => {
      const [cx, cy] = along(path, route.angle);
      const [nx, ny] = along(path, route.angle + 0.06);
      Object.assign(swim, { x: cx, y: cy, angle: Math.atan2(ny - cy, nx - cx) });
      swim.phase += 0.12;
      Object.assign(this.actor, { x: cx, y: cy, meters: 0 });
    };
    follow();
    Object.assign(this.actor, { out: 0, tilt: 0, scale: this.size(1), clip: true });
    const surface = along(path, 1.3);

    const timeline = this.timeline();
    this.splash(timeline, x, y, 0);
    timeline
      .to(swim, { presence: 1, duration: 1.2, ease: 'sine.out' }, 0.3)
      .to(route, { angle: 1.3, duration: 5.2, ease: 'sine.inOut', onUpdate: follow }, 0.3)
      .to(swim, { presence: 0.35, duration: 0.5 }, 5.4)
      .to(this.actor, { out: 0.8, duration: 0.7, ease: 'back.out(1.6)' }, 5.5) // medio cuerpo
      .to(this.actor, { tilt: 4, duration: 0.9, ease: 'sine.inOut', yoyo: true, repeat: 3 }, 5.9)
      .to(this.actor, { out: 0, duration: 0.6, ease: 'power2.in' }, 9.6)
      .to(swim, { presence: 1, duration: 0.5 }, 9.8)
      .to(route, { angle: 2.1, duration: 3, ease: 'sine.in', onUpdate: follow }, 10)
      .to(swim, { presence: 0, duration: 1.2, ease: 'sine.in' }, 11.8);
    this.splash(timeline, ...surface, 5.5);
    this.splash(timeline, ...surface, 9.9);
    await timeline;
  }

  private async rayquaza(): Promise<void> {
    await this.load('Rayquaza');
    const { shadow } = this.map.effects;
    // De derecha a izquierda, por delante del Teide y ondulando.
    const at = (t: number) => ({
      x: 900 - t * 1250,
      y: 230 + Math.sin(t * Math.PI) * 150 + Math.sin(t * 19) * 16,
      meters: 4300 + Math.sin(t * 13) * 420,
    });
    const flight = { t: 0 };
    const fly = () => {
      const head = at(flight.t);
      const next = at(flight.t + 0.01);
      Object.assign(this.actor, head, { tilt: (next.meters - head.meters) * 0.12 });
      for (let i = 0; i < shadow.points.length / 2; i++) {
        const part = at(flight.t - i * 0.007);
        shadow.points[i * 2] = part.x + 14; // el sol entra por la izquierda
        shadow.points[i * 2 + 1] = part.y + 10;
      }
    };
    fly();
    Object.assign(this.actor, { out: 1, scale: this.size(1.5), clip: false });
    const timeline = this.timeline();
    timeline
      .to(shadow, { alpha: 0.42, duration: 0.6 }, 0)
      .to(flight, { t: 1, duration: 6.5, ease: 'none', onUpdate: fly }, 0)
      .to(shadow, { alpha: 0, duration: 0.6 }, 5.9);
    await timeline;
  }

  /** Coloca el sprite sobre su punto del mapa, con los pies en el suelo o el agua. */
  private readonly place = (): void => {
    const { actor, holder, sprite, map } = this;
    if (!this.show) return;
    const at = map.project(actor.x, actor.y, actor.meters);
    if (!at) return;
    const here = Math.max(0, 1 - map.departure * 4);
    holder.style.visibility = actor.out > 0.01 && here > 0 ? 'visible' : 'hidden';
    holder.style.opacity = String(here);
    holder.style.overflow = actor.clip ? 'hidden' : 'visible';
    holder.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    sprite.style.transform = `translateY(${((1 - actor.out) * 100).toFixed(1)}%) rotate(${actor.tilt.toFixed(1)}deg) scale(${actor.scale})`;
  };
}
