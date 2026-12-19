'use strict';

(() => {
  let inputMode = 'pointer';
  let activeTransition = null;

  const setInputMode = mode => {
    inputMode = mode;
    document.body.dataset.inputMode = mode;
  };

  document.addEventListener('pointerdown', () => setInputMode('pointer'), { capture: true, passive: true });
  document.addEventListener('keydown', event => {
    if (!event.metaKey && !event.altKey) setInputMode('keyboard');
  }, { capture: true });

  const motionAllowed = () => inputMode === 'pointer' && !matchMedia('(prefers-reduced-motion: reduce)').matches;

  function transition(kind, update) {
    if (typeof update !== 'function') return undefined;
    if (!motionAllowed() || typeof document.startViewTransition !== 'function') {activeTransition?.skipTransition?.();return update();}
    activeTransition?.skipTransition?.();
    document.documentElement.dataset.lumaTransition = kind;
    const transition = document.startViewTransition(update);
    activeTransition = transition;
    transition.finished.catch(() => {}).finally(() => {
      if (activeTransition !== transition) return;
      activeTransition = null;
      delete document.documentElement.dataset.lumaTransition;
    });
    return transition;
  }

  function springScroll(element, targetValue, options = {}) {
    if (!element) return Promise.resolve(false);
    element._lumaScrollAnimation?.cancel?.();
    const maximum = Math.max(0, element.scrollHeight - element.clientHeight);
    const target = Math.max(0, Math.min(maximum, Number(targetValue) || 0));
    const start = element.scrollTop;
    if (document.hidden || !document.hasFocus() || matchMedia('(prefers-reduced-motion: reduce)').matches || Math.abs(target - start) < .5) {
      element.scrollTop = target;
      return Promise.resolve(true);
    }
    const response = Math.max(.24, Math.min(.65, Number(options.response) || .4));
    const distance = Math.abs(target - start), positionTolerance = Math.max(.35, distance * .0005), velocityTolerance = Math.max(4, distance * .004);
    const omega = (Math.PI * 2) / response;
    let position = start, velocity = 0, lastTime = performance.now(), frame = 0, finished = false;
    let resolveAnimation;
    const promise = new Promise(resolve => { resolveAnimation = resolve; });
    const cleanup = () => {
      element.removeEventListener('wheel', cancel, true);
      element.removeEventListener('pointerdown', cancel, true);
      element.removeEventListener('touchstart', cancel, true);
      if (element._lumaScrollAnimation?.cancel === cancel) delete element._lumaScrollAnimation;
    };
    const complete = value => {
      if (finished) return;
      finished = true;
      if (frame) cancelAnimationFrame(frame);
      cleanup();
      resolveAnimation(value);
    };
    const cancel = () => complete(false);
    element._lumaScrollAnimation = { cancel };
    element.addEventListener('wheel', cancel, { capture: true, passive: true });
    element.addEventListener('pointerdown', cancel, { capture: true, passive: true });
    element.addEventListener('touchstart', cancel, { capture: true, passive: true });
    const step = now => {
      if (finished) return;
      const dt = Math.min(.032, Math.max(.001, (now - lastTime) / 1000));
      lastTime = now;
      const acceleration = -2 * omega * velocity - omega * omega * (position - target);
      velocity += acceleration * dt;
      position += velocity * dt;
      element.scrollTop = position;
      if (Math.abs(position - target) <= positionTolerance && Math.abs(velocity) <= velocityTolerance) {
        element.scrollTop = target;
        complete(true);
        return;
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return promise;
  }

  window.LumaMotion = {
    transition,
    springScroll,
    motionAllowed,
    get inputMode() { return inputMode; },
  };
})();
