// A single hidden, pipe-bound lease for this sign-in. Graphics rebuilds can
// reattach to the same lease. Exiting the app always closes the pipe.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';

export function workMode(report,launch=spawn){
  let current,enabled=false,pending=false,failed=false,closing=false;
  const state=()=>({flag:enabled,waiting:pending,problem:failed});
  function publish(){if(!closing)report(state());}
  function release(){
    const child=current;
    if(!child)return;
    pending=true;
    if(!child.stdin.destroyed&&!child.stdin.writableEnded)child.stdin.end('release\n');
  }
  function request(value,bundle){
    if(closing||pending||typeof value!=='boolean'||enabled===value){publish();return;}
    failed=false;
    if(!value){release();publish();return;}
    pending=true;
    let child;
    try{
      child=launch(bundle.exe,['--work-mode'],{cwd:bundle.dir,windowsHide:true,stdio:['pipe','pipe','ignore']});
    }catch{pending=false;failed=true;publish();return;}
    current=child;
    let seen=false,done;
    const finished=new Promise(r=>{done=r;});
    child.workFinished=finished;
    const timeout=setTimeout(()=>{if(current===child&&!seen){failed=true;release();publish();}},4500);
    timeout.unref?.();
    const end=code=>{
      clearTimeout(timeout);
      if(current===child){
        failed=failed||!seen||code!==0||!pending;
        enabled=pending=false;current=null;publish();
      }
      done();
    };
    child.once('error',()=>end(-1));
    child.once('close',end);
    const lost=()=>{if(current===child){failed=true;release();publish();}};
    child.stdin.on('error',lost);child.stdout.on('error',lost);
    createInterface({input:child.stdout}).on('line',line=>{
      if(current!==child||seen||failed||closing||child.stdin.writableEnded)return;
      if(line!=='awake'&&line!=='awake-saver'){lost();return;}
      clearTimeout(timeout);
      seen=enabled=true;pending=false;publish();
    });
    child.stdin.write('awake\n');
    publish();
  }
  function close(){closing=true;release();return current?.workFinished||Promise.resolve();}
  return {state,publish,request,release,close};
}
