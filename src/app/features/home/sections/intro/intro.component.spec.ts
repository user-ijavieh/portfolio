import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { IntroComponent } from './intro.component';

describe('IntroComponent', () => {
  it('muestra el nombre y el acceso a los proyectos sin mapa ni interacción', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(IntroComponent);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('h1')?.textContent).toContain('Javier');
    expect(host.querySelector('.intro-cta')?.getAttribute('href')).toBe('#works');
    expect(host.querySelector('.intro')?.classList.contains('has-map')).toBe(false);
    expect(host.querySelector('video, img[src]')).toBeNull();
  });
});
