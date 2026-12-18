/* Public revision briefing. No analytics, identifiers, external endpoints or private data. */
(function(){
 'use strict';
 const key='trinity_public_revision_visit_v1', offKey='trinity_public_revision_disabled_v1', gap=30*60*1000;
 const ownPage=location.pathname.endsWith('/updates.html');
 const link=document.querySelector('[data-revision-nav]');
 const heading=document.getElementById('revision-briefing-heading'), summary=document.getElementById('revision-briefing');
 const controls=document.getElementById('revision-controls'),filter=document.getElementById('revision-filter'),preference=document.getElementById('revision-preference'),reset=document.getElementById('revision-reset'),empty=document.getElementById('revision-empty');
 let all=[], baseline=null, available=true, disabled=false, onlyNew=false;
 function read(){try{disabled=localStorage.getItem(offKey)==='1';const record=JSON.parse(localStorage.getItem(key)||'null');return record&&Array.isArray(record.seen)&&Number.isFinite(record.last)?record:null;}catch(e){available=false;return null;}}
 function write(record){try{localStorage.setItem(key,JSON.stringify(record));}catch(e){available=false;}}
 function getItems(root){return [...root.querySelectorAll('[data-update-id]')].map(el=>({id:el.dataset.updateId,pages:(el.dataset.pages||'').split(/\s+/).filter(Boolean),el})).filter(x=>/^[a-z0-9-]+$/.test(x.id));}
 function unseen(){return baseline===null?[]:all.filter(x=>!baseline.includes(x.id));}
 function clearMarkers(){document.querySelectorAll('[data-revision-updated]').forEach(el=>el.removeAttribute('data-revision-updated'));if(link){link.removeAttribute('data-revision-count');link.removeAttribute('title');}}
 function render(){clearMarkers();const fresh=unseen(),ids=new Set(fresh.map(x=>x.id));
  if(!disabled&&available&&baseline!==null&&fresh.length){
   if(link){link.dataset.revisionCount=String(fresh.length);link.title=fresh.length+' new public revision notice'+(fresh.length===1?'':'s');}
   const changed=new Set(fresh.flatMap(x=>x.pages));
   document.querySelectorAll('nav.links a[href]').forEach(a=>{const u=new URL(a.href,location.href);if(u.origin===location.origin&&changed.has(u.pathname.split('/').pop()||'index.html')&&a!==link)a.dataset.revisionUpdated='true';});
  }
  if(!ownPage||!summary)return;
  if(controls)controls.hidden=!available;
  if(preference)preference.textContent=disabled?'Turn on visit memory':'Turn off visit memory';
  if(reset)reset.hidden=disabled;
  if(filter){filter.hidden=disabled||baseline===null||!available;filter.textContent=onlyNew?'Show all updates':'Show new updates only';}
  heading.textContent=!disabled&&available&&baseline!==null?'Since your previous visit':'Latest published updates';
  summary.textContent=disabled?'Visit memory is off. Showing all public notices.':!available?'Local browser storage is unavailable. Showing all public notices.':baseline===null?'Showing recent public notices. New changes will be identified on a later visit.':fresh.length?fresh.length+' public revision notice'+(fresh.length===1?' has':'s have')+' been added since your previous visit.':'No new public notices since your previous visit. You may view the full public record.';
  for(const item of all){item.el.hidden=onlyNew&&!ids.has(item.id);item.el.toggleAttribute('data-revision-new',ids.has(item.id)&&!disabled&&available);}
  if(empty)empty.hidden=!(onlyNew&&fresh.length===0);
 }
 function store(){if(!disabled&&available&&all.length)write({last:Date.now(),seen:all.map(x=>x.id),baseline});}
 function init(root){all=getItems(root);if(!all.length)return;const record=read();const now=Date.now();
  if(!disabled&&available&&record){baseline=now>=record.last&&now-record.last<gap?(Array.isArray(record.baseline)?record.baseline:null):record.seen;}
  onlyNew=ownPage&&baseline!==null&&!disabled&&available&&unseen().length>0;store();render();
  if(filter)filter.addEventListener('click',()=>{onlyNew=!onlyNew;render();});
  if(preference)preference.addEventListener('click',()=>{try{disabled=!disabled;localStorage.removeItem(key);if(disabled)localStorage.setItem(offKey,'1');else localStorage.removeItem(offKey);baseline=null;onlyNew=false;store();}catch(e){available=false;}render();});
  if(reset)reset.addEventListener('click',()=>{try{localStorage.removeItem(key);baseline=null;onlyNew=false;store();}catch(e){available=false;}render();});
 }
 function start(){if(ownPage){init(document);return;}if(!link)return;fetch(new URL('updates.html',location.href),{credentials:'same-origin',cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('revision record unavailable');return r.text();}).then(html=>init(new DOMParser().parseFromString(html,'text/html'))).catch(()=>{/* Static navigation remains usable. */});}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();