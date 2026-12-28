/**
 * Lo que jsdom no trae y la web usa. Se ejecuta antes de cada fichero de tests.
 *
 * Sin WebGL2, la portada sigue el mismo camino que un navegador sin soporte.
 */
vi.stubGlobal('matchMedia', (media: string) => ({
  media,
  matches: false,
  addListener() {},
  removeListener() {},
  addEventListener() {},
  removeEventListener() {},
}));

Object.defineProperty(document, 'fonts', { value: { ready: Promise.resolve() } });
HTMLCanvasElement.prototype.getContext = () => null;
window.scrollTo = () => {};

class ObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('IntersectionObserver', ObserverStub);
vi.stubGlobal('ResizeObserver', ObserverStub);
