import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

describe('App', () => {
  beforeEach(() => {
    // jsdom no tiene matchMedia y GSAP lo usa al registrarse.
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addListener() {},
      addEventListener() {},
    }));
  });

  it('muestra la cabecera con sus secciones y el enlace de salto', async () => {
    const { App } = await import('./app');
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;

    const links = [...host.querySelectorAll('.nav-sections a')].map((a) => a.textContent?.trim());
    expect(links).toEqual(['Experiencia', 'Sobre mí', 'Proyectos', 'Contacto']);
    expect(host.querySelector('.skip-link')?.getAttribute('href')).toBe('#contenido');
  });
});
