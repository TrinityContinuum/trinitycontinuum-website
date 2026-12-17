const { test, expect } = require('@playwright/test');
const fs = require('fs');
const BASE = 'http://127.0.0.1:8765';
const sitemap = fs.readFileSync('sitemap.xml', 'utf8');
const paths = [...sitemap.matchAll(/<loc>https:\/\/trinitycontinuum\.com\/([^<]*)<\/loc>/g)]
  .map(m => m[1] || 'index.html');
test('sitemap contains a nonempty set of unique HTML pages', () => {
  expect(paths.length).toBeGreaterThanOrEqual(32);
  expect(new Set(paths).size).toBe(paths.length);
});
for (const [device, viewport] of Object.entries({desktop:{width:1440,height:900},mobile:{width:390,height:844}})) {
  test.describe(device + ' all sitemap routes', () => {
    test.use({viewport});
    for (const path of paths) {
      test(path + ': structure, viewport and basic semantics', async ({page}) => {
        const failures = [];
        page.on('pageerror', error => failures.push(error.message));
        const res = await page.goto(BASE + '/' + path, {waitUntil:'domcontentloaded'});
        expect(res && res.status(),path).toBe(200);
        await expect(page.locator('main')).toHaveCount(1);
        await expect(page.locator('h1')).toHaveCount(1);
        const result = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth > innerWidth + 2,
          imgMissingAlt: [...document.images].filter(img => !img.hasAttribute('alt')).length,
          linksNoName: [...document.querySelectorAll('a')].filter(a => !((a.innerText||'').trim() || a.getAttribute('aria-label') || a.getAttribute('title') || a.querySelector('img[alt]'))).length,
          duplicateIds: (() => { const ids = [...document.querySelectorAll('[id]')].map(e=>e.id); return ids.length !== new Set(ids).size; })(),
          hasDescription: !!document.querySelector('meta[name="description"]')
        }));
        expect(result,{path,device}).toEqual({overflow:false,imgMissingAlt:0,linksNoName:0,duplicateIds:false,hasDescription:true});
        expect(failures,path + ' javascript exceptions').toEqual([]);
      });
    }
  });
}
test('all sitemap pages use valid internal hyperlinks and same-page or cross-page anchors', async ({request,page}) => {
  const idsByPath = new Map();
  const links = [];
  for (const path of paths) {
    await page.goto(BASE + '/' + path,{waitUntil:'domcontentloaded'});
    const local = await page.evaluate(() => ({
      ids: [...document.querySelectorAll('[id]')].map(el=>el.id),
      links:[...document.querySelectorAll('a[href]')].map(a=>a.getAttribute('href'))
        .filter(Boolean).filter(h=>! /^(mailto:|tel:|javascript:|data:|https?:)/i.test(h))
    }));
    idsByPath.set('/'+path,new Set(local.ids));
    links.push(...local.links.map(h=>({from:path,href:h})));
  }
  const inspected = new Set();
  for (const {from,href} of links) {
    const url = new URL(href, BASE+'/'+from);
    const path = url.pathname === '/'? '/index.html':url.pathname;
    if (!inspected.has(path)) {
      const r=await request.get(BASE+path);
      expect(r.status(),from+' -> '+href).toBe(200);
      inspected.add(path);
    }
    if(url.hash) {
      if (!idsByPath.has(path)) {
        await page.goto(BASE+path,{waitUntil:'domcontentloaded'});
        idsByPath.set(path,new Set(await page.locator('[id]').evaluateAll(els=>els.map(el=>el.id))));
      }
      const id=decodeURIComponent(url.hash.slice(1));
      expect(idsByPath.get(path).has(id),from+' -> '+href+' target anchor').toBe(true);
    }
  }
});


// Release gate: visitor-facing supporting routes are linked from the sitemap pages,
// but do not themselves appear in sitemap.xml. They must not evade PR-head checks.
const supportingRoutes = [
  'full-site.html',
  'engineering-overview.html',
  'project-interest.html',
  'gold-request.html'
];
test.describe('supporting visitor routes', () => {
  for (const [device, viewport] of Object.entries({
    desktop: {width:1440,height:900},
    mobile: {width:390,height:844}
  })) {
    test.describe(device, () => {
      test.use({viewport});
      for (const path of supportingRoutes) {
        test(path + ' loads and exposes accessible primary content', async ({page}) => {
          const errors=[];
          page.on('pageerror',e=>errors.push(e.message));
          const res=await page.goto(BASE+'/'+path,{waitUntil:'domcontentloaded'});
          expect(res && res.status(),path).toBe(200);
          await expect(page.locator('main')).toHaveCount(1);
          await expect(page.locator('h1')).toHaveCount(1);
          await expect(page.locator('a.skip[href="#main"]')).toHaveCount(1);
          const structure=await page.evaluate(()=>({
            hasLang: !!document.documentElement.getAttribute('lang'),
            overflow: document.documentElement.scrollWidth>innerWidth+2,
            imageWithoutAlt: [...document.images].filter(img=>!img.hasAttribute('alt')).length,
            unnamedLinks: [...document.querySelectorAll('a')].filter(a=>!((a.innerText||'').trim() || a.getAttribute('aria-label') || a.getAttribute('title') || a.querySelector('img[alt]'))).length,
            duplicateIds: (()=>{const ids=[...document.querySelectorAll('[id]')].map(el=>el.id);return ids.length!==new Set(ids).size;})()
          }));
          expect(structure,{device,path}).toEqual({hasLang:true,overflow:false,imageWithoutAlt:0,unnamedLinks:0,duplicateIds:false});
          expect(errors,path).toEqual([]);
        });
      }
    });
  }
});
test('mobile supplementary-page navigation operates with keyboard and Escape', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto(BASE+'/project-interest.html',{waitUntil:'domcontentloaded'});
  const menu=page.locator('button.menu');
  await menu.focus();
  await page.keyboard.press('Enter');
  await expect(menu).toHaveAttribute('aria-expanded','true');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveAttribute('aria-expanded','false');
  await expect(menu).toBeFocused();
});


// Stable presentation assertions prevent reintroducing superseded product claims.
test('public Texas entry points distinguish the eight-trailer deployment from its six-trailer core', async ({page}) => {
  for (const path of ['index.html','full-site.html']) {
    await page.goto(BASE+'/'+(path==='index.html'?'index.html?view=site':path),{waitUntil:'domcontentloaded'});
    await expect(page.locator('main')).toContainText('eight-trailer');
    await expect(page.locator('#platform')).toContainText('six-trailer utility core');
    await expect(page.locator('#platform')).toContainText('BFS');
    await expect(page.locator('#platform')).toContainText('data-center');
    await expect(page.locator('#platform .module-map > img')).toHaveAttribute('src',/eight-trailer-concept\.svg/);
    await expect(page.locator('#platform .module-map > img')).toHaveAttribute('alt',/six utility-core trailers plus BFS and data-center extensions/i);
    const buttons=page.locator('#platform [data-module]');
    await expect(buttons).toHaveCount(8);
    for(let n=1;n<=8;n++){
      const button=page.locator('#platform [data-module="'+n+'"]');
      await button.focus();
      await page.keyboard.press('Enter');
      await expect(page.locator('#module-detail h3')).toContainText('Group '+String(n).padStart(2,'0'));
      await expect(button).toHaveAttribute('aria-pressed','true');
      await expect(page.locator('#module-detail .module-visual img')).toHaveAttribute('src',/assets\/visuals\//);
      await expect(page.locator('#module-detail .module-visual figcaption')).not.toBeEmpty();
      await expect.poll(()=>page.locator('#module-detail .module-visual img').evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
      await expect(page.locator('#platform [aria-pressed="true"]')).toHaveCount(1);
    }
    await expect(page.locator('#module-detail h3')).toContainText('Data-center');
  }
});
test('film presentation retains four distinct approved embedded destinations', async ({page}) => {
  await page.goto(BASE+'/film-presentations.html',{waitUntil:'domcontentloaded'});
  const urls=await page.locator('iframe[src*="app.heygen.com/embeds/"]').evaluateAll(els=>els.map(el=>el.getAttribute('src')));
  expect(urls).toHaveLength(4);
  expect(new Set(urls).size).toBe(4);
  await expect(page.locator('#film-02')).toContainText('Historical utility-core film: Six Trailers. One Continuum.');
  await expect(page.locator('#film-02 h2')).toHaveText('Eight Trailers. One Continuum.');
});
test('superseded four-trailer technical media is clearly identified as historical', async ({page}) => {
  await page.goto(BASE+'/media.html',{waitUntil:'domcontentloaded'});
  await expect(page.locator('#four-trailer')).toContainText('Historical reference');
  await expect(page.locator('#four-trailer')).toContainText('not the current Texas configuration');
});


// Focused WCAG-oriented release checks (automated subset only, not full certification).
test('Gold and project inquiry controls expose programmatic labels', async ({page}) => {
  for (const path of ['gold-request.html', 'project-interest.html']) {
    await page.goto(BASE+'/'+path,{waitUntil:'domcontentloaded'});
    const unlabeled = await page.locator('main input, main select, main textarea').evaluateAll(els =>
      els.filter(el => el.type !== 'hidden' && !(
        (el.labels && [...el.labels].some(l => l.textContent.trim())) ||
        el.getAttribute('aria-label')?.trim() ||
        (el.getAttribute('aria-labelledby') && document.getElementById(el.getAttribute('aria-labelledby')))
      )).map(el=>el.outerHTML.slice(0,150))
    );
    expect(unlabeled, path + ' unlabeled form controls').toEqual([]);
  }
});
test('film frames have nonblank distinct accessible titles', async ({page}) => {
  await page.goto(BASE+'/film-presentations.html',{waitUntil:'domcontentloaded'});
  const titles=await page.locator('iframe[src*="app.heygen.com/embeds/"]').evaluateAll(els=>els.map(el=>el.title.trim()));
  expect(titles.length).toBe(4);
  expect(titles.every(Boolean)).toBe(true);
  expect(new Set(titles).size).toBe(4);
  expect(titles).toEqual([
    'Film 01 — Engineered to Endure',
    'Film 02 — Six Trailers. One Continuum.',
    'Film 03 — Pure Water. Protected by Design.',
    'Film 04 — Built to Move. Designed to Last.'
  ]);
});
test('keyboard skip link focuses primary content on supporting and main routes', async ({page}) => {
  for(const path of ['index.html','full-site.html','engineering-overview.html','gold-request.html','project-interest.html']){
    // The normal homepage intentionally starts in a modal introduction that takes
    // initial focus. The ?view=site route explicitly bypasses that film overlay.
    const target=path === 'index.html' ? 'index.html?view=site' : path;
    await page.goto(BASE+'/'+target,{waitUntil:'domcontentloaded'});
    await page.keyboard.press('Tab');
    await expect(page.locator('a.skip')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#main$/);
    await expect(page.locator('main#main')).toBeVisible();
  }
});


// Coordination gate with booking PR #43: public manual-request journey must be
// truthful and navigable before independent automatic-booking activation.
// No form is submitted and no external provider is contacted by this test.
test('standard and manual meeting routes remain truthful and reachable', async ({page}) => {
  await page.goto(BASE+'/index.html?view=site',{waitUntil:'domcontentloaded'});
  await page.getByRole('link',{name:'Book a meeting',exact:true}).first().click();
  await expect(page).toHaveURL(/\/meetings\.html$/);
  await expect(page.getByRole('link',{name:'Book an available meeting',exact:true})).toHaveAttribute('href','https://calendar.app.google/dx5S2f4fAF84Mv5V8');
  await expect(page.locator('main')).toContainText('1:30 PM through 4:00 PM Central');
  await expect(page.locator('#custom-appointment')).toContainText('does not automatically book');
  await page.goto(BASE+'/contact.html',{waitUntil:'domcontentloaded'});
  await expect(page.locator('main')).toContainText('do not reserve a calendar slot until Trinity confirms');
  await page.getByRole('link',{name:'Request a custom appointment',exact:true}).first().click();
  await expect(page).toHaveURL(/\/meetings\.html#custom-appointment$/);
  await expect(page.locator('#custom-appointment')).toBeVisible();
  await page.goto(BASE+'/about.html',{waitUntil:'domcontentloaded'});
  await expect(page.locator('main')).toContainText('Standard appointments are offered through Google Calendar');
  await expect(page.locator('main')).not.toContainText('self-booking is not yet represented as active');
});
test('privacy notice distinguishes submitted meeting requests from local email forms', async ({page}) => {
  await page.goto(BASE+'/privacy.html',{waitUntil:'domcontentloaded'});
  await expect(page.locator('main')).toContainText('Cloudflare');
  await expect(page.locator('main')).toContainText('Web3Forms');
  await expect(page.locator('main')).toContainText('Turnstile');
  await expect(page.locator('main')).toContainText('not a confirmed booking');
});


test('opening film modal retains keyboard focus until visitor exits', async ({page}) => {
  await page.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});
  const modal=page.locator('#trinity-film-intro');
  await expect(modal).toHaveAttribute('aria-modal','true');
  const skip=page.locator('#trinity-intro-skip');
  const visibleControls=modal.locator('button:not([hidden]):not([disabled])');
  await expect(skip).toBeFocused();
  // Autoplay policy may reveal an extra "Play with Sound" control.
  // Test the visible controls, not an assumed fixed button count.
  const first=visibleControls.first();
  await first.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(skip).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(first).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/film-presentations\.html$/);
});


test('reduced-motion visitor bypasses autoplay intro and reaches the main website', async ({browser}) => {
  const context=await browser.newContext({reducedMotion:'reduce',viewport:{width:390,height:844}});
  try {
    const page=await context.newPage();
    await page.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});
    await expect(page.locator('#trinity-film-intro')).toHaveCount(0);
    await expect(page.locator('main#main')).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(page.locator('a.skip')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#main$/);
  } finally {
    await context.close();
  }
});

test('visitors returning from Four Films can skip the original intro without re-opening it', async ({page}) => {
  await page.goto(BASE+'/index.html?view=site',{waitUntil:'domcontentloaded'});
  await expect(page.locator('#trinity-film-intro')).toHaveCount(0);
  await expect(page.locator('main#main')).toBeVisible();
});


// Review-only planning/resource tests remain on PR67; excluded from this limited release.
// Institutional resilience: simulate unavailable services locally, never evade a
// visitor's real security policy. Do not submit any request or open a mail client.
test('restricted-network visitor can skip unavailable intro and read local engineering information', async ({page}) => {
  const localOrigin = new URL(BASE).origin;
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.origin !== localOrigin || u.pathname.endsWith('/TC-cinematic-opening-REV06.mp4')) return route.abort('blockedbyclient');
    return route.continue();
  });
  await page.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});
  await expect(page.locator('#trinity-intro-skip')).toBeVisible();
  await page.locator('#trinity-intro-skip').click();
  await expect(page).toHaveURL(/\/film-presentations\.html$/);
  await expect(page.locator('#institutional-media-note')).toBeVisible();
  await expect(page.locator('#four-visions')).toContainText('Engineered to Endure');
  await page.locator('#institutional-media-note a[href="full-site.html"]').click();
  await expect(page).toHaveURL(/\/full-site\.html$/);
  await expect(page.locator('#platform [data-module]')).toHaveCount(8);
  await expect(page.locator('main')).toBeVisible();
});
test('restricted-network visitor retains direct corporate email contact without external forms', async ({page}) => {
  const localOrigin = new URL(BASE).origin;
  const posts = [];
  await page.route('**/*', route => {
    const req = route.request();
    if(req.method() === 'POST') posts.push(req.url());
    if(new URL(req.url()).origin !== localOrigin || req.method() === 'POST') return route.abort('blockedbyclient');
    return route.continue();
  });
  await page.goto(BASE+'/meetings.html',{waitUntil:'domcontentloaded'});
  const fallback=page.locator('#institutional-contact-note');
  await expect(fallback).toBeVisible();
  await expect(fallback.getByRole('link',{name:'jack@trinitycontinuum.com',exact:true})).toHaveAttribute('href','mailto:jack@trinitycontinuum.com');
  await expect(fallback).toContainText('not a confirmed reservation');
  await expect(page.locator('#custom-appointment form')).toBeVisible();
  await expect(page.getByRole('link',{name:'Book an available meeting',exact:true})).toHaveAttribute('href','https://calendar.app.google/dx5S2f4fAF84Mv5V8');
  expect(posts).toEqual([]);
});


// Reproducible local laboratory baseline, not field Core Web Vitals or a
// public-network speed claim. External services are blocked, not benchmarked.
for (const [device, viewport] of Object.entries({desktop:{width:1440,height:900},mobile:{width:390,height:844}})) {
  test('local performance baseline '+device, async ({browser}) => {
    const routes=['index.html?view=site','film-presentations.html','publications.html'];
    for(const route of routes){
      const context=await browser.newContext({viewport,reducedMotion:'reduce',serviceWorkers:'block'});
      try{
        await context.route('**/*', req => new URL(req.request().url()).origin===new URL(BASE).origin ? req.continue() : req.abort('blockedbyclient'));
        const page=await context.newPage();
        const response=await page.goto(BASE+'/'+route,{waitUntil:'load'});
        expect(response.status()).toBe(200);
        await expect(page.locator('main')).toBeVisible();
        const sample=await page.evaluate(()=>{
          const n=performance.getEntriesByType('navigation')[0];
          if(!n)throw Error('missing navigation entry');
          const resources=performance.getEntriesByType('resource').filter(r=>new URL(r.name,location.href).origin===location.origin);
          return {ttfbMs:n.responseStart-n.requestStart,domContentLoadedMs:n.domContentLoadedEventEnd-n.startTime,loadMs:n.loadEventEnd-n.startTime,localRequests:resources.length+1,transferBytes:n.transferSize+resources.reduce((s,r)=>s+r.transferSize,0),decodedBytes:n.decodedBodySize+resources.reduce((s,r)=>s+r.decodedBodySize,0)};
        });
        for(const value of Object.values(sample))expect(Number.isFinite(value)&&value>=0).toBe(true);
        expect(sample.localRequests).toBeGreaterThan(0);
        expect(sample.decodedBytes).toBeGreaterThan(0);
        expect(sample.loadMs).toBeGreaterThan(0);
        console.log('TRINITY_LOCAL_PERF '+JSON.stringify({device,route,...sample}));
      }finally{await context.close();}
    }
  });
}


// R14: original gallery assets must not be fetched before the visitor reaches
// the gallery. Scrolling and keyboard zoom must still load the exact originals.
for (const [device, viewport] of Object.entries({desktop:{width:1440,height:900},mobile:{width:390,height:844}})) {
  test('gallery defers offscreen originals and retains enlargement '+device, async ({browser}) => {
    const context=await browser.newContext({viewport,reducedMotion:'reduce',serviceWorkers:'block'});
    try{
      const requested=[];
      await context.route('**/*', route => {
        const url=new URL(route.request().url());
        if(url.origin!==new URL(BASE).origin)return route.abort('blockedbyclient');
        if(/\/assets\/gallery-.*\.svg$/.test(url.pathname))requested.push(url.pathname);
        return route.continue();
      });
      const page=await context.newPage();
      await page.goto(BASE+'/film-presentations.html',{waitUntil:'load'});
      const previews=page.locator('.visual-ref-card img[data-preview-src]');
      await expect(previews).toHaveCount(5);
      const first=previews.first();
      expect(await first.evaluate(img=>img.getBoundingClientRect().top>=innerHeight)).toBe(true);
      expect(requested).toEqual([]);
      expect(await previews.evaluateAll(imgs=>imgs.every(img=>!img.hasAttribute('src')))).toBe(true);
      for(let i=0;i<5;i++){
        const preview=previews.nth(i);
        await preview.scrollIntoViewIfNeeded();
        await expect.poll(()=>preview.evaluate(img=>img.complete&&img.naturalWidth>0),{timeout:15000}).toBe(true);
        expect(await preview.getAttribute('src')).toBe(await preview.getAttribute('data-preview-src'));
      }
      // The updated vector overview is shared with the eager walkthrough; the other four gallery originals must remain deferred.
      expect(new Set(requested).size).toBe(4);
      const button=page.locator('.visual-ref-open').first();
      const original=await button.getAttribute('data-image');
      await button.focus();
      await page.keyboard.press('Enter');
      const dialog=page.locator('#visual-ref-modal');
      await expect(dialog).toBeVisible();
      await expect(dialog.locator('img')).toHaveAttribute('src',original);
      await expect.poll(()=>dialog.locator('img').evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(button).toBeFocused();
    }finally{await context.close()}
  });
}

test('functional group IDs and film process topic IDs do not assert physical allocations', async ({page}) => {
  for(const route of ['index.html?view=site','full-site.html']){
    await page.goto(BASE+'/'+route,{waitUntil:'domcontentloaded'});
    await expect(page.locator('#platform')).toContainText('not physical trailer assignments or the film topic sequence');
    await expect(page.locator('#platform [data-module="1"]')).toHaveText('Group 01');
    await expect(page.locator('#module-detail h3')).toContainText('Group 01 · Thermal systems');
  }
  await page.goto(BASE+'/film-presentations.html',{waitUntil:'domcontentloaded'});
  await expect(page.locator('#eight-trailer-walkthrough')).toContainText('not physical trailer assignments or the homepage group numbers');
  await page.locator('#trailer-walkthrough-grid .trailer-walkthrough-card').first().click();
  await expect(page.locator('#trailer-detail-title')).toHaveText('Topic 01 · Feedwater pretreatment');
  await expect(page.locator('#trailer-detail-counter')).toHaveText('Topic 1 of 8');
});

// Ensure withheld review-only assets are not publicly served.
test('review-only customer pages and assets are excluded from this release', async ({request}) => {
 for (const path of ['planning-center.html','customer-resources.html','assets/customer-planning.css','assets/customer-planning.js']) {
   expect(fs.existsSync(path),path).toBe(false);
   const response=await request.get(BASE+'/'+path);
   expect(response.status(),path).toBe(404);
 }
});


test('first-party visual platform hotspots work on desktop and mobile',async({page})=>{
 for(const width of [1440,390]){
  await page.setViewportSize({width,height:900});
  for(const path of ['index.html?view=site','full-site.html','texas.html','technology.html','engineering-overview.html','projects.html']){
   await page.goto(BASE+'/'+path,{waitUntil:'domcontentloaded'});
   const hotspots=page.locator('[data-module-hotspot]');await expect(hotspots).toHaveCount(8);
   for(const n of [1,2,3,4,5,6,7,8]){
    await hotspots.nth(n-1).click();
    await expect(page.locator('#module-detail h3')).toContainText('Group '+String(n).padStart(2,'0'));
    await expect(page.locator('[data-module="'+n+'"]')).toHaveAttribute('aria-pressed','true');
    await expect.poll(()=>page.locator('#module-detail img').evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
   }
  }
 }
});

test('sitewide first-party editorial visuals render without overflow on desktop and mobile',async({page})=>{
 const imagePages=['about','engineering','investors','investor-packages','engineering-packages','films','publications'];
 const diagramPages=['research','grid-water-resilience','community-data-center-checklist','rural-data-center-siting','resource-recovery','competitive-advantages'];
 for(const width of [1440,390]){
  await page.setViewportSize({width,height:900});
  for(const name of [...imagePages,...diagramPages]){
   await page.goto(BASE+'/'+name+'.html',{waitUntil:'domcontentloaded'});
   const figure=page.locator('main .trinity-media .trinity-concept-figure').first();
   await expect(figure).toBeVisible();
   await figure.scrollIntoViewIfNeeded();
   await expect(figure.locator('figcaption')).not.toBeEmpty();
   if(imagePages.includes(name)){
    const img=figure.locator('img');
    await expect(img).toHaveAttribute('src',/^assets\//);
    await expect(img).toHaveAttribute('alt',/.+/);
    await expect.poll(()=>img.evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
   }else{
    await expect(figure.locator('svg[role="img"]')).toHaveAttribute('aria-label',/.+/);
   }
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),name+' '+width).toBe(true);
  }
 }
});
