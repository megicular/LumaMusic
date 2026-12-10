(() => {
  const surface=document.getElementById('visual-stage');
  const frame=document.getElementById('stage-backdrop');
  const empty=document.getElementById('stage-empty');
  let active=false,cover='',thumbnail='',pending=null,rendered='',releaseTimer=0;
  const motionPreference=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;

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
    available:true,source:'static-cover',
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
      cover=next;thumbnail=small;discardPending();showCurrent();
    },
    setDamping(){},setEnergy(){},setAudioFrame(){},reset(){},
    releaseDormant(){clearSurface();},
    debug(){return{source:'static-cover',active,gpu:false,cover,animated:false,pending:!!pending,rendered};}
  };
})();
