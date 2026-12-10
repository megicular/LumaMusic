'use strict';

const assert=require('node:assert/strict');
const {create,pickStart}=require('../../../src/features/playback/shuffle-order.js');

const tracks=Array.from({length:6},(_,index)=>({id:`track-${index}`,title:`Track ${index}`}));
const draws=[.92,.13,.71,.28,.56];let cursor=0;
const order=create(tracks,'track-3',()=>draws[cursor++%draws.length]);
assert.equal(order[0].id,'track-3','the clicked song must lead the locked shuffle order');
assert.equal(new Set(order.map(track=>track.id)).size,tracks.length,'shuffle order must contain every track exactly once');
assert.deepEqual(tracks.map(track=>track.id),['track-0','track-1','track-2','track-3','track-4','track-5'],'the source queue must not be mutated');
assert.deepEqual(order.map(track=>track.id),create(tracks,'track-3',(()=>{let index=0;return()=>draws[index++%draws.length];})()).map(track=>track.id),'one shuffle draw must remain deterministic after it is created');
assert.deepEqual(create([tracks[2]],tracks[2].id),[tracks[2]]);

assert.equal(pickStart([],undefined),null,'an empty library must not produce a random start');
assert.equal(pickStart([tracks[2]],tracks[2].id),tracks[2],'a single-track library must select its only track');
assert.equal(pickStart(tracks,tracks[3].id,()=>0),tracks[0],'the lower random boundary must select the first eligible track');
assert.equal(pickStart(tracks,tracks[3].id,()=>.999999),tracks[5],'the upper random boundary must select the last eligible track');
assert.notEqual(pickStart(tracks,tracks[3].id,()=>.6).id,tracks[3].id,'a multi-track library must not restart the current track');
assert.deepEqual(tracks.map(track=>track.id),['track-0','track-1','track-2','track-3','track-4','track-5'],'random start selection must not mutate the library');
console.log('Locked shuffle order tests passed');
