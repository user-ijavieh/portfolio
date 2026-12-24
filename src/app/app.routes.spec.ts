import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { routes } from './app.routes';
import { DataService } from './core/services/data.service';
import { ScrollService } from './core/services/scroll.service';

/** Las páginas de verdad, como las ve quien no tiene WebGL2. */
describe('páginas', () => {
  let harness: RouterTestingHarness;
  const page = () => harness.routeNativeElement as HTMLElement;
  const text = (selector: string) =>
    page().querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes, withComponentInputBinding())],
    });
    harness = await RouterTestingHarness.create();
  });

  it('ordena la portada: trayectoria, sobre mí, proyectos, tecnologías y contacto', async () => {
    await harness.navigateByUrl('/');
    const ids = [...page().querySelectorAll('section[id]')].map((section) => section.id);
    expect(ids).toEqual(['experience', 'about', 'works', 'skills', 'contact']);
  });

  it('sin mapa, la trayectoria se lee como una lista', async () => {
    await harness.navigateByUrl('/');
    expect(page().querySelector('.journey')?.classList.contains('has-map')).toBe(false);
    expect(page().querySelectorAll('.stop').length).toBe(3);
  });

  it('enlaza cada tarjeta con la página de su proyecto', async () => {
    await harness.navigateByUrl('/');
    const links = [...page().querySelectorAll('.work-title a')].map((a) => a.getAttribute('href'));
    const slugs = TestBed.inject(DataService)
      .getProjects()
      .map((project) => `/proyectos/${project.slug}`);
    expect(links).toEqual(slugs);
  });

  it('enseña cada proyecto con su título, lo que se hizo y el siguiente', async () => {
    const data = TestBed.inject(DataService);
    for (const project of data.getProjects()) {
      await harness.navigateByUrl(`/proyectos/${project.slug}`);
      const next = data.getNextProject(project);
      expect(text('h1')).toBe(project.title);
      expect(page().querySelectorAll('.project-work li').length).toBe(project.work.length);
      expect(page().querySelector('.project-next')?.getAttribute('href')).toBe(
        `/proyectos/${next.slug}`,
      );
      expect(TestBed.inject(Title).getTitle()).toContain(project.title);
    }
  });

  it('cuenta el proyecto en orden y sin apartados vacíos', async () => {
    for (const project of TestBed.inject(DataService).getProjects()) {
      await harness.navigateByUrl(`/proyectos/${project.slug}`);
      const texts = (selector: string) =>
        [...page().querySelectorAll(selector)].map((el) => el.textContent?.trim());
      expect(texts('.project-story h2')).toEqual([
        ...(project.before ?? []).map((note) => note.title),
        'Qué hice',
        ...(project.after ?? []).map((note) => note.title),
      ]);
      expect(texts('.project-facts dt')).toEqual([
        ...(project.facts ?? []).map((fact) => fact.label),
        'Con qué',
      ]);
      expect(page().querySelectorAll('.project-credit').length).toBe(project.credit ? 1 : 0);
    }
  });

  it('recuerda la tarjeta a la que volver', async () => {
    await harness.navigateByUrl('/proyectos/asistente-virtual');
    expect(TestBed.inject(ScrollService).returnTo).toBe('proyecto-03');
  });

  it('manda a la portada si el proyecto o la página no existen', async () => {
    for (const url of ['/proyectos/no-existe', '/otra-cosa']) {
      await harness.navigateByUrl(url);
      expect(TestBed.inject(Router).url).toBe('/');
    }
  });
});
