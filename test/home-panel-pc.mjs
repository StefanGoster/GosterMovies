import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {copyFile,mkdtemp,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {screenBuild} from '../tools/build-screen.mjs';
import {systemOption,exitMarker,writeSettings} from '../tools/home-options.mjs';
import {wallpaperDesk} from '../server/wallpaper.mjs';
import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';

if(process.platform!=='win32'){console.log('Requires Windows');process.exit(0);}
const run=promisify(execFile),options={timeout:15000,windowsHide:true};
const folder=await mkdtemp(join(tmpdir(),'gm-panel-'));
try{
  const first=await systemOption('session');
  const second=await systemOption('session');
  assert.ok(/^[0-9a-f]{64}$/.test(first.session)&&first.session===second.session,'The Windows sign-in reader is unstable.');
  const bundle=await screenBuild();
  const core='Microsoft.Web.WebView2.Core.dll';
  for(const file of [core,'WebView2Loader.dll'])await copyFile(join(bundle.dir,file),join(folder,file));
  const app=join(folder,'CheckPanel.exe');
  await run(join(process.env.SystemRoot,'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),
    ['/nologo','/target:exe','/platform:x64','/out:'+app,'/reference:'+join(folder,core),
      ...['System.Windows.Forms','System.Drawing','Accessibility'].map(item=>'/reference:'+item+'.dll'),
      ...['server/ScreenWindows.cs','server/HomeTray.cs','server/HomePanel.cs','server/HomeHero.cs','server/HomeActivation.cs','server/HomeLibrary.cs','test/LibraryTest.cs','test/PanelTest.cs']
        .map(item=>resolve(item))],options);
  console.log((await run(app,process.argv.includes('--silent-output')?['--silent-output']:[],options)).stdout.trim());
  console.log((await run(app,['--library',join(folder,'library-profile')],{...options,timeout:41000})).stdout.trim());
  await writeSettings(folder,{version:1,enabled:true,launchId:'fixture'});
  const children=[];
  async function check(visit){
    const desk=wallpaperDesk({directory:folder,player:{},session:()=>exitMarker(folder),startClosed:false,
      build:async()=>({id:'hidden',dir:folder,exe:app}),
      launch(exe,args,opts){
        const child=spawn(exe,['--supervised'],opts);
        children.push(child);
        return child;
      }});
    try{
      desk.start();
      for(let n=0;n<300;n++){
        const report=desk.report();
        if(report.state==='exited'&&!report.stopping)break;
        await wait(30);
      }
      assert.equal(desk.report().state,'exited');
      assert.equal(desk.report().stopping,false);
      assert.equal(desk.report().detail,'');
      assert.equal(children.length,1,'The Settings cycle relaunched its owner during '+visit);
      assert.equal(children[0].exitCode,0);
    }finally{await desk.close();}
  }
  await check('explicit exit');
  await check('host restart');
  console.log('The same host survived three closed Settings windows and stayed off after explicit Exit and restart.');
}catch(e){console.error(e.stdout||'',e.stderr||'');throw e;}
finally{await rm(folder,{recursive:true,force:true,maxRetries:8});}
