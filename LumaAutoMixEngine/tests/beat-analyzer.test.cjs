'use strict';
const assert=require('node:assert/strict');
const {buildBeatMapFromLowEnergy}=require('../src/analysis/rhythm/beat-analyzer.cjs');

const hopSec=.01,duration=32,frames=Math.round(duration/hopSec),lowEnergy=new Array(frames).fill(.0003),hitEnergy=new Array(frames).fill(.0002);
for(let beat=0;beat<62;beat++){
  const time=.5+beat*.5,isDownbeat=beat%4===2,amplitude=isDownbeat?.11:.035,start=Math.max(0,Math.round((time-.004)/hopSec)),end=Math.min(frames,Math.round((time+.055)/hopSec));
  for(let frame=start;frame<end;frame++){
    const phase=(frame*hopSec-time)/.055,envelope=phase>=0?Math.exp(-phase*18):0;
    lowEnergy[frame]+=amplitude*envelope;
    hitEnergy[frame]=Math.max(hitEnergy[frame],amplitude*envelope*.8);
  }
}

const map=buildBeatMapFromLowEnergy(lowEnergy,hitEnergy,hopSec,duration),downbeats=map.beats.filter(beat=>beat.combo==='downbeat'),others=map.beats.filter(beat=>beat.combo!=='downbeat');
const meanLow=items=>items.reduce((sum,item)=>sum+Number(item.low||0),0)/Math.max(1,items.length);
assert.ok(downbeats.length>=6,'the analyzer must place downbeats throughout the fixture');
assert.ok(map.barPhase&&Array.isArray(map.barPhase.scores),'bar-phase diagnostics must be reported');
assert.ok(meanLow(downbeats)>meanLow(others)*1.15,`downbeats must carry more low-frequency weight (${meanLow(downbeats)} vs ${meanLow(others)})`);
assert.ok(downbeats.every(beat=>Math.abs((beat.time-1.5)/.5-Math.round((beat.time-1.5)/.5))<.25),'downbeats must stay on the inferred four-beat phase');
console.log('AutoMix bar-phase detection tests passed');
