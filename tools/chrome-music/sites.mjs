export const sites=Object.freeze({
  'music.youtube.com':{label:'YouTube Music',art:['i.ytimg.com','lh3.googleusercontent.com']},
  'www.youtube.com':{label:'YouTube',art:['i.ytimg.com']},
  'open.spotify.com':{label:'Spotify',art:['i.scdn.co']},
  'music.apple.com':{label:'Apple Music',art:['is1-ssl.mzstatic.com','is2-ssl.mzstatic.com','is3-ssl.mzstatic.com','is4-ssl.mzstatic.com','is5-ssl.mzstatic.com']},
  'soundcloud.com':{label:'SoundCloud',art:['i1.sndcdn.com']},
  'tidal.com':{label:'TIDAL',art:['resources.tidal.com']},
  'listen.tidal.com':{label:'TIDAL player',art:['resources.tidal.com']},
});
export const base='music.youtube.com';
export const nativeName='com.gostermovies.player';
export const origins=host=>[host,...sites[host].art].map(name=>'https://'+name+'/*');
export function source(host,link){
  try{
    const a=new URL(link);
    if(a.protocol!=='https:'||a.port||a.username||a.password||a.hash||link.length>1800)return;
    if(!Object.hasOwn(sites,host)||!sites[host].art.includes(a.hostname))return;
    // Only static thumbnails. No third-party redirectors or arbitrary hosts.
    if(a.hostname==='i.ytimg.com'&&!/^\/(?:vi|vi_webp)\/[\w-]{11}\/(?:[a-z0-9_]+)\.(?:jpg|webp)$/i.test(a.pathname))return;
    if(a.hostname==='lh3.googleusercontent.com'&&!/^\/[\w=/-]+$/.test(a.pathname))return;
    return a.href;
  }catch{}
}
