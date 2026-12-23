import { TestBed } from '@angular/core/testing';

import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
  });

  it('parte del tema que ya hay en la página', () => {
    document.documentElement.dataset['theme'] = 'light';
    expect(TestBed.inject(ThemeService).current()).toBe('light');
  });

  it('cambia el tema y lo recuerda', () => {
    const theme = TestBed.inject(ThemeService);
    expect(theme.current()).toBe('dark');
    theme.toggle();
    expect(theme.current()).toBe('light');
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(localStorage.getItem('theme')).toBe('light');
  });
});
