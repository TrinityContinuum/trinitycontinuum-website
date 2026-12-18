const { test, expect } = require('@playwright/test');
const BASE = 'http://127.0.0.1:8765';
test('analytics is opt-in, reversible, and persists on return', async ({page}) => {
 test.setTimeout(45000);
 page.setDefaultTimeout(5000);
 await page.route(/https:\/\/(?:www\.)?(?:googletagmanager\.com|google-analytics\.com|analytics\.google\.com)\//, route=>route.fulfill({status:200,contentType:'application/javascript',body:'/* network isolated for consent test */'}));
 const analytics = [];
 page.on('request', r => { if (/googletagmanager\.com|google-analytics\.com|analytics\.google\.com/.test(r.url())) analytics.push(r.url()); });
 console.log('STAGE initial visit');
 await page.goto(BASE+'/privacy.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#trinity-consent-banner')).toBeVisible();
 expect(analytics).toHaveLength(0);
 console.log('STAGE decline');
 await page.getByRole('button',{name:'Decline',exact:true}).click();
 expect(analytics).toHaveLength(0);
 await page.reload({waitUntil:'domcontentloaded'});
 expect(analytics).toHaveLength(0);
 console.log('STAGE reopen');
 await page.getByRole('button',{name:'Privacy choices'}).click();
 await expect(page.locator('#trinity-consent-banner')).toBeVisible();
 console.log('STAGE accept');
 await page.locator('#trinity-consent-banner').getByRole('button',{name:'Accept analytics'}).click();
 await expect.poll(()=>analytics.some(u=>u.includes('gtag/js'))).toBeTruthy();
 console.log('STAGE privacy page');
 await page.goto(BASE+'/privacy.html',{waitUntil:'domcontentloaded'});
 console.log('STAGE withdraw');
 await page.getByRole('button',{name:'Withdraw analytics consent'}).click();
 await expect.poll(()=>page.evaluate(()=>localStorage.getItem('trinity_analytics_consent_v1'))).toBe('declined');
 await page.reload({waitUntil:'domcontentloaded'});
 const before=analytics.length;
 await page.waitForTimeout(500);
 expect(analytics.length).toBe(before);
});
test('consent banner is usable on narrow screens', async ({page})=>{
 await page.setViewportSize({width:375,height:812});
 await page.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});
 await expect(page.getByRole('button',{name:'Accept analytics'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Decline',exact:true})).toBeVisible();
});

test('homepage introduction keeps access to presentations, full site and privacy choices', async ({page}) => {
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.goto(BASE+'/index.html',{waitUntil:'domcontentloaded'});
 await expect(page.locator('main h1')).toContainText('Four Essential Utilities');
 await expect(page.locator('#trinity-film-intro')).toBeVisible();
 await expect(page.getByRole('button',{name:/Skip Intro/i})).toBeVisible();
 await page.getByRole('button',{name:/Skip Intro/i}).click();
 await expect(page).toHaveURL(/film-presentations\.html$/);
 await page.locator('a[href="full-site.html"]').first().click();
 await expect(page).toHaveURL(/full-site\.html$/);
 await expect(page.locator('main h1')).toContainText('Four Essential Utilities');
 await expect(page.locator('#trinity-consent-banner')).toBeVisible();
 await page.locator('#trinity-consent-banner').getByRole('button',{name:'Decline'}).click();
 await expect(page.locator('#trinity-consent-banner')).toHaveCount(0);
 await expect(page.locator('#trinity-privacy-settings')).toBeVisible();
});

test('CAD, JSCAD and missing-page template participate only after consent', async({page})=>{
 await page.route(/https:\/\/(?:www\.)?googletagmanager\.com\//,r=>r.fulfill({status:200,contentType:'application/javascript',body:'/* isolated analytics test */'}));
 for(const path of ['cad.html','jscad.html','404.html']){
  await page.goto(BASE+'/'+path+'?test_private_value=do-not-send',{waitUntil:'domcontentloaded'});
  await expect(page.locator('#trinity-privacy-settings')).toBeVisible();
  await page.evaluate(()=>window.TRINITY_SET_ANALYTICS_CONSENT('accepted'));
  await expect.poll(()=>page.evaluate(()=>window.dataLayer?.filter(x=>x[0]==='config').length)).toBe(1);
  const data=await page.evaluate(()=>{const x=window.dataLayer.find(x=>x[0]==='config');return {path:x[2].page_location,ref:x[2].page_referrer,signals:x[2].allow_google_signals};});
  expect(data.path).toBe(BASE+'/'+path);
  expect(data.ref).not.toContain('test_private_value');
  expect(data.signals).toBe(false);
 }
});
