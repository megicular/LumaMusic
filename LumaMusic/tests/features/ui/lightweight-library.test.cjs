'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'../../..',file),'utf8');
const html=read('src/index.html');
assert.doesNotMatch(html,/id="liquid-canvas"|src="features\/player-bar\/liquid-glass\.js"/,'default player must not allocate the legacy live glass renderer');
assert.match(html,/class="console-timeline"/,'progress belongs below playback controls');
assert.match(html,/class="now-meta[\s\S]*?id="quality-badge"/,'the full format belongs under the current track');
for(const id of ['now-cover','play-mode-btn','prev','play','next','queue-btn','mix-btn','volume','progress','time'])
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id+' must keep its unique binding');
const library=read('src/features/library/runtime.js');
assert.match(library,/album-card\$\{playing\?/,'active album must be visibly marked');
const boot=read('src/app/bootstrap.js');
assert.match(boot,/const playerCover=coverUrl\(track,96\)/,'small player artwork must not request a large resource');
assert.match(html,/id="progress"[^>]+role="slider"/,'seek control must be exposed to keyboard and assistive tools');
assert.match(boot,/function seekToPosition\(/,'pointer and keyboard controls must share the playback seek path');
assert.match(library,/state\.albumArtistFilter/,'different artists with the same album name must not cross-load tracks');
assert.doesNotMatch(boot,/\$\('#now-cover'\)\.addEventListener\('(?:pointerenter|focus)',\(\)=>preloadStageCover/,'hover/focus must not load the stage image');
assert.doesNotMatch(html,/id="(?:controls-hide-btn|player-recall)"/,'the stage transport remains visible without a toggle');
for(const control of ['minimize','maximize','close']){
  assert.match(html,new RegExp('data-window="'+control+'"[^>]*><svg[^>]*aria-hidden="true"'),control+' should use a decorative vector icon and keep its button label');
}
assert.match(html,/id="play-icon"[^>]*>[\s\S]*?class="icon-play"[\s\S]*?class="icon-pause"/,'use persistent transport icons, not replacement HTML');
assert.doesNotMatch(read('src/studio-theme.css'),/@font-face|https?:\/\//,'no bundled or remote font for this visual layer');
assert.match(read('src/studio-theme.css'),/white-space: normal; overflow: visible; overflow-wrap: anywhere; text-overflow: clip;/,'the full audio format must wrap instead of being truncated');

assert.match(html,/id="sidebar-toggle"[^>]*aria-controls="library-nav"/);
assert.match(boot,/localStorage.setItem\('luma-sidebar',sidebarPreference\)/);
assert.doesNotMatch(html, /class="sidebar-brand">(?:(?!<nav)[\s\S])*?id="sidebar-toggle"/,
  'sidebar toggle must not share the narrow brand row');
assert.match(html, /class="sidebar-bottom">(?:(?!<\/aside>)[\s\S])*?id="sidebar-toggle"/,
  'sidebar toggle belongs below the settings and theme controls');
const foldButton=html.match(/<button id="sidebar-toggle"[^>]*>([\s\S]*?)<\/button>/);
assert.ok(foldButton,'fold control must exist');
assert.equal(foldButton[1].replace(/<[^>]*>/g,'').trim(),'','fold control is icon-only');
const ivory=read('src/ivory-library.css');
assert.match(ivory,/@media \(prefers-reduced-motion: no-preference\)/);

assert.match(html,/id="handoff-rail"/,'render the AutoMix transition in the existing seek rail');
assert.match(html,/src="features\/automix\/handoff-visual\.js"/);
const automix=read('src/features/automix/runtime.js');
assert.match(automix,/handoffVisual\?\.setOutgoing/,'glow/rail visual must receive real active state');
assert.match(automix,/setNowPlaying\(prepared\.track,quality,\{recipe:prepared\.recipe,position:continuationPosition,rhythm:prepared\.visualRhythm\?\.incoming,continued\}\)/);
assert.match(automix,/setNowPlaying\(prepared\.track,quality,\{recipe:prepared\.recipe,position:state\.pcmPosition,rhythm:prepared\.visualRhythm\?\.incoming,continued\}\)/);

assert.match(ivory,/#mix-btn\.is-mixing::before/,'only the transition button may glow');
assert.doesNotMatch(html,/mix-wave-secondary/,'remove the rejected two-wave button glyph');
