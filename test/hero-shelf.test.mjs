import test from 'node:test';
import assert from 'node:assert/strict';
import {rankFilms,respondTo,suggestions} from '../server/hero-curator.mjs';
import {desktopContent} from '../server/wallpaper.mjs';
const options={profile:()=>({film:{eras:['1990s'],traits:['comedy']}}),recent:()=>[],blocked:()=>false};
const cases=['liked','rated','watched','half','tv','nocover','saved','old'].map((id,n)=>({
  id,title:'Fake film '+n,year:id==='saved'?1998:2019,type:id==='tv'?'series':'movie',category:'comedy',imdbId:'ref-'+n
}));
const reaction=(status,rating,watchlist=false)=>({value:{status,rating,watchlist}});
const history={liked:reaction('watched','liked'),rated:reaction('possible','disliked'),
  watched:reaction('watched'),saved:reaction('unwatched',null,true)};
const progress=[{id:'half',position:1.2,duration:1600}];

test('only real cached covers with no watched, rated or in-progress match are recommended',async()=>{
  const opened=[];
  const client=desktopContent({films:[...cases,{...cases[0],id:'alias'}],
    db:{catalog:()=>[],snapshot:()=>({entries:history}),items:()=>progress},
    home:{command:async()=>({games:[]}),gameLocations:()=>[]},updates:{},open:(...args)=>opened.push(args),
    offline:{hasCover:id=>id!=='ref-5',cover:()=>({type:'image/jpeg',bytes:Buffer.alloc(190)})}});
  try{
    const rows=await client.companion.choices();
    const cards=rankFilms(rows.entries,rows.history,rows.progress,options,'comedy',()=>.5);
    assert.deepEqual(cards.map(c=>c.movie),['saved','old']);
    assert.equal(rankFilms(rows.entries,rows.history,rows.progress,options,'90s comedy').length,1);
    assert.equal(rankFilms(rows.entries,rows.history,rows.progress,options,'horror').length,0);
    assert.match(cards[0].why,/saved/);
    assert.match(await client.companion.cover('saved'),/^data:image\/jpeg;base64,/);
    assert.equal(await client.companion.cover('nocover'),undefined);
    assert.equal(0,opened.length);
    await assert.rejects(client.companion.open('nocover'));
    await client.companion.open('saved');
    assert.deepEqual(opened,[['movies','saved']]);
    assert.equal(history.saved.value.status,'unwatched');
    assert.equal(progress[0].position,1.2);
  }finally{client.close();}
});
test('a free-text request suggests, never launches or changes settings',()=>{
  assert.equal(respondTo('pick a movie for me'),'film');
  assert.equal(respondTo('recommend a 90s comedy'),'film');
  assert.equal(respondTo('Open a website'),'');
  assert.equal(respondTo('Tell me a cool fact'),'fact');
  for(const kind of ['news','answer','movie','quote','fact','thought','info']){
    assert.equal(suggestions({kind}).length,4);
  }
});
