// Native-only forecast broker. The WebView supplies a known stop and two
// modes, never a URL, location, query, device identifier or account.
import {readFile,lstat} from 'node:fs/promises';
import {join} from 'node:path';

const coordinates=Object.freeze({
  teton:[43.76,-110.8],fuji:[35.51,138.75],giza:[29.98,31.14],
  picchu:[-13.16,-72.55],amalfi:[40.63,14.49],matterhorn:[46.02,7.75],
  bled:[46.36,14.1],milford:[-44.67,167.92],goreme:[38.64,34.83],
  valley:[36.99,-110.11],halong:[20.91,107.12],reine:[67.93,13.09],
});
export const climates=Object.freeze(Object.keys(coordinates));
const presets=['clear','cloud','fog','rain','shower','snow'];
export const validClimate=d=>d&&Object.keys(d).every(k=>['op','place','light','sky'].includes(k))&&
  d.op==='climate'&&climates.includes(d.place)&&['here','local','noon','dusk','night'].includes(d.light)&&
  ['home','route',...presets].includes(d.sky);

export async function homeCity(dir=process.env.LOCALAPPDATA&&join(process.env.LOCALAPPDATA,'GosterHome')){
  if(!dir)return;
  const file=join(dir,'home-city.json');
  const info=await lstat(file).catch(()=>null);
  if(!info?.isFile()||info.size>512)return;
  const {latitude:x,longitude:y}=JSON.parse(await readFile(file,'utf8'));
  if(Number.isFinite(x)&&Math.abs(x)<=90&&Number.isFinite(y)&&Math.abs(y)<=180)
    return [Math.round(x*100)/100,Math.round(y*100)/100];
}
const clipped=(v,a,b)=>Math.max(a,Math.min(b,v));
// NOAA general solar position equations. Work from UTC, so travel and
// daylight saving do not shift a sunrise twice. No GPS or location APIs.
export function altitude(at,point){
  const d=new Date(at);
  if(!point)return 39*Math.sin((d.getHours()+d.getMinutes()/60-6)*Math.PI/12);
  const [lat,lon]=point;
  const {PI,sin,cos,asin}=Math,R=PI/180;
  const year=d.getUTCFullYear(),first=Date.UTC(year,0,1);
  const gamma=2*PI*(at-first-43200000)/(Date.UTC(year+1,0,1)-first);
  const minutes=d.getUTCHours()*60+d.getUTCMinutes()+d.getUTCSeconds()/60;
  const offset=229.18*(.000075+.001868*cos(gamma)-.032077*sin(gamma)-.014615*cos(2*gamma)-.040849*sin(2*gamma));
  const angle=.006918-.399912*cos(gamma)+.070257*sin(gamma)-.006758*cos(2*gamma)+.000907*sin(2*gamma)-
    .002697*cos(3*gamma)+.00148*sin(3*gamma);
  const hours=(minutes+offset+4*lon)/4-180;
  return asin(clipped(sin(lat*R)*sin(angle)+cos(lat*R)*cos(angle)*cos(hours*R),-1,1))/R;
}
const manual={
  clear:[.04,0,0,.08],cloud:[.92,0,0,.14],fog:[.82,0,0,.87],
  rain:[.81,.51,0,.24],shower:[.99,.94,0,.41],snow:[.84,0,.72,.42]
};
export function observation(current,at){
  const {time,weather_code:code,precipitation:wet,snowfall:snow,temperature_2m:c,wind_speed_10m:wind,cloud_cover:cloud}=current||{};
  if(![time,code,wet,snow,c,cloud,wind].every(Number.isFinite)||Math.abs(at-time*1000)>85*60000||
    code<0||code>99||!Number.isInteger(code)||wet<0||snow<0||cloud<0||cloud>100||wind<0||c< -100||c>80)
    throw Error('Unavailable weather');
  const fog=code===45||code===48;
  const flakes=snow>0||code>=71&&code<=77||code===85||code===86;
  const rain=wet>0||code>=51&&code<=67||code>=80&&code<=82||code>=95;
  const fall=flakes?clipped(.25+snow*1.4+(code===75?.35:0),.25,1):0;
  const drops=rain&&!flakes?clipped(.24+wet*.95+(code>=95?.42:0),.25,1):0;
  return {source:'live',stamp:time*1000,celsius:Math.round(c),wind:clipped(wind/47,.04,1),
    values:[Math.max(cloud*.01,(rain||flakes)?.61:0),drops,fall,fog?.87:.1+fall*.37+drops*.2]};
}
async function acquire(point,http,now){
  const url=new URL('https://api.open-meteo.com/v1/forecast');
  url.search=new URLSearchParams({latitude:point[0],longitude:point[1],
    current:'temperature_2m,weather_code,cloud_cover,wind_speed_10m,precipitation,snowfall',
    timeformat:'unixtime',forecast_days:'1'});
  const r=await http(url,{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(4800)});
  if(!r.ok||!r.headers.get('content-type')?.includes('application/json'))throw Error('No weather');
  const chunks=[];let size=0;
  for await(const x of r.body){
    if((size+=x.length)>24000)throw Error('Large weather response');
    chunks.push(x);
  }
  return observation(JSON.parse(Buffer.concat(chunks).toString('utf8')).current,now());
}
export function windowClimate({getCity=homeCity,http=fetch,now=Date.now}={}){
  const cache=new Map(),pending=new Map();
  let retry=0,city;
  async function local(){
    if(now()>=retry){
      retry=now()+300000;
      city=Promise.resolve().then(()=>getCity()).catch(()=>null);
    }
    return city;
  }
  async function get(point){
    const key=point.join(',');
    const cached=cache.get(key),t=now();
    if(cached&&t>=cached.checked&&t<cached.expires)return cached.value;
    if(!pending.has(key)){
      const job=acquire(point,http,now).then(value=>{
        cache.set(key,{value,checked:t,expires:t+20*60000});
        return value;
      },()=>{
        // A stale observation is labelled and expires. Never simulate a
        // current snowstorm from yesterday's observations.
        const previous=cached?.value;
        const value=previous?.stamp&&Math.abs(t-previous.stamp)<2*3600000?{...previous,source:'cached'}:undefined;
        cache.set(key,{value,checked:t,expires:t+120000});
        return value;
      }).finally(()=>pending.delete(key));
      pending.set(key,job);
    }
    return pending.get(key);
  }
  return async data=>{
    if(!validClimate(data))throw Error('Unavailable climate');
    const {place,light,sky}=data;
    const stop=coordinates[place];
    const home=light==='here'||sky==='home'?await local():undefined;
    const angle=({noon:43,dusk:4,night:-19})[light]??altitude(now(),light==='local'?stop:home);
    const target=sky==='home'?home:sky==='route'?stop:null;
    const report=target&&await get(target);
    return {angle,...(report||{source:manual[sky]?'preset':'offline',values:manual[sky]||[.26,0,0,.1],wind:.29})};
  };
}
