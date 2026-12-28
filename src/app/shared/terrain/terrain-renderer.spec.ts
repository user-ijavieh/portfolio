import { TENERIFE } from './tenerife';
import { TerrainRenderer } from './terrain-renderer';

const { width: W, height: H } = TENERIFE;

/** Acepta cualquier orden de WebGL y no dibuja nada. */
const gl = new Proxy({}, { get: (_, name) => (name === 'isContextLost' ? () => false : () => 1) });

/** Una isla ovalada del tamaño de Tenerife, con una cumbre en el centro. */
function island(): Float32Array {
  const heights = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const r = Math.hypot((x - 350) / 260, (y - 308) / 220);
      heights[y * W + x] = r < 1 ? 5 + 3700 * (1 - r) ** 2 : -100 * (r - 1);
    }
  }
  return heights;
}

describe('TerrainRenderer en una pantalla vertical', () => {
  beforeEach(() => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
  });
  afterEach(() => vi.restoreAllMocks());

  /** Un mapa ya dibujado en un móvil de ese tamaño. */
  async function open(width: number, height: number, view: number): Promise<TerrainRenderer> {
    const canvas = document.createElement('canvas');
    Object.defineProperties(canvas, {
      clientWidth: { value: width },
      clientHeight: { value: height },
      getContext: { value: () => gl },
    });
    const renderer = TerrainRenderer.create(canvas)!;
    const black = [0, 0, 0];
    renderer.setPalette(new Proxy({}, { get: () => black }) as never);
    Object.assign(renderer.state, { rise: 1, view });
    Object.assign(renderer.room.copy, { top: 0.2, bottom: 0.6 });
    Object.assign(renderer.room.route, { top: 0.12, bottom: 0.55 });
    await new Promise<void>((done) => {
      renderer.onFrame.add(done);
      renderer.setTerrain(island());
    });
    return renderer;
  }

  /** Extremos de la isla en pantalla: izquierda, derecha, arriba y abajo. */
  function bounds(renderer: TerrainRenderer): number[] {
    const points = Array.from({ length: 48 }, (_, i) => {
      const angle = (i / 48) * Math.PI * 2;
      return renderer.project(350 + Math.cos(angle) * 255, 308 + Math.sin(angle) * 215)!;
    });
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  }

  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [768, 1024],
  ]) {
    it(`encaja la isla en el hueco que deja el texto (${width}×${height})`, async () => {
      for (const view of [0, 1]) {
        const renderer = await open(width, height, view);
        const room = view ? renderer.room.route : renderer.room.copy;
        const [left, right, top, bottom] = bounds(renderer);
        const slack = 8;
        expect(left).toBeGreaterThan(0);
        expect(right).toBeLessThan(width);
        expect(top).toBeGreaterThan(room.top * height - slack);
        expect(bottom).toBeLessThan(room.bottom * height + slack);
        // Y lo aprovecha: llega casi a los lados o casi arriba y abajo.
        const used = Math.max(
          (right - left) / width,
          (bottom - top) / ((room.bottom - room.top) * height),
        );
        expect(used).toBeGreaterThan(0.75);
      }
    });
  }

  it('debajo del mapa no se despierta nada', async () => {
    const renderer = await open(390, 844, 0);
    const [x, y] = [195, bounds(renderer)[3] + 20]; // mar, justo delante de la isla
    expect(renderer.pickSea(x, y)).not.toBeNull();
    renderer['floor'] = 0.5; // ahora ahí empieza el texto
    expect(renderer.pickSea(x, y)).toBeNull();
  });
});
