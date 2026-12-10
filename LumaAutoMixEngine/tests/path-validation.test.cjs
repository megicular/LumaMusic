'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createEngineService,createPathPolicy}=require('../src/node/engine-service.cjs');
const {createSourcePreparer}=require('../src/node/source-preparer.cjs');

(async()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'luma-path-validation-')),cache=path.join(root,'cache'),existing=path.join(root,'track.wav');
  fs.writeFileSync(existing,Buffer.from('fixture'));
  try{
    assert.deepEqual(createPathPolicy(['','  ']).getRoots(),[]);
    const preparer=createSourcePreparer({ffmpegPath:()=>'',cacheDir:()=>cache,isAllowed:()=>true});
    await assert.rejects(()=>preparer.prepare({filePath:''}),error=>error.code==='INVALID_TRACK');
    await assert.rejects(()=>preparer.prepare({filePath:path.join(root,'missing.wav')}),error=>error.code==='FILE_NOT_FOUND');
    const existingResult=await preparer.prepare({filePath:existing});
    assert.equal(existingResult.ok,true);
    assert.equal(existingResult.filePath,existing);

    const service=createEngineService({clientId:'path-validation',allowedRoots:[root],cacheDir:cache});
    await assert.rejects(()=>service.prepareSource({filePath:''}),error=>error.code==='INVALID_TRACK');
    await assert.rejects(()=>service.prepareSource({filePath:path.join(root,'missing.wav')}),error=>error.code==='FILE_NOT_FOUND');
    await service.shutdown();
    console.log('AutoMix path validation tests passed');
  }finally{fs.rmSync(root,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
