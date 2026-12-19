/* Rendering only: the playback runtime owns clocks, recipes and track changes. */
(() => {
  const rail=document.getElementById('progress'), svg=document.getElementById('handoff-rail');
  const curve=document.getElementById('handoff-curve'), bead=document.getElementById('handoff-bead');
  const played=document.getElementById('handoff-played'), unplayed=document.getElementById('handoff-unplayed');
  const cover=document.getElementById('now-cover'),meta=document.querySelector('#player .now-meta');
  const timeline=document.querySelector('#player .console-timeline'),player=document.getElementById('player');
  if(!rail||!svg||!curve||!bead||!played||!unplayed||!cover||!meta||!timeline||!player)return;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const rhythmTools=window.LumaHandoffRhythm;
  const scalar=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
  const smooth=x=>{const n=scalar(x);return n*n*(3-2*n);};
  let position=0,duration=0,ratio=0, outgoing=null,segment=null,raf=0,width=0,paintedAt=-Infinity;
  let coverOverlay=null,ghosts=[],visualToken=0,animations=[],metadataTrack=null,fadeDeadline=0;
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
  const paintProperties=[
    'display','position','top','right','bottom','left','width','height','min-width','max-width','overflow',
    'visibility','opacity','color','font','text-align','line-height','font-variant-numeric','white-space','text-overflow',
    'transform','border-radius','border','box-shadow','background','margin','padding','grid-template-columns',
    'grid-column','gap','align-items','align-self','-webkit-line-clamp','-webkit-box-orient','stroke','stroke-width','fill','stop-color'
  ];
  function capturePaint(node,className){
    const ghost=node.cloneNode(true),from=[node,...node.querySelectorAll('*')],to=[ghost,...ghost.querySelectorAll('*')];
    const paintId=`handoff-ghost-ink-${visualToken}`;
    for(let i=0;i<from.length;i++){
      const src=from[i],dst=to[i],style=getComputedStyle(src);
      for(const key of paintProperties)dst.style.setProperty(key,style.getPropertyValue(key));
      dst.removeAttribute('id');dst.removeAttribute('role');dst.removeAttribute('tabindex');
      if(src.id==='handoff-ink')dst.id=paintId;
      if(src===curve)dst.style.stroke=`url(#${paintId})`;
    }
    const box=node.getBoundingClientRect(),outer=player.getBoundingClientRect();
    ghost.className=`handoff-ghost ${className}`;ghost.inert=true;ghost.setAttribute('aria-hidden','true');
    Object.assign(ghost.style,{position:'absolute',left:`${box.left-outer.left-player.clientLeft}px`,
      top:`${box.top-outer.top-player.clientTop}px`,right:'auto',bottom:'auto',margin:'0',
      width:`${box.width}px`,height:`${box.height}px`,maxWidth:'none'});
    return ghost;
  }
  function clearMetadata(){
    visualToken++;clearTimeout(fadeDeadline);fadeDeadline=0;
    for(const entry of animations)entry.cancel();animations=[];
    coverOverlay?.remove();coverOverlay=null;
    for(const ghost of ghosts)ghost.remove();ghosts=[];
  }
  function prepareMetadata(trackId,isHandoff){
    if(!isHandoff&&trackId===metadataTrack)return null;
    metadataTrack=trackId;clearMetadata();
    if(!isHandoff){outgoing=null;stopRail();return null;}
    if(reduced.matches||document.hidden||typeof meta.animate!=='function')return null;
    return {background:cover.style.backgroundImage,
      text:capturePaint(meta,'handoff-old-copy'),rail:capturePaint(timeline,'handoff-old-timeline')};
  }
  function finishMetadata(previous,incomingCover){
    if(!previous||reduced.matches||document.hidden)return;
    const token=visualToken;ghosts=[previous.text,previous.rail];player.append(...ghosts);
    const timing={duration:720,easing:'linear',fill:'both'};
    // Fade through a soft dip so two titles or two seek knobs are never both prominent.
    const leaving=[{opacity:1,offset:0,easing:'ease-in-out'},{opacity:0,offset:.49},{opacity:0,offset:1}];
    const arriving=[{opacity:0,offset:0},{opacity:0,offset:.49,easing:'ease-in-out'},{opacity:1,offset:1}];
    animations=[previous.text.animate(leaving,timing),previous.rail.animate(leaving,timing),
      meta.animate(arriving,timing),timeline.animate(arriving,timing)];

    const changedArt=previous.background&&previous.background!=='none'&&cover.style.backgroundImage!==previous.background;
    if(changedArt){
      coverOverlay=document.createElement('span');coverOverlay.className='handoff-old-cover';coverOverlay.setAttribute('aria-hidden','true');
      coverOverlay.style.backgroundImage=previous.background;cover.append(coverOverlay);
      animations.push(coverOverlay.animate([{opacity:1},{opacity:0}],{...timing,easing:'ease-in-out'}));
    }
    // Start all dissolves together, even when the incoming thumbnail must decode.
    for(const animation of animations){animation.pause();animation.currentTime=0;}
    const batch=animations;
    const startDissolve=()=>{
      if(token!==visualToken||batch!==animations||batch[0].playState==='running')return;
      clearTimeout(fadeDeadline);fadeDeadline=0;
      for(const animation of batch)animation.play();
      Promise.all(batch.map(a=>a.finished)).then(()=>{if(token===visualToken)clearMetadata();},()=>{});
    };
    if(!changedArt||!incomingCover){startDissolve();return;}
    const next=new Image();next.src=incomingCover;
    if(typeof next.decode!=='function'){startDissolve();return;}
    fadeDeadline=setTimeout(startDissolve,180);
    next.decode().then(startDissolve,startDissolve);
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
  window.addEventListener('resize',()=>{if(ghosts.length)clearMetadata();});
  if(typeof ResizeObserver==='function')new ResizeObserver(()=>{if(segment)width=0;}).observe(rail);
  else window.addEventListener('resize',()=>{if(segment)width=0;});
  rail.addEventListener('pointerdown',()=>{if(segment?.mode==='in')stopRail();});
  rail.addEventListener('keydown',event=>{if(segment?.mode==='in'&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))stopRail();});
  window.handoffVisual={setOutgoing,setProgress,setPlaying,bindPlaybackClock,prepareMetadata,handoff};
})();
