(() => {
  let canvas=document.getElementById('liquid-canvas');
  const player=document.getElementById('player');if(!canvas||!player)return;

  function initSvgGlass(){
    const image=document.getElementById('luma-control-glass-map');if(!image)return false;
    const ua=navigator.userAgent||'';if((/Safari/.test(ua)&&!/Chrome/.test(ua))||/Firefox/.test(ua))return false;
    const probe=document.createElement('div');probe.style.backdropFilter='url(#luma-control-glass-filter)';if(!probe.style.backdropFilter)return false;
    const makeMap=()=>{const rect=player.getBoundingClientRect(),width=Math.max(240,Math.round(rect.width||400)),height=Math.max(48,Math.round(rect.height||92)),radius=Math.max(12,Math.round(parseFloat(getComputedStyle(player).borderRadius)||50)),edge=Math.min(width,height)*.035,innerW=Math.max(1,width-edge*2),innerH=Math.max(1,height-edge*2);const svg=`<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="glass-red" x1="100%" y1="0%" x2="0%" y2="0%"><stop offset="0%" stop-color="#0000"/><stop offset="100%" stop-color="red"/></linearGradient><linearGradient id="glass-blue" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#0000"/><stop offset="100%" stop-color="blue"/></linearGradient></defs><rect width="${width}" height="${height}" fill="black"/><rect width="${width}" height="${height}" rx="${radius}" fill="url(#glass-red)"/><rect width="${width}" height="${height}" rx="${radius}" fill="url(#glass-blue)" style="mix-blend-mode:difference"/><rect x="${edge.toFixed(2)}" y="${edge.toFixed(2)}" width="${innerW.toFixed(2)}" height="${innerH.toFixed(2)}" rx="${radius}" fill="hsl(0 0% 50% / 1)" style="filter:blur(11px)"/></svg>`;const value=`data:image/svg+xml,${encodeURIComponent(svg)}`;image.setAttribute('href',value);image.setAttributeNS('http://www.w3.org/1999/xlink','href',value);};
    makeMap();new ResizeObserver(makeMap).observe(player);document.documentElement.classList.add('control-glass-svg-ok');return true;
  }
  const svgGlassAvailable=initSvgGlass();
  // The player bar is a thin overlay; rendering it above 1× only allocates
  // more GPU surface memory without improving the perceived material.
  const LIQUID_GLASS_DPR_CAP=1;
  const vertex=`attribute vec2 position;varying vec2 uv;void main(){uv=position*.5+.5;gl_Position=vec4(position,0.,1.);}`;
  const fragment=`precision highp float;varying vec2 uv;uniform vec2 resolution,pointer;uniform float time,energy,impulse;uniform vec3 accent;float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}void main(){vec2 p=uv;float aspect=resolution.x/max(resolution.y,1.);vec2 q=vec2((p.x-.5)*aspect,p.y-.5),m=vec2((pointer.x-.5)*aspect,pointer.y-.5);float d=length(q-m),flow=noise(vec2(p.x*3.15-time*.042,p.y*5.7+time*.031)),ribbon=sin(p.x*8.2+p.y*2.9+time*.42+flow*2.6),caustic=pow(max(0.,ribbon*.5+.5),9.)*(.055+energy*.075),ripple=sin(d*29.-time*3.6)*exp(-d*5.8)*(impulse*.026+.006),ridge=pow(max(0.,1.-abs(p.y-(.28+.035*sin(p.x*4.6+time*.25)))),24.)*.1,lens=exp(-d*d*7.5)*(.025+impulse*.035),edgeGlow=pow(clamp(1.-abs(p.x-.5)*1.92,0.,1.),.32)*.014;vec3 tint=mix(vec3(.73,.9,.96),accent,.18+flow*.08),spectral=vec3(max(ripple,0.)*.52,abs(ripple)*.24,max(-ripple,0.)*.48),color=tint*(caustic+ridge+lens+edgeGlow)+spectral+vec3(1.)*(ridge*.45+lens*.22);float alpha=clamp(caustic*.7+ridge*.66+lens*.42+abs(ripple)*.38+edgeGlow,0.,.22);gl_FragColor=vec4(color,alpha);}`;

  let gl=null,program=null,buffer=null,uniforms=null,active=false,playing=false,transition=false,raf=0,timer=0,disposeTimer=0,started=performance.now(),energy=0,targetEnergy=0,impulse=0,pointerBoostUntil=0,sizeDirty=true;
  let pointer={x:.22,y:.46},accent=[159/255,230/255,213/255];
  const api={available:true,svgAvailable:svgGlassAvailable,gpuAvailable:false,setActive,setEnergy(value){targetEnergy=Math.max(0,Math.min(1,Number(value)||0));},setAccent(rgb){if(Array.isArray(rgb)&&rgb.length===3)accent=rgb.map(v=>Math.max(0,Math.min(255,v))/255);},setPlaybackActive(value){playing=!!value;if(active)schedule(true);},setTransitionActive(value){transition=!!value;if(active)schedule(true);},burst(value=.8){impulse=Math.max(impulse,value);pointerBoostUntil=performance.now()+1600;if(active){ensureGpu();schedule(true);}},releaseDormant(){if(!active)disposeGpu();},debug(){return{active,playing,transition,gpu:!!gl,fps:targetFps(),dprCap:LIQUID_GLASS_DPR_CAP};}};
  window.liquidGlass=api;

  function compile(type,source){const item=gl.createShader(type);gl.shaderSource(item,source);gl.compileShader(item);if(!gl.getShaderParameter(item,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(item)||'Shader compile failed');return item;}
  function ensureGpu(){
    if(gl)return true;clearTimeout(disposeTimer);
    try{
      gl=canvas.getContext('webgl',{alpha:true,antialias:false,depth:false,stencil:false,premultipliedAlpha:true,powerPreference:'low-power',preserveDrawingBuffer:false});if(!gl)throw new Error('WebGL unavailable');
      const vs=compile(gl.VERTEX_SHADER,vertex),fs=compile(gl.FRAGMENT_SHADER,fragment);program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program)||'Shader link failed');gl.useProgram(program);
      buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);const position=gl.getAttribLocation(program,'position');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);uniforms={};['resolution','pointer','time','energy','impulse','accent'].forEach(name=>uniforms[name]=gl.getUniformLocation(program,name));sizeDirty=true;api.gpuAvailable=true;canvas.classList.remove('unavailable');return true;
    }catch(error){console.warn('Liquid glass GPU unavailable',error);disposeGpu(false);canvas.classList.add('unavailable');api.available=svgGlassAvailable;return false;}
  }
  function replaceCanvas(){const next=canvas.cloneNode(false);canvas.replaceWith(next);canvas=next;sizeDirty=true;}
  function disposeGpu(replace=true){
    clearTimeout(timer);timer=0;if(raf)cancelAnimationFrame(raf);raf=0;if(!gl)return;
    try{if(buffer)gl.deleteBuffer(buffer);if(program)gl.deleteProgram(program);gl.getExtension('WEBGL_lose_context')?.loseContext();}catch{}gl=null;program=null;buffer=null;uniforms=null;api.gpuAvailable=false;if(replace)replaceCanvas();
  }
  function resize(){if(!gl||!sizeDirty)return;sizeDirty=false;const rect=player.getBoundingClientRect(),dpr=Math.min(LIQUID_GLASS_DPR_CAP,window.devicePixelRatio||1),width=Math.max(2,Math.round(rect.width*dpr)),height=Math.max(2,Math.round(rect.height*dpr));if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;gl.viewport(0,0,width,height);}}
  function targetFps(){return transition||performance.now()<pointerBoostUntil||impulse>.12?60:playing?24:12;}
  function render(now){raf=0;if(!active||document.hidden||!gl)return;resize();energy+=(targetEnergy-energy)*.08;impulse*=.94;gl.useProgram(program);gl.uniform2f(uniforms.resolution,canvas.width,canvas.height);gl.uniform2f(uniforms.pointer,pointer.x,pointer.y);gl.uniform1f(uniforms.time,(now-started)/1000);gl.uniform1f(uniforms.energy,energy);gl.uniform1f(uniforms.impulse,impulse);gl.uniform3f(uniforms.accent,...accent);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.drawArrays(gl.TRIANGLES,0,6);schedule();}
  function schedule(immediate=false){clearTimeout(timer);timer=0;if(raf)cancelAnimationFrame(raf);raf=0;if(!active||document.hidden||!ensureGpu())return;const wait=immediate?0:Math.max(0,1000/targetFps()-2);timer=setTimeout(()=>{timer=0;raf=requestAnimationFrame(render);},wait);}
  function setActive(value){active=!!value;clearTimeout(disposeTimer);if(active){ensureGpu();schedule(true);}else{clearTimeout(timer);timer=0;if(raf)cancelAnimationFrame(raf);raf=0;disposeGpu();}}
  player.addEventListener('pointermove',event=>{const r=player.getBoundingClientRect();pointer.x=(event.clientX-r.left)/Math.max(1,r.width);pointer.y=1-(event.clientY-r.top)/Math.max(1,r.height);impulse=Math.max(impulse,.18);pointerBoostUntil=performance.now()+900;if(active)schedule(true);},{passive:true});
  player.addEventListener('pointerdown',()=>{impulse=1;pointerBoostUntil=performance.now()+1600;if(active)schedule(true);});
  new ResizeObserver(()=>{sizeDirty=true;if(active)schedule(true);}).observe(player);
  document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(timer);timer=0;if(raf)cancelAnimationFrame(raf);raf=0;}else if(active)schedule(true);});
})();
