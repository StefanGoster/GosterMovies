import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';

if(process.platform!=='win32'){console.log('Requires Windows');process.exit(0);}
const run=promisify(execFile),tools={timeout:15000,windowsHide:true};
const folder=await mkdtemp(join(tmpdir(),'gm-layout-'));
try{
  const app=join(folder,'Checks.exe');
  await run(join(process.env.SystemRoot,'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),
    ['/nologo','/target:exe','/platform:x64','/out:'+app,...['System.Windows.Forms','System.Drawing','Accessibility']
      .map(item=>'/reference:'+item+'.dll'),...['server/ScreenWindows.cs','server/HomeDock.cs','test/ScreenLayoutTest.cs']
      .map(item=>resolve(item))],tools);
  console.log((await run(app,[],tools)).stdout.trim());
}finally{await rm(folder,{recursive:true,force:true,maxRetries:3});}
