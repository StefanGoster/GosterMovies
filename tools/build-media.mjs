import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const run = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const sources = ['HomeMedia.cs','MusicCaption.cs'].map(file=>join(root,'server',file));
const runtime = join(root, '.runtime');
export const binary = () => join(runtime,'HomeMedia-' + createHash('sha256').update(Buffer.concat(sources.map(file=>readFileSync(file)))).digest('hex').slice(0,16) + '.exe');
let compiling;
export function buildMedia() {
  if (process.platform !== 'win32') throw Error('This bridge uses Windows media controls.');
  const target = binary();
  if (existsSync(target)) return Promise.resolve(target);
  if (!compiling) compiling = compile(target).finally(()=>{compiling=null;});
  return compiling;
}
async function compile(target) {
  const windows = process.env.SystemRoot;
  const framework = join(windows,'Microsoft.NET/Framework64/v4.0.30319');
  const metadata = join(windows,'System32/WinMetadata');
  await mkdir(runtime,{recursive:true});
  await run(join(framework,'csc.exe'),[
    '/nologo','/optimize+','/platform:x64','/target:exe','/out:'+target,
    '/reference:System.Web.Extensions.dll','/reference:System.Windows.Forms.dll','/reference:System.Drawing.dll',
    ...['System.Runtime','System.Runtime.InteropServices.WindowsRuntime','System.Runtime.WindowsRuntime']
      .map(name=>'/reference:'+join(framework,name+'.dll')),
    ...['Windows.Foundation','Windows.Media','Windows.Storage'].map(name=>'/reference:'+join(metadata,name+'.winmd')),
    ...sources,
  ],{windowsHide:true,timeout:20000});
  return target;
}
if (resolve(process.argv[1] || '.') === fileURLToPath(import.meta.url)) {
  try {
    const helper=await buildMedia();
    const {stdout}=await run(helper,['sessions'],{windowsHide:true,timeout:8000});
    const result=JSON.parse(stdout);
    console.log('Windows media manager', result.available === true, 'Sessions',result.sessions?.length);
  } catch(e) {console.error(e.stdout||e.code);process.exitCode=1;}
}
