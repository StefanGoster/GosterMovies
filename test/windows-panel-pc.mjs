// Native controls-only test. Compile an isolated Windows host with its own
// session names and a non-presenting form. Use the packaged WebView2 assets,
// fake only the preference store, and never attach to the real desktop.
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,mkdir,readFile,writeFile,copyFile,rm,appendFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {screenBuild} from '../tools/build-screen.mjs';
import {controlSession} from '../tools/home-windows.mjs';

if(process.platform!=='win32'){console.log('Windows only');process.exit(0);}
const run=promisify(execFile);
const {dir}=await screenBuild();
const temp=await mkdtemp(join(tmpdir(),'gh-only-'));
const work=join(temp,'.runtime','Desktop','test'),scene=join(work,'scene');
const core='Microsoft.Web.WebView2.Core.dll',file=join(work,'TestWindows.exe');
const prefix='GosterHome.Test.'+randomUUID();
let child,timer;
try{
  await mkdir(scene,{recursive:true});
  for(const name of ['WebView2Loader.dll',core,'GosterHome.ico'])await copyFile(join(dir,name),join(work,name));
  for(const name of ['preferences.html','preferences.js','preferences.css'])await copyFile(join(dir,'scene',name),join(scene,name));
  const files=['HomeScreen','HomeWork','HomeHero','HomeActivation','HomeLibrary','HomePanel','HomeTray','HomeTrain','HomeBackground','HomeDock','ScreenWindows'];
  for(const file of files){
    let content=await readFile(resolve('server',file+'.cs'),'utf8');
    if(file==='HomeActivation'){
      assert.equal(content.split('StefanGoster.Home.').length,3);
      content=content.replaceAll('StefanGoster.Home.',prefix+'.');
    }
    if(file==='ScreenWindows'){
      assert.ok(content.includes('GosterHome.Desktop.v1'));
      content=content.replace('GosterHome.Desktop.v1',prefix+'.Lease');
    }
    if(file==='HomePanel'){
      const a=content.indexOf('public void SelectPanel(){'),b=content.indexOf('public void Post(',a);
      assert.ok(a>0&&b>a);
      content=content.slice(0,a)+'public void SelectPanel(){if(Visible)throw new Exception("Visible test window");}\n'+content.slice(b);
    }
    await writeFile(join(work,file+'.cs'),content);
  }
  await appendFile(join(scene,'preferences.js'),String.raw`
;(()=>{
  const button=id=>document.getElementById(id);
  let phase=0;
  const loop=setInterval(()=>{
    const glass=button('set-glass');
    if(!glass||glass.disabled||button('set-bar')?.disabled)return;
    if(['wide','seat','library','exit'].some(id=>button(id).getClientRects().length))return;
    if(button('apps').getAttribute('aria-pressed')!=='true'||button('set-all').textContent!=='Show…')return;
    if(phase===0&&glass.getAttribute('aria-pressed')==='true'){
      phase++;glass.click();
    }else if(phase===1&&glass.getAttribute('aria-pressed')==='false'){
      clearInterval(loop);
      const name=document.documentElement.classList.contains('acrylic')?'seen-glass':'seen-solid';
      window.chrome.webview.postMessage(JSON.stringify({seq:5000,data:{op:'windows',name}}));
      button('done').click();
    }
  },65);
})();`);
  const args=['/nologo','/target:winexe','/platform:x64','/out:'+file,
    '/resource:'+join(work,'GosterHome.ico')+',GosterHome.ico',
    ...['System.Windows.Forms.dll','System.Drawing.dll','Accessibility.dll','System.Web.Extensions.dll',join(work,core)].map(n=>'/reference:'+n),
    ...files.map(n=>join(work,n+'.cs'))];
  await run(join(process.env.SystemRoot,'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),args,{windowsHide:true,timeout:26000})
    .catch(err=>{throw Error(err.stdout||'Windows test build failed');});
  const seen=[];
  const options=async op=>{seen.push(op.op);return {bar:false,dock:true,hideMissing:false};};
  const appearance=async name=>{
    seen.push(name);
    return {available:true,rule:'owned',pendingLayout:true,pins:true,recent:false,all:false,size:1,
      finish:'clear',glass:name==='view',running:true,canRestore:true};
  };
  child=spawn(file,[],{cwd:work,windowsHide:true,stdio:['pipe','pipe','ignore']});
  timer=setTimeout(()=>child.stdin.end(),30000);
  const result=await controlSession(child,options,appearance);
  assert.equal(result,0);
  assert.ok(seen.includes('options')&&seen.includes('view')&&seen.includes('accent'),JSON.stringify(seen));
  assert.match(seen.at(-1),/^seen-(glass|solid)$/);
  assert.ok(seen.every(n=>['options','view','accent','seen-glass','seen-solid'].includes(n)));
  console.log('Hidden native Settings, Windows pane, WebView2, preference round-trip and Done passed.',seen.at(-1));
}finally{
  clearTimeout(timer);
  if(child?.pid&&child.exitCode===null)child.stdin.end();
  await rm(temp,{recursive:true,force:true,maxRetries:15,retryDelay:120});
}
