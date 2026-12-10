'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {move,remove,insertNext,centeredScrollTop}=require('../../../src/features/playback/queue-operations.js');
const tracks=Array.from({length:5},(_,index)=>({id:`track-${index}`}));

assert.deepEqual(move(tracks,4,1).map(track=>track.id),['track-0','track-4','track-1','track-2','track-3']);
assert.deepEqual(move(tracks,0,4).map(track=>track.id),['track-1','track-2','track-3','track-4','track-0']);
assert.deepEqual(remove(tracks,2).map(track=>track.id),['track-0','track-1','track-3','track-4']);
const movedNext=insertNext(tracks,2,tracks[0]);assert.deepEqual(movedNext.queue.map(track=>track.id),['track-1','track-2','track-0','track-3','track-4']);assert.equal(movedNext.currentIndex,1);assert.equal(movedNext.insertedIndex,2);
const newNext=insertNext(tracks,1,{id:'new'});assert.deepEqual(newNext.queue.map(track=>track.id),['track-0','track-1','new','track-2','track-3','track-4']);assert.equal(newNext.currentIndex,1);assert.equal(newNext.insertedIndex,2);
assert.equal(insertNext(tracks,1,tracks[1]).alreadyCurrent,true);
assert.equal(centeredScrollTop(600,500,300,60,2400),680);
assert.equal(centeredScrollTop(0,500,30,60,2400),0);
assert.equal(centeredScrollTop(1800,500,470,60,2200),1700);
const library=fs.readFileSync(path.join(__dirname,'../../../src/features/library/runtime.js'),'utf8');
const runtime=fs.readFileSync(path.join(__dirname,'../../../src/features/playback/queue-runtime.js'),'utf8');
const bootstrap=fs.readFileSync(path.join(__dirname,'../../../src/app/bootstrap.js'),'utf8');
const studioTheme=fs.readFileSync(path.join(__dirname,'../../../src/studio-theme.css'),'utf8');
assert.match(library,/const QUEUE_ROW_HEIGHT=71/);
assert.match(library,/const count=Math\.max\(10,Math\.ceil\(\(panel\.clientHeight\|\|620\)\/QUEUE_ROW_HEIGHT\)\+8\)/);
assert.match(library,/maxStart=Math\.max\(0,state\.queue\.length-count\),start=Math\.min\(requestedStart,maxStart\)/);
assert.match(library,/visible=state\.queue\.slice\(start,end\)/);
assert.match(runtime,/addEventListener\('scroll',\(\)=>requestAnimationFrame\(\(\)=>renderQueue\(false\)\)/);
assert.match(bootstrap,/if\(queue\)observeLazyCovers\(\$\('#queue-list'\)\);else renderQueue\(\)/,'closing a side panel must reset the queue virtualization cache');
assert.match(studioTheme,/body\[data-panel="queue"\] \.scrim,\s*body\[data-panel="settings"\] \.scrim/,'settings and queue must share the same blurred backdrop');
console.log('Playback queue operation tests passed');
