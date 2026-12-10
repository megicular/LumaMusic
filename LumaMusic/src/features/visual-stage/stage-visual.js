(() => {
  const surface=document.getElementById('visual-stage');
  const frame=document.getElementById('stage-backdrop');
  const empty=document.getElementById('stage-empty');
  let active=false,cover='',thumbnail='',pending=null,rendered='',releaseTimer=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const motionPreference=()=>reduced.matches;
  const thumb=document.getElementById('now-cover');
  let flight=null,coverAspect=1;

  function clearFlight(){
    const old=flight;flight=null;
    if(!old)return;
    old.animation?.cancel();old.layer.remove();old.target.removeAttribute('data-cover-flight');
  }

  function stageArtworkBox(aspect){
    const rect=frame.getBoundingClientRect(),width=Math.min(rect.width,rect.height*aspect),height=width/aspect;
    return {left:rect.left+(rect.width-width)/2,top:rect.top+(rect.height-height)/2,width,height};
  }

  function transitionCover(opening,update){
    if(!thumbnail||!thumb||reduced.matches||document.hidden||typeof thumb.animate!=='function'){
      clearFlight();return update();
    }
    // Reversals begin at the actual on-screen rectangle, not at a stale endpoint.
    const from=flight?.layer.getBoundingClientRect()||(opening?thumb.getBoundingClientRect():stageArtworkBox(coverAspect));
    const artwork=thumbnail,aspect=coverAspect;
    clearFlight();
    const result=update();
    if(artwork!==thumbnail)return result;
    const target=opening?frame:thumb;
    const to=opening?stageArtworkBox(aspect):thumb.getBoundingClientRect();
    if(Math.min(from.width,from.height,to.width,to.height)<2)return result;
    const sx=from.width/to.width,sy=from.height/to.height,layer=document.createElement('div');
    const radius=parseFloat(getComputedStyle(thumb).borderTopLeftRadius)||0;
    layer.className='stage-cover-flight';layer.setAttribute('aria-hidden','true');
    Object.assign(layer.style,{left:to.left+'px',top:to.top+'px',width:to.width+'px',height:to.height+'px',
      backgroundImage:`url("${artwork.replace(/"/g,'%22')}")`});
    target.setAttribute('data-cover-flight','');
    document.body.append(layer);
    const animation=layer.animate([
      {transform:`translate(${from.left-to.left}px,${from.top-to.top}px) scale(${sx},${sy})`,borderRadius:opening?`${radius/sx}px / ${radius/sy}px`:'0px'},
      {transform:'translate(0px,0px) scale(1,1)',borderRadius:opening?'0px':radius+'px'}
    ],{duration:opening?290:245,easing:'cubic-bezier(.22,.68,.25,1)',fill:'both'});
    flight={layer,animation,target};
    animation.onfinish=()=>{if(flight?.animation===animation)clearFlight();};
    return result;
  }
  window.addEventListener('resize',clearFlight);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearFlight();});
  reduced.addEventListener('change',()=>{if(reduced.matches)clearFlight();});

  function discardPending(){
    const image=pending;pending=null;
    if(image){image.onload=image.onerror=null;image.removeAttribute('src');}
  }

  function clearSurface(){
    if(active)return;
    frame.replaceChildren();frame.style.backgroundImage='';
    surface.style.removeProperty('--stage-tint');
    rendered='';empty.classList.remove('hidden');
  }

  function sampleTint(image) {
    const swatch=document.createElement('canvas');swatch.width=swatch.height=8;
    try{
      const ctx=swatch.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(image,0,0,8,8);const pixels=ctx.getImageData(0,0,8,8).data;
      const totals=[0,0,0];let weight=0;
      for(let i=0;i<pixels.length;i+=4){
        const w=(pixels[i+3]/255)*(.3+(Math.max(pixels[i],pixels[i+1],pixels[i+2])-Math.min(pixels[i],pixels[i+1],pixels[i+2]))/255);
        for(let j=0;j<3;j++)totals[j]+=pixels[i+j]*w;
        weight+=w;
      }
      if(weight)surface.style.setProperty('--stage-tint',totals.map(n=>Math.round(n/weight)).join(','));
    }catch{}finally{swatch.width=swatch.height=0;}
  }

  function showCurrent(){
    if(!active||rendered&&rendered===cover||pending)return;
    frame.replaceChildren();rendered='';
    frame.style.backgroundImage=thumbnail?`url("${thumbnail.replace(/"/g,'%22')}")`:'';
    surface.style.removeProperty('--stage-tint');
    empty.classList.toggle('hidden',!!thumbnail);
    if(!cover)return;
    const image=new Image(),source=cover;pending=image;
    image.alt='';image.className='stage-cover-image';image.decoding='async';image.draggable=false;
    image.onload=()=>{
      if(pending!==image||!active||cover!==source)return;
      pending=null;image.onload=image.onerror=null;rendered=source;
      if(image.naturalWidth&&image.naturalHeight)coverAspect=image.naturalWidth/image.naturalHeight;
      // Insert the same loaded element rather than requesting a second copy.
      frame.replaceChildren(image);frame.style.backgroundImage='';
      empty.classList.add('hidden');sampleTint(image);
    };
    image.onerror=()=>{
      if(pending!==image)return;
      pending=null;image.onload=image.onerror=null;
      empty.classList.toggle('hidden',!!thumbnail);
    };
    image.src=source;
  }

  window.stageVisual={
    available:true,source:'static-cover',transitionCover,
    setActive(value){
      active=!!value;clearTimeout(releaseTimer);
      if(active){showCurrent();return;}
      discardPending();
      if(motionPreference())clearSurface();
      else releaseTimer=setTimeout(clearSurface,190);
    },
    setCover(value,preview=''){
      const next=String(value||''),small=String(preview||'');
      if(next===cover&&small===thumbnail){showCurrent();return;}
      clearFlight();coverAspect=1;cover=next;thumbnail=small;discardPending();showCurrent();
    },
    setDamping(){},setEnergy(){},setAudioFrame(){},reset(){},
    releaseDormant(){clearSurface();},
    debug(){return{source:'static-cover',active,gpu:false,cover,animated:false,pending:!!pending,rendered};}
  };
})();
