// Verify a locally provisioned desk. No processes are started. Output
// contains counts and public component names only.
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {fabrics,installation,loadJSON} from '../server/hero-files.mjs';
import {memoryAt} from '../server/hero-memory.mjs';
import {cues} from '../server/hero-lines.mjs';
import {recorded} from '../server/hero-speech.mjs';

const parts=['cap','spine',...fabrics,'engine','gemma','muse','whisper','encoder','decoder','tokens','python','wheel','filter','voice'];
export async function verifyDesk(install,{deep=false}={}){
  if(!install)return {installed:false};
  const data=loadJSON(join(install.root,'install.json'),24576);
  const mismatches=[];
  let verified=0;
  for(const name of [...parts,...['board','rides','tackle'].filter(k=>data?.files?.[k])]){
    if(!install.available(name)){mismatches.push(name);continue;}
    try{
      const path=await install.file(name);
      if(deep){
        const h=createHash('sha256');
        for await(const chunk of createReadStream(path,{highWaterMark:1024*1024}))h.update(chunk);
        if(h.digest('hex')!==data?.files?.[name]?.sha)throw Error('File changed');
      }
      verified++;
    }catch{mismatches.push(name);}
  }
  if(data.files.tackle&&!await install.prop('tackle')&&!mismatches.includes('tackle'))mismatches.push('tackle');
  const outfits=[];
  for(const look of ['cap',...fabrics]){
    if(mismatches.includes(look))continue;
    const pack=await install.outfit(look);
    const portrait=!!install.portrait(look)&&!!install.portrait(look,true);
    outfits.push({look,portrait,rig:pack.rig?.format===1,ride:pack.skate?.length===88,board:pack.board?.parts?.length===5,takes:Object.keys(pack.board?.clips||{}).length});
  }
  const clips=await Promise.all(cues.map(cue=>recorded(install,cue.text).then(bytes=>!!bytes)));
  const state=memoryAt(install.root).inspect();
  const ready=!mismatches.length&&outfits.every(o=>o.rig&&o.ride&&o.portrait&&(!data.files.board||o.board)&&(!data.files.rides||o.takes>0));
  return {installed:true,ready,verified,deep,mismatches,outfits,preparedVoiceLines:clips.filter(Boolean).length,
    totalLines:clips.length,interests:state.imported,context:state.context};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const report=await verifyDesk(installation(),{deep:process.argv.includes('--deep')});
    console.log(JSON.stringify(report,null,2));
    if(!report.ready)process.exitCode=1;
  }catch{
    console.error('Could not validate the local desktop files. Check the private manifest and memory file.');
    process.exitCode=1;
  }
}
