import { TestBed } from '@angular/core/testing';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { ABOUT_SLIDE, ScrollService } from './scroll.service';

describe('ScrollService', () => {
  let target: HTMLElement;
  let landed: number;

  /** Coloca la página: dónde está el scroll y a qué altura se ve el destino. */
  function page(scrollY: number, top: number, pins: Partial<ScrollTrigger>[] = []): void {
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(scrollY);
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue({ top } as DOMRect);
    vi.spyOn(ScrollTrigger, 'getAll').mockReturnValue(pins as ScrollTrigger[]);
  }

  const jump = () => {
    TestBed.inject(ScrollService).jumpTo('destino');
    return landed;
  };

  beforeEach(() => {
    target = document.createElement('section');
    target.id = 'destino';
    document.body.append(target);
    vi.spyOn(window, 'scrollTo').mockImplementation(((_: number, y: number) => {
      landed = y;
    }) as typeof window.scrollTo);
    vi.spyOn(ScrollTrigger, 'update').mockImplementation(() => {});
  });

  afterEach(() => {
    target.remove();
    vi.restoreAllMocks();
  });

  it('va al elemento, respeta su margen y le pasa el foco', () => {
    target.style.scrollMarginTop = '170px';
    page(500, 1000);
    expect(jump()).toBe(1330);
    expect(document.activeElement).toBe(target);
  });

  it('descuenta lo que un pin haya desplazado el destino', () => {
    // Fijado desde 2000 y con el scroll en 2600: se ve 600 más abajo de su sitio.
    page(2600, -100, [{ pin: target, start: 2000, end: 3000, vars: {} }]);
    expect(jump()).toBe(1900);
  });

  describe('a «Sobre mí», que entra de lado', () => {
    const slide = () => ({ pin: target, start: 4000, end: 4900, vars: { id: ABOUT_SLIDE } });

    it('llega cuando ya ha entrado, viniendo de arriba', () => {
      page(0, 4000, [slide()]);
      expect(jump()).toBe(4900);
    });

    it('llega al mismo sitio viniendo de abajo o a mitad de camino', () => {
      page(6000, -1100, [slide()]);
      expect(jump()).toBe(4900);
      page(4300, 0, [slide()]);
      expect(jump()).toBe(4900);
    });
  });

  it('da por terminadas las animaciones del scroll, aunque alguna no tenga', () => {
    const tween = gsap.to({ value: 0 }, { value: 1, duration: 5 });
    page(0, 800, [
      // GSAP devuelve false cuando el ScrollTrigger no lleva scrub.
      { start: 0, end: 1, vars: {}, getTween: () => false as unknown as gsap.core.Tween },
      { start: 0, end: 1, vars: {}, getTween: () => tween },
    ]);
    jump();
    expect(tween.progress()).toBe(1);
    expect(document.activeElement).toBe(target);
  });

  it('no hace nada si el destino no existe', () => {
    page(0, 0);
    TestBed.inject(ScrollService).jumpTo('no-existe');
    expect(window.scrollTo).not.toHaveBeenCalled();
  });
});
