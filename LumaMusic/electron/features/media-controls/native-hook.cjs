'use strict';

const path=require('path');

function createNativeMediaHook({spawn,getExecutablePath,onAction,onStatus=()=>{},platform=process.platform,restartDelayMs=1000}){
  const state={supported:platform==='win32',running:false,ready:false,restarts:0,lastError:''};
  let child=null,buffer='',stopped=false,restartTimer=0;

  function publish(){onStatus({...state});}
  function scheduleRestart(){
    if(stopped||restartTimer)return;
    state.restarts++;
    restartTimer=setTimeout(()=>{restartTimer=0;start();},restartDelayMs);
    restartTimer.unref?.();
  }
  function start(){
    if(!state.supported||child)return !!child;
    stopped=false;
    let executable='';
    try{executable=getExecutablePath();}catch(error){state.lastError=error?.message||String(error);publish();scheduleRestart();return false;}
    try{
      child=spawn(executable,['--media-hooks','--parent-pid',String(process.pid)],{windowsHide:true,cwd:path.dirname(executable),stdio:['ignore','pipe','pipe']});
      state.running=true;state.ready=false;state.lastError='';publish();
    }catch(error){
      child=null;state.running=false;state.lastError=error?.message||String(error);publish();scheduleRestart();return false;
    }
    const current=child;
    current.stdout?.setEncoding?.('utf8');
    current.stdout?.on?.('data',chunk=>{
      buffer+=chunk;const lines=buffer.split(/\r?\n/);buffer=lines.pop()||'';
      for(const line of lines){
        let event;try{event=JSON.parse(line);}catch{continue;}
        if(event.event==='ready'){state.ready=true;publish();}
        else if(event.event==='media-key'&&['next','previous','play-pause'].includes(event.action))onAction(event.action);
        else if(event.event==='error'){state.lastError=event.message||'Native media hook failed';publish();}
      }
    });
    current.stderr?.setEncoding?.('utf8');
    current.stderr?.on?.('data',chunk=>{state.lastError=String(chunk).trim()||state.lastError;publish();});
    current.on?.('error',error=>{state.lastError=error?.message||String(error);publish();});
    current.on?.('close',code=>{
      if(child!==current)return;
      child=null;state.running=false;state.ready=false;buffer='';
      if(code&&!state.lastError)state.lastError=`Native media hook exited (${code})`;
      publish();
      if(!stopped)scheduleRestart();
    });
    return true;
  }
  function stop(){
    stopped=true;
    if(restartTimer){clearTimeout(restartTimer);restartTimer=0;}
    const current=child;child=null;
    if(current){try{current.kill();}catch{}}
    state.running=false;state.ready=false;publish();
  }
  return{start,stop,status:()=>({...state})};
}

module.exports={createNativeMediaHook};
