const { test, expect, devices } = require('@playwright/test');
const base = 'http://127.0.0.1:8765';
for (const [name, viewport] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
  test.describe(name, () => {
    test.use({ viewport });
    for (const path of ['index.html', 'publications.html']) {
      test(path + ' loads without horizontal overflow', async ({ page }) => {
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        const response = await page.goto(base + '/' + path);
        expect(response.status()).toBe(200);
        await expect(page.locator('h1')).toHaveCount(1);
        await expect(page.locator('main')).toHaveCount(1);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2);
        expect(overflow).toBe(false);
        expect(errors).toEqual([]);
      });
      if (name === 'mobile') test(path + ' mobile navigation works', async ({ page }) => {
        await page.goto(base + '/' + path);
        const introSkip = page.getByRole('button', { name: /Skip Intro/i });
        if (await introSkip.isVisible().catch(() => false)) {
          await introSkip.click();
          await expect(page).toHaveURL(/film-presentations\.html$/, { timeout: 10000 });
          await page.goto(base + '/full-site.html');
        }
        const button = page.locator('button.menu');
        const nav = page.locator('nav.links');
        await expect(button).toBeVisible();
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await button.click();
        await expect(nav).toBeVisible();
        await expect(button).toHaveAttribute('aria-expanded', 'true');
        await page.keyboard.press('Escape');
        await expect(button).toHaveAttribute('aria-expanded', 'false');
        await expect(nav).toBeHidden();
        await button.click({ timeout: 5000 });
        await expect(nav).toBeVisible({ timeout: 5000 });
        await nav.locator('a[href="publications.html"]').click({ timeout: 5000 });
        await expect(page).toHaveURL(/publications\.html$/, { timeout: 5000 });
      });
    }
  });
}
test('publication section anchors resolve', async ({ page }) => {
  await page.goto(base + '/publications.html');
  const bad = await page.evaluate(() => [...document.querySelectorAll('a[href^="#"]')].map(a => a.hash.slice(1)).filter(id => id && !document.getElementById(decodeURIComponent(id))));
  expect(bad).toEqual([]);
});

test('homepage and publications local links and assets resolve', async ({ request, page }) => {
  for (const path of ['index.html', 'publications.html']) {
    await page.goto(base + '/' + path);
    const targets = await page.evaluate(() => [...document.querySelectorAll('[href], [src]')]
      .map(el => el.getAttribute('href') || el.getAttribute('src'))
      .filter(Boolean)
      .filter(url => !/^(https?:|mailto:|tel:|data:|#|javascript:)/i.test(url))
      .map(url => new URL(url, location.href).pathname));
    for (const target of new Set(targets)) {
      const response = await request.get(base + target);
      expect(response.status(), path + ' -> ' + target).toBe(200);
    }
  }
});

test('Jack opening film displays on home and continues to the full four-film presentation', async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const videoResponse = await request.get(base + '/assets/TC-cinematic-opening-REV06.mp4');
  expect(videoResponse.status(), 'approved REV06 intro film must be published').toBe(200);
  expect(videoResponse.headers()['content-type']).toContain('video/mp4');
  const approvedBytes = await videoResponse.body();
  expect(approvedBytes.length).toBe(9553332);
  expect(require('node:crypto').createHash('sha256').update(approvedBytes).digest('hex')).toBe('cdf4e48fb8fdba17f589e234019dabbaaadd549d079d72f94297b98fd46fb55c');
  expect((await request.get(base + '/assets/trinity-intro-captioned.mp4')).status()).toBe(200);
  expect((await request.get(base + '/assets/TC-PR94-cinematic-candidate-REV04.mp4')).status()).toBe(200);
  expect((await request.get(base + '/assets/TC-cinematic-opening-REV05.mp4')).status()).toBe(200);
  await page.goto(base + '/index.html');
  const modal = page.getByRole('dialog', { name: /Trinity Continuum introduction film/i });
  await expect(modal).toBeVisible({ timeout: 10000 });
  const currentMedia = await request.get(base + '/assets/trinity-vision01-current.mp4');
  expect(currentMedia.status()).toBe(200);
  expect(currentMedia.headers()['content-type']).toContain('video/mp4');
  expect((await currentMedia.body()).length).toBeGreaterThan(100000);
  const captions = await request.get(base + '/assets/trinity-vision01-current.vtt');
  expect(captions.status()).toBe(200);
  const narration = await captions.text();
  expect(narration).toContain('Six integrated utility-core trailers');
  expect(narration).toContain('one blow fill seal packaging trailer');
  expect(narration).toContain('one modular data center trailer');
  const player = page.locator('#trinity-intro-video');
  await expect(player).toHaveAttribute('src', 'assets/TC-cinematic-opening-REV06.mp4');
  await expect(modal.getByRole('note')).toContainText('Current Texas flagship: eight trailers');
  await expect(modal.getByRole('note')).toContainText('Six-trailer utility core');
  await player.evaluate(v => { v.muted = true; v.play().catch(() => {}); });
  await expect.poll(() => player.evaluate(v => v.currentTime), { timeout: 20000 }).toBeGreaterThan(0.1);
  await expect.poll(() => player.evaluate(v => v.duration), { timeout: 10000 }).toBeCloseTo(101.600, 2);
  expect(await player.evaluate(v => v.error)).toBeNull();
  await player.evaluate(async video => { video.muted = true; video.playbackRate = 16; await video.play(); });
  await expect(page).toHaveURL(/film-presentations\.html$/, { timeout: 20000 });
  await expect(page.locator('iframe[src*="app.heygen.com/embeds/"]')).toHaveCount(4);
  await expect(page.getByRole('link', { name: /Home/i }).first()).toHaveAttribute('href','full-site.html');
});

test('Skip Intro follows presentation; full-site destination bypasses cinematic overlay', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(base + '/');
  await page.getByRole('button',{name:/Skip Intro/i}).click();
  await expect(page).toHaveURL(/film-presentations\.html$/, { timeout:10000 });
  await page.goto(base + '/full-site.html');
  await expect(page.locator('#trinity-film-intro')).toHaveCount(0);
  await expect(page.locator('h1')).toHaveCount(1);
});

for (const [label, viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}]]) {
  test('intro Back and Forward preserve homepage access on '+label, async ({page}) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.goto(base+'/index.html');
    const player = page.locator('#trinity-intro-video');
    await expect(player).toHaveAttribute('src','assets/TC-cinematic-opening-REV06.mp4');
    await player.evaluate(v => { v.muted = true; v.play().catch(() => {}); });
    await expect.poll(() => player.evaluate(v => v.currentTime), {timeout:20000}).toBeGreaterThan(0.1);
    await expect.poll(() => player.evaluate(v => v.duration), {timeout:10000}).toBeCloseTo(101.600,2);
    expect(await player.evaluate(v => v.error)).toBeNull();
    await expect(page.getByRole('note')).toContainText('Current Texas flagship: eight trailers');
    // Exercise the actual native ended event at the eight-trailer conclusion on both viewports.
    await player.evaluate(async video => { video.muted = true; video.playbackRate = 16; await video.play(); });
    await expect(page).toHaveURL(/film-presentations\.html$/, {timeout:20000});
    await page.goBack();
    await expect(page).toHaveURL(/index\.html$/);
    await expect(page.locator('#trinity-film-intro')).toHaveCount(0);
    await expect(page.locator('main h1')).toBeVisible();
    await page.goForward();
    await expect(page).toHaveURL(/film-presentations\.html$/);
    await expect(page.locator('iframe[src*="app.heygen.com/embeds/"]')).toHaveCount(4);
  });
}
test('internal return to index does not restart introduction', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(base+'/publications.html');
  await page.locator('a[href="index.html"]').first().click();
  await expect(page).toHaveURL(/index\.html$/);
  await expect(page.locator('#trinity-film-intro')).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/publications\.html$/);
});

test('all five presentation artwork links resolve without sign-in', async ({page,request}) => {
  await page.goto(base+'/film-presentations.html');
  const originals=page.getByRole('link',{name:'Open original image',exact:true});
  await expect(originals).toHaveCount(5);
  for(const link of await originals.all()){
    const href=await link.getAttribute('href');
    expect(href).toMatch(/^assets\/(?:gallery-[a-z-]+|texas-eight-trailer-overview)\.svg$/);
    const response=await request.get(new URL(href,base+'/').href);
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('image/svg+xml');
    const svg=await response.text();
    if(href==='assets/texas-eight-trailer-overview.svg') {
      expect(svg).toContain('EIGHT TRAILERS. ONE TEXAS CONFIGURATION.');
      expect(svg).toContain('BFS');
      expect(svg).toContain('data center');
    } else expect(svg).toContain('data:image/png;base64,');
  }
});
test('presentation illustration opens and closes via keyboard and close button',async({page})=>{
  await page.goto(base+'/film-presentations.html');
  const card=page.locator('.visual-ref-open').first();
  const dialog=page.locator('#visual-ref-modal');
  await card.click();
  await expect(dialog).toBeVisible();
  await expect(page.locator('#visual-ref-modal-image')).toHaveAttribute('src','assets/texas-eight-trailer-overview.svg');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await card.click();
  await page.locator('#visual-ref-modal-close').click();
  await expect(dialog).not.toBeVisible();
});


test('all sitemap and reachable local page links, fragments and assets resolve',async({page,request})=>{
  test.setTimeout(180000);
  const sitemap=await request.get(base+'/sitemap.xml');
  expect(sitemap.status()).toBe(200);
  const roots=[...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>new URL(m[1]).pathname);
  expect(roots.length).toBeGreaterThanOrEqual(35);
  const queue=[...new Set(roots)], pages=new Map(), assets=new Set(), edges=[], external=new Set(), failures=[];
  while(queue.length){
    const path=queue.shift();
    if(pages.has(path))continue;
    const res=await request.get(base+path,{timeout:20000});
    if(res.status()!==200){failures.push(path+' HTTP '+res.status());pages.set(path,null);continue;}
    const info=await page.evaluate(html=>{
      const d=new DOMParser().parseFromString(html,'text/html');
      const targets=[...d.querySelectorAll('[href],[src],[poster]')].flatMap(el=>['href','src','poster'].map(a=>el.getAttribute(a)).filter(Boolean));
      return {targets,ids:[...d.querySelectorAll('[id],a[name]')].flatMap(el=>[el.id,el.getAttribute('name')]).filter(Boolean)};
    },await res.text());
    pages.set(path,info);
    for(const raw of info.targets){
      if(/^(mailto:|tel:|data:|javascript:|blob:)/i.test(raw))continue;
      let u;try{u=new URL(raw,base+path)}catch{failures.push(path+' malformed URL '+raw);continue}
      if(![new URL(base).origin,'https://trinitycontinuum.com'].includes(u.origin)){external.add(u.href);continue}
      const p=u.pathname;
      if(p.endsWith('.html')||p.endsWith('/')){
        if(!pages.has(p)&&!queue.includes(p))queue.push(p);
        if(u.hash)edges.push([path,p,u.hash.slice(1)]);
      }else{assets.add(p);}
    }
    if(pages.size>200)throw Error('Unexpectedly large local page graph');
  }
  for(const [from,to,frag] of edges){
    const dest=pages.get(to);
    let decoded;try{decoded=decodeURIComponent(frag)}catch{decoded=frag}
    if(dest&&!dest.ids.includes(decoded)&&!decoded.startsWith(':~:text='))failures.push(from+' -> '+to+'#'+decoded+' missing anchor');
  }
  const assetPaths=[...assets];
  for(let i=0;i<assetPaths.length;i+=8){
    await Promise.all(assetPaths.slice(i,i+8).map(async path=>{
      let res=await request.head(base+path,{timeout:20000});
      if([405,501].includes(res.status()))res=await request.get(base+path,{headers:{Range:'bytes=0-1023'},timeout:20000});
      if(![200,206].includes(res.status()))failures.push(path+' HTTP '+res.status());
      if(res.headers()['content-length']==='0')failures.push(path+' empty asset');
    }));
  }
  console.log('SITE GRAPH: '+pages.size+' local pages; '+assets.size+' asset paths; '+edges.length+' anchor edges; '+external.size+' external destinations inventoried (external access audited separately)');
  expect(failures).toEqual([]);
});

test('media catalog search, pagination and exact-title controlled access route',async({page,request})=>{
  await page.goto(base+'/media.html');
  await expect(page.locator('#media-count')).toHaveText(/984 matching source entries/);
  await expect(page.locator('#media-results article')).toHaveCount(24);
  await page.locator('#media-next').click();
  await expect(page.locator('#media-page')).toHaveText(/Page 2 of/);
  await page.locator('#media-previous').click();
  await expect(page.locator('#media-page')).toHaveText(/Page 1 of/);
  await page.locator('#media-source').selectOption('Library');
  await expect(page.locator('#media-count')).toHaveText(/947 matching source entries/);
  const first=page.locator('#media-results article').first();
  const link=first.getByRole('link',{name:'Request original access'});
  await expect(link).toHaveAttribute('href',/^gold-request\.html\?package=library&source=/);
  const href=await link.getAttribute('href');
  const exact=new URL(href,base+'/').searchParams.get('source');
  await link.click();
  await expect(page.locator('#package')).toHaveValue('Golden Library');
  await expect(page.locator('#reviewer-purpose')).toHaveValue('Requested source: '+exact+'\n\nProfessional purpose: ');
  await page.goBack();
  await page.locator('#media-source').selectOption('');
  await page.locator('#media-search').fill('Trinity Continuum Manufacturing Facility Overview');
  const publicLink=page.locator('#media-results').getByRole('link',{name:'Open public original'}).first();
  await expect(publicLink).toHaveAttribute('href','assets/gallery-manufacturing-overview.svg');
  const response=await request.get(base+'/assets/gallery-manufacturing-overview.svg');
  expect(response.status()).toBe(200);
  expect(await response.text()).toContain('data:image/png;base64,');
  await page.locator('#media-search').fill('no-such-media-label-7b21');
  await expect(page.locator('#media-count')).toHaveText('0 matching source entries');
  await expect(page.locator('#media-next')).toBeDisabled();
});

test('two public film contact sheets open exact recovered JPEG originals from page and catalog',async({page,request})=>{
  const {createHash}=require('node:crypto');
  const items=[
    ['01','23531632f119d9dd41b7ca386cd7104139262c4786e233a060604bcd0b3a70f7'],
    ['02','f60608333f9f7469793576efd64ffc7c85ddd99f505ea31001ba7b8eacc7ef7c']
  ];
  await page.goto(base+'/media.html');
  for(const [n,hash] of items){
    const filename='TRINITY_FILMS_CONTACT_SHEET_'+n+'_OF_04.jpg';
    const path='assets/'+filename;
    const link=page.getByRole('link',{name:'Contact sheet '+Number(n),exact:true});
    await expect(link).toHaveAttribute('href',path);
    const response=await request.get(base+'/'+path);
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('image/jpeg');
    expect(createHash('sha256').update(await response.body()).digest('hex')).toBe(hash);
    await page.locator('#media-search').fill(filename);
    await expect(page.locator('#media-results').getByRole('link',{name:'Open public original'})).toHaveAttribute('href',path);
  }
});

test('three recovered historical manufacturing images preserve exact original bytes and direct links',async({page,request})=>{
 const {createHash}=require('node:crypto');
 const items=[
 ['Manufacturing Facility Blueprint Infographic','manufacturing-blueprint-infographic.png','d9e050b268a729417e1da06419bd82bec0d93afe55c8f5afd908d0ea5462f90c'],
 ['Manufacturing Facility Bird’s-Eye Layout','manufacturing-birds-eye-layout.png','452525fcce5cee6925d54c6ec8b8d999d786e4e8f053b1d2790465edfa44b818'],
 ['Manufacturing Facility Elevation Drawing Sheet','manufacturing-elevation-drawing.png','3deee8a3d9ce619c11d33467ecc5500127bf7dbb6c4495fd52dbf4ec0427e4df']
 ];
 await page.goto(base+'/media.html');
 for(const [label,name,hash] of items){
  const path='assets/'+name;
  await expect(page.locator('#pictures article').filter({has:page.getByRole('heading',{name:label,exact:true})}).getByRole('link')).toHaveAttribute('href',path);
  const r=await request.get(base+'/'+path);expect(r.status()).toBe(200);expect(r.headers()['content-type']).toContain('image/png');expect(createHash('sha256').update(await r.body()).digest('hex')).toBe(hash);
  await page.locator('#media-search').fill(label+'.png');
  await expect(page.locator('#media-results').getByRole('link',{name:'Open public original'})).toHaveAttribute('href',path);
 }
});


test('eight recovered historical concept sheets retain exact originals and direct gallery routes',async({page,request})=>{
 const {createHash}=require('node:crypto');
 const items=[["Gold Master Manufacturing Facility Drawing Set","manufacturing-gold-drawing-set.png","bdc0c4a1530d20cfabb6808a43bbbae2e479f4a91066b7f3b9ea2493ad97ce82","Gold Master Manufacturing Facility Drawing Set.png"],["Manufacturing Facility Building Sections_Blueprint","manufacturing-building-sections.png","20a31d7ccb80ae383c63cd34d63331961f147785b6fdc9f4f8a60240ad183f41","Manufacturing Facility Building Sections_Blueprint.png"],["Manufacturing Facility CAD Drawing Set","manufacturing-cad-drawing-set.png","9a329aaab92f1c24839f5b469263b567f98b663f43489e7fff08bfa1a85101f8",null],["Manufacturing Facility Elevations Drawing Sheet","manufacturing-elevations-sheet.png","8d4b2a9dbfe0892fa967d0792b7489c8165ee5aa681b4b62a02820e743547303","Manufacturing Facility Elevations Drawing Sheet.png"],["Manufacturing Facility Engineering Drawing Package","manufacturing-engineering-drawing-package.png","6f2d89ec407dc6d66e0559819832c7923c30f23e00a3c3131ef3f7d5d6e1ad58","Manufacturing Facility Engineering Drawing Package.png"],["Manufacturing Facility Multi-Layer Drawing Set","manufacturing-multi-layer-drawing-set.png","b97343286a3414a5501a0bfc9c8e251d13be997566cd96d72e0e1d433fd57162",null],["Manufacturing Facility Site Plan Blueprint","manufacturing-site-plan.png","24e3fd1d9ae204557e1e96bc00dded75d63635c0d3e7ac0c69e2f06ec0a1e077",null],["Manufacturing Facility Structural Floor Plan","manufacturing-structural-floor-plan.png","bc5be07cbd7919bad2707d0178dc2ac28ebd62b005e1f3983685a1bc7be3b3ff","Manufacturing Facility Structural Floor Plan.png"]];
 await page.goto(base+'/media.html');
 for(const [label,name,hash,query] of items){
  const path='assets/'+name;
  await expect(page.locator('#pictures article').filter({has:page.getByRole('heading',{name:label,exact:true})}).getByRole('link')).toHaveAttribute('href',path);
  const r=await request.get(base+'/'+path);expect(r.status()).toBe(200);expect(r.headers()['content-type']).toContain('image/png');expect(createHash('sha256').update(await r.body()).digest('hex')).toBe(hash);
  if(query){await page.locator('#media-search').fill(query);await expect(page.locator('#media-results').getByRole('link',{name:'Open public original'}).filter({hasNotText:'never-match-token'}).first()).toHaveAttribute('href',path);}
 }
});


test('current eight-trailer film uses same-origin browser playback with captions',async({page,request})=>{
  const media=await request.get(base+'/assets/trinity-eight-trailers.mp4');
  expect(media.status()).toBe(200);
  expect(media.headers()['content-type']).toContain('video/mp4');
  expect((await media.body()).length).toBeGreaterThan(100000);
  const captions=await request.get(base+'/assets/trinity-eight-trailers.vtt');
  expect(captions.status()).toBe(200);
  expect(await captions.text()).toContain('WEBVTT');
  await page.goto(base+'/film-presentations.html',{waitUntil:'domcontentloaded'});
  const player=page.locator('#eight-trailer-film');
  await expect(player).toBeVisible();
  await expect(player.locator('source')).toHaveAttribute('src','assets/trinity-eight-trailers.mp4');
  await expect(player.locator('track')).toHaveAttribute('src','assets/trinity-eight-trailers.vtt');
  await player.evaluate(v=>{v.muted=true;v.play().catch(()=>{});});
  await expect.poll(()=>player.evaluate(v=>v.currentTime),{timeout:20000}).toBeGreaterThan(0.1);
  await player.evaluate(v=>v.pause());
});


test('Vision 01 leads with the current narrated eight-trailer introduction',async({page,request})=>{
  const media=await request.get(base+'/assets/trinity-vision01-current.mp4');
  expect(media.status()).toBe(200);
  expect(media.headers()['content-type']).toContain('video/mp4');
  expect((await media.body()).length).toBeGreaterThan(100000);
  const captions=await request.get(base+'/assets/trinity-vision01-current.vtt');
  expect(captions.status()).toBe(200);
  expect(await captions.text()).toContain('current Texas development configuration');
  await page.goto(base+'/film-presentations.html',{waitUntil:'domcontentloaded'});
  const player=page.locator('#vision01-current-film');
  await expect(player).toBeVisible();
  await expect(player.locator('source')).toHaveAttribute('src','assets/trinity-vision01-current.mp4');
  await expect(page.locator('#film-01')).toContainText('Historical engineering film: Engineered to Endure');
  await player.evaluate(v=>{v.muted=true;v.play().catch(()=>{});});
  await expect.poll(()=>player.evaluate(v=>v.currentTime),{timeout:20000}).toBeGreaterThan(0.1);
  await player.evaluate(v=>v.pause());
});

for (const [label, viewport] of [['desktop', {width:1440,height:900}],['mobile',{width:390,height:844}]]) {
  test('direct Extended Platform Horizons entry settles below sticky header '+label, async ({page})=>{
    await page.setViewportSize(viewport);
    await page.route('**/assets/media-catalog.json',async route=>{await new Promise(resolve=>setTimeout(resolve,700));await route.continue();});
    await page.goto(base+'/media.html#horizons-gallery');
    await expect(page.locator('#media-count')).toContainText('matching source entries');
    await expect.poll(async()=>page.evaluate(()=>{
      const section=document.getElementById('horizons-gallery'),header=document.querySelector('.site-header');
      return Math.round(section.getBoundingClientRect().top-header.getBoundingClientRect().bottom);
    }),{timeout:10000}).toBeGreaterThanOrEqual(0);
    await expect.poll(async()=>page.evaluate(()=>{
      const section=document.getElementById('horizons-gallery'),header=document.querySelector('.site-header');
      return Math.round(section.getBoundingClientRect().top-header.getBoundingClientRect().bottom);
    }),{timeout:10000}).toBeLessThanOrEqual(24);
  });
}

test('explicit intro replay works after completion and internal navigation without trapping Back', async ({page}) => {
  await page.goto(base+'/index.html');
  await expect(page.locator('#trinity-film-intro')).toBeVisible();
  await page.getByRole('button',{name:/Skip Intro/i}).click();
  await expect(page).toHaveURL(/film-presentations\.html$/);
  await page.getByRole('link',{name:'Replay introductory video',exact:true}).click();
  await expect(page).toHaveURL(/index\.html\?view=intro$/);
  await expect(page.locator('#trinity-film-intro')).toBeVisible();
  await expect(page.locator('#trinity-intro-video')).toHaveAttribute('src','assets/TC-cinematic-opening-REV06.mp4');
  await page.getByRole('button',{name:/Skip Intro/i}).click();
  await expect(page).toHaveURL(/film-presentations\.html$/);
  await page.goBack();
  await expect(page.locator('#trinity-film-intro')).toHaveCount(0);
  await page.goto(base+'/index.html?view=site');
  await expect(page.locator('#trinity-film-intro')).toHaveCount(0);
});


for (const [device, viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}]]) {
  test('public Investment Overview indexability, layout and PDF download '+device, async ({page,request}) => {
    await page.setViewportSize(viewport);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const response = await page.goto(base+'/investment-overview.html');
    expect(response.status()).toBe(200);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href','https://trinitycontinuum.com/investment-overview.html');
    const robots = await page.locator('meta[name="robots"]').getAttribute('content');
    expect(robots).not.toMatch(/noindex|nofollow/i);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth+2)).toBe(false);
    const link=page.locator('a[href="assets/Trinity-Investment-Overview.pdf"]').first();
    await expect(link).toBeVisible();
    const pdf=await request.get(base+'/assets/Trinity-Investment-Overview.pdf');
    expect(pdf.status()).toBe(200);
    expect((await pdf.body()).subarray(0,5).toString()).toBe('%PDF-');
    expect(errors).toEqual([]);
  });
}


for(const [device,viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}]]) {
  test('project needs discovery and honest email handoff '+device,async({page,request})=>{
    await page.setViewportSize(viewport);
    for(const entry of ['index.html','industries.html','water.html','energy.html','data-center-environment.html']){
      const r=await page.goto(base+'/'+entry);
      expect(r.status()).toBe(200);
      await expect(page.locator('a[href="project-interest.html"]').first()).toHaveCount(1);
    }
    const r=await page.goto(base+'/project-interest.html');
    expect(r.status()).toBe(200);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth+2)).toBe(false);
    await expect(page.locator('input[name="water_volume"]')).toBeVisible();
    await expect(page.locator('input[name="power_load"]')).toBeVisible();
    await expect(page.locator('input[name="water_quality"]')).toBeVisible();
    await expect(page.locator('input[name="thermal_duty"]')).toBeVisible();
    await expect(page.locator('textarea[name="site_constraints"]')).toBeVisible();
    await expect(page.locator('#project-interest-feedback')).toContainText('must send');
    const script=await request.get(base+'/assets/project-interest.js');
    expect(script.status()).toBe(200);
    expect(await script.text()).toContain("['Water demand / volume','water_volume']");
  });
}
