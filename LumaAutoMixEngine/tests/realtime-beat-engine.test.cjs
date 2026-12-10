const assert=require('node:assert/strict');
const {BeatEngine,VERSION}=require('../src/web/realtime-beat-engine.js');

assert.equal(VERSION,'the-audio-player-rt-v1');
const engine=new BeatEngine(),frequencyData=new Uint8Array(1024),timeData=new Uint8Array(2048).fill(128);
frequencyData.fill(18);for(let i=2;i<10;i++)frequencyData[i]=190;
const base={frequencyData,timeData,sampleRate:48000,fftSize:2048,time:2,dt:1/60};
const quiet=engine.process(base);
const scheduled=engine.process({...base,time:2.5,scheduledBeat:{strength:.9,impact:.8}});
assert.equal(typeof quiet.energy,'number');
assert.equal(scheduled.onset,true);
assert.ok(scheduled.beat>.4,'scheduled beat should drive the original visual pulse');
console.log('beat engine tests passed');
