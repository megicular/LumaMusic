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
