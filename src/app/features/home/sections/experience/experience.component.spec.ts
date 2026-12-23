import { TestBed } from '@angular/core/testing';

import { PLACES } from '../../../../shared/terrain/places';
import { toCell } from '../../../../shared/terrain/terrain';
import { Shot, TerrainRenderer } from '../../../../shared/terrain/terrain-renderer';
import { ExperienceComponent } from './experience.component';

/** Lo único que el vuelo le pide al mapa. */
function fakeMap() {
  return {
    director: null as ((intro: Shot) => Shot) | null,
    departure: 0,
    onFrame: new Set<() => void>(),
    state: { lensX: 10, lensY: 20 },
    invalidate() {},
  };
}

const INTRO: Shot = { x: 1, y: 2, height: 0, dist: 3, yaw: 0, pitch: 1.5, shiftX: 0, shiftY: 0 };

describe('ExperienceComponent', () => {
  let component: ExperienceComponent;
  let map: ReturnType<typeof fakeMap>;

  const cellOf = (id: string) => {
    const place = PLACES.find((p) => p.id === id)!;
    return toCell(place.lon, place.lat);
  };
  const lookingAt = () => {
    const { x, y } = map.director!(INTRO);
    return [x, y];
  };

  beforeEach(async () => {
    const fixture = TestBed.createComponent(ExperienceComponent);
    await fixture.whenStable();
    component = fixture.componentInstance;
    map = fakeMap();
    component.open(map as unknown as TerrainRenderer);
  });

  it('empieza exactamente en el encuadre de la intro, sin salto', () => {
    expect(map.director!(INTRO)).toBe(INTRO);
  });

  it('mira al lugar de cada puesto, se recorra en el orden que se recorra', () => {
    component['flight'].arrival = 1;
    const [first, second] = component['legs'];
    const visit = (a: number, b: number) => {
      first.done = a;
      second.done = b;
      return lookingAt();
    };
    expect(visit(1, 1)).toEqual(cellOf('ies'));
    expect(visit(0, 0)).toEqual(cellOf('tech')); // salto desde el final al principio
    expect(visit(1, 0)).toEqual(cellOf('stv'));
  });

  it('se eleva a mitad de cada tramo', () => {
    component['flight'].arrival = 1;
    const resting = map.director!(INTRO).dist;
    component['legs'][0].done = 0.5;
    expect(map.director!(INTRO).dist).toBeGreaterThan(resting + 0.3);
  });

  it('al cerrar devuelve el mapa a la intro y queda la lista', () => {
    map.departure = 1;
    component.close();
    expect(map.director).toBeNull();
    expect(map.departure).toBe(0);
    expect(map.onFrame.size).toBe(0);
    expect(component.journeyElement.className).toBe('journey');
  });
});
