import {sites,base,origins} from './sites.mjs';
const status=document.getElementById('status');
const list=document.getElementById('sites');
for(const [host,site] of Object.entries(sites)){
  const line=document.createElement('label');
  const box=document.createElement('input');box.type='checkbox';box.role='switch';
  line.append(site.label,box);list.append(line);
  const grant={origins:origins(host)};
  box.checked=host===base||await chrome.permissions.contains(grant);
  box.disabled=host===base;
  box.addEventListener('change',async()=>{
    try{
      if(box.checked)await chrome.permissions.request(grant);
      else await chrome.permissions.remove({origins:grant.origins.filter(p=>!origins(base).includes(p)&&
        !Object.keys(sites).some(s=>s!==host&&origins(s).includes(p)))});
    }finally{box.checked=await chrome.permissions.contains(grant);}
  });
}
const state=await chrome.runtime.sendMessage('connection').catch(()=>null);
status.textContent=state?.linked?(state.playing?'Sending the current track':'Connected · paused'):'Start a song to connect';
