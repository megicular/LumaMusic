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

assert.match(motion,/const interruptedRect\s*=\s*activeSharedElement\?\.currentRect\?\.\(\)\s*\|\|\s*null/,'shared cover transitions must resume from the current presented geometry');
assert.match(motion,/aspectRatio/,'shared cover geometry must preserve the image aspect ratio');
assert.match(motion,/acceleration=omega\*omega\*\(1-progress\)-2\*damping\*omega\*velocity/,'shared cover motion must use a damped spring');
assert.match(motion,/const initialImage=cssImage\(style\.backgroundImage\)\|\|cssImage\(targetStyle\.backgroundImage\)/,'shared cover transitions must retain the source image instead of starting with an empty layer');
assert.match(motion,/highResolutionReady/,'shared cover transitions must wait for the decoded target image before handoff');
assert.match(motion,/target\.style\.transition='none';target\.style\.opacity='1'/,'shared cover handoff must stage the target before fading the temporary layer');
assert.match(motion,/overlay\.style\.transition='opacity 140ms/,'shared cover handoff must fade only the temporary layer');
assert.doesNotMatch(motion,/overlay\.style\.backgroundImage=resolvedTargetImage/,'shared cover transitions must not repaint the image mid-flight');
assert.doesNotMatch(motion,/box-shadow:0 22px 64px rgba\(0,0,0,\.32\)/,'shared cover transitions must not carry a fixed dark stage shadow into the target');
assert.match(studioTheme,/body\[data-theme="light"\] \.visual-stage/,'the light stage background must survive the stage-active class removal during exit');
assert.doesNotMatch(motion,/duration=Math\.max\(320,Number\(options\.duration\)\|\|520\)/,'shared cover transitions must not use the old fixed-duration animation');
assert.match(bootstrap,/aspectRatio:stageCoverAspect,response:\.42,damping:1/,'entering the stage must use the cover spring');
assert.match(bootstrap,/aspectRatio:stageCoverAspect,response:\.34,damping:1/,'leaving the stage must use a faster mirrored spring');
assert.match(queue,/springScroll\(panel,bounded,\{response:\.46\}\)/,'queue locate must animate from the current scroll position');
assert.match(queue,/located\.classList\.add\('queue-located'\)/,'queue locate must keep the final highlight pulse');
assert.match(styles,/@keyframes luma-queue-locate/,'the queue locate pulse keyframes must exist');

console.log('motion system tests passed');
