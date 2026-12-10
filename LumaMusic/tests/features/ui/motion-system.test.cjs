'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const root=path.resolve(__dirname,'../../..');
const motion=fs.readFileSync(path.join(root,'src/app/motion-runtime.js'),'utf8');
const bootstrap=fs.readFileSync(path.join(root,'src/app/bootstrap.js'),'utf8');
const queue=fs.readFileSync(path.join(root,'src/features/playback/queue-runtime.js'),'utf8');
const styles=fs.readFileSync(path.join(root,'src/styles.css'),'utf8');
const studioTheme=fs.readFileSync(path.join(root,'src/studio-theme.css'),'utf8');

const stage=fs.readFileSync(path.join(root,'src/features/visual-stage/stage-visual.js'),'utf8');
assert.doesNotMatch(motion,/luma-shared-cover-overlay/,'the full-size cover no longer changes geometry during a transition');
assert.match(studioTheme,/body\[data-theme="light"\] \.visual-stage/,'the light stage background must survive exit');
assert.match(studioTheme,/transition: opacity 160ms ease, visibility 0s linear 160ms/,'use a single short opacity transition');
assert.match(stage,/frame\.replaceChildren\(image\)/,'display the already loaded cover instead of issuing a second request');
assert.match(stage,/pending!==image\|\|!active\|\|cover!==source/,'late images must not win after closing or changing tracks');
assert.match(stage,/releaseTimer=setTimeout\(clearSurface,190\)/,'release decoded art after the exit fade');
assert.match(bootstrap,/\$\('#stage-back-btn'\)\.focus/,'entering the stage must transfer keyboard focus');
assert.match(bootstrap,/openPanel\(\);\$\('#now-cover'\)\.focus/,'leaving the stage must restore focus');
assert.match(queue,/springScroll\(panel,bounded,\{response:\.46\}\)/,'queue locate must animate from the current scroll position');
assert.match(queue,/located\.classList\.add\('queue-located'\)/,'queue locate must keep the final highlight pulse');
assert.match(styles,/@keyframes luma-queue-locate/,'the queue locate pulse keyframes must exist');

console.log('motion system tests passed');
