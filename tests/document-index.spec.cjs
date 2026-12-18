const {test,expect}=require('@playwright/test');
const fs=require('node:fs');
const base='http://127.0.0.1:8765';
const registry=JSON.parse(fs.readFileSync('assets/document-routes.json','utf8'));
test.beforeEach(async({page})=>{await page.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());});
async function open(page){const response=page.waitForResponse(r=>r.url().endsWith('/assets/document-routes.json'));await page.goto(base+'/document-index.html');await response;await expect(page.locator('#reference-form')).toBeVisible();}
async function lookup(page,value){await page.locator('#old-reference').fill(value);await page.getByRole('button',{name:'Find reference'}).click();}
test('online and downloadable current index are accessible on desktop and mobile',async({page})=>{
 for(const width of [1440,390]){
  await page.setViewportSize({width,height:900});await open(page);
  await expect(page.locator('h1')).toHaveText('Current Document Index');
  await expect(page.locator('[data-index-id]')).toHaveCount(registry.entries.length);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 }
 const d=page.waitForEvent('download');await page.getByRole('link',{name:'Download current index (HTML)'}).click();expect((await d).suggestedFilename()).toBe('Trinity-Index.html');
 const file=await page.request.get(base+'/assets/Trinity-Index.html');expect(file.ok()).toBeTruthy();expect(await file.text()).toContain('https://trinitycontinuum.com/document-index.html');
});
test('existing public addresses and controlled-review entrance resolve without a grant of access',async({page})=>{
 await open(page);await lookup(page,'https://www.trinitycontinuum.com/documents.html');
 await expect(page.locator('#reference-result')).toContainText('Current access route');
 await expect(page.locator('#reference-result a')).toHaveAttribute('href','https://trinitycontinuum.com/documents.html');
 await lookup(page,'/investors.html#current-ipo-gateways');
 await expect(page.locator('#reference-result a')).toHaveAttribute('href','https://trinitycontinuum.com/investors.html#current-ipo-gateways');
});
test('known superseded and withdrawn references work with test-only mappings',async({page})=>{
 await page.route('**/assets/document-routes.json',r=>r.fulfill({json:{...registry,legacy:[{path:'/test-old.html',status:'superseded',successor:'directory'},{path:'/test-withdrawn.html',status:'withdrawn',successor:null}]}}));
 await open(page);await lookup(page,'/test-old.html');
 await expect(page.locator('#reference-result')).toContainText('superseded');
 await expect(page.locator('#reference-result a')).toHaveAttribute('href','https://trinitycontinuum.com/documents.html');
 await lookup(page,'/test-withdrawn.html');await expect(page.locator('#reference-result')).toContainText('withdrawn');await expect(page.locator('#reference-result a')).toHaveCount(0);
});
test('unknown, unsafe and external addresses do not redirect or leak input',async({page})=>{
 await open(page);for(const input of ['https://example.com/secret','//example.com','javascript:alert(1)','https://trinitycontinuum.com@other.example/a','/unmapped.html']){
  await lookup(page,input);await expect(page.locator('#reference-result a')).toHaveCount(0);await expect(page).toHaveURL(base+'/document-index.html');
 }
});
test('continuity entrances available at current document hubs and 404',async({page})=>{
 for(const path of ['documents.html','investors.html','golden-library.html','investor-packages.html','engineering-packages.html','updates.html','404.html']){
  await page.goto(base+'/'+path);await expect(page.locator('a[href="document-index.html"],a[href="/document-index.html"]').first()).toBeVisible();
 }
});
