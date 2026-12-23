import { TENERIFE } from '../../../../shared/terrain/tenerife';
import { SEA_SCALE } from '../../../../shared/terrain/terrain';
import { TerrainRenderer } from '../../../../shared/terrain/terrain-renderer';
import { Legends, isleSpot, swimPath } from './legends';

const { width, height } = TENERIFE;
const CENTER = [350, 308];
const SHORE = 200;

/** Una isla redonda: en el mar, la distancia a la costa. */
const heights = new Float32Array(width * height).map((_, i) => {
  const r = Math.hypot((i % width) - CENTER[0], Math.floor(i / width) - CENTER[1]);
  return r < SHORE ? 500 : (SHORE - r) * SEA_SCALE;
});
const fromShore = (x: number, y: number) => Math.hypot(x - CENTER[0], y - CENTER[1]) - SHORE;

describe('isleSpot', () => {
  it('respeta el sitio elegido si cabe la isla', () => {
    const spot = isleSpot(heights, 350, 555)!;
    expect(spot).toMatchObject({ x: 350, y: 555, radius: 26 });
  });

  it('se aleja de la costa si no hay sitio, sin tocarla ni salirse del mapa', () => {
    for (const [x, y] of [
      [350, 512],
      [555, 320],
      [145, 300],
      [719, 614],
    ]) {
      const spot = isleSpot(heights, x, y)!;
      expect(fromShore(spot.x, spot.y)).toBeGreaterThan(spot.radius * 1.3);
      expect(spot.x + spot.radius).toBeLessThan(width);
      expect(spot.y + spot.radius).toBeLessThan(height);
    }
  });
});

describe('swimPath', () => {
  it('rodea la isla sin acercarse a la costa ni perderla de vista', () => {
    for (const [x, y] of swimPath(heights, 36)) {
      // Al suavizar la curva se recorta un poco por dentro.
      expect(fromShore(x, y)).toBeGreaterThan(28);
      expect(fromShore(x, y)).toBeLessThan(40);
    }
  });
});

describe('Legends', () => {
  let map: ReturnType<typeof fakeMap>;
  let sprite: { src: string; style: CSSStyleDeclaration; decode: () => Promise<void> };
  let legends: Legends;

  function fakeMap() {
    return {
      departure: 0,
      state: { rise: 1 },
      onFrame: new Set<() => void>(),
      effects: {
        isle: { x: 0, y: 0, radius: 0, peak: 0 },
        swim: { x: 0, y: 0, angle: 0, presence: 0, phase: 0 },
        ripple: { x: 0, y: 0, radius: 0, alpha: 0 },
        shadow: { points: new Float32Array(28), alpha: 0 },
        shake: 0,
      },
      invalidate() {},
      pick: (): { x: number; y: number; meters: number } | null => null,
      pickSea: () => ({ x: 350, y: 555 }),
      project: () => ({ x: 0, y: 0, depth: 1 }),
    };
  }

  /** Despierta a uno, lleva su escena a la mitad y luego al final. */
  async function watch(halfway: () => void = () => {}): Promise<string> {
    const done = legends.wake(0, 0);
    await Promise.resolve();
    await Promise.resolve();
    legends['show']?.progress(0.5);
    halfway();
    legends['show']?.progress(1);
    await done;
    return sprite.src.split('/').pop()!;
  }

  beforeEach(() => {
    map = fakeMap();
    sprite = {
      src: '',
      style: document.createElement('img').style,
      decode: () => Promise.resolve(),
    };
    legends = new Legends(
      map as unknown as TerrainRenderer,
      heights,
      document.createElement('div'),
      sprite as unknown as HTMLImageElement,
    );
  });

  afterEach(() => legends.destroy());

  it('en el mar se turnan Groudon, con su isla, y Kyogre, bajo el agua', async () => {
    const first = await watch(() => expect(map.effects.isle.radius).toBeGreaterThan(20));
    const second = await watch(() => expect(map.effects.swim.presence).toBeGreaterThan(0));
    expect([first, second, await watch()]).toEqual([
      'Groudon_NB.gif',
      'Kyogre_NB.gif',
      'Groudon_NB.gif',
    ]);
  });

  it('el Teide despierta a Rayquaza; el resto de la isla, a nadie', async () => {
    const [x, y] = TENERIFE.summit;
    map.pick = () => ({ x: x + 5, y, meters: 3500 });
    expect(await watch(() => expect(map.effects.shadow.alpha).toBeGreaterThan(0))).toBe(
      'Rayquaza_NB.gif',
    );
    map.pick = () => ({ x: x + 90, y, meters: 900 });
    expect(legends.at(0, 0)).toBeNull();
  });

  it('nunca hay dos a la vez', async () => {
    const done = legends.wake(0, 0);
    await legends.wake(0, 0);
    await Promise.resolve();
    expect(sprite.src).toContain('Groudon');
    legends['show']?.progress(1);
    await done;
  });

  it('deja el mapa como estaba, también si el sprite no se puede cargar', async () => {
    const resting = structuredClone({ ...map.effects, shadow: { alpha: 0 } });
    const now = () => [
      map.effects.isle.radius,
      map.effects.swim.presence,
      map.effects.ripple.alpha,
      map.effects.shadow.alpha,
      map.effects.shake,
    ];
    await watch();
    expect(now()).toEqual([0, 0, 0, resting.shadow.alpha, 0]);
    sprite.decode = () => Promise.reject(new Error('sin red'));
    await legends.wake(0, 0);
    expect(now()).toEqual([0, 0, 0, 0, 0]);
    expect(legends['busy']).toBe(false);
  });

  it('no se deja despertar durante el vuelo de la trayectoria', () => {
    map.departure = 0.2;
    expect(legends.at(0, 0)).toBeNull();
  });
});
