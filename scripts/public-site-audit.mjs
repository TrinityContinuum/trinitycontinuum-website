// Public-facing Trinity site audit: read-only GET/HEAD + local source inventory.
// Does not submit forms, call admin endpoints, create bookings, or send mail.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const ORIGIN="https://trinitycontinuum.com";
const all=fs.readdirSync(".").filter(n=>/^[a-z0-9-]+\.html$/i.test(n)).sort();
const findings=[],pages=[],publicChecks=[];
const imagePaths=new Set();
const known=new Set([...all,...fs.readdirSync("assets").map(x=>"assets/"+x),...fs.readdirSync("tools").map(x=>"tools/"+x),"sitemap.xml","robots.txt","CNAME"]);
const check=(level,code,page,detail)=>findings.push({level,code,page,detail});
function attrs(tag){
 const out={};for(const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))out[m[1].toLowerCase()]=m[2]??m[3]??m[4]??"";
 return out;
}
function isLocal(x){
 return x&&!/^(?:https?:|\/\/|mailto:|tel:|data:|javascript:|#|about:)/i.test(x);
}
function clean(s){try{return decodeURIComponent(s.split(/[?#]/)[0])}catch{return s.split(/[?#]/)[0]}}
const idsByPage=new Map();
for(const filename of all){
 const html=fs.readFileSync(filename,"utf8");const idCounts=new Map();
 for(const tag of html.match(/<[^>]+>/g)||[]){
  const a=attrs(tag);
  if(a.id)idCounts.set(a.id,(idCounts.get(a.id)||0)+1);
 }
 idsByPage.set(filename,idCounts);
}
for(const filename of all){
 const html=fs.readFileSync(filename,"utf8");const title=(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||[])[1]||"";
 const tags=[...html.matchAll(/<(?:a|link|script|img|source|iframe|video|form)\b[^>]*>/gi)];
 const local=[],broken=[],external=[],pictures=[],forms=[],anchors=[];
 for(const m of tags){
  const tag=m[0],kind=(tag.match(/^<([\w-]+)/)||[])[1].toLowerCase(),a=attrs(tag);
  if(kind==="img"){pictures.push({src:a.src||"",alt:a.alt||""});if(!a.alt?.trim())check("warn","missing_image_alt",filename,a.src||"unnamed image");}
  if(kind==="iframe" && !(a.title||"").trim())check("warn","unlabeled_iframe",filename,a.src||"");
  if(kind==="form")forms.push({id:a.id||"",action:a.action||"",method:a.method||"get"});
  for(const prop of ["href","src","poster"]){
   if(!a[prop])continue;const u=a[prop];
   if(/^(http:)/i.test(u))check("warn","insecure_link",filename,u);
   if(/^https?:/i.test(u)){external.push(u);continue}
   if(u.startsWith("#")){anchors.push({target:filename,hash:u.slice(1),source:u});continue}
   if(!isLocal(u))continue;
   const raw=clean(u);
   const target=raw.startsWith("/")?raw.slice(1):path.posix.normalize(path.posix.join(path.posix.dirname(filename),raw));
   const targetFile=!target?"index.html":target.endsWith("/")?target+"index.html":target;
   local.push({kind,ref:u,target:targetFile});
   if(kind==="img"||prop==="poster")imagePaths.add(targetFile);
   if(!known.has(targetFile)&&!fs.existsSync(targetFile)){
    check("error","missing_local_target",filename,kind+": "+u+" => "+targetFile);
    broken.push(u);
   }
   const hash=u.includes("#")?u.split("#")[1].split("?")[0]:null;
   if(hash)anchors.push({target:targetFile,hash,source:u});
  }
 }
 for(const {target,hash,source} of anchors){
  if(!hash||!idsByPage.has(target))continue;
  if(!idsByPage.get(target).has(hash))check("warn","broken_internal_anchor",filename,source);
 }
 for(const [id,n] of idsByPage.get(filename))if(n>1)check("warn","duplicate_dom_id",filename,id+" x "+n);
 if(!title.trim())check("warn","missing_title",filename,"title missing");
 const h1s=(html.match(/<h1\b/gi)||[]).length;
 if(h1s!==1)check("warn","heading_count",filename,"h1 count="+h1s);
 const nav=(html.match(/<nav\b[^>]*>[\s\S]*?<\/nav>/i)||[])[0]||"";
 if(!nav.includes("index.html")&&!nav.includes("full-site.html")&&!html.includes('href="index.html"')&&!filename.startsWith("404"))check("warn","nav_no_home",filename,"No homepage navigation");
 pages.push({page:filename,title:title.trim(),h1s,images:pictures.length,forms,localRefs:local.length,externalRefs:external.length,brokenLocal:broken});
}
async function http(url,method="GET"){
 const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),18000);
 try{
  const res=await fetch(url,{method,redirect:"follow",signal:ctrl.signal,headers:{"User-Agent":"TrinityPublicSiteAudit-ReadOnly/1.0","Cache-Control":"no-cache"}});
  let length=0;
  if(method==="GET"){const body=await res.text();length=body.length;}
  return {code:res.status,final:res.url,contentType:res.headers.get("content-type")||"",length};
 }catch(e){return {error:e?.name||String(e)}}
 finally{clearTimeout(timeout)}
}
// Check every existing HTML page actually responds; 6 at a time to respect host.
for(let i=0;i<all.length;i+=6){
 const batch=await Promise.all(all.slice(i,i+6).map(async p=>({page:p,result:await http(ORIGIN+"/"+p+"?audit="+encodeURIComponent(process.env.GITHUB_SHA||"current"))})));
 for(const x of batch){
  publicChecks.push(x);
  if(x.result.error||x.result.code!==200)check("error","public_html_failure",x.page,JSON.stringify(x.result));
  else if(!x.result.length)check("error","empty_public_html",x.page,"HTTP 200 with empty body");
  else if(!/html/i.test(x.result.contentType))check("warn","wrong_html_mime",x.page,x.result.contentType);
 }
}
for(const p of ["assets/trinity-intro.js","assets/trinity-intro-captioned.mp4","assets/style.css","assets/gallery-six-trailer-storyboard.svg","assets/gallery-factory-layout.svg","assets/gallery-manufacturing-blueprint.svg","assets/gallery-manufacturing-overview.svg","assets/gallery-deployment.svg","assets/TC-cinematic-opening-REV06.mp4","sitemap.xml","robots.txt"]){
 const res=await http(ORIGIN+"/"+p,"HEAD");
 publicChecks.push({page:p,method:"HEAD",result:res});
 if(res.error||res.code!==200)check("error","public_asset_failure",p,JSON.stringify(res));
}
const index=fs.readFileSync("index.html","utf8");
const films=fs.readFileSync("film-presentations.html","utf8");
if(!/src="assets\/trinity-intro\.js(?:\?[^" ]+)?"/.test(index))check("error","intro_not_loaded","index.html","Versioned intro script not linked");
if(!fs.readFileSync("assets/trinity-intro.js","utf8").includes("window.location.assign('film-presentations.html')"))check("error","intro_route_missing","assets/trinity-intro.js","Expected on-ended route absent");
const embeds=[...films.matchAll(/<iframe\b[^>]*src="(https:\/\/app\.heygen\.com\/embeds\/[^"]+)"/g)].map(z=>z[1]);
if(embeds.length!==4)check("error","four_film_count","film-presentations.html","Present embeds="+embeds.length);
// Verify the intentionally retired engineering asset remains inaccessible; never restore it.
const protectedResult=await http(ORIGIN+"/assets/sh685-control.png","HEAD");
if(protectedResult.code!==404&&protectedResult.code!==410)check("error","retired_asset_public","assets/sh685-control.png",JSON.stringify(protectedResult));
// Independent byte-level verification of ALL public HTML and source-referenced artwork.
// No external writes and no requests to restricted document gateways.
const digest=b=>crypto.createHash("sha256").update(b).digest("hex");
async function exactPublic(p){
 const source=fs.readFileSync(p);
 let last;
 for(let attempt=0;attempt<3;attempt++){
  try{
   const suffix=attempt?"?acceptance="+encodeURIComponent((process.env.GITHUB_SHA||"current")+"-"+attempt):"";
   const res=await fetch(ORIGIN+"/"+p+suffix,{signal:AbortSignal.timeout(20000),redirect:"follow",headers:{"Cache-Control":"no-cache","Accept-Encoding":"identity","User-Agent":"Trinity-Release-Acceptance/2.0"}});
   const actual=Buffer.from(await res.arrayBuffer());
   last={path:p,status:res.status,bytes:actual.length,expectedBytes:source.length,exact:res.status===200&&actual.length>0&&actual.equals(source),sha256:digest(actual),expectedSha256:digest(source)};
   if(last.exact)return last;
  }catch(e){last={path:p,exact:false,error:String(e)}}
 }
 return last;
}
const exactChecks=[];
const publicFiles=[...new Set([...all,...imagePaths])].filter(p=>fs.existsSync(p)&&fs.statSync(p).isFile());
for(let i=0;i<publicFiles.length;i+=6){
 const results=await Promise.all(publicFiles.slice(i,i+6).map(exactPublic));
 exactChecks.push(...results);
 for(const x of results)if(!x.exact)check("error","public_body_mismatch",x.path,JSON.stringify(x));
}
console.log("EXACT PUBLIC BODY CHECK",JSON.stringify({html:all.length,artwork:imagePaths.size,total:exactChecks.length,passed:exactChecks.filter(x=>x.exact).length,failed:exactChecks.filter(x=>!x.exact)}));
const report={
 timestamp:new Date().toISOString(),origin:ORIGIN,
 summary:{htmlPages:all.length,publicHtmlPass:publicChecks.filter(x=>x.page.endsWith(".html")&&x.result.code===200).length,publicAssetsPass:publicChecks.filter(x=>x.method==="HEAD"&&x.result.code===200).length,embedCount:embeds.length,errors:findings.filter(x=>x.level==="error").length,warnings:findings.filter(x=>x.level==="warn").length},
 pages,publicChecks,exactChecks,protectedResult,findings,
 scope:"GET/HEAD public routes only; does NOT verify submission/notification, private Drive permissions, speaker intelligibility, CRM or actual owner calendar bookings."
};
fs.mkdirSync("audit-output",{recursive:true});
fs.writeFileSync("audit-output/public-site-audit.json",JSON.stringify(report,null,2));
console.log("AUDIT SUMMARY",JSON.stringify(report.summary));
for(const x of findings)console.log(x.level.toUpperCase(),x.code,x.page,x.detail);
if(report.summary.errors)process.exitCode=1;
