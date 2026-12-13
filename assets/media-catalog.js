document.addEventListener('DOMContentLoaded',async()=>{const q=document.getElementById('media-search'),category=document.getElementById('media-category'),source=document.getElementById('media-source'),results=document.getElementById('media-results'),count=document.getElementById('media-count'),prev=document.getElementById('media-previous'),next=document.getElementById('media-next'),label=document.getElementById('media-page');if(!q)return;
// Settle the incoming gallery fragment after the asynchronous catalog expands.
const directGallery=location.hash==='#horizons-gallery';
let visitorMoved=false;
const stopAlign=()=>{visitorMoved=true;};
const stopKey=e=>{if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(e.key))stopAlign();};
if(directGallery){
 for(const event of ['wheel','touchmove','pointerdown'])window.addEventListener(event,stopAlign,{passive:true,once:true});
 window.addEventListener('keydown',stopKey);
}
function alignGalleryAfterCatalog(){
 if(!directGallery)return;
 const target=document.getElementById('horizons-gallery'),header=document.querySelector('.site-header');
 if(!target)return;
 function align(){
  if(visitorMoved||location.hash!=='#horizons-gallery')return;
  const root=document.documentElement;
  const padding=parseFloat(getComputedStyle(root).scrollPaddingTop)||0;
  target.style.scrollMarginTop=Math.max(0,(header?.getBoundingClientRect().height||0)+12-padding)+'px';
  target.scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});
 }
 // Do not depend on a remote font request completing. Reposition after initial paint
 // and bounded layout settling, unless the visitor has interacted.
 align();
 requestAnimationFrame(()=>requestAnimationFrame(align));
 if(document.readyState!=='complete')window.addEventListener('load',align,{once:true});
 document.fonts?.ready.then(align);
 for(const delay of [100,350,1000,2500])setTimeout(align,delay);
 setTimeout(()=>{
  for(const event of ['wheel','touchmove','pointerdown'])window.removeEventListener(event,stopAlign);
  window.removeEventListener('keydown',stopKey);
  visitorMoved=true;
 },4000);
}
let records=[],page=0;const size=24;function render(){const query=q.value.trim().toLowerCase().replaceAll('_',' ');const found=records.filter(x=>(!category.value||x.category===category.value)&&(!source.value||x.source===source.value)&&(!query||[x.title,x.display_title,x.scene,x.category,x.film_subject,x.configuration].join(' ').toLowerCase().replaceAll('_',' ').includes(query)));const pages=Math.max(1,Math.ceil(found.length/size));page=Math.min(page,pages-1);results.replaceChildren();for(const item of found.slice(page*size,(page+1)*size)){const card=document.createElement('article');card.className='card';const eyebrow=document.createElement('div');eyebrow.className='eyebrow';eyebrow.textContent=item.category;const title=document.createElement('h3');title.textContent=item.display_title||item.title;title.style.overflowWrap='anywhere';const meta=document.createElement('p');meta.textContent=[item.source,item.scene,item.status].filter(Boolean).join(' · ');const a=document.createElement('a');a.className='btn';const requestUrl='gold-request.html?package=library&source='+encodeURIComponent(item.title);if(item.public_asset){a.href='assets/'+item.public_asset;a.target='_blank';a.rel='noopener noreferrer';a.textContent=item.corresponding_public_version?'Open corresponding public version':'Open public original';if(item.corresponding_public_version){const provenance=document.createElement('p');provenance.className='small';provenance.textContent='Matching-title public version; byte identity to the personal Library record is not established.';card.append(provenance);}if(item.historical_artwork){const note=document.createElement('p');note.className='small';note.textContent='Historical branding or concept artwork; not a current product specification, certification or fabrication release.';card.append(note);}}else{a.href=requestUrl;a.textContent='Request original access';}card.append(eyebrow,title,meta);if(item.display_title){const filename=document.createElement('p');filename.textContent='Original: '+item.title;filename.style.overflowWrap='anywhere';filename.style.fontSize='.85rem';card.append(filename);}if(item.film_subject){const subject=document.createElement('p');subject.textContent='Film subject: '+item.film_subject;card.append(subject);}card.append(a);if(item.chapter_review){const videoRequest=document.createElement('a');videoRequest.className='btn';videoRequest.href='gold-request.html?package=library&source='+encodeURIComponent('Chapter video associated with '+item.title);videoRequest.textContent='Request chapter video access';videoRequest.style.marginTop='12px';card.append(videoRequest);}results.append(card);}if(!found.length){const p=document.createElement('p');p.textContent='No matching labels. Try another scene number or subject.';results.append(p);}count.textContent=found.length+' matching source entries';label.textContent='Page '+(page+1)+' of '+pages;prev.disabled=page===0;next.disabled=page>=pages-1;}try{const r=await fetch('assets/media-catalog.json');if(!r.ok)throw Error('load');records=await r.json();for(const c of [...new Set(records.map(x=>x.category))].sort()){const o=document.createElement('option');o.value=c;o.textContent=c;category.append(o);}render();}catch(e){count.textContent='The image catalog could not load. Use the source collection links below.';prev.disabled=true;next.disabled=true;}alignGalleryAfterCatalog();for(const el of [q,category,source])el.addEventListener(el===q?'input':'change',()=>{page=0;render();});prev.addEventListener('click',()=>{page--;render();});next.addEventListener('click',()=>{page++;render();});});