'use strict';
const assert=require('node:assert/strict');
const {createHostSettingsClient}=require('../src/ui/settings-panel.js');

(async()=>{
  let saved=null;const applied=[];
  const storage={async load(){return saved;},async save(record){saved=record;}};
  const first=createHostSettingsClient(storage,{engineVersion:'test',onApply:(record,reason)=>applied.push({record,reason})});
  const defaults=await first.getConfig();
  assert.equal(defaults.persistence,'host');
  assert.equal(defaults.values.matchWindowSeconds,20);
  assert.equal(saved.type,'luma-automix-host-config');
  await first.updateConfig({matchWindowSeconds:10,maxRateShiftPercent:18});
  assert.equal(saved.values.matchWindowSeconds,10);
  assert.equal(applied.at(-1).reason,'update');
  const second=createHostSettingsClient(storage);
  const restored=await second.getConfig();
  assert.equal(restored.values.maxRateShiftPercent,18,'a new panel client must read the player-owned settings first');
  const reset=await second.resetConfig();
  assert.equal(reset.values.matchWindowSeconds,20);
  assert.equal(reset.values.maxRateShiftPercent,15);
  saved={schemaVersion:2,revision:8,values:{...saved.values,transitionLoudnessPercent:120}};
  const migrated=await createHostSettingsClient(storage).getConfig();
  assert.equal(migrated.revision,8);
  assert.equal(Object.hasOwn(migrated.values,'transitionLoudnessPercent'),false);
  console.log('AutoMix reusable host settings client tests passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
