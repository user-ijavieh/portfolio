import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { ScrollService } from '../../../core/services/scroll.service';
import { NavigationComponent } from './navigation.component';

@Component({ template: '' })
class BlankPage {}

describe('NavigationComponent', () => {
  let fixture: ComponentFixture<NavigationComponent>;
  let host: HTMLElement;
  let cross: (changes: { target: Element; isIntersecting: boolean }[]) => void;
  const sections: HTMLElement[] = [];

  const find = <T extends HTMLElement>(selector: string) => host.querySelector<T>(selector)!;
  const current = () => find('[aria-current]')?.textContent?.trim() ?? null;
  const toggle = () => find<HTMLButtonElement>('.nav-toggle');

  async function visit(url: string): Promise<void> {
    await TestBed.inject(Router).navigateByUrl(url);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: typeof cross) {
          cross = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', component: BlankPage },
          { path: 'proyectos/:slug', component: BlankPage },
        ]),
      ],
    });
    fixture = TestBed.createComponent(NavigationComponent);
    host = fixture.nativeElement;
    document.body.append(host);
    await fixture.whenStable();
  });

  afterEach(() => sections.splice(0).forEach((section) => section.remove()));

  function addSection(id: string): HTMLElement {
    const section = document.createElement('section');
    section.id = id;
    document.body.append(section);
    sections.push(section);
    return section;
  }

  it('lista las secciones en el orden de la página', () => {
    const labels = [...host.querySelectorAll('.nav-sections a')].map((a) => a.textContent?.trim());
    expect(labels).toEqual(['Experiencia', 'Sobre mí', 'Proyectos', 'Contacto']);
  });

  it('abre el menú, lo cierra con Escape y devuelve el foco al botón', async () => {
    toggle().click();
    await fixture.whenStable();
    expect(toggle().getAttribute('aria-expanded')).toBe('true');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggle());
  });

  it('cierra el menú al pulsar fuera', async () => {
    toggle().click();
    document.body.click();
    await fixture.whenStable();
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
  });

  it('reserva sitio para los dos textos del tema, para que la cabecera no se mueva', async () => {
    const labels = () =>
      [...host.querySelectorAll('.nav-theme-label > span')].map((span) => [
        span.textContent,
        span.classList.contains('is-off'),
      ]);
    const before = labels();
    find('.nav-theme').click();
    await fixture.whenStable();
    expect(before.map(([label]) => label)).toEqual(['Modo claro', 'Modo oscuro']);
    expect(labels()).toEqual(before.map(([label, off]) => [label, !off]));
  });

  it('marca la sección que se ve, y si se solapan dos, la que está encima', async () => {
    const experience = addSection('experience');
    const about = addSection('about');
    await visit('/');

    cross([{ target: experience, isIntersecting: true }]);
    await fixture.whenStable();
    expect(current()).toBe('Experiencia');

    // Al subir desde abajo, Experiencia llega después aunque quede debajo.
    cross([{ target: experience, isIntersecting: false }]);
    cross([{ target: about, isIntersecting: true }]);
    cross([{ target: experience, isIntersecting: true }]);
    await fixture.whenStable();
    expect(current()).toBe('Sobre mí');
  });

  it('en la página de un proyecto marca Proyectos y vuelve a la portada para ir a otra sección', async () => {
    await visit('/proyectos/pokeapi');
    expect(current()).toBe('Proyectos');

    find('.nav-sections a[href="#about"]').click();
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/#about');
  });

  it('con el nombre se vuelve al principio, no a la última tarjeta', async () => {
    await visit('/proyectos/pokeapi');
    const scroll = TestBed.inject(ScrollService);
    scroll.returnTo = 'proyecto-05';
    find('.nav-brand').click();
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/');
    expect(scroll.returnTo).toBeNull();
  });
});
