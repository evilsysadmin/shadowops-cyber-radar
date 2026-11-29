'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {build,staticFiles}=require('../scripts/build-static.cjs');
const allowedDirs=new Set(staticFiles.map(f=>path.posix.dirname(f)).filter(p=>p!=='.'));
const allowedFiles=new Set([...staticFiles,'release.json']);
const maxTotal=16*1024*1024,maxManifest=64*1024;
function readBounded(file,limit){
 const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
 try{
  const before=fs.fstatSync(fd);
  if(!before.isFile()||before.size>limit)throw Error('Release asset exceeds size limit or is not regular');
  const buffer=Buffer.alloc(before.size+1);let length=0;
  while(length<buffer.length){const n=fs.readSync(fd,buffer,length,buffer.length-length,null);if(!n)break;length+=n;}
  const after=fs.fstatSync(fd);
  if(length!==before.size||after.size!==before.size||after.mtimeMs!==before.mtimeMs||after.ctimeMs!==before.ctimeMs)throw Error('Release asset changed during read');
  return buffer.subarray(0,length);
 }finally{fs.closeSync(fd);}
}
function inventory(dir,prefix='',budget={remaining:maxTotal}){
 if(!fs.lstatSync(dir).isDirectory())throw Error('Release directory must be a real directory');
 return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
  const rel=prefix+entry.name,absolute=path.join(dir,entry.name);
  if(entry.isDirectory()){if(!allowedDirs.has(rel))throw Error('Unexpected release directory: '+rel);return inventory(absolute,rel+'/',budget);}
  if(!entry.isFile())throw Error('Unexpected non-regular asset: '+rel);
  if(!allowedFiles.has(rel))throw Error('Unexpected static release inventory: '+rel);
  const bytes=readBounded(absolute,Math.min(budget.remaining,rel==='release.json'?maxManifest:maxTotal));
  budget.remaining-=bytes.length;
  return [{path:rel,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')}];
 }).sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
}
function exactInventory(files){
 const expected=[...staticFiles].sort();
 if(JSON.stringify(files.map(f=>f.path))!==JSON.stringify(expected)||files.find(f=>f.path==='.nojekyll')?.bytes!==0)throw Error('Unexpected static release inventory');
}
function manifest(dir,sha){
 if(typeof sha!=='string'||! /^[a-f0-9]{40}$/.test(sha))throw Error('Exact Git commit SHA required');
 const files=inventory(dir);
 exactInventory(files);
 return {schemaVersion:1,repository:'evilsysadmin/shadowops-cyber-radar',sourceSha:sha,files,contentSha256:crypto.createHash('sha256').update(JSON.stringify(files)).digest('hex')};
}
function candidate(destination,sha){
 if(typeof sha!=='string'||! /^[a-f0-9]{40}$/.test(sha))throw Error('Exact Git commit SHA required');
 const output=build(destination);
 try{
  const release=manifest(output,sha);
  fs.writeFileSync(path.join(output,'release.json'),JSON.stringify(release,null,2)+'\n',{flag:'wx'});
  return release;
 }catch(error){fs.rmSync(output,{recursive:true,force:true});throw error;}
}
function verify(dir,sha){
 const files=inventory(dir).filter(f=>f.path!=='release.json');
 exactInventory(files);
 const saved=JSON.parse(readBounded(path.join(dir,'release.json'),maxManifest).toString('utf8'));
 if(typeof sha!=='string'||! /^[a-f0-9]{40}$/.test(sha)||!saved||Object.keys(saved).sort().join(',')!=='contentSha256,files,repository,schemaVersion,sourceSha'||saved.schemaVersion!==1||saved.repository!=='evilsysadmin/shadowops-cyber-radar'||saved.sourceSha!==sha||JSON.stringify(saved.files)!==JSON.stringify(files)||saved.contentSha256!==crypto.createHash('sha256').update(JSON.stringify(files)).digest('hex'))throw Error('Release integrity or source SHA mismatch');
 return saved;
}
module.exports={candidate,verify};
