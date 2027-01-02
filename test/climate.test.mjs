import assert from 'node:assert/strict';
import {test} from 'node:test';
import {altitude,climates,validClimate,observation,windowClimate,homeCity} from '../server/climate.mjs';
import {locations} from '../tools/wallpaper/journey.js';
import {roomTone} from '../tools/wallpaper/weather.js';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';

const at=Date.UTC(2026,2,20,12);
const base={op:'climate',place:'teton',light:'here',sky:'home'};
const data={time:at/1000,weather_code:0,precipitation:0,snowfall:0,temperature_2m:16.2,wind_speed_10m:12,cloud_cover:2};
test('The private weather bridge covers the whole itinerary and accepts no arbitrary inputs',async()=>{
  assert.deepEqual(new Set(climates),new Set(locations));
  for(const place of locations)assert.ok(validClimate({...base,place}));
  for(const extra of [{latitude:33},{url:'https://example.com'},{sky:'constructor'},{place:'__proto__'},{light:'unset'},{op:'edit'}]){
    assert.equal(validClimate({...base,...extra}),false);
    await assert.rejects(windowClimate()({...base,...extra}));
  }
  const dir=await mkdtemp(join(tmpdir(),'window-'));
  try{
    const check=async v=>{await writeFile(join(dir,'home-city.json'),JSON.stringify(v));return homeCity(dir);};
    assert.equal(await homeCity(dir),undefined);
    assert.equal(await check({latitude:-91,longitude:100}),undefined);
    assert.deepEqual(await check({latitude:1.12345678,longitude:-2.458}),[1.12,-2.46]);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('Sun follows UTC at the chosen location and crosses the polar seasons',()=>{
  assert.ok(altitude(at,[0,0])>87);
  assert.ok(altitude(at,[0,180])< -87);
  assert.ok(altitude(Date.UTC(2024,5,21,0),[69,0])>1);
  assert.ok(altitude(Date.UTC(2024,11,21,12),[69,0])< -1);
  const noon=roomTone(66,[.03,0,0,.04],'oak');
  const night=roomTone(-17,[.79,.41,0,.25],'smoke');
  assert.deepEqual(noon.slice(0,2),[1,1]);
  assert.deepEqual(night.slice(0,2),[0,0]);
  assert.ok(noon[2]<night[2]);assert.equal(night[3],2);
});

test('A manual sky can use local time without making a weather request',async()=>{
  let calls=0;
  const window=windowClimate({now:()=>at,getCity:async()=>[0,0],http:async()=>{calls++;throw Error();}});
  for(const sky of ['fog','snow','clear','rain','cloud','shower']){
    const result=await window({...base,sky});
    assert.ok(result.angle>87);
    assert.equal(result.source,'preset');
  }
  const rules=windowClimate({now:()=>at,getCity:async()=>null,http:async()=>{calls++;throw Error();}});
  assert.equal((await rules(base)).source,'offline');
  assert.equal(calls,0);
});
test('Two screens share a weather fetch. Reject stale or bad feeds, preserve solar time and expire cached data',async()=>{
  const calls=[];
  let now=at;
  const window=windowClimate({now:()=>now,getCity:async()=>[5.25,8.25],http:async(u,opt)=>{
    assert.equal(u.origin,'https://api.open-meteo.com');
    assert.equal(opt.redirect,'error');assert.equal(opt.credentials,'omit');
    calls.push(u);
    if(calls.length>2)throw Error('offline');
    return Response.json({current:data});
  }});
  const [main,second]=await Promise.all([window(base),window({...base,place:'giza'})]);
  assert.deepEqual(main,second);assert.equal(calls.length,1);
  assert.equal(main.source,'live');assert.equal(main.celsius,16);
  assert.ok(!JSON.stringify(main).includes('5.25'));
  const stop=await window({...base,sky:'route',light:'local',place:'fuji'});
  assert.ok(stop.angle<0);assert.equal(calls.length,2);
  assert.notEqual(calls[1].searchParams.get('latitude'),'5.25');
  now+=19*60000;
  assert.equal((await window(base)).source,'live');
  now+=2*60000;
  assert.equal((await window(base)).source,'cached');
  assert.equal((await window(base)).source,'cached');assert.equal(calls.length,3);
  now+=2*3600000;
  assert.equal((await window(base)).source,'offline');
  for(const change of [{time:20},{weather_code:444},{precipitation:-1},{cloud_cover:103},{wind_speed_10m:'3'}])
    assert.throws(()=>observation({...data,...change},at));
});
test('The WMO code selects snow independently of rain, including trace snowfall',()=>{
  for(const code of [71,75,77,85,86]){
    const [,rain,snow]=observation({...data,weather_code:code,precipitation:.15},at).values;
    assert.equal(rain,0);assert.ok(snow>0);
  }
  for(const code of [51,61,80,95])assert.ok(observation({...data,weather_code:code},at).values[1]>0);
  assert.ok(observation({...data,weather_code:45},at).values[3]>.8);
});
