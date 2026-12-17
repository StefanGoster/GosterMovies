/* Private catalog additions and the explicit handoff to a PC library consumer. */
(function (root) {
  'use strict';
  var key = 'gostermovies:catalog:v1';
  var queueKey = 'gostermovies:pc-library-queue:v1';
  var added = [];
  var pending = [];
  var problem = '';
  var consumer = null;
  var flushing = false;
  var base = root.FILM_CATALOG || {movies:[]};
  var identities = new Map();
  var metadata = root.GOSTER_DISCOVERY_DATA || (root.GOSTER_DISCOVERY_DATA = {});
  var types = ['movie','series'];
  var categories = ['atmospheric','symbols','detectives','twists','conspiracies','character'];
  function text(value, max) { return typeof value === 'string' ? value.trim().slice(0,max) : ''; }
  function normal(value) { return text(value,250).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim(); }
  function url(value) {
    try { var parsed = new URL(value); return parsed.protocol === 'https:' && !parsed.username && !parsed.password ? parsed.href : ''; }
    catch (_) { return ''; }
  }
  function setIdentities(values) {
    if (!values || typeof values !== 'object') return;
    for (var movie of base.movies) {
      if (!movie.custom && /^tt\d{7,10}$/.test(values[movie.id])) identities.set(movie.id, values[movie.id]);
    }
  }
  function imdb(movie) {
    if (identities.has(movie.id)) return identities.get(movie.id);
    if (/^tt\d{5,12}$/.test(movie.imdbId || '')) return movie.imdbId;
    var source = (metadata[movie.id] || {}).backdropSource || movie.source || '';
    var match = source.match(/\b(tt\d{5,12})\b/);
    return match ? match[1] : null;
  }
  function match(movie) {
    var external = imdb(movie);
    var title = normal(movie.title);
    var sameType = function(item) { return (item.type || 'movie') === (movie.type || 'movie'); };
    return (movie.id && base.movies.find(item => item.id === movie.id))
      || (external && base.movies.find(item => sameType(item) && imdb(item) === external))
      || (title && base.movies.find(item => sameType(item) && item.year === movie.year && normal(item.title) === title))
      || null;
  }
  function validate(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('The title details could not be verified.');
    var external = text(value.imdbId || (typeof value.id === 'string' ? value.id.replace(/^imdb-/,'') : ''),24);
    if (!/^tt\d{5,12}$/.test(external)) throw new Error('This title needs a verified IMDb identity before it can be added.');
    var title = text(value.title || value.name,220);
    var year = Number(value.year);
    var type = value.type || 'movie';
    if (!title || !Number.isInteger(year) || year < 1870 || year > 2100 || !types.includes(type)) throw new Error('This title is missing a valid name, year, or format.');
    var genres = (Array.isArray(value.genres) ? value.genres : []).filter(function (item) { return typeof item === 'string'; }).slice(0,8).map(function (item) { return text(item,40); });
    var category = categories.includes(value.category) ? value.category : genres.some(function (genre) { return /adventure|fantasy/i.test(genre); }) ? 'symbols' : genres.some(function (genre) { return /crime/i.test(genre); }) ? 'detectives' : genres.some(function (genre) { return /mystery|horror/i.test(genre); }) ? 'atmospheric' : genres.some(function (genre) { return /thriller/i.test(genre); }) ? 'conspiracies' : 'character';
    var source = 'https://v3-cinemeta.strem.io/meta/' + type + '/' + external + '.json';
    var result = {id:'imdb-'+external,imdbId:external,title:title,year:year,type:type,category:category,
      poster:url(value.poster),description:text(value.description,2500),
      cast:(Array.isArray(value.cast)?value.cast:[]).filter(function (item) {return typeof item==='string';}).slice(0,10).map(function (item) {return text(item,100);}),
      genres:genres,recognition:(Array.isArray(value.recognition)?value.recognition:genres).filter(function (item) {return typeof item==='string';}).slice(0,4).map(function (item) {return text(item,150);}),
      source:'https://www.imdb.com/title/'+external+'/',descriptionSource:source,posterSource:source,added:true,custom:true};
    var backdrop=url(value.backdrop || value.background);
    if (backdrop) { result.backdrop=backdrop; result.backdropSource=source; }
    var minutes=Number(value.runtimeMinutes);
    if(Number.isFinite(minutes) && minutes>0 && minutes<600 && type==='movie') {result.runtimeMinutes=Math.round(minutes);result.runtimeSource=url(value.runtimeSource)||source;}
    return result;
  }
  function attach(movie) {
    var existing=match(movie);
    if(existing) return existing;
    base.movies.push(movie);
    metadata[movie.id]=Object.assign({},metadata[movie.id]||{},movie.runtimeMinutes?{runtimeMinutes:movie.runtimeMinutes,runtimeSource:movie.runtimeSource}:{},movie.backdrop?{backdrop:movie.backdrop,backdropSource:movie.backdropSource}:{});
    return movie;
  }
  function parse(raw) {
    if(raw===null) return [];
    var value=JSON.parse(raw);
    if(value.schema!=='gostermovies-catalog'||value.version!==1||!Array.isArray(value.entries)||value.entries.length>1000) throw new Error('The saved catalog additions could not be read.');
    var seen=new Set();
    return value.entries.map(function(item){var movie=validate(item);if(seen.has(movie.id))throw new Error('The saved catalog contains duplicate titles.');seen.add(movie.id);return movie;});
  }
  function write(entries) {
    var raw=JSON.stringify({schema:'gostermovies-catalog',version:1,entries:entries});
    root.localStorage.setItem(key,raw);
    if(root.localStorage.getItem(key)!==raw)throw new Error('The catalog changed in another tab. Reload before adding a title.');
  }
  function addMany(values) {
    if(!Array.isArray(values)||values.length>1000)throw new Error('The catalog additions are invalid.');
    var verified=values.map(validate);
    var current=parse(root.localStorage.getItem(key));
    var combined=new Map(current.map(function(movie){return[movie.id,movie];}));
    verified.forEach(function(movie){if(!match(movie)||combined.has(movie.id))combined.set(movie.id,movie);});
    if(combined.size>1000)throw new Error('Export your library before adding more titles.');
    var result=Array.from(combined.values());
    if(JSON.stringify(current)!==JSON.stringify(result))write(result);
    added=result;
    result.forEach(attach);
    return verified.map(function(movie){return match(movie)||attach(movie);});
  }
  function refresh() {
    var latest=parse(root.localStorage.getItem(key));
    latest.forEach(attach);
    added=latest;
    return added.map(function(item){return JSON.parse(JSON.stringify(item));});
  }
  function queueRecord(movie) {
    return {id:movie.id,imdbId:imdb(movie),title:movie.title,year:movie.year,type:movie.type||'movie',poster:movie.poster||'',description:movie.description||'',category:movie.category||'character',addedAt:new Date().toISOString()};
  }
  function readQueue() {
    var raw=root.localStorage.getItem(queueKey);
    if(raw===null)return [];
    var data=JSON.parse(raw);
    if(data.schema!=='gostermovies-pc-library'||data.version!==1||!Array.isArray(data.entries)||data.entries.length>1500)throw new Error('The PC preparation queue could not be read.');
    if(data.entries.some(function(item){return !item||typeof item.id!=='string'||typeof item.title!=='string';}))throw new Error('The PC preparation queue is invalid.');
    return data.entries;
  }
  function writeQueue(entries){root.localStorage.setItem(queueKey,JSON.stringify({schema:'gostermovies-pc-library',version:1,entries:entries}));pending=entries;}
  function enqueue(movie) {
    var record=queueRecord(movie);
    var latest=readQueue();
    writeQueue(latest.filter(function(item){return item.id!==record.id;}).concat([record]));
    root.dispatchEvent(new CustomEvent('gostermovies:library-add',{detail:record}));
    flush();
    return record;
  }
  async function flush() {
    if(!consumer||flushing)return;
    flushing=true;
    try {
      pending=readQueue();
      for(var item of pending.slice()) {
        try {
          var result=await consumer(Object.assign({},item));
          if(result && result.success===true){writeQueue(readQueue().filter(function(current){return current.id!==item.id;}));root.dispatchEvent(new CustomEvent('gostermovies:library-prepared',{detail:{id:item.id}}));}
        }catch(_){/* Retain the request for the next connected session. */}
      }
    }finally{flushing=false;}
  }
  try {added=parse(root.localStorage.getItem(key));added.forEach(attach);}catch(error){problem=error.message||'Saved catalog additions are unavailable; existing data has been kept.';}
  try {pending=readQueue();}catch(_){/* Preserve an unreadable queue; enqueue will report it. */}
  root.GosterCatalog={key:key,queueKey:queueKey,validate:validate,match:match,imdbId:imdb,setIdentities:setIdentities,addMany:addMany,refresh:refresh,
    add:function(value){var existing=match(value);return existing||addMany([value])[0];},
    entries:function(){return added.map(function(item){return JSON.parse(JSON.stringify(item));});},warning:function(){return problem;},enqueue:enqueue};
  root.GosterMoviesLibraryBridge={
    pending:function(){return readQueue().map(function(item){return Object.assign({},item);});},
    registerConsumer:function(handler){if(typeof handler!=='function')throw new Error('A PC library handler must be a function.');consumer=handler;flush();return function(){if(consumer===handler)consumer=null;};},
    retry:flush
  };
})(window);
