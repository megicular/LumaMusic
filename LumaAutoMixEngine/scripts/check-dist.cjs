'use strict';

const fs=require('fs');
const os=require('os');
const path=require('path');
const esbuild=require('esbuild');

const root=path.resolve(__dirname,'..'),temporary=fs.mkdtempSync(path.join(os.tmpdir(),'luma-automix-dist-'));
const browserBuilds=[
  ['src/browser/core-entry.js','core.umd.js','LumaAutoMixBundle'],
  ['src/browser/web-entry.js','web-audio-executor.umd.js','LumaAutoMixWebBundle'],
  ['src/ui/settings-panel.js','settings-panel.umd.js','LumaAutoMixSettingsPanelBundle'],
];

function assertSame(actual,expected,label){
  const left=fs.readFileSync(actual),right=fs.readFileSync(expected);
  if(!left.equals(right))throw new Error(`${label} is stale; run pnpm build before packing`);
}

try{
  for(const[entry,name,globalName]of browserBuilds){
    const generated=path.join(temporary,name);
    esbuild.buildSync({entryPoints:[path.join(root,entry)],outfile:generated,bundle:true,format:'iife',globalName,platform:'browser',target:['chrome120'],minify:false,sourcemap:false,legalComments:'none'});
    assertSame(generated,path.join(root,'dist/browser',name),name);
  }
  const generatedSidecar=path.join(temporary,'server.cjs');
  esbuild.buildSync({entryPoints:[path.join(root,'src/sidecar/server.cjs')],outfile:generatedSidecar,bundle:true,format:'cjs',platform:'node',target:['node20'],external:['ffmpeg-static','mpg123-decoder'],legalComments:'none'});
  assertSame(generatedSidecar,path.join(root,'dist/sidecar/server.cjs'),'server.cjs');
  console.log('Engine distribution bundles match source.');
}finally{
  fs.rmSync(temporary,{recursive:true,force:true});
}
