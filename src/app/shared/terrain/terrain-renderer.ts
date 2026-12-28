import { TENERIFE } from './tenerife';
import { heightAt } from './terrain';

/** Lo que cambia entre fotogramas. Lo anima GSAP desde el componente. */
export interface TerrainState {
  /** 0 = mapa plano, 1 = relieve levantado. */
  rise: number;
  /** 0 = vista en perspectiva, 1 = vista cenital. */
  view: number;
  /** Parte de la ruta ya dibujada, de 0 a 1. */
  route: number;
  /** Centro de la lente de detalle, en celdas. */
  lensX: number;
  lensY: number;
  /** Desvío de la cámara con el cursor, de -1 a 1. */
  tiltX: number;
  tiltY: number;
}

/** Cuántos puntos forman la sombra que serpentea por el relieve. */
const SHADOW_POINTS = 14;

/** Lo que los legendarios le hacen al mapa. En celdas, salvo donde se indica. */
export interface TerrainEffects {
  /** Isla nueva. `peak` en metros; con radio 0 no existe. */
  isle: { x: number; y: number; radius: number; peak: number };
  /** Silueta bajo el agua. `presence` de 0 a 1; `phase` mueve las ondas. */
  swim: { x: number; y: number; angle: number; presence: number; phase: number };
  /** Onda que se abre en el agua. */
  ripple: { x: number; y: number; radius: number; alpha: number };
  /** Sombra de algo que vuela: puntos x, y, x, y… de la cabeza a la cola. */
  shadow: { points: Float32Array; alpha: number };
  /** Temblor de la cámara, en fracción de pantalla. */
  shake: number;
}

/** Colores del mapa, en RGB de 0 a 1. */
export type Palette = Record<(typeof PALETTE_KEYS)[number], number[]>;

const PALETTE_KEYS = [
  'sea',
  'water',
  'low',
  'high',
  'glow',
  'line',
  'major',
  'coast',
  'route',
  'stop',
] as const;

/** Lee los tokens --map-* (en hexadecimal) del tema activo. */
export function readPalette(element: HTMLElement): Palette {
  const style = getComputedStyle(element);
  const entries = PALETTE_KEYS.map((key) => {
    const hex = parseInt(style.getPropertyValue(`--map-${key}`).trim().slice(1), 16) || 0;
    return [key, [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]];
  });
  return Object.fromEntries(entries) as Palette;
}

/** Un encuadre: a qué celda mira la cámara y desde dónde. */
export interface Shot {
  x: number;
  y: number;
  /** Altura del punto al que mira, en metros. */
  height: number;
  dist: number;
  /** 0 mira al norte; crece hacia el oeste. */
  yaw: number;
  /** 0 a ras de suelo, π/2 desde arriba. */
  pitch: number;
  /** Desplazamiento en pantalla, de -1 a 1. */
  shiftX: number;
  shiftY: number;
  /** Centro de la lente de detalle, si no es el que marca el cursor. */
  lens?: [number, number];
  /**
   * Dónde empieza el texto, de 0 (arriba) a 1 (abajo). El mapa se funde con el
   * fondo al llegar ahí. Con 1 ocupa todo el lienzo.
   */
  floor: number;
}

/** Hueco de la pantalla para la isla: arriba y abajo, de 0 a 1 desde arriba. */
export interface Room {
  top: number;
  bottom: number;
}

/** Pantalla más alta que ancha: el mapa va arriba y el texto debajo, no al lado. */
export const TALL = '(orientation: portrait)';

interface Camera {
  eye: number[];
  right: number[];
  up: number[];
  forward: number[];
  shiftX: number;
  shiftY: number;
  aspect: number;
}

const W = TENERIFE.width;
const H = TENERIFE.height;
const FOCAL = 1 / Math.tan((28 * Math.PI) / 360);
const NEAR = 0.1;
const FAR = 12;
const EXAGGERATION = 3;
const METERS_TO_WORLD = EXAGGERATION / (TENERIFE.cellMeters * W);
const TOP = 3800 * METERS_TO_WORLD;
/** Alto de la franja en la que el mapa se funde con el fondo, en fracción de pantalla. */
const FADE = 0.09;
/** Tamaño de la isla en unidades de mundo (la malla mide 1 de ancho). */
const ISLAND = { width: 0.77, height: 0.65, x: 350, y: 308 };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Ejes de la cámara para un giro y una inclinación. */
function axes(yaw: number, pitch: number): Pick<Camera, 'right' | 'up' | 'forward'> {
  const [sy, cy, sp, cp] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)];
  return {
    right: [cy, 0, -sy],
    up: [-sy * sp, cp, -cy * sp],
    forward: [-sy * cp, -sp, -cy * cp],
  };
}

const COMMON = `#version 300 es
precision highp float;
uniform mat4 uCamera;
uniform highp sampler2D uHeights;
const vec2 SIZE = vec2(${W}.0, ${H}.0);
`;

// La isla nueva: positiva dentro, en metros; fuera, distancia a su costa × -10,
// igual que el resto de la malla. Así basta con quedarse con la mayor de las dos.
const ISLE = `
uniform vec4 uIsle;
float isle(vec2 cell) {
  vec2 d = cell - uIsle.xy;
  float r = length(d);
  if (uIsle.z <= 0.0) return -1e4;
  float a = atan(d.y, d.x);
  float shore = uIsle.z * (1.0 + 0.16 * sin(2.0 * a + 0.6) + 0.1 * sin(5.0 * a + 2.0) + 0.05 * sin(11.0 * a));
  if (r >= shore) return (shore - r) * 10.0;
  float k = 1.0 - r / shore;
  float ridge = 1.0 + 0.12 * sin(7.0 * a + 1.3) * (1.0 - k);
  float crater = max(0.0, 0.17 * uIsle.z - r) * uIsle.w * 0.035;
  return max(4.0, uIsle.w * pow(k, 1.35) * ridge - crater);
}
`;

const TERRAIN_VS = `${COMMON}${ISLE}
uniform float uRise;
uniform ivec2 uGrid;
uniform float uStep;
out vec2 vCell;
void main() {
  vCell = min(vec2(gl_VertexID % uGrid.x, gl_VertexID / uGrid.x) * uStep, SIZE - 1.0);
  float h = max(0.0, max(textureLod(uHeights, (vCell + 0.5) / SIZE, 0.0).r, isle(vCell)));
  vec2 p = (vCell - SIZE * 0.5) / SIZE.x;
  gl_Position = uCamera * vec4(p.x, h * ${METERS_TO_WORLD} * uRise, p.y, 1.0);
}`;

const TERRAIN_FS = `${COMMON}${ISLE}
uniform float uRise;
uniform float uDpr;
uniform vec2 uLens;
uniform vec3 uSea, uWater, uLow, uHigh, uGlow, uLine, uMajor, uCoast;
uniform vec4 uSwim;
uniform float uPhase;
uniform vec4 uRipple;
uniform vec2 uShadow[${SHADOW_POINTS}];
uniform float uShadowAlpha;
uniform vec2 uFloor;
in vec2 vCell;
out vec4 color;

// B-spline bicúbica con cuatro lecturas: sin ella las curvas salen a trazos.
float ground(vec2 cell) {
  vec2 f = fract(cell);
  vec2 i = cell - f + 0.5;
  vec2 g = 1.0 - f;
  vec2 w0 = g * g * g / 6.0;
  vec2 w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
  vec2 w3 = f * f * f / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 s0 = w0 + w1;
  vec2 s1 = w2 + w3;
  vec2 a = (i - 1.0 + w1 / s0) / SIZE;
  vec2 b = (i + 1.0 + w3 / s1) / SIZE;
  return mix(
    mix(texture(uHeights, b).r, texture(uHeights, vec2(a.x, b.y)).r, s0.x),
    mix(texture(uHeights, vec2(b.x, a.y)).r, texture(uHeights, a).r, s0.x),
    s0.y
  );
}

float height(vec2 cell) {
  return max(ground(cell), isle(cell));
}

float ellipse(vec2 p, vec2 center, vec2 radius) {
  return length((p - center) / radius) - 1.0;
}

// Kyogre visto desde arriba, nadando hacia +x: cuerpo, aletas y cola.
float swimmer(vec2 p) {
  p.y = abs(p.y);
  float body = ellipse(p, vec2(2.0, 0.0), vec2(16.0, 7.0));
  float fin = ellipse(vec2(p.x + p.y * 0.45, p.y), vec2(8.0, 14.0), vec2(6.0, 9.0));
  float tail = ellipse(p, vec2(-17.0, 0.0), vec2(8.0, 2.6));
  float fluke = ellipse(vec2(p.x + p.y * 0.5, p.y), vec2(-22.0, 5.0), vec2(3.0, 5.5));
  return min(min(body, fin), min(tail, fluke));
}

// Línea de \`px\` de grosor en cada valor entero de v.
float iso(float v, float px) {
  float d = max(fwidth(v), 1e-5);
  float dist = abs(fract(v - 0.5) - 0.5) / d;
  float w = px * uDpr * 0.5;
  return (1.0 - smoothstep(w - 0.5, w + 0.5, dist)) * (1.0 - smoothstep(0.3, 0.85, d));
}

void main() {
  float h = height(vCell);
  float coast = 1.0 - smoothstep(0.4 * uDpr, 0.4 * uDpr + 1.0, abs(h) / max(fwidth(h), 1e-5));

  // Mar: líneas de agua que se espacian y se apagan al alejarse de la costa.
  float offshore = max(-h, 0.0) / 10.0;
  vec2 toSwimmer = vCell - uSwim.xy;
  float wake = uSwim.w * exp(-dot(toSwimmer, toSwimmer) / 1500.0);
  float waves = max(0.0, offshore + wake * 2.4 * sin(length(toSwimmer) * 0.42 - uPhase));
  // Cerca del borde de la malla se apagan, para que no se vean cortadas.
  vec2 rim = min(vCell, SIZE - vCell);
  float open = smoothstep(4.0, 45.0, min(rim.x, rim.y));
  float water = iso(sqrt(waves * 0.42), 1.0) * step(1.2, offshore);
  float body = 0.0;
  if (uSwim.w > 0.0) {
    float s = sin(uSwim.z);
    float c = cos(uSwim.z);
    vec2 p = vec2(c * toSwimmer.x + s * toSwimmer.y, c * toSwimmer.y - s * toSwimmer.x);
    body = (1.0 - smoothstep(-0.25, 0.2, swimmer(p))) * uSwim.w;
  }
  vec3 sea = mix(uSea, uWater, body * 0.6);
  sea = mix(sea, uWater, water * 0.75 * open * (1.0 - smoothstep(4.0, 68.0, offshore)));
  float ring = distance(vCell, uRipple.xy) - uRipple.z;
  float rings = iso(ring / 7.0, 1.2) * step(-15.0, ring) * step(ring, 1.0);
  sea = mix(sea, uWater, rings * uRipple.w * open);

  // Tierra: sombreado muy bajo y curvas cada 100 y 500 metros.
  vec2 e = vec2(1.0, 0.0);
  vec2 slope = vec2(height(vCell + e.xy) - height(vCell - e.xy), height(vCell + e.yx) - height(vCell - e.yx));
  vec3 n = normalize(vec3(-slope.x, ${(2 * TENERIFE.cellMeters) / EXAGGERATION}, -slope.y));
  float shade = clamp(dot(n, normalize(vec3(-0.6, 0.65, -0.45))), 0.0, 1.0);

  float lens = exp(-pow(distance(vCell, uLens) / 62.0, 2.0) * 1.6);
  vec3 land = mix(uLow, uHigh, shade * shade);
  land = mix(land, uGlow, lens * (0.05 + 0.18 * shade * shade));
  land = mix(land, uLine, iso(h / 20.0, 0.9) * lens * 0.55);
  land = mix(land, uLine, iso(h / 100.0, 1.0) * (0.42 + 0.4 * lens));
  land = mix(land, uMajor, iso(h / 500.0, 1.3) * 0.9);

  // Al levantarse, las curvas aparecen desde la costa hacia la cumbre.
  land = mix(uSea, land, 1.0 - smoothstep(uRise * 4300.0 - 500.0, uRise * 4300.0, h));

  vec3 c = mix(mix(sea, land, step(0.0, h)), uCoast, coast * 0.95);

  // Sombra de lo que pasa volando: más ancha en la cabeza que en la cola.
  float dark = 0.0;
  if (uShadowAlpha > 0.0) {
    for (int i = 0; i < ${SHADOW_POINTS}; i++) {
      vec2 d = (vCell - uShadow[i]) / (12.0 - float(i) * 0.6);
      dark = max(dark, exp(-dot(d, d)));
    }
  }
  c *= 1.0 - dark * uShadowAlpha;
  // Donde empieza el texto, el mapa se funde con el fondo.
  color = vec4(mix(uSea, c, smoothstep(uFloor.x, uFloor.y, gl_FragCoord.y)), 1.0);
}`;

const ROUTE_VS = `${COMMON}
uniform vec2 uViewport;
uniform float uWidth;
layout(location = 0) in vec3 aPrev;
layout(location = 1) in vec3 aPoint;
layout(location = 2) in vec3 aNext;
layout(location = 3) in vec2 aSide;
out vec2 vSide;
vec2 screen(vec4 p) { return p.xy / p.w * uViewport; }
void main() {
  vec4 p = uCamera * vec4(aPoint, 1.0);
  vec2 dir = screen(uCamera * vec4(aNext, 1.0)) - screen(uCamera * vec4(aPrev, 1.0));
  vec2 normal = normalize(vec2(-dir.y, dir.x) + 1e-6);
  p.xy += normal * aSide.x * uWidth / uViewport * p.w;
  p.z -= 0.004 * p.w;
  vSide = aSide;
  gl_Position = p;
}`;

const ROUTE_FS = `${COMMON}
uniform float uProgress;
uniform vec3 uRoute;
uniform float uAlpha;
in vec2 vSide;
out vec4 color;
void main() {
  if (vSide.y > uProgress) discard;
  float edge = 1.0 - smoothstep(1.0 - fwidth(vSide.x) * 1.5, 1.0, abs(vSide.x));
  color = vec4(uRoute, edge * uAlpha);
}`;

const STOP_VS = `${COMMON}
uniform float uProgress;
uniform float uWidth;
layout(location = 0) in vec4 aStop;
void main() {
  gl_Position = uCamera * vec4(aStop.xyz, 1.0);
  gl_Position.z -= 0.006 * gl_Position.w;
  float shown = smoothstep(aStop.w, aStop.w + 0.02, uProgress * 1.02);
  gl_PointSize = max(1.0, uWidth * shown);
  if (shown <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const STOP_FS = `${COMMON}
uniform vec3 uStop;
uniform float uAlpha;
out vec4 color;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float aa = fwidth(r);
  vec3 c = mix(vec3(0.98), uStop, smoothstep(0.52 - aa, 0.52 + aa, r));
  color = vec4(c, (1.0 - smoothstep(1.0 - aa, 1.0, r)) * uAlpha);
}`;

export class TerrainRenderer {
  readonly state: TerrainState = {
    rise: 0,
    view: 0,
    route: 0,
    lensX: TENERIFE.summit[0],
    lensY: TENERIFE.summit[1],
    tiltX: 0,
    tiltY: 0,
  };

  /**
   * Quien dirige la cámara fuera de la intro. En cada fotograma recibe el
   * encuadre de la intro, para poder salir de él sin saltos, y devuelve el suyo.
   */
  director: ((intro: Shot) => Shot) | null = null;

  /** De 0 a 1, cuánto se ha alejado la cámara de la intro. Apaga la ruta. */
  departure = 0;

  /**
   * En pantallas altas, el hueco que deja libre el texto: `copy` con la isla en
   * perspectiva y `route` con la vista de mapa. Lo mide la intro.
   */
  readonly room: { copy: Room; route: Room } = {
    copy: { top: 0.18, bottom: 0.64 },
    route: { top: 0.12, bottom: 0.62 },
  };

  /** Los mueve `legends.ts`. En reposo no cuestan nada. */
  readonly effects: TerrainEffects = {
    isle: { x: 0, y: 0, radius: 0, peak: 0 },
    swim: { x: 0, y: 0, angle: 0, presence: 0, phase: 0 },
    ripple: { x: 0, y: 0, radius: 0, alpha: 0 },
    shadow: { points: new Float32Array(SHADOW_POINTS * 2), alpha: 0 },
    shake: 0,
  };

  /** Se llama después de cada fotograma, con la cámara ya actualizada. */
  readonly onFrame = new Set<() => void>();

  private palette!: Palette;
  private heights?: Float32Array;
  private camera!: Camera;
  private lens: [number, number] = [0, 0];
  private floor = 1;
  /** Puntos de la isla con los que se calcula si cabe en un hueco. */
  private outline: number[][] = [];
  private readonly fits = new Map<string, Pick<Shot, 'dist' | 'shiftX' | 'shiftY'>>();
  private readonly tallScreen = window.matchMedia(TALL);
  private frame = 0;
  private visible = true;
  private draw?: () => void;
  private readonly observers: { disconnect(): void }[] = [];

  /** Devuelve null si el navegador no tiene WebGL2. */
  static create(canvas: HTMLCanvasElement): TerrainRenderer | null {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true });
    return gl && new TerrainRenderer(canvas, gl);
  }

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly gl: WebGL2RenderingContext,
  ) {
    const resize = new ResizeObserver(() => this.invalidate());
    resize.observe(canvas);
    const visibility = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.invalidate();
    });
    visibility.observe(canvas);
    this.observers.push(resize, visibility);
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onRestored);
  }

  setPalette(palette: Palette): void {
    this.palette = palette;
    this.invalidate();
  }

  /** Si el texto va debajo del mapa en vez de a un lado. */
  get tall(): boolean {
    return this.tallScreen.matches;
  }

  get aspect(): number {
    return this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight);
  }

  setTerrain(heights: Float32Array): void {
    this.heights = heights;
    this.outline = [];
    this.fits.clear();
    for (let y = 0; y < H; y += 20) {
      for (let x = 0; x < W; x += 20) {
        if (heightAt(heights, x, y) > 0) this.outline.push(this.toWorld(x, y, 0, 1));
      }
    }
    this.draw = this.build(heights);
    this.invalidate();
  }

  /** Pide un fotograma. Si nada cambia, no se dibuja nada. */
  invalidate(): void {
    if (this.frame || !this.visible || !this.draw) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.render();
    });
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    this.draw = undefined;
    this.observers.forEach((o) => o.disconnect());
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    // Un lienzo opaco sin contexto se pinta de blanco: mejor no enseñarlo.
    this.canvas.style.visibility = 'hidden';
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  /** Dirección en la que se mira desde un punto del lienzo (px CSS). */
  private ray(px: number, py: number): number[] {
    const { right, up, forward, shiftX, shiftY, aspect } = this.camera;
    const nx = (((px / this.canvas.clientWidth) * 2 - 1 - shiftX) * aspect) / FOCAL;
    const ny = (1 - (py / this.canvas.clientHeight) * 2 - shiftY) / FOCAL;
    return forward.map((f, i) => f + right[i] * nx + up[i] * ny);
  }

  /** Celda de mar bajo un punto del lienzo, o null si es tierra o queda fuera. */
  pickSea(px: number, py: number): { x: number; y: number } | null {
    if (!this.heights || !this.camera || this.pick(px, py)) return null;
    if (py > this.floor * this.canvas.clientHeight) return null; // ahí ya no hay mapa
    const { eye } = this.camera;
    const dir = this.ray(px, py);
    if (dir[1] >= 0) return null;
    const t = -eye[1] / dir[1];
    const x = (eye[0] + dir[0] * t) * W + W / 2;
    const y = (eye[2] + dir[2] * t) * W + H / 2;
    return x < 0 || y < 0 || x > W - 1 || y > H - 1 ? null : { x, y };
  }

  /** Celda y altura bajo un punto del lienzo (px CSS), o null si es mar. */
  pick(px: number, py: number): { x: number; y: number; meters: number } | null {
    if (!this.heights || !this.camera) return null;
    const { eye } = this.camera;
    const dir = this.ray(px, py);
    if (dir[1] >= 0) return null;

    const from = (TOP - eye[1]) / dir[1];
    const to = -eye[1] / dir[1];
    for (let i = 0; i <= 120; i++) {
      const t = lerp(from, to, i / 120);
      const x = (eye[0] + dir[0] * t) * W + W / 2;
      const y = (eye[2] + dir[2] * t) * W + H / 2;
      if (x < 0 || y < 0 || x > W - 1 || y > H - 1) continue;
      const meters = heightAt(this.heights, x, y);
      if (meters > 0 && eye[1] + dir[1] * t <= meters * METERS_TO_WORLD) return { x, y, meters };
    }
    return null;
  }

  /**
   * Posición en el lienzo (px CSS) de una celda, sobre el terreno o a los metros
   * que se indiquen. `depth` es la distancia a la cámara, para escalar.
   */
  project(x: number, y: number, meters?: number): { x: number; y: number; depth: number } | null {
    if (!this.heights || !this.camera) return null;
    const { eye, right, up, forward, shiftX, shiftY, aspect } = this.camera;
    const world = this.toWorld(x, y);
    if (meters !== undefined) world[1] = meters * METERS_TO_WORLD * this.state.rise;
    const rel = world.map((v, i) => v - eye[i]);
    const depth = dot(rel, forward);
    const nx = (dot(rel, right) * FOCAL) / aspect / depth + shiftX;
    const ny = (dot(rel, up) * FOCAL) / depth + shiftY;
    return {
      x: ((nx + 1) / 2) * this.canvas.clientWidth,
      y: ((1 - ny) / 2) * this.canvas.clientHeight,
      depth,
    };
  }

  private toWorld(x: number, y: number, lift = 0, rise = this.state.rise): number[] {
    const meters = Math.max(0, heightAt(this.heights!, x, y)) + lift;
    return [(x - W / 2) / W, meters * METERS_TO_WORLD * rise, (y - H / 2) / W];
  }

  /**
   * En pantallas altas la isla se mira más desde arriba, para que gane alto, y se
   * ajusta al hueco que deja el texto, sea cual sea el móvil.
   */
  private tallShot(aspect: number): Shot {
    const { view, tiltX, tiltY } = this.state;
    const { copy, route } = this.room;
    const start = { yaw: -0.42, pitch: 0.72 };
    const end = { yaw: 0, pitch: Math.PI / 2 };
    const from = this.fit(start.yaw, start.pitch, aspect, copy, 0.84);
    const to = this.fit(end.yaw, end.pitch, aspect, route, 0.88);
    const nudge = -0.1; // a la derecha hace falta sitio para un nombre
    return {
      x: ISLAND.x,
      y: ISLAND.y,
      height: 0,
      dist: lerp(from.dist, to.dist, view),
      yaw: lerp(start.yaw, end.yaw, view) + tiltX * 0.09 * (1 - view),
      pitch: lerp(start.pitch, end.pitch, view) + tiltY * 0.05 * (1 - view),
      shiftX: lerp(from.shiftX + nudge, to.shiftX, view),
      shiftY: lerp(from.shiftY, to.shiftY, view) + this.effects.shake,
      floor: lerp(copy.bottom, route.bottom, view) + FADE,
    };
  }

  /**
   * Encuadre con el que la isla llena un hueco sin salirse, centrada en él. Solo
   * cambia con el tamaño de la pantalla, así que se guarda.
   */
  private fit(
    yaw: number,
    pitch: number,
    aspect: number,
    room: Room,
    width: number,
  ): Pick<Shot, 'dist' | 'shiftX' | 'shiftY'> {
    const key = [yaw, aspect, room.top, room.bottom].join();
    const known = this.fits.get(key);
    if (known) return known;
    if (this.fits.size > 8) this.fits.clear();

    const { right, up, forward } = axes(yaw, pitch);
    const target = [(ISLAND.x - W / 2) / W, 0, (ISLAND.y - H / 2) / W];
    const points = this.outline.map((p) => {
      const rel = p.map((v, i) => v - target[i]);
      return [(dot(rel, right) * FOCAL) / aspect, dot(rel, up) * FOCAL, dot(rel, forward)];
    });
    const extent = (axis: 0 | 1, dist: number) => {
      const at = points.map((p) => p[axis] / (dist + p[2]));
      return [Math.min(...at), Math.max(...at)];
    };
    const height = (room.bottom - room.top) * 2;
    let [near, far] = [1, 12];
    for (let i = 0; i < 18; i++) {
      const dist = (near + far) / 2;
      const [x0, x1] = extent(0, dist);
      const [y0, y1] = extent(1, dist);
      if (x1 - x0 <= width * 2 && y1 - y0 <= height) far = dist;
      else near = dist;
    }
    const [x0, x1] = extent(0, far);
    const [y0, y1] = extent(1, far);
    const fit = {
      dist: far,
      shiftX: -(x0 + x1) / 2,
      shiftY: 1 - (room.top + room.bottom) - (y0 + y1) / 2,
    };
    this.fits.set(key, fit);
    return fit;
  }

  private introShot(aspect: number): Shot {
    if (this.tall) return this.tallShot(aspect);
    const { view, tiltX, tiltY } = this.state;
    // Fracción de la pantalla que ocupa la isla y hueco que se deja para el texto.
    // En un móvil en horizontal la cabecera tapa más: la isla baja.
    const start = { w: 0.8, h: 1.5, x: 0.29, y: this.canvas.clientHeight < 520 ? 0 : 0.2 };
    const end = { w: 0.55, h: 0.76, x: 0.3, y: -0.05 };
    const fit = (f: { w: number; h: number }) =>
      Math.max((ISLAND.width * FOCAL) / (2 * aspect * f.w), (ISLAND.height * FOCAL) / (2 * f.h));

    return {
      x: ISLAND.x,
      y: ISLAND.y,
      height: (0.02 * (1 - view)) / METERS_TO_WORLD,
      dist: lerp(fit(start), fit(end), view),
      yaw: lerp(-0.3, 0, view) + tiltX * 0.09 * (1 - view),
      pitch: lerp(0.3, Math.PI / 2, view) + tiltY * 0.05 * (1 - view),
      shiftX: lerp(start.x, end.x, view),
      shiftY: lerp(start.y, end.y, view) + this.effects.shake,
      floor: 1,
    };
  }

  private updateCamera(): Camera {
    const { aspect } = this;
    const intro = this.introShot(aspect);
    const shot = this.director?.(intro) ?? intro;
    const { x, y, height, dist, yaw, pitch, shiftX, shiftY } = shot;
    this.lens = shot.lens ?? [this.state.lensX, this.state.lensY];
    this.floor = shot.floor;
    const target = [(x - W / 2) / W, height * METERS_TO_WORLD, (y - H / 2) / W];
    const { right, up, forward } = axes(yaw, pitch);
    return {
      eye: target.map((v, i) => v - forward[i] * dist),
      right,
      up,
      forward,
      shiftX,
      shiftY,
      aspect,
    };
  }

  private cameraMatrix(): Float32Array {
    const { eye, right, up, forward, shiftX, shiftY, aspect } = this.camera;
    const a = (FAR + NEAR) / (FAR - NEAR);
    const b = (-2 * FAR * NEAR) / (FAR - NEAR);
    const m = new Float32Array(16);
    for (let i = 0; i < 3; i++) {
      m[i * 4] = (right[i] * FOCAL) / aspect + forward[i] * shiftX;
      m[i * 4 + 1] = up[i] * FOCAL + forward[i] * shiftY;
      m[i * 4 + 2] = forward[i] * a;
      m[i * 4 + 3] = forward[i];
    }
    const ez = dot(eye, forward);
    m[12] = (-dot(eye, right) * FOCAL) / aspect - ez * shiftX;
    m[13] = -dot(eye, up) * FOCAL - ez * shiftY;
    m[14] = -ez * a + b;
    m[15] = -ez;
    return m;
  }

  private render(): void {
    const { canvas, gl } = this;
    if (!this.draw || !canvas.clientWidth || gl.isContextLost()) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(canvas.clientWidth * dpr);
    const height = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    this.camera = this.updateCamera();
    gl.viewport(0, 0, width, height);
    this.draw();
    this.onFrame.forEach((listener) => listener());
  }

  /** Sube la geometría a la GPU y devuelve la función que dibuja un fotograma. */
  private build(heights: Float32Array): () => void {
    const { gl, state } = this;

    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, W, H, 0, gl.RED, gl.FLOAT, heights);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    // Terreno
    const step = this.canvas.clientWidth < 768 ? 3 : 2;
    const cols = Math.ceil((W - 1) / step) + 1;
    const rows = Math.ceil((H - 1) / step) + 1;
    const index = new Uint32Array((cols - 1) * (rows - 1) * 6);
    for (let y = 0, k = 0; y < rows - 1; y++) {
      for (let x = 0; x < cols - 1; x++) {
        const i = y * cols + x;
        index.set([i, i + cols, i + 1, i + 1, i + cols, i + cols + 1], k);
        k += 6;
      }
    }
    const terrain = this.program(TERRAIN_VS, TERRAIN_FS);
    const terrainVao = gl.createVertexArray();
    gl.bindVertexArray(terrainVao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);

    // Ruta: una cinta con dos vértices por punto
    const flat = TENERIFE.route;
    const points: number[][] = [];
    for (let i = 0; i < flat.length; i += 2) points.push(this.toWorld(flat[i], flat[i + 1], 25, 1));

    const along = [0];
    for (let i = 1; i < points.length; i++) {
      const [p, q] = [points[i - 1], points[i]];
      along.push(along[i - 1] + Math.hypot(q[0] - p[0], q[2] - p[2]));
    }
    const total = along[along.length - 1];
    const ribbon = points.flatMap((p, i) => {
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(points.length - 1, i + 1)];
      const t = along[i] / total;
      return [...prev, ...p, ...next, -1, t, ...prev, ...p, ...next, 1, t];
    });
    const route = this.program(ROUTE_VS, ROUTE_FS);
    const routeVao = this.attributes(ribbon, [3, 3, 3, 2]);

    const stops = TENERIFE.stops.flatMap((i) => [...points[i], along[i] / total]);
    const stop = this.program(STOP_VS, STOP_FS);
    const stopVao = this.attributes(stops, [4]);

    gl.enable(gl.DEPTH_TEST);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    return () => {
      const camera = this.cameraMatrix();
      const dpr = this.canvas.width / this.canvas.clientWidth;
      const { palette } = this;
      gl.clearColor(palette.sea[0], palette.sea[1], palette.sea[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // Bajo el texto no hay mapa: esas filas ni se calculan.
      const { width, height } = this.canvas;
      const dark = Math.round(height * Math.max(0, 1 - this.floor));
      gl.scissor(0, dark, width, height - dark);
      gl.enable(gl.SCISSOR_TEST);

      gl.useProgram(terrain.id);
      gl.bindVertexArray(terrainVao);
      gl.uniformMatrix4fv(terrain.at('uCamera'), false, camera);
      gl.uniform1f(terrain.at('uRise'), state.rise);
      gl.uniform2i(terrain.at('uGrid'), cols, rows);
      gl.uniform1f(terrain.at('uStep'), step);
      gl.uniform1f(terrain.at('uDpr'), dpr);
      gl.uniform2f(terrain.at('uLens'), ...this.lens);
      const { isle, swim, ripple, shadow } = this.effects;
      gl.uniform4f(terrain.at('uIsle'), isle.x, isle.y, isle.radius, isle.peak);
      gl.uniform4f(terrain.at('uSwim'), swim.x, swim.y, swim.angle, swim.presence);
      gl.uniform1f(terrain.at('uPhase'), swim.phase);
      gl.uniform4f(terrain.at('uRipple'), ripple.x, ripple.y, ripple.radius, ripple.alpha);
      gl.uniform2fv(terrain.at('uShadow'), shadow.points);
      gl.uniform1f(terrain.at('uShadowAlpha'), shadow.alpha);
      // Sin texto debajo, la franja queda fuera del lienzo y no se nota.
      gl.uniform2f(terrain.at('uFloor'), dark || -2, dark ? dark + height * FADE : -1);
      gl.uniform3fv(terrain.at('uSea'), palette.sea);
      gl.uniform3fv(terrain.at('uWater'), palette.water);
      gl.uniform3fv(terrain.at('uLow'), palette.low);
      gl.uniform3fv(terrain.at('uHigh'), palette.high);
      gl.uniform3fv(terrain.at('uGlow'), palette.glow);
      gl.uniform3fv(terrain.at('uLine'), palette.line);
      gl.uniform3fv(terrain.at('uMajor'), palette.major);
      gl.uniform3fv(terrain.at('uCoast'), palette.coast);
      gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_INT, 0);
      gl.disable(gl.SCISSOR_TEST);

      const alpha = Math.max(0, 1 - this.departure * 3);
      if (state.route <= 0 || alpha <= 0) return;
      gl.enable(gl.BLEND);
      gl.useProgram(route.id);
      gl.bindVertexArray(routeVao);
      gl.uniformMatrix4fv(route.at('uCamera'), false, camera);
      gl.uniform2f(route.at('uViewport'), this.canvas.width, this.canvas.height);
      gl.uniform1f(route.at('uWidth'), 3.4 * dpr);
      gl.uniform1f(route.at('uProgress'), state.route);
      gl.uniform3fv(route.at('uRoute'), palette.route);
      gl.uniform1f(route.at('uAlpha'), alpha);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, points.length * 2);

      gl.useProgram(stop.id);
      gl.bindVertexArray(stopVao);
      gl.uniformMatrix4fv(stop.at('uCamera'), false, camera);
      gl.uniform1f(stop.at('uWidth'), 13 * dpr);
      gl.uniform1f(stop.at('uProgress'), state.route);
      gl.uniform3fv(stop.at('uStop'), palette.stop);
      gl.uniform1f(stop.at('uAlpha'), alpha);
      gl.drawArrays(gl.POINTS, 0, TENERIFE.stops.length);
      gl.disable(gl.BLEND);
    };
  }

  private attributes(data: number[], sizes: number[]): WebGLVertexArrayObject {
    const { gl } = this;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    const stride = sizes.reduce((a, b) => a + b) * 4;
    let offset = 0;
    sizes.forEach((size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride, offset);
      offset += size * 4;
    });
    return vao;
  }

  private program(vertex: string, fragment: string) {
    const { gl } = this;
    const id = gl.createProgram();
    const sources: [number, string][] = [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ];
    for (const [type, source] of sources) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader no válido');
      }
      gl.attachShader(id, shader);
    }
    gl.linkProgram(id);
    if (!gl.getProgramParameter(id, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error(gl.getProgramInfoLog(id) ?? 'Programa no válido');
    }
    const cache = new Map<string, WebGLUniformLocation | null>();
    const at = (name: string) => {
      if (!cache.has(name)) cache.set(name, gl.getUniformLocation(id, name));
      return cache.get(name)!;
    };
    return { id, at };
  }

  private readonly onLost = (event: Event): void => {
    event.preventDefault();
    this.draw = undefined;
    this.canvas.style.visibility = 'hidden';
  };

  private readonly onRestored = (): void => {
    if (!this.heights) return;
    this.canvas.style.visibility = '';
    this.setTerrain(this.heights);
  };
}
