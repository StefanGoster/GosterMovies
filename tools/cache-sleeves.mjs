// Opt-in artwork pack for the PC. These are fixed public film editions,
// not queries derived from a library, game inventory or watch history.
// Only the public catalogue references live in Git.
import {mkdir,readFile,writeFile,lstat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {validWrap} from '../server/sleeves.mjs';

export const editions = {
  tt0120616:'The-Mummy-DVD-US.jpg',
  tt0113277:'Heat-DVD-US.jpg',
  tt0230600:'The-Others-DVD-US.jpg',
  tt0091605:'The-Name-Of-The-Rose-DVD-US.jpg',
  tt0482571:'The-Prestige.jpg',
  tt0120812:'Rush_Hour_1.jpg',
  tt0266915:'Rush_Hour_2.jpg',
  tt0293564:'Rush_Hour_3.jpg',
  tt0175142:'scary_movie_1.jpg',
  tt0257106:'scary_movie_2.jpg',
  tt0306047:'Scary-Movie-3-DVD-US.jpg',
  tt0362120:'scary_movie_4.jpg',
  tt0109686:'Dumb-and-Dumber-DVD-US.jpg',
  tt0110475:'The-Mask-1994-R0.jpg',
  tt0133093:'The-Matrix-DVD-US.jpg',
  tt0234215:'The-Matrix-Reloaded-DVD-US.jpg',
  tt0242653:'The-Matrix-Revolutions-DVD-US.jpg',
  tt0383216:'The_Pink_Panther.jpg',
  tt0838232:'The_Pink_Panther_2.jpg',
  tt0087928:'police_academy_1_B.jpg',
  tt0089822:'police_academy_2_B.jpg',
  tt0091777:'police_academy_3_B.jpg',
  tt0209163:'The-Mummy-Returns-DVD-US.jpg',
  tt0859163:'The_Mummy_Tomb_Of_The_Dragon_Emperor.jpg',
  tt0348836:'Gothika.jpg',
  tt0119174:'The_Game.jpg',
  tt0219699:'The-Gift-DVD-US.jpg',
  tt0119874:'The-Peacemaker-1997-Dvd-Cover.jpg',
  tt0236493:'The_Mexican.jpg',
  tt0086960:'Beverly_Hills_Cop_R2.jpg',
  tt0092644:'Beverly-Hills-Cop-2-DVD-US.jpg',
  tt0109254:'Beverly-Hills-Cop-3-DVD-US.jpg',
  tt0365748:'Shaun-of-the-Dead.jpg',
  tt0119654:'men_in_black_1.jpg',
  tt0126029:'Shrek.jpg',
  tt0298148:'Shrek-2-DVD-US.jpg',
  tt0372183:'The-Bourne-Supremacy-2004-R1-DVD-Cover.jpg',
  tt0301199:'Dirty-Pretty-Things-DVD-US.jpg',
  tt0106918:'The-Firm-DVD-NL.jpg',
  tt0120768:'The-Negotiator-DVD-NL.jpg',
  tt0331952:'The-Clearing-DVD-US.jpg',
  tt0258463:'The-Bourne-Identity-2002-R1-DVD-Cover.jpg',
  tt0440963:'The-Bourne-Ultimatum-Widescreen-DVD-US.jpg',
  tt0407887:'The-Departed-2006-R1-DVD-Cover.jpg',
  tt0298130:'The-Ring.jpg',
};
export async function pack(folder,fetchImpl=fetch,pace=620){
  await mkdir(folder,{recursive:true});
  if(!(await lstat(folder)).isDirectory())throw Error('Choose a regular sleeve folder.');
  let count=0,kept=0,skipped=0;
  for(const [id,name] of Object.entries(editions)){
    const file=join(folder,id+'.jpg');
    try{
      const info=await lstat(file).catch(e=>{if(e.code!=='ENOENT')throw e;});
      if(info){
        if(!info.isFile()||info.size>8388608||!validWrap(await readFile(file)))throw Error('Unrecognized local file');
        kept++;continue;
      }
      await delay(pace);
      const url='https://www.covercentury.com/covers/dvd/'+name[0].toLowerCase()+'/'+name;
      const res=await fetchImpl(url,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(14500)});
      if(!res.ok||!/^image\/jpeg\b/i.test(res.headers.get('content-type'))||Number(res.headers.get('content-length'))>8388608){
        await res.body?.cancel();throw Error('No image');
      }
      const chunks=[];let n=0;
      for await (const part of res.body){
        if((n+=part.length)>8388608)throw Error('Oversized image');
        chunks.push(part);
      }
      const data=Buffer.concat(chunks);
      if(!validWrap(data))throw Error('Not a jacket');
      await writeFile(file,data,{flag:'wx'});
      count++;
    }catch{skipped++;}
  }
  return {added:count,kept,skipped};
}
if(resolve(process.argv[1]||'.')===fileURLToPath(import.meta.url)){
  console.log(await pack(fileURLToPath(new URL('../.runtime/CaseSleeves/',import.meta.url))));
}
