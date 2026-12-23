import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { App } from './app';

describe('App', () => {
  it('muestra la cabecera y lleva el foco al contenido con el enlace de salto', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const main = document.createElement('main');
    main.id = 'contenido';
    main.tabIndex = -1;
    document.body.append(host, main);

    expect(host.querySelector('app-navigation')).not.toBeNull();
    host.querySelector<HTMLElement>('.skip-link')!.click();
    expect(document.activeElement).toBe(main);
    main.remove();
  });
});
