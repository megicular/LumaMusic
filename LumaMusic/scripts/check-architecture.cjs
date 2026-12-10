'use strict';

const fs=require('fs');
const path=require('path');
const vm=require('vm');

const root=path.resolve(__dirname,'..');
const required=[
  'src/app/bootstrap.js',
  'src/features/playback/shuffle-order.js',
  'src/features/playback/queue-operations.js',
  'src/features/playback/handoff-continuity.js',
  'src/features/playback/queue-runtime.js',
  'src/features/automix/runtime.js',
  'src/features/dsd/runtime.js',
  'src/features/library/runtime.js',
  'src/features/player-bar/liquid-glass.js',
  'src/features/media-controls/runtime.js',
  'src/features/visual-stage/stage-visual.js',
  'electron/features/automix/qa-runner.cjs',
  'electron/features/playback/handoff-qa-runner.cjs',
  'electron/features/playback/dsd-routing.cjs',
  'electron/features/playback/process-lifecycle.cjs',
  'electron/features/media-controls/service.cjs',
  'electron/features/library/cover-cache.cjs',
  'electron/features/library/root-store.cjs',
  'node_modules/@luma/automix-engine/dist/browser/core.umd.js',
  'node_modules/@luma/automix-engine/dist/browser/web-audio-executor.umd.js',
  'node_modules/@luma/automix-engine/dist/browser/settings-panel.umd.js',
  'node_modules/@luma/automix-engine/dist/browser/transition-clock-worklet.js',
  'node_modules/@luma/automix-engine/src/node/index.cjs',
];
const retired=[
  'src/app.js','src/automix-engine.js','src/the-audio-beat-engine.js',
  'src/liquid-glass.js','src/stage-visual.js','electron/the-audio-beat-analyzer.cjs',
  'src/features/automix/planner.js','src/features/automix/policy.js','src/features/automix/transition-clock-worklet.js','src/features/automix/rhythm/realtime-beat-engine.js',
  'electron/features/automix/analysis-service.cjs','electron/features/automix/profile-builder.cjs','electron/features/automix/rhythm/beat-analyzer.cjs',
];

for(const relative of required){
  if(!fs.existsSync(path.join(root,relative)))throw new Error(`Missing architecture module: ${relative}`);
}
for(const relative of retired){
  if(fs.existsSync(path.join(root,relative)))throw new Error(`Retired module path returned: ${relative}`);
}

const sourceRoots=['src','electron','tests','scripts'];
const files=[];
function collect(directory){
  for(const entry of fs.readdirSync(directory,{withFileTypes:true})){
    const absolute=path.join(directory,entry.name);
    if(entry.isDirectory())collect(absolute);
    else if(/\.(?:js|cjs)$/.test(entry.name))files.push(absolute);
  }
}
for(const directory of sourceRoots)collect(path.join(root,directory));
for(const file of files){
  try{new vm.Script(fs.readFileSync(file,'utf8'),{filename:file});}
  catch(error){throw new Error(`${path.relative(root,file)}\n${error.stack||error.message}`);}
}

const index=fs.readFileSync(path.join(root,'src/index.html'),'utf8');
for(const relative of required.filter(file=>file.startsWith('src/')&&file.endsWith('.js'))){
  const browserPath=relative.slice(4).replaceAll('\\','/');
  if(!index.includes(`src="${browserPath}"`))throw new Error(`index.html does not load ${browserPath}`);
}
for(const browserPath of['../node_modules/@luma/automix-engine/dist/browser/core.umd.js','../node_modules/@luma/automix-engine/dist/browser/web-audio-executor.umd.js','../node_modules/@luma/automix-engine/dist/browser/settings-panel.umd.js'])if(!index.includes(`src="${browserPath}"`))throw new Error(`index.html does not load engine bundle ${browserPath}`);

console.log(`Architecture check passed (${files.length} JavaScript modules).`);
