import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source=readFileSync('assets/site.js','utf8').split('// Read-only aggregate visit counter.')[1];
assert.ok(source);
const code='// Read-only aggregate visit counter.'+source;
const valid={status:'verified',metric:'GA4 sessions',sessions:123,start:'2026-11-01',end:'2026-12-16'};
async function test(name,enabled,data,expected,mode='ok',hasFooter=true){
 let calls=0;const nodes=[];let callback;
 const document={readyState:'complete',querySelector:()=>hasFooter?{append:n=>nodes.push(n)}:null,createElement:()=>({}),addEventListener:(_,fn)=>callback=fn};
 const fetch=async(url,opts)=>{calls++;assert.equal(url,'/assets/verified-visits.json');assert.equal(opts.credentials,'omit');if(mode==='network')throw Error('offline');return {ok:mode!=='http',json:async()=>{if(mode==='json')throw Error('bad JSON');return data}}};
 vm.runInNewContext(code,{window:{TRINITY_VISIT_COUNTER_ENABLED:enabled},document,fetch,Date,Number});
 await new Promise(resolve=>setImmediate(resolve));
 if(!enabled||!hasFooter){assert.equal(calls,0);assert.equal(nodes.length,0)}else{assert.equal(calls,1);assert.equal(nodes.length,1);assert.ok(nodes[0].textContent.includes(expected),nodes[0].textContent)}
 console.log('PASS '+name);
}
const unavailable='temporarily unavailable';
await test('disabled',false,valid,'');
await test('no footer',true,valid,'','ok',false);
await test('valid aggregate',true,valid,'123');
await test('verified zero',true,{...valid,sessions:0},'sessions): 0');
await test('unverified',true,{...valid,status:'awaiting_verified_data'},unavailable);
for(const [name,patch] of [['null',{sessions:null}],['negative',{sessions:-1}],['fraction',{sessions:1.5}],['wrong metric',{metric:'page views'}],['bad date',{start:'2026-11-31'}],['reversed',{start:'2026-12-17'}],['future',{end:'2999-01-01'}]])await test(name,true,{...valid,...patch},unavailable);
for(const mode of ['network','http','json'])await test(mode,true,valid,unavailable,mode);
console.log('15 counter cases passed; synthetic fixtures only.');

import { readdirSync } from 'node:fs';
const pages=readdirSync('.').filter(p=>p.endsWith('.html')&&p!=='404.html');
const gaps=[];
for(const page of pages){
 const html=readFileSync(page,'utf8');
 const footer=/<footer\b/i.test(html);
 const site=/<script\b[^>]*src=["'](?:\.\/)?assets\/site\.js(?:\?[^"']*)?["']/i.test(html);
 const config=/<script\b[^>]*src=["'](?:\.\/)?assets\/(?:counter-)?config\.js(?:\?[^"']*)?["']/i.test(html);
 if(!footer||!site||!config)gaps.push({page,footer,site,config});
}
console.log('FOOTER COVERAGE '+JSON.stringify({total:pages.length,covered:pages.length-gaps.length,gaps}));

assert.equal(gaps.length,0,JSON.stringify(gaps));
