'use strict';

const assert=require('node:assert/strict');
const {resolveContinuationPosition,isSafeNativeStart}=require('../../../src/features/playback/handoff-continuity.js');

assert.equal(resolveContinuationPosition(16.4,15),16.4);
assert.equal(resolveContinuationPosition(0,15),15);
assert.equal(resolveContinuationPosition(Number.NaN,12.5),12.5);
assert.equal(isSafeNativeStart(15,15.3),true);
assert.equal(isSafeNativeStart(15,15.3,false),false);
assert.equal(isSafeNativeStart(15,0),false);
assert.equal(isSafeNativeStart(28,25),false);
assert.equal(isSafeNativeStart(0,0),true);
assert.equal(isSafeNativeStart(12,Number.NaN),false);

console.log('Playback handoff continuity tests passed');
