// One-time and on-demand public embed media-track audit. No private tokens or videos are saved.
const { chromium } = require('@playwright/test');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const ids = [
  ['Film 01','4a280414b961425d12074fc7e20830cc'],
  ['Film 02','8feca7a3ab6dab53e7c475de4444b169'],
  ['Film 03','6256a17244fcf1f7ea5eb84b335dec47'],
  ['Film 04','73c9cdab30dc4e55f92fb2bc5b716711'],
];
async function videoDetails(frame) {
  return await frame.evaluate(async () => {
    const v = document.querySelector('video');
    if (!v) return {found:false, frameTitle:document.title, videoCount:0};
    v.muted=false;
    v.volume=1;
    let playError = '';
    try {
      await Promise.race([v.play(), new Promise((_,reject) => setTimeout(() => reject(Error('play timeout')), 8000))]);
    } catch (e) {playError=String(e.message || e);}
    const before=v.currentTime;
    await new Promise(resolve => setTimeout(resolve, 2500));
    const after=v.currentTime;
    let audioTracks=null;
    try {
      if(typeof v.captureStream==='function') audioTracks=v.captureStream().getAudioTracks().length;
    } catch(e) {}
    return {found:true, src:v.currentSrc||v.src||'', readyState:v.readyState, paused:v.paused,
      muted:v.muted, volume:v.volume, audioTracks, playError, before, after, duration:v.duration, width:v.videoWidth, height:v.videoHeight};
  });
}
function probeRemoteAudio(src) {
  if(!/^https:\/\//i.test(src)) return {state:'not-http'};
  const p=spawnSync('ffprobe',['-v','error','-probesize','1500000','-analyzeduration','1500000',
    '-show_entries','stream=codec_type,codec_name,channels','-of','json',src],
    {encoding:'utf8',timeout:30000,maxBuffer:100000});
  if(p.status!==0) return {state:'probe-error',exit:p.status,timeout:!!p.error};
  let data={};
  try {data=JSON.parse(p.stdout)} catch {return {state:'invalid-probe-json'}}
  const audio=(data.streams||[]).filter(s=>s.codec_type==='audio');
  return {state:'success',audioStreams:audio.length,codecs:audio.map(s=>s.codec_name),channels:audio.map(s=>s.channels)};
}
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required']});
  const page=await browser.newPage({viewport:{width:1350,height:900}});
  let confirmed=0;
  try {
    const source=fs.readFileSync('film-presentations.html');
    const zoom=fs.readFileSync('assets/film-presentation-zoom.js');
    const host='https://trinitycontinuum.com/';
    let releaseReady=false;
    for(let attempt=0;attempt<12;attempt++){
      const options={headers:{'Cache-Control':'no-cache'},timeout:15000};
      try{
        const [a,b]=await Promise.all([page.request.get(host+'film-presentations.html?release='+process.env.GITHUB_SHA,options),page.request.get(host+'assets/film-presentation-zoom.js?release='+process.env.GITHUB_SHA,options)]);
        if(a.ok()&&b.ok()&&(await a.body()).equals(source)&&(await b.body()).equals(zoom)){releaseReady=true;break;}
      }catch(e){console.log('Release read attempt',attempt+1,String(e.message||e));}
      if(attempt<11)await page.waitForTimeout(5000);
    }
    if(!releaseReady)throw Error('The exact approved film page and zoom script are not live; playback result would be stale.');
    console.log('Approved film page and zoom script match live release bytes.');
    const response=await page.goto('https://trinitycontinuum.com/film-presentations.html',
      {waitUntil:'domcontentloaded',timeout:45000});
    console.log('Production page HTTP:',response?.status());
    for(const [name,id] of ids) {
      const locator=page.locator('iframe[src*="'+id+'"]');
      if(await locator.count()!==1) {console.log(name,'FAIL: expected public iframe not found');continue;}
      await locator.scrollIntoViewIfNeeded({timeout:15000});
      let frame=null,details=null;
      for(let i=0;i<15;i++){
        const handle=await locator.elementHandle();
        frame=await handle.contentFrame();
        if(frame) {
          try{details=await frame.evaluate(()=>{const v=document.querySelector('video');return {n:v?1:0,ready:document.readyState,mediaReady:v?.readyState||0,src:v?.currentSrc||'',title:document.title};});}
          catch(e){}
          if(details?.n && details.mediaReady>=2 && details.src) break;
        }
        await page.waitForTimeout(1200);
      }
      if(!frame || !details?.n) {
        console.log(name,'UNVERIFIED: no HTML video element in public player; iframe URL and frame observed:',
          !!frame,details?.title||'');
        continue;
      }
      let media=null;try{media=await videoDetails(frame);if(media.after-media.before<=0.25 && /interrupted by a new load request/i.test(media.playError||'')){
        console.log(name,'Initial play was interrupted by a reload; one bounded retry after player settles.');
        await page.waitForTimeout(1500);
        const handle=await locator.elementHandle();frame=await handle.contentFrame();
        media=await videoDetails(frame);
      }}catch(e){console.log(name,'UNVERIFIED: media inspection failed:',e.message);continue;}
      const probe=probeRemoteAudio(media.src);
      const trackPresent=Number(media.audioTracks)>0 || probe.audioStreams>0;
      const advances=media.after-media.before>0.25 && media.width>0 && media.height>0;
      const accepted=trackPresent && advances;
      console.log(name,JSON.stringify({videoPresent:media.found,readyState:media.readyState,muted:media.muted,
        audioCaptureTracks:media.audioTracks,remoteProbe:probe,playError:media.playError,playbackSeconds:media.after-media.before,duration:media.duration,width:media.width,height:media.height,pass:accepted}));
      if(accepted)confirmed++;
    }
  } finally { await browser.close(); }
  console.log('Playback advancement and audio-stream evidence:',confirmed+'/'+ids.length+' embeds; stream presence does not verify intelligible speech or full duration.');
  if(confirmed!==ids.length)process.exitCode=1;
})().catch(e=>{console.error('Audio verification failed:',e.message);process.exitCode=1});
