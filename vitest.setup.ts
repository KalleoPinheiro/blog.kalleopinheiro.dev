import "@testing-library/jest-dom";

/**
 * jsdom não implementa IntersectionObserver, e os componentes de scroll-spy do
 * design system (`TableOfContents`, `useScrollSpy`) o instanciam no efeito de
 * montagem. Sem este stub qualquer teste que renderize um deles estoura com
 * `ReferenceError` antes de chegar na asserção.
 *
 * É deliberadamente inerte: só observar/desconectar sem nunca disparar
 * callback. Testar o comportamento de scroll é responsabilidade da lib, que já
 * o cobre; aqui só precisamos que a montagem não quebre.
 */
if (!("IntersectionObserver" in globalThis)) {
  class NoopIntersectionObserver implements IntersectionObserver {
    readonly root = null;
    readonly rootMargin = "";
    readonly thresholds: readonly number[] = [];
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
    takeRecords(): IntersectionObserverEntry[] {
      return [];
    }
  }

  globalThis.IntersectionObserver =
    NoopIntersectionObserver as unknown as typeof IntersectionObserver;
}
