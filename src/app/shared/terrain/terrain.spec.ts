import { PLACES } from './places';
import { TENERIFE } from './tenerife';
import { SEA_SCALE, decodeTerrain, heightAt, toCell } from './terrain';

describe('toCell', () => {
  it('sitúa el Teide en la cumbre de la malla', () => {
    const [x, y] = toCell(-16.6425, 28.2724);
    expect(Math.abs(x - TENERIFE.summit[0])).toBeLessThan(3);
    expect(Math.abs(y - TENERIFE.summit[1])).toBeLessThan(3);
  });

  it('deja todos los lugares dentro del mapa', () => {
    for (const { lon, lat } of PLACES) {
      const [x, y] = toCell(lon, lat);
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(TENERIFE.width);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(TENERIFE.height);
    }
  });
});

describe('decodeTerrain', () => {
  const { width, height, heightUnit, seaUnit } = TENERIFE;
  const size = width * height;

  /** Codifica deltas como el script: primero los bytes bajos y luego los altos. */
  function encode(deltas: Record<number, number>): Uint8Array {
    const planes = new Uint8Array(size * 2);
    for (const [at, delta] of Object.entries(deltas)) {
      planes[+at] = delta & 255;
      planes[size + +at] = (delta >> 8) & 255;
    }
    return planes;
  }

  it('acumula los deltas en cada fila y separa tierra y mar', () => {
    const heights = decodeTerrain(encode({ 0: 1000, 1: 500, 2: -1540, [width]: -300 }));
    expect(heights[0]).toBe(1000 * heightUnit);
    expect(heights[1]).toBe(1500 * heightUnit);
    expect(heights[2]).toBe(-40 * seaUnit * SEA_SCALE);
    expect(heights[width]).toBe(-300 * seaUnit * SEA_SCALE);
  });

  it('interpola entre celdas', () => {
    const heights = decodeTerrain(encode({ 0: 100, 1: 100, [width]: 100, [width + 1]: 100 }));
    expect(heightAt(heights, 0, 0)).toBe(100 * heightUnit);
    expect(heightAt(heights, 0.5, 0.5)).toBe(150 * heightUnit);
  });

  it('rechaza un fichero incompleto', () => {
    expect(() => decodeTerrain(new Uint8Array(10))).toThrow('Relieve incompleto');
  });
});
