'use strict';

(() => {
  let inputMode = 'pointer';
  let activeTransition = null;
  let activeSharedElement = null;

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

  function sharedElement(source, target, update, options = {}) {
    if (typeof update !== 'function') return undefined;
    if (!source || !target || !motionAllowed()) {activeSharedElement?.cancel?.();return update();}
    activeTransition?.skipTransition?.();
    const interruptedRect = activeSharedElement?.currentRect?.() || null;
    activeSharedElement?.cancel?.();
    const aspectRatio = Math.max(.05, Number(options.aspectRatio) || 1);
    const visualRect = element => {
      const rect = element.getBoundingClientRect();
      if (!element.classList.contains('stage-backdrop')) return rect;
      const boxRatio = rect.width / Math.max(1, rect.height);
      let width, height;
      if (aspectRatio >= boxRatio) { width = rect.width; height = width / aspectRatio; }
      else { height = rect.height; width = height * aspectRatio; }
      return { left:rect.left+(rect.width-width)/2, top:rect.top+(rect.height-height)/2, width, height };
    };
    let start = interruptedRect || visualRect(source);
    const style=getComputedStyle(source),targetStyle=getComputedStyle(target),targetRect=visualRect(target);
    const end=targetRect,scaleX=start.width/Math.max(1,end.width),scaleY=start.height/Math.max(1,end.height);
    const overlay=document.createElement('div');
    overlay.className='luma-shared-cover-overlay';
    const cssImage=value=>{const normalized=String(value||'').trim();return normalized&&normalized!=='none'?normalized:'';};
    const initialImage=cssImage(style.backgroundImage)||cssImage(targetStyle.backgroundImage);
    overlay.style.cssText=`position:fixed;z-index:220;left:0;top:0;width:${end.width}px;height:${end.height}px;transform:translate3d(${start.left}px,${start.top}px,0) scale(${scaleX},${scaleY});transform-origin:0 0;border-radius:${style.borderRadius};background-color:${style.backgroundColor};background-image:${initialImage||'none'};background-position:center;background-repeat:no-repeat;background-size:cover;box-shadow:${targetStyle.boxShadow||'none'};pointer-events:none;will-change:transform,opacity,border-radius;backface-visibility:hidden;`;
    document.body.appendChild(overlay);target.style.opacity='0';update();
    document.documentElement.dataset.lumaTransition=options.kind||'shared';
    let cancelled=false,frame=0,handoffFrame=0,handoffTimer=0,coverDeadline=0,finished=false,waitingForHandoff=false,highResolutionReady=false;
    let resolveAnimation=()=>{},disposePreload=()=>{};
    const finishedPromise=new Promise(resolve=>{resolveAnimation=resolve;});
    const release=()=>{if(activeSharedElement?.cancel===cancel)activeSharedElement=null;delete document.documentElement.dataset.lumaTransition;};
    const cleanup=value=>{
      if(finished)return;finished=true;clearTimeout(handoffTimer);clearTimeout(coverDeadline);
      window.removeEventListener('resize',cancel);document.removeEventListener('visibilitychange',cancelIfHidden);disposePreload();
      if(frame)cancelAnimationFrame(frame);if(handoffFrame)cancelAnimationFrame(handoffFrame);
      overlay.remove();target.style.opacity='';target.style.transition='';release();resolveAnimation(value);
    };
    const cancel=()=>{if(cancelled||finished){return false;}cancelled=true;cleanup(false);return true;};
    const currentRect=()=>{
      if(finished)return null;const rect=overlay.getBoundingClientRect();
      return{left:rect.left,top:rect.top,width:rect.width,height:rect.height};
    };
    const cancelIfHidden=()=>{if(document.hidden)cancel();};
    window.addEventListener('resize',cancel,{passive:true});
    document.addEventListener('visibilitychange',cancelIfHidden);
    activeSharedElement={cancel,currentRect};
    const resolvedTargetImage=cssImage(getComputedStyle(target).backgroundImage);
    const backgroundUrl=value=>{const match=String(value||'').match(/^url\((['"]?)(.*?)\1\)$/);return match?.[2]||'';};
    if(!resolvedTargetImage||resolvedTargetImage===initialImage){
      highResolutionReady=true;
    }else{
      const source=backgroundUrl(resolvedTargetImage),preload=options.targetPreload||new Image();
      const ready=()=>{
        if(finished||highResolutionReady)return;
        clearTimeout(coverDeadline);highResolutionReady=true;
        if(waitingForHandoff)beginHandoff();
      };
      disposePreload=()=>{
        preload.removeEventListener('load',ready);
        preload.removeEventListener('error',ready);
      };
      preload.addEventListener('load',ready,{once:true});
      preload.addEventListener('error',ready,{once:true});
      if(source&&!options.targetPreload){preload.decoding='async';preload.src=source;}
      if(preload.complete||!source)queueMicrotask(ready);
      // Decode may stall in a remote library. Never leave the stage covered indefinitely.
      coverDeadline=setTimeout(ready,900);
    }
    const response=Math.max(.28,Math.min(.62,Number(options.response)||.4)),omega=(Math.PI*2)/response;
    let progress=0,velocity=0,lastTime=performance.now();
    const paint=()=>{
      const x=start.left+(end.left-start.left)*progress,y=start.top+(end.top-start.top)*progress;
      const sx=scaleX+(1-scaleX)*progress,sy=scaleY+(1-scaleY)*progress;
      const sourceRadius=Number.parseFloat(style.borderRadius)||0,targetRadius=Number.parseFloat(targetStyle.borderRadius)||0;
      const screenRadius=sourceRadius+(targetRadius-sourceRadius)*progress,screenScale=Math.max(.001,Math.min(sx,sy));
      overlay.style.transform=`translate3d(${x}px,${y}px,0) scale(${sx},${sy})`;
      overlay.style.borderRadius=`${Math.max(0,screenRadius/screenScale)}px`;
    };
    const beginHandoff=()=>{
      if(cancelled||finished||!highResolutionReady)return;waitingForHandoff=false;
      target.style.transition='none';target.style.opacity='1';
      handoffFrame=requestAnimationFrame(()=>{
        if(cancelled||finished)return;
        handoffFrame=requestAnimationFrame(()=>{
          if(cancelled||finished)return;
          overlay.style.transition='opacity 140ms cubic-bezier(.22,1,.36,1)';overlay.style.opacity='0';
          handoffTimer=setTimeout(()=>cleanup(true),160);
        });
      });
    };
    const finish=()=>{
      if(cancelled||finished)return;paint();
      if(!highResolutionReady){waitingForHandoff=true;return;}
      beginHandoff();
    };
    const step=now=>{
      frame=0;if(cancelled||finished)return;const dt=Math.min(.032,Math.max(.001,(now-lastTime)/1000));lastTime=now;
      const damping=Math.max(.75,Math.min(1,Number(options.damping)||1));
      const acceleration=omega*omega*(1-progress)-2*damping*omega*velocity;
      velocity+=acceleration*dt;progress+=velocity*dt;
      if(progress>=.998&&Math.abs(velocity)<.08){progress=1;finish();return;}
      paint();frame=requestAnimationFrame(step);
    };
    paint();frame=requestAnimationFrame(step);
    return {cancel,finished:finishedPromise};
  }

  window.LumaMotion = {
    transition,
    sharedElement,
    springScroll,
    motionAllowed,
    get inputMode() { return inputMode; },
  };
})();
