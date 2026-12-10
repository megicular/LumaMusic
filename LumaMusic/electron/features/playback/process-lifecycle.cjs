'use strict';

function waitForProcessExit(child,{graceMs=160,timeoutMs=700}={}){
  if(!child||child.exitCode!==null)return Promise.resolve();
  return new Promise(resolve=>{
    let settled=false,forceTimer=0,timeoutTimer=0;
    const finish=()=>{if(settled)return;settled=true;clearTimeout(forceTimer);clearTimeout(timeoutTimer);child.removeListener?.('close',finish);child.removeListener?.('exit',finish);resolve();};
    child.once('close',finish);child.once('exit',finish);
    forceTimer=setTimeout(()=>{try{if(child.exitCode===null&&!child.killed)child.kill();}catch{}},Math.max(0,Number(graceMs)||0));
    timeoutTimer=setTimeout(finish,Math.max(1,Number(timeoutMs)||1));
  });
}

module.exports={waitForProcessExit};
