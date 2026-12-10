'use strict';

const path=require('path');

function comparableRoot(value){
  if(typeof value!=='string'||!value.trim())return'';
  const resolved=path.resolve(value.trim());
  return process.platform==='win32'?resolved.toLocaleLowerCase():resolved;
}

function removeLibraryRoot(roots,value){
  const source=Array.isArray(roots)?roots.slice():[],target=comparableRoot(value);
  if(!target)return{roots:source,removed:false};
  const next=source.filter(root=>comparableRoot(root)!==target);
  return{roots:next,removed:next.length!==source.length};
}

module.exports={comparableRoot,removeLibraryRoot};
