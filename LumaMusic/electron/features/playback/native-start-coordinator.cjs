'use strict';

function superseded(){return{ok:false,code:'NATIVE_START_SUPERSEDED',superseded:true,error:'Native start request was superseded'};}

function createNativeStartCoordinator(){
  let generation=0,tail=Promise.resolve(),active=null;

  function run(operation){
    if(typeof operation!=='function')throw new TypeError('Native start operation must be a function');
    if(active)active.abort();

    const request=++generation,handlers=new Set();
    let aborted=false;
    const context={
      request,
      isCurrent:()=>!aborted&&request===generation,
      onAbort(handler){
        if(typeof handler!=='function')return()=>{};
        if(aborted){handler();return()=>{};}
        handlers.add(handler);
        return()=>handlers.delete(handler);
      },
      abort(){
        if(aborted)return;
        aborted=true;
        for(const handler of [...handlers])handler();
        handlers.clear();
      },
    };

    active=context;
    const result=tail.then(()=>context.isCurrent()?operation(context):superseded());
    tail=result.catch(()=>{});
    return result.finally(()=>{if(active===context)active=null;});
  }

  function cancel(){
    generation++;
    if(active){active.abort();active=null;}
  }

  return{run,cancel,get generation(){return generation;}};
}

module.exports={createNativeStartCoordinator,superseded};
