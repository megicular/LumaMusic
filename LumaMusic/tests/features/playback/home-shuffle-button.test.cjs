'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const projectRoot=path.resolve(__dirname,'../../..');
const html=fs.readFileSync(path.join(projectRoot,'src','index.html'),'utf8');
const bootstrap=fs.readFileSync(path.join(projectRoot,'src','app','bootstrap.js'),'utf8');

const shuffleButtonIndex=html.indexOf('id="home-shuffle-btn"');
const locateButtonIndex=html.indexOf('id="locate-current-btn"');

assert.ok(shuffleButtonIndex>=0,'the home toolbar must contain #home-shuffle-btn');
assert.ok(locateButtonIndex>shuffleButtonIndex,'the home shuffle button must appear before the locate-current button');
assert.match(html,/id="home-shuffle-btn"[^>]*title="随机播放"[^>]*aria-label="随机播放"[^>]*disabled/,'the home shuffle button must have an accessible name and safe disabled default');
assert.match(bootstrap,/async function playRandomFromLibrary\(\)/,'the renderer must define the home random-play action');
assert.match(bootstrap,/function syncHomeShuffleButton\(\)/,'the renderer must synchronize home-only visibility and disabled state');
assert.match(bootstrap,/setPlayMode\('shuffle'\);\s*await playTrack\(track,state\.tracks\)/,'the action must enter shuffle mode before starting the selected track from the full library');
assert.match(bootstrap,/\$\('#home-shuffle-btn'\)\.addEventListener\('click',playRandomFromLibrary\)/,'the toolbar button must invoke the random-play action');

console.log('Home shuffle button contract tests passed');
