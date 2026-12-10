'use strict';
const assert=require('node:assert/strict');
const fs=require('fs');
const os=require('os');
const path=require('path');
const {spawn}=require('child_process');

function client(root){const child=spawn(process.execPath,[path.join(__dirname,'../src/sidecar/server.cjs')],{stdio:['pipe','pipe','pipe']}),pending=new Map();let buffer='',stderr='';child.stderr.on('data',data=>stderr+=data.toString());child.stdout.on('data',data=>{buffer+=data.toString();let index;while((index=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,index);buffer=buffer.slice(index+1);if(!line)continue;const message=JSON.parse(line),entry=pending.get(message.id);if(entry){pending.delete(message.id);entry(message);}}});let serial=0;return{child,stderr,call(method,params={}){const id=++serial;return new Promise(resolve=>{pending.set(id,resolve);child.stdin.write(`${JSON.stringify({jsonrpc:'2.0',id,method,params})}\n`);});}};}

(async()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'luma-sidecar-')),rpc=client(root);
  try{
    let response=await rpc.call('engine.hello',{protocolVersion:99,clientId:'test',allowedRoots:[root],cacheDir:path.join(root,'cache')});
    assert.equal(response.error.data.engineCode,'PROTOCOL_MISMATCH');
    response=await rpc.call('engine.hello',{protocolVersion:1,clientId:'test-player',allowedRoots:[root],config:{maxRateShiftPercent:17,analysisCacheLimitMb:1024},configRevision:6,cacheDir:path.join(root,'cache')});
    assert.equal(response.result.protocolVersion,1);
    assert.equal(response.result.clientId,'test-player');
    assert.equal(response.result.configPersistence,'host');
    response=await rpc.call('config.get');
    assert.equal(response.result.values.maxRateShiftPercent,17);
    assert.equal(response.result.revision,6);
    response=await rpc.call('config.update',{patch:{maxRateShiftPercent:18,analysisCacheLimitMb:1024}});
    assert.equal(response.result.values.maxRateShiftPercent,18);
    assert.equal(response.result.values.analysisCacheLimitMb,1024);
    response=await rpc.call('config.get');
    assert.equal(response.result.values.maxRateShiftPercent,18);
    response=await rpc.call('analysis.status');
    assert.equal(response.result.cache.directory,path.resolve(root,'cache','analysis'));
    assert.equal(response.result.cache.maxBytes,1024*1024*1024);
    assert.equal(response.result.cache.fileCount,0);
    response=await rpc.call('engine.hello',{protocolVersion:1,clientId:'restarted-in-process',allowedRoots:[root],config:{maxRateShiftPercent:19},configRevision:1,cacheDir:path.join(root,'cache')});
    assert.equal(response.result.clientId,'restarted-in-process');
    response=await rpc.call('config.get');
    assert.equal(response.result.values.maxRateShiftPercent,19);
    assert.equal(response.result.revision,1);
    response=await rpc.call('track.analyze',{track:{id:'bad',filePath:path.join(os.tmpdir(),'outside.flac'),duration:10}});
    assert.equal(response.result.code,'FILE_NOT_ALLOWED');
    response=await rpc.call('engine.shutdown');
    assert.equal(response.result.ok,true);
    await new Promise(resolve=>rpc.child.once('exit',resolve));
    assert.equal(fs.existsSync(path.join(root,'config')),false,'sidecar must not create an engine-owned settings directory');
    const restarted=client(root);
    response=await restarted.call('engine.hello',{protocolVersion:1,clientId:'test-player',allowedRoots:[root],cacheDir:path.join(root,'cache')});
    response=await restarted.call('config.get');
    assert.equal(response.result.values.maxRateShiftPercent,15,'host must resend its local settings after restarting the sidecar');
    await restarted.call('engine.shutdown');await new Promise(resolve=>restarted.child.once('exit',resolve));
    console.log('AutoMix JSON-RPC sidecar tests passed');
  }finally{if(!rpc.child.killed)rpc.child.kill();fs.rmSync(root,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
