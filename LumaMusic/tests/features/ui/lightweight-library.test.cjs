'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'../../..',file),'utf8');
const html=read('src/index.html');
assert.doesNotMatch(html,/id="liquid-canvas"|src="features\/player-bar\/liquid-glass\.js"/,'default player must not allocate the legacy live glass renderer');
assert.match(html,/class="console-timeline"/,'progress belongs below playback controls');
assert.match(html,/class="console-cluster console-modes[\s\S]*?id="quality-badge"/,'output status belongs in the right cluster');
for(const id of ['now-cover','play-mode-btn','prev','play','next','queue-btn','mix-btn','volume','progress','time','controls-hide-btn'])
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id+' must keep its unique binding');
const library=read('src/features/library/runtime.js');
assert.match(library,/album-card\$\{playing\?/,'active album must be visibly marked');
const boot=read('src/app/bootstrap.js');
assert.match(boot,/const playerCover=coverUrl\(track,96\)/,'small player artwork must not request a large resource');
assert.match(boot,/stageCover&&document\.body\.classList\.contains\('stage-active'\)/,'high-resolution stage image is only preloaded while opening or showing stage');
assert.match(html,/id="progress"[^>]+role="slider"/,'seek control must be exposed to keyboard and assistive tools');
assert.match(boot,/function seekToPosition\(/,'pointer and keyboard controls must share the playback seek path');
assert.match(library,/state\.albumArtistFilter/,'different artists with the same album name must not cross-load tracks');
assert.match(boot,/cover',aspectRatio:stageCoverAspect,response:\.42,damping:1,targetPreload/,'stage-entry animation must reuse its existing image preload');
assert.doesNotMatch(boot,/\$\('#now-cover'\)\.addEventListener\('(?:pointerenter|focus)',\(\)=>preloadStageCover/,'hover/focus must not load the stage image');
const motion=read('src/app/motion-runtime.js');
assert.match(motion,/addEventListener\('resize',cancel/,'window resize must clear the previous overlay geometry');
assert.match(motion,/coverDeadline=setTimeout\(ready,900\)/,'a slow art decode must not leave the overlay stuck');
for(const control of ['minimize','maximize','close']){
  assert.match(html,new RegExp('data-window="'+control+'"[^>]*><svg[^>]*aria-hidden="true"'),control+' should use a decorative vector icon and keep its button label');
}
assert.match(html,/id="play-icon"[^>]*>[\s\S]*?class="icon-play"[\s\S]*?class="icon-pause"/,'use persistent transport icons, not replacement HTML');
assert.doesNotMatch(read('src/studio-theme.css'),/@font-face|https?:\/\//,'no bundled or remote font for this visual layer');
