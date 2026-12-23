import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { TENERIFE } from '../../../../shared/terrain/tenerife';
import { PLACES } from '../../../../shared/terrain/places';
import { decodeTerrain, heightAt, SEA_SCALE, toCell } from '../../../../shared/terrain/terrain';

describe('IntroComponent', () => {
  it('muestra el nombre y el acceso a los proyectos sin mapa ni interacción', async () => {
    // jsdom no tiene matchMedia (GSAP lo usa al registrarse) ni WebGL2. Esto
    // último es el mismo camino que sigue un navegador sin soporte.
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addListener() {},
      addEventListener() {},
    }));
    HTMLCanvasElement.prototype.getContext = () => null;
    const { IntroComponent } = await import('./intro.component');

    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(IntroComponent);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('h1')?.textContent).toContain('Javier');
    expect(host.querySelector('.intro-cta')?.getAttribute('href')).toBe('#works');
    expect(host.querySelector('.intro')?.classList.contains('has-map')).toBe(false);
    expect(host.querySelector('video, img')).toBeNull();
  });
});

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
