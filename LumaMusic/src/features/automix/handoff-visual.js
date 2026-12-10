/* Rendering only: the playback runtime owns clocks, recipes and track changes. */
(() => {
  const rail=document.getElementById('progress'), svg=document.getElementById('handoff-rail');
  const curve=document.getElementById('handoff-curve'), bead=document.getElementById('handoff-bead');
  const played=document.getElementById('handoff-played'), unplayed=document.getElementById('handoff-unplayed');
  const cover=document.getElementById('now-cover'), copy=document.getElementById('now-copy');
  if(!rail||!svg||!curve||!bead||!played||!unplayed||!cover||!copy)return;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const rhythmTools=window.LumaHandoffRhythm;
  const scalar=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
  const smooth=x=>{const n=scalar(x);return n*n*(3-2*n);};
  let position=0,duration=0,ratio=0, outgoing=null,segment=null,raf=0,width=0,paintedAt=-Infinity;
  let coverOverlay=null,oldCopy=null,visualToken=0,animations=[],metadataTrack=null;
  let readPlaybackClock=null,sampleAt=0,sourceRate=1,playing=true;
  const nearest=n=>Number.isFinite(n)?n.toFixed(2):'0';

  function stopRail(){
    if(raf)cancelAnimationFrame(raf);
    raf=0;segment=null;rail.classList.remove('handoff-wave-active');
  }
  function measure(){
    width=rail.clientWidth;
    if(width>0)svg.setAttribute('viewBox',`0 0 ${width} 24`);
  }
  function schedule(){if(!raf&&segment&&!document.hidden&&!reduced.matches)raf=requestAnimationFrame(draw);}
  function activate(mode,start,end,rhythm){
    if(reduced.matches||document.hidden||!Number.isFinite(start)||!Number.isFinite(end)||(mode!=='live'&&end-start<.05))return;
    width=0;duration=0;sampleAt=0;sourceRate=1;
    segment={mode,start,end,rhythm,anchor:mode==='in'?end:start,since:performance.now(),phasePosition:-Infinity};paintedAt=-Infinity;schedule();
  }
  function draw(now){
    raf=0;
    if(!segment||document.hidden||reduced.matches){stopRail();return;}
    const {mode,start,end,since}=segment,elapsed=now-since;
    if(mode==='in'&&elapsed>=980){stopRail();return;}
    if(now-paintedAt<32){schedule();return;}
    paintedAt=now;
    if(!width)measure();
    if(!duration||width<2){schedule();return;}
    const x0=scalar(start/duration)*width, plannedEnd=scalar(end/duration)*width, x1=plannedEnd;
    const span=x1-x0;
    if(span<2){rail.classList.remove('handoff-wave-active');schedule();return;}
    // Use only the already reported position; the visual never extrapolates audio.
    const remaining=end-position;
    const amplitude=mode==='out'
      ? 3.8*smooth(elapsed/430)*smooth(remaining/.52)
      : mode==='live'?3.6*smooth(elapsed/165):3.6*smooth(elapsed/165)*(1-smooth((elapsed-280)/700));
    const period=scalar(span*.48,7,21),edge=Math.min(7,span*.26);
    // Only the wave phase interpolates the native clock between its ~100ms reports.
    // The seek knob and the bounds always use the reported media position.
    const live=readPlaybackClock?.(),age=sampleAt?scalar((now-sampleAt)/1000,0,.125):0;
    const clock=Number.isFinite(live)?live:position+(playing?age*sourceRate:0);
    segment.phasePosition=Math.max(segment.phasePosition,clock);
    const anchor=segment.anchor;
    const phase=rhythmTools?.phaseAt(segment.rhythm,segment.phasePosition,anchor)??(segment.phasePosition-anchor)*Math.PI*1.25;
    const y=x=>{
      if(x<x0||x>x1)return 12;
      const taper=smooth(Math.min(x-x0,x1-x)/edge);
      return 12+amplitude*taper*Math.sin((x-x0)*2*Math.PI/period-phase);
    };
    const points=Math.min(150,Math.max(10,Math.ceil(span/2)));
    let path=`M 0 12 L ${nearest(x0)} 12`;
    for(let i=1;i<points;i++){const x=x0+span*i/points;path+=` L ${nearest(x)} ${nearest(y(x))}`;}
    path+=` L ${nearest(x1)} 12 L ${width} 12`;
    curve.setAttribute('d',path);
    const offset=nearest(ratio*100)+'%', x=ratio*width;
    played.setAttribute('offset',offset);unplayed.setAttribute('offset',offset);
    bead.setAttribute('cx',nearest(x));bead.setAttribute('cy',nearest(y(x)));
    rail.classList.add('handoff-wave-active');schedule();
  }
  function setOutgoing(recipe,rhythm){
    if(!recipe){
      outgoing=null;
      if(segment?.mode==='out')stopRail();
      return;
    }
    if(outgoing?.recipe===recipe)return;
    outgoing={recipe,rhythm};
    const start=Number(recipe.startAt),length=Number(recipe.outgoingDuration??recipe.duration);
    if(start>=0&&length>0)activate('out',start,start+length,rhythm);
  }
  function setProgress(time,total,fraction){
    if(!segment&&!outgoing)return;
    if(Number.isFinite(time)){
      const now=performance.now(),dt=(now-sampleAt)/1000,advance=time-position;
      if(!sampleAt||advance!==0){
        if(sampleAt&&dt>.03&&dt<.34&&advance>0&&advance/dt>=.55&&advance/dt<=1.45)sourceRate=sourceRate*.55+advance/dt*.45;
        position=time;sampleAt=now;
        if(segment?.mode==='live')segment.end=Math.max(segment.end,time);
      }
    }
    duration=Number.isFinite(total)&&total>0?total:0;
    ratio=Number.isFinite(fraction)?scalar(fraction):0;
  }
  function setPlaying(value){if(!!value!==playing){playing=!!value;sampleAt=0;sourceRate=1;}}
  function bindPlaybackClock(read){readPlaybackClock=read;}
  function clearMetadata(){
    visualToken++;for(const entry of animations)entry.cancel();animations=[];
    coverOverlay?.remove();coverOverlay=null;oldCopy?.remove();oldCopy=null;
  }
  function prepareMetadata(trackId,isHandoff){
    if(!isHandoff&&trackId===metadataTrack)return null;
    metadataTrack=trackId;clearMetadata();
    if(!isHandoff){outgoing=null;stopRail();return null;}
    if(reduced.matches||document.hidden)return null;
    return {background:cover.style.backgroundImage, snapshot:copy.cloneNode(true)};
  }
  function finishMetadata(previous,incomingCover){
    if(!previous||reduced.matches||document.hidden||typeof copy.animate!=='function')return;
    const token=visualToken;
    oldCopy=previous.snapshot;oldCopy.removeAttribute('id');
    oldCopy.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
    oldCopy.classList.add('handoff-old-copy');oldCopy.setAttribute('aria-hidden','true');
    copy.parentElement.append(oldCopy);
    const leaving=oldCopy.animate([{opacity:1},{opacity:0}],{duration:105,easing:'ease',fill:'forwards'});
    const arriving=copy.animate([{opacity:0,transform:'translateY(3px)'},{opacity:1,transform:'translateY(0)'}],
      {delay:105,duration:185,easing:'cubic-bezier(.22,.7,.22,1)',fill:'both'});
    animations.push(leaving,arriving);
    leaving.finished.then(()=>{if(token===visualToken){oldCopy?.remove();oldCopy=null;}},()=>{});
    arriving.finished.then(()=>{if(token===visualToken){arriving.cancel();animations=animations.filter(a=>a!==arriving&&a!==leaving);}},()=>{});

    if(!previous.background||previous.background==='none'||cover.style.backgroundImage===previous.background)return;
    coverOverlay=document.createElement('span');coverOverlay.className='handoff-old-cover';coverOverlay.setAttribute('aria-hidden','true');
    coverOverlay.style.backgroundImage=previous.background;cover.append(coverOverlay);
    const dissolve=()=>{
      if(token!==visualToken||!coverOverlay)return;
      const layer=coverOverlay;
      const fade=layer.animate([{opacity:1},{opacity:0}],{duration:250,easing:'ease',fill:'forwards'});
      animations.push(fade);
      fade.finished.then(()=>{if(token===visualToken&&coverOverlay===layer){layer.remove();coverOverlay=null;animations=animations.filter(a=>a!==fade);}},()=>{});
    };
    if(!incomingCover){dissolve();return;}
    // Wait for the same small thumbnail already requested by the button.
    const next=new Image();next.src=incomingCover;
    if(typeof next.decode!=='function'){dissolve();return;}
    const deadline=setTimeout(dissolve,420);
    next.decode().catch(()=>{}).then(()=>{clearTimeout(deadline);if(token===visualToken&&coverOverlay&&!coverOverlay.getAnimations().length)dissolve();});
  }
  function handoff(details,previous,incomingCover){
    outgoing=null;
    const start=Math.max(0,Number(details?.recipe?.introOffset)||0),end=Number(details?.position);
    if(details?.continued&&segment?.mode==='live'){
      segment.mode='in';segment.end=Math.max(start,end);
      segment.since=performance.now()-165;schedule();return;
    }
    stopRail();
    if(details?.live)activate('live',start,Math.max(start,end),details?.rhythm);
    else if(end>start&&!details?.continued)activate('in',start,end,details?.rhythm);
    finishMetadata(previous,incomingCover);
  }
  function cleanup(){stopRail();clearMetadata();}
  function resumeOutgoing(){
    if(outgoing){const {recipe,rhythm}=outgoing;outgoing=null;setOutgoing(recipe,rhythm);}
  }
  reduced.addEventListener('change',()=>{if(reduced.matches)cleanup();else if(!document.hidden)resumeOutgoing();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cleanup();else resumeOutgoing();});
  if(typeof ResizeObserver==='function')new ResizeObserver(()=>{if(segment)width=0;}).observe(rail);
  else window.addEventListener('resize',()=>{if(segment)width=0;});
  rail.addEventListener('pointerdown',()=>{if(segment?.mode==='in')stopRail();});
  rail.addEventListener('keydown',event=>{if(segment?.mode==='in'&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))stopRail();});
  window.handoffVisual={setOutgoing,setProgress,setPlaying,bindPlaybackClock,prepareMetadata,handoff};
})();
