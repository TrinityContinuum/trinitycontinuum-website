const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const base='http://127.0.0.1:8765';
const key='trinity_public_revision_visit_v1';
const off='trinity_public_revision_disabled_v1';
const noticeIds=[...fs.readFileSync('updates.html','utf8').matchAll(/data-update-id="([^"]+)"/g)].map(m=>m[1]);
test.beforeEach(async ({page})=>{await page.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());});
test('revision register works on desktop and mobile; no horizontal overflow',async({page})=>{
  for(const width of [1440,390]){
    await page.setViewportSize({width,height:900});
    await page.goto(base+'/updates.html');
    await expect(page.locator('h1')).toHaveText('Updates & Revisions');
    await expect(page.locator('#revision-briefing')).toContainText('Showing recent public notices');
    await expect(page.locator('[data-update-id]')).toHaveCount(noticeIds.length);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
    if(width===390)await page.locator('.menu').click();
    await expect(page.locator('nav [data-revision-nav]')).toBeVisible();
  }
});
test('returning visitor sees only new notices, retains baseline on navigation, can view all and opt out',async({page})=>{
  await page.addInitScript(({key,off,noticeIds})=>{if(!sessionStorage.getItem('seeded')){localStorage.setItem(key,JSON.stringify({last:Date.now()-3600000,seen:noticeIds.slice(1),baseline:null}));localStorage.removeItem(off);sessionStorage.setItem('seeded','1');}}, {key,off,noticeIds});
  await page.goto(base+'/technology.html');
  await expect(page.locator('[data-revision-nav]')).toHaveAttribute('data-revision-count','1');
  await page.goto(base+'/updates.html');
  await expect(page.locator('#revision-briefing')).toContainText('1 public revision notice');
  await expect(page.locator('[data-update-id]:visible')).toHaveCount(1);
  await page.locator('#revision-filter').click();
  await expect(page.locator('[data-update-id]:visible')).toHaveCount(noticeIds.length);
  await page.locator('#revision-preference').click();
  await expect(page.locator('#revision-briefing')).toContainText('Visit memory is off');
  expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBeNull();
  await page.reload();
  await expect(page.locator('#revision-briefing')).toContainText('Visit memory is off');
  await page.locator('#revision-preference').click();
  await expect(page.locator('#revision-briefing')).toContainText('Showing recent public notices');
  await page.locator('#revision-reset').click();
  await expect(page.locator('#revision-briefing')).toContainText('Showing recent public notices');
});
test('returning visitor with no new notices can see complete register',async({page})=>{
  await page.addInitScript(({key,noticeIds})=>localStorage.setItem(key,JSON.stringify({last:Date.now()-3600000,seen:noticeIds,baseline:null})),{key,noticeIds});
  await page.goto(base+'/updates.html');
  await expect(page.locator('#revision-briefing')).toContainText('No new public notices');
  await page.locator('#revision-filter').click();
  await expect(page.locator('#revision-empty')).toBeVisible();
  await page.locator('#revision-filter').click();
  await expect(page.locator('[data-update-id]:visible')).toHaveCount(noticeIds.length);
});
test('local storage unavailable: notices remain readable',async({page})=>{
  await page.addInitScript(()=>{Object.defineProperty(window,'localStorage',{get(){throw new Error('disabled');}});});
  await page.goto(base+'/updates.html');
  await expect(page.locator('#revision-briefing')).toContainText('storage is unavailable');
  await expect(page.locator('[data-update-id]:visible')).toHaveCount(noticeIds.length);
});
test('public register has no private document destinations; controlled routes remain',async({page})=>{
  await page.goto(base+'/updates.html');
  await expect(page.locator('#controlled-review .buttons a')).toHaveCount(3);
  for(const href of await page.locator('#controlled-review .buttons a').evaluateAll(as=>as.map(a=>a.getAttribute('href')))){
    expect(href).toMatch(/^(gold-request\.html\?package=(investor|library)|investors\.html#current-ipo-gateways)$/);
    expect((await page.request.get(new URL(href,base).href)).ok()).toBeTruthy();
  }
});
