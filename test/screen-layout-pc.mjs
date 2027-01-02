import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {homeIcon} from '../tools/home-icon.mjs';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';

if(process.platform!=='win32'){console.log('Requires Windows');process.exit(0);}
const run=promisify(execFile),tools={timeout:15000,windowsHide:true};
const folder=await mkdtemp(join(tmpdir(),'gm-layout-'));
try{
  const app=join(folder,'Checks.exe'),icon=join(folder,'window.ico');
  await writeFile(icon,homeIcon());
  await run(join(process.env.SystemRoot,'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),
    ['/nologo','/target:exe','/platform:x64','/out:'+app,'/resource:'+icon+',GosterHome.ico','/win32icon:'+icon,...['System.Windows.Forms','System.Drawing','Accessibility']
      .map(item=>'/reference:'+item+'.dll'),...['server/ScreenWindows.cs','server/HomeDock.cs','server/MusicCaption.cs','server/HomeTray.cs','server/HomeTrain.cs','test/ScreenLayoutTest.cs']
      .map(item=>resolve(item))],tools);
  console.log((await run(app,[],tools)).stdout.trim());
}finally{await rm(folder,{recursive:true,force:true,maxRetries:3});}
