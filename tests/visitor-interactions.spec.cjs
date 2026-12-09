const {test,expect}=require('@playwright/test');
const fs=require('node:fs/promises');
const base='http://127.0.0.1:8765';
async function downloaded(page, selector, filename){
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator(selector).click()]);
  expect(file.suggestedFilename()).toBe(filename);
  expect(await file.failure()).toBeNull();
  return fs.readFile(await file.path(),'utf8');
}
for(const [device,viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}]]){
  test.describe(device,()=>{
    test.use({viewport,acceptDownloads:true});
    test('CAD parameters, rotation, label reset and five actual downloadable files',async({page})=>{
      await page.goto(base+'/cad.html');
      await page.locator('#module0').fill('Acceptance test module');
      await page.locator('#length').fill('14');
      await page.locator('#height3d').fill('4');
      await expect(page.locator('#summary')).toContainText('14');
      await expect(page.locator('#preview3d polygon')).toHaveCount(36);
      const original=await page.locator('#preview3d polygon').first().getAttribute('points');
      await page.locator('#angle3d').focus();
      await page.keyboard.press('End');
      const rotated=await page.locator('#preview3d polygon').first().getAttribute('points');
      expect(rotated).not.toBe(original);
      const json=JSON.parse(await downloaded(page,'#json','trinity-concept-data.json'));
      expect(json.length_m).toBe(14);expect(json.height_m).toBe(4);expect(json.modules).toHaveLength(6);
      expect(json.modules[0]).toBe('Acceptance test module');
      const svg=await downloaded(page,'#svg','trinity-concept-layout.svg');
      expect(svg).toContain('<svg');expect(svg).toContain('MODULE 6');
      const obj=await downloaded(page,'#obj3d','trinity-concept.obj');
      expect(obj.match(/^v /gm)).toHaveLength(48);expect(obj.match(/^f /gm)).toHaveLength(72);
      const stl=await downloaded(page,'#stl3d','trinity-concept.stl');
      expect(stl.match(/facet normal /g)).toHaveLength(72);expect(stl).toContain('endsolid trinity_concept_mm');
      const macro=await downloaded(page,'#freecad3d','trinity-concept.FCMacro');
      expect(macro.match(/doc\.addObject\("Part::Box"/g)).toHaveLength(6);
      expect(macro).toContain('obj.Length=14000');expect(macro).toContain('obj.Height=4000');
      await page.locator('#reset').click();
      await expect(page.locator('#module0')).toHaveValue('Thermal systems');
    });
    test('JSCAD parameters, real CSG geometry and downloadable source',async({page})=>{
      test.setTimeout(60000);
      await page.goto(base+'/jscad.html',{waitUntil:'domcontentloaded',timeout:45000});
      await expect(page.locator('#status')).toContainText('generated six 3D solids successfully',{timeout:15000});
      await expect(page.locator('#metrics')).toContainText('6 solids');
      await page.locator('#l').fill('13');
      await page.locator('#style').selectOption('shell');
      await page.locator('#generate').click();
      await expect(page.locator('#status')).toContainText('generated six 3D solids successfully');
      await expect(page.locator('#source')).toContainText('shape=subtract(shape,inner)');
      const code=await downloaded(page,'#save','trinity-parametric.jscad.js');
      expect(code).toContain('initial:13000');expect(code).toContain('shape=subtract(shape,inner)');
      expect(code).toContain('module.exports={main,getParameterDefinitions}');
      await page.getByRole('link',{name:'Return to original CAD studio'}).click();
      await expect(page).toHaveURL(/\/cad\.html$/);
    });
  });
}
test('project inquiry copy contains entered values without sending',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async v=>{window.__testClipboard=v;}}}));
  await page.goto(base+'/project-interest.html');
  await page.locator('#project-interest-copy').click();
  expect(await page.evaluate(()=>window.__testClipboard)).toBeUndefined();
  await page.locator('[name=name]').fill('Website Test');
  await page.locator('[name=email]').fill('website-test@example.invalid');
  await page.locator('[name=organization]').fill('Local test only');
  await page.locator('[name=reason]').selectOption({index:1});
  await page.locator('[name=applications]').first().check();
  await page.locator('[name=project]').fill('Local browser verification; no external transmission.');
  await page.locator('#project-interest-copy').click();
  const copied=await page.evaluate(()=>window.__testClipboard);
  expect(copied).toContain('Website Test');expect(copied).toContain('website-test@example.invalid');
  expect(copied).toContain('Local browser verification');
  await expect(page.locator('#project-interest-feedback')).toContainText('Inquiry copied');
});
function mockJson(route,obj,status=200){
  return route.fulfill({status:route.request().method()==='OPTIONS'?204:status,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'content-type,accept'},contentType:'application/json',body:route.request().method()==='OPTIONS'?'':JSON.stringify(obj)});
}
async function addMockSecurityToken(page,form){
  await page.locator(form).evaluate(el=>{
    const input=document.createElement('input');input.type='hidden';input.name='cf-turnstile-response';input.value='LOCAL_BROWSER_TEST_ONLY';el.append(input);
  });
}
test('custom appointment validates token and choices then records before notifying (mocked only)',async({page})=>{
  const events=[];
  await page.route('https://challenges.cloudflare.com/**',r=>r.abort());
  await page.route('https://trinity-appointments.jackspurewater.workers.dev/api/intake',async r=>{
    if(r.request().method()==='POST')events.push({type:'queue',payload:r.request().postDataJSON()});
    await mockJson(r,{ok:true});
  });
  await page.route('https://api.web3forms.com/submit',async r=>{
    if(r.request().method()==='POST')events.push({type:'notify',payload:r.request().postDataJSON()});
    await mockJson(r,{success:true});
  });
  await page.goto(base+'/meetings.html');
  await page.locator('#app-name').fill('Website Test');
  await page.locator('#app-email').fill('website-test@example.invalid');
  const date=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
  await page.locator('#date1').fill(date);await page.locator('#date2').fill(date);
  await page.locator('#time1').fill('14:00');await page.locator('#time2').fill('14:00');
  await page.locator('#app-topic').fill('Mocked browser acceptance; no actual booking.');
  await page.locator('#submitAppointment').click();
  await expect(page.locator('#appointmentStatus')).toContainText('Complete the security check');
  expect(events).toHaveLength(0);
  await addMockSecurityToken(page,'#appointment');
  await page.locator('#submitAppointment').click();
  await expect(page.locator('#appointmentStatus')).toContainText('Choose two different appointment options');
  expect(events).toHaveLength(0);
  await page.locator('#time2').fill('15:00');
  await page.locator('#submitAppointment').click();
  await expect(page.locator('#appointmentStatus')).toContainText('Request submitted successfully');
  expect(events.map(e=>e.type)).toEqual(['queue','notify']);
  expect(events[0].payload.email).toBe('website-test@example.invalid');
  expect(events[1].payload.replyto).toBe('website-test@example.invalid');
  expect(events[1].payload.message).toContain(events[0].payload.id);
  await expect(page.locator('#submitAppointment')).toBeDisabled();
});
test('open-group availability, refresh, token check and reservation handling (mocked only)',async({page})=>{
  let requests=0,reservations=0;
  const starts=new Date(Date.now()+7*86400000).toISOString(),ends=new Date(Date.now()+7*86400000+1800000).toISOString();
  await page.route('https://challenges.cloudflare.com/**',r=>r.abort());
  await page.route('https://trinity-independent-booking.jackspurewater.workers.dev/api/open-group/slots',async r=>{
    if(r.request().method()==='GET')requests++;
    await mockJson(r,{enabled:true,slots:[{starts_at:starts,ends_at:ends,shared:false,remaining:8}]});
  });
  await page.route('https://trinity-independent-booking.jackspurewater.workers.dev/api/open-group/reserve',async r=>{
    if(r.request().method()==='POST'){reservations++;expect(r.request().postDataJSON().email).toBe('website-test@example.invalid');}
    await mockJson(r,{confirmed:true,starts_at:starts,reservation_id:'LOCAL-TEST-ONLY'});
  });
  await page.goto(base+'/open-group.html');
  await expect(page.locator('#groupSlot')).toBeEnabled();
  await page.locator('#reloadSlots').click();
  await expect.poll(()=>requests).toBe(2);
  await expect(page.locator('#groupSlot')).toBeEnabled();
  await page.locator('#groupSlot').selectOption('0');
  await page.locator('#groupName').fill('Website Test');
  await page.locator('#groupEmail').fill('website-test@example.invalid');
  await page.locator('#groupTopic').fill('Mocked browser acceptance only');
  await page.locator('#groupSubmit').click();
  await expect(page.locator('#groupStatus')).toContainText('Complete the security verification');
  expect(reservations).toBe(0);
  await addMockSecurityToken(page,'#openGroupForm');
  await page.locator('#groupSubmit').click();
  await expect(page.locator('#groupStatus')).toContainText('Reservation confirmed');
  expect(reservations).toBe(1);await expect(page.locator('#groupSubmit')).toBeDisabled();
});
