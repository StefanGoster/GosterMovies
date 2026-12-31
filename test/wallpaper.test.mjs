import {test} from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {activePair,changePair,switches,wallpaperArguments} from '../tools/home-wallpaper.mjs';

const project='goster-home-stereo-123456789abc';
const engine=join('fixture','engine');
const selection=p=>join(engine,'projects','myprojects',p,'index.html');
const previous={Monitor0:join('wide','left.mp4'),Monitor1:join('tall','right.mp4')};
const wallpaper=selection(project),both={Monitor0:wallpaper,Monitor1:wallpaper};
const fresh=()=>({version:1,project,managed:[project],previous:{}});
function fixture(){
  const state=fresh(),current={...previous},sent=[],stored=[];
  const deps={engine,readSelection:()=>({...current}),
    change:async({display,to})=>{
      assert.ok(stored.length,'Must have restore details before the first change.');
      sent.push(display);
      current[display]=to;
    },
    confirm:async(display,to)=>current[display]===to,
    persist:value=>stored.push(structuredClone(value.previous)),validate:()=>{}};
  return {state,current,sent,stored,deps};
}

test('only separate display numbers are controlled, and grouped layouts or playlists stop before changes',()=>{
  const config=(layout=0,extra={})=>({unit:{general:{wallpaperconfig:{layout,selectedwallpapers:{
    Monitor0:{file:previous.Monitor0},Monitor1:{file:previous.Monitor1,...extra},Monitor2:{file:'keep'}
  }}}}});
  assert.deepEqual(activePair(config()),previous);
  assert.throws(()=>activePair(config(2)));
  assert.throws(()=>activePair(config(0,{playlist:'keep'})));
  assert.throws(()=>activePair({...config(),copy:config().unit}));
  assert.throws(()=>activePair(config(0,{file:42})));
  assert.throws(()=>wallpaperArguments({display:'Monitor2'}));
  assert.deepEqual(wallpaperArguments({display:'Monitor1',to:previous.Monitor1}),
    ['-control','openWallpaper','-file',join('tall','project.json'),'-monitor','1']);
  assert.deepEqual(wallpaperArguments({display:'Monitor0',to:''}),['-control','closeWallpaper','-monitor','0']);
});

test('apply, reapply, package upgrades and restore preserve the original pair',async()=>{
  const {state,current,stored,deps}=fixture();
  assert.equal(await changePair(state,'apply',deps),2);
  assert.deepEqual(current,both);assert.deepEqual(stored[0],previous);
  assert.equal(await changePair(state,'apply',deps),0);
  state.project='goster-home-stereo-abcdef000111';state.managed.push(state.project);
  assert.equal(await changePair(state,'apply',deps),2);
  assert.equal(current.Monitor1,selection(state.project));
  assert.equal(await changePair(state,'restore',deps),2);
  assert.deepEqual(current,previous);
  assert.equal(await changePair(state,'restore',deps),0);
  assert.deepEqual(state.previous,previous);
});

test('a monitor changed by hand survives restore and an empty display can be restored',async()=>{
  const {state,current,deps}=fixture();
  current.Monitor0='';
  await changePair(state,'apply',deps);
  current.Monitor1=join('user','different.pkg');
  assert.equal(await changePair(state,'restore',deps),1);
  assert.deepEqual(current,{Monitor0:'',Monitor1:join('user','different.pkg')});
  assert.deepEqual(switches(state,current,'restore',engine),[]);
});

test('a failure after the second display changes rolls both back in reverse order',async()=>{
  const {state,current,sent,stored,deps}=fixture();
  deps.confirm=async(m,to)=>m!=='Monitor1'||to!==wallpaper;
  await assert.rejects(changePair(state,'apply',deps),/Previous selections retained/);
  assert.deepEqual(current,previous);
  assert.deepEqual(stored,[previous]);
  assert.deepEqual(sent,['Monitor0','Monitor1','Monitor1','Monitor0']);
});

test('a missing original or failed backup prevents any switch',async()=>{
  for(const op of ['persist','validate']){
    const {state,current,deps,sent}=fixture();
    deps[op]=()=>{throw Error('inaccessible private path');};
    await assert.rejects(changePair(state,'apply',deps),/inaccessible/);
    assert.deepEqual(current,previous);assert.deepEqual(sent,[]);
  }
});
