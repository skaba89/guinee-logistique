import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp, readFile, mkdir, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

assert.equal(process.env.CI, 'true', 'Only for disposable CI');
const base = 'http://127.0.0.1:8401';
const org = process.argv[2];
assert.ok(org);
const profile = await mkdtemp(join(tmpdir(), 'gl-chrome-'));
const chrome = spawn(process.env.CHROME_BIN || 'google-chrome', [
  '--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
  '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
], {stdio: 'ignore'});
chrome.on('error', () => {});
let socket;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(action) {
  for (let i = 0; i < 120; i++) {
    try { const result = await action(); if (result) return result; } catch { /* Retry until timeout. */ }
    await delay(250);
  }
  throw new Error('Browser readiness or expected page timed out');
}
try {
  const port = await until(async () => (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]);
  const target = await until(async () => (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()).find(t => t.type === 'page'));
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, {once: true});
    socket.addEventListener('error', reject, {once: true});
  });
  let seq = 0;
  const pending = new Map();
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    const handler = pending.get(message.id);
    if (handler) { pending.delete(message.id); handler(message); }
  });
  function cdp(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++seq;
      const timer = setTimeout(() => {pending.delete(id); reject(new Error('CDP timeout: ' + method));}, 15000);
      pending.set(id, message => {
        clearTimeout(timer);
        if (message.error) reject(new Error('CDP failure: ' + method));
        else resolve(message.result);
      });
      socket.send(JSON.stringify({id, method, params}));
    });
  }
  const evaluate = async expression => (await cdp('Runtime.evaluate', {expression, returnByValue: true})).result.value;
  await cdp('Page.enable');
  await cdp('Network.enable');
  await cdp('Emulation.setDeviceMetricsOverride', {width: 1280, height: 900, deviceScaleFactor: 1, mobile: false});
  await mkdir('recipe-screenshots', {recursive: true});
  async function page(path, title, screenshot) {
    await cdp('Page.navigate', {url: base + path});
    await until(async () => {
      const state = await evaluate('({path:location.pathname, heading:document.querySelector("h1")?.textContent, ready:document.readyState})');
      return state?.path === path && state.heading?.includes(title) && state.ready === 'complete';
    });
    console.log('Browser verified:', path, title);
    if (screenshot) {
      const image = await cdp('Page.captureScreenshot', {format: 'png'});
      await writeFile(join('recipe-screenshots', screenshot + '.png'), Buffer.from(image.data, 'base64'));
    }
  }
  async function session(email) {
    const res = await fetch(base + '/api/saas/auth/login', {
      method: 'POST', headers: {Origin: 'https://rec.example.invalid', 'Content-Type': 'application/json'},
      body: JSON.stringify({email, organizationId: org, password: 'CI-only-recipe-password-2026'}),
      signal: AbortSignal.timeout(15000),
    });
    assert.equal(res.status, 200);
    const token = res.headers.get('set-cookie')?.match(/gl_session=([^;]+)/)?.[1];
    assert.ok(token);
    await cdp('Network.clearBrowserCookies');
    assert.equal((await cdp('Network.setCookie', {name: 'gl_session', value: token, url: base, path: '/', secure: true, httpOnly: true, sameSite: 'Strict'})).success, true);
    return token;
  }
  await page('/saas/login', 'Connexion', '01-connexion');
  const navigationPaths = () => evaluate(`Array.from(document.querySelectorAll('nav[aria-label="Navigation professionnelle"] a'), a => a.getAttribute('href')).sort()`);
  async function expectNavigation(paths) {
    assert.deepEqual(await navigationPaths(), [...paths].sort(), 'Role-specific navigation');
  }
  await expectNavigation([]);
  // Exercise the real responsive login DOM without submitting credentials.
  for (const width of [390, 768, 1440]) {
    await cdp('Emulation.setDeviceMetricsOverride', {width, height: 900, deviceScaleFactor: 1, mobile: false});
    await page('/saas/login', 'Connexion', '01-connexion-' + width);
    const layout = await evaluate(`(() => {
      const form = document.querySelector('form[action="/api/saas/auth/login"]');
      const fields = ['organizationId', 'email', 'password'].map(name => form?.querySelector('[name="' + name + '"]'));
      return {
        noOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
        fieldsVisible: fields.every(el => el && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().right <= window.innerWidth + 1),
        passwordMasked: fields[2]?.type === 'password',
        fieldsEnabled: fields.every(el => el && !el.disabled),
        submitPresent: !!form?.querySelector('button[type="submit"]')
      };
    })()`);
    assert.deepEqual(layout, {noOverflow:true, fieldsVisible:true, passwordMasked:true, fieldsEnabled:true, submitPresent:true}, 'Login layout at ' + width + 'px');
  }
  await cdp('Emulation.setDeviceMetricsOverride', {width: 1280, height: 900, deviceScaleFactor: 1, mobile: false});
  const adminToken = await session('ci-admin@example.invalid');
  await page('/saas', 'Bienvenue', '02-administration');
  await expectNavigation(['/saas','/saas/logistics','/saas/fleet','/saas/transport-orders','/saas/warehouses','/saas/activity','/saas/billing','/saas/commercial','/saas/members']);
  assert.equal(await evaluate('document.querySelector("#overview-title")?.textContent'), 'Control Tower');
  assert.equal(await evaluate('document.querySelector("#geography-title")?.textContent'), 'Carte opérationnelle');
  assert.equal(await evaluate('!!document.querySelector("iframe[src*=openstreetmap]")'), false, 'External map must not load before opt-in');
  assert.equal(await evaluate('Array.from(document.querySelectorAll("button")).some(b => b.textContent === "Afficher la carte interactive")'), true);
  assert.equal(await evaluate('!!document.querySelector("a[href*=openstreetmap][rel*=noopener]")'), true);
  const regionalOptions=await evaluate(`Array.from(document.querySelectorAll('section[aria-labelledby="geography-title"] select option'), o=>o.value)`);
  assert.deepEqual(regionalOptions,['gn','ck','bk','fg','hg','gf']);
  for(const width of [390,768,1440]){
    await cdp('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
    await page('/saas','Bienvenue','14-control-tower-'+width);
    assert.equal(await evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'),true,'Control Tower horizontal overflow at '+width);
    assert.equal(await evaluate('!!document.querySelector("iframe[src*=openstreetmap]")'),false);
  }
  await cdp('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});


  await page('/saas/fleet', 'Gestion de flotte', '11-flotte');
  assert.equal(await evaluate('!!document.querySelector("input[name=registration]")'), true, 'Admin vehicle form missing');
  assert.equal(await evaluate('!!document.querySelector("select[name=category]")'), true);
  assert.equal(await evaluate('!!document.querySelector("form[method=get] input[name=q]")'), true);

  // Seed via the actual authenticated HTTP API, then verify the rendered lifecycle.
  const vehicleResponse=await fetch(base+'/api/saas/vehicles',{method:'POST',headers:{Origin:'https://rec.example.invalid','Content-Type':'application/json',Cookie:'gl_session='+adminToken},body:JSON.stringify({registrationCountry:'GN',registration:'CI FLEET 001',category:'truck'}),signal:AbortSignal.timeout(15000)});
  assert.equal(vehicleResponse.status,201);
  const vehicle=(await vehicleResponse.json()).data;
  assert.ok(vehicle.id);
  await page('/saas/fleet','Gestion de flotte');
  assert.equal(await evaluate('document.body.innerText.includes("CI FLEET 001")'),true);
  assert.equal(await evaluate('!!document.querySelector("select[id^=status-]")'),true);
  const mutation=await fetch(base+'/api/saas/vehicles/'+encodeURIComponent(vehicle.id),{method:'PATCH',headers:{Origin:'https://rec.example.invalid','Content-Type':'application/json',Cookie:'gl_session='+adminToken},body:JSON.stringify({version:0,status:'maintenance'}),signal:AbortSignal.timeout(15000)});
  assert.equal(mutation.status,200);
  const historyPath='/saas/fleet/'+encodeURIComponent(vehicle.id)+'/history';
  await page(historyPath,'Historique','12-flotte-historique');
  assert.equal(await evaluate('document.body.innerText.includes("Disponible → Maintenance")'),true);
  const driverResponse=await fetch(base+'/api/saas/drivers',{method:'POST',headers:{Origin:'https://rec.example.invalid','Content-Type':'application/json',Cookie:'gl_session='+adminToken},body:JSON.stringify({employeeCode:'CI-DRV-001',displayName:'Conducteur recette'}),signal:AbortSignal.timeout(15000)});
  assert.equal(driverResponse.status,201);
  await page('/saas/drivers','Gestion des chauffeurs','13-chauffeurs');
  assert.equal(await evaluate('document.body.innerText.includes("CI-DRV-001")'),true);
  assert.equal(await evaluate('!!document.querySelector("input[name=employeeCode]")'),true);
  const driver=(await driverResponse.json()).data;
  const readyVehicle=await fetch(base+'/api/saas/vehicles/'+encodeURIComponent(vehicle.id),{method:'PATCH',headers:{Origin:'https://rec.example.invalid','Content-Type':'application/json',Cookie:'gl_session='+adminToken},body:JSON.stringify({version:1,status:'available'}),signal:AbortSignal.timeout(15000)});
  assert.equal(readyVehicle.status,200);
  const assignmentResponse=await fetch(base+'/api/saas/assignments',{method:'POST',headers:{Origin:'https://rec.example.invalid','Content-Type':'application/json',Cookie:'gl_session='+adminToken},body:JSON.stringify({vehicleId:vehicle.id,driverId:driver.id,startsAt:'2026-12-07T08:00:00Z',endsAt:'2026-12-07T10:00:00Z'}),signal:AbortSignal.timeout(15000)});
  assert.equal(assignmentResponse.status,201);
  await page('/saas/assignments','Planification de la flotte','15-planification');
  assert.equal(await evaluate('document.querySelector("tbody")?.innerText.includes("CI FLEET 001")'),true);
  assert.equal(await evaluate('document.querySelector("tbody")?.innerText.includes("CI-DRV-001")'),true);
  assert.equal(await evaluate('!!document.querySelector("select[name=vehicleId]")'),true);
  const positionPath='/saas/fleet/'+encodeURIComponent(vehicle.id)+'/position';
  await page(positionPath,'Position GPS','16-position-gps');
  assert.equal(await evaluate('document.body.innerText.includes("Aucune position GPS valide enregistrée.")'),true);
  assert.equal(await evaluate('!!document.querySelector("iframe")'),false);
  const fuelFixture={vehicleId:vehicle.id,eventId:'ci-browser-fuel-001',volumeMl:50000,amountMinor:600000,currency:'GNF',odometerKm:125000,recordedAt:new Date().toISOString()};
  const fuelRequest=body=>fetch(base+'/api/saas/fuel',{method:'POST',headers:{Origin:'https://rec.example.invalid','Content-Type':'application/json',Cookie:'gl_session='+adminToken},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  assert.equal((await fuelRequest(fuelFixture)).status,201);
  assert.equal((await fuelRequest(fuelFixture)).status,200);
  assert.equal((await fuelRequest({...fuelFixture,amountMinor:700000})).status,409);
  await page('/saas/fuel','Gestion du carburant','17-carburant');
  assert.equal(await evaluate('Array.from(document.querySelectorAll("tbody tr")).filter(r=>r.innerText.includes("CI FLEET 001")&&r.innerText.includes("600000 GNF")).length'),1);
  assert.equal(await evaluate('!!document.querySelector("input[name=volumeMl]")'),true);
  assert.equal(await evaluate('!!document.querySelector("select[name=currency]")'),true);
  await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await page('/saas/fuel','Gestion du carburant','18-carburant-mobile');
  assert.equal(await evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'),true);
  await cdp('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  const maintenanceFixture={vehicleId:vehicle.id,eventId:'ci-browser-maint-001',category:'preventive',summary:'Vidange recette CI',scheduledAt:new Date(Date.now()+86400000).toISOString(),dueOdometerKm:130000};
  const maintenanceRequest=body=>fetch(base+'/api/saas/maintenance',{method:'POST',headers:{Origin:'https://rec.example.invalid','Content-Type':'application/json',Cookie:'gl_session='+adminToken},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  const maintenanceCreated=await maintenanceRequest(maintenanceFixture);
  assert.equal(maintenanceCreated.status,201);
  const maintenanceId=(await maintenanceCreated.json()).data.id;
  assert.ok(maintenanceId);
  assert.equal((await maintenanceRequest(maintenanceFixture)).status,200);
  assert.equal((await maintenanceRequest({...maintenanceFixture,summary:'Divergence CI'})).status,409);
  await page('/saas/maintenance','Maintenance de flotte','19-maintenance');
  assert.equal(await evaluate('Array.from(document.querySelectorAll("tbody tr")).filter(r=>r.innerText.includes("CI FLEET 001")&&r.innerText.includes("Vidange recette CI")&&r.innerText.includes("Planifiée")).length'),1);
  assert.equal(await evaluate('!!document.querySelector("input[name=summary]")'),true);
  await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await page('/saas/maintenance','Maintenance de flotte','20-maintenance-mobile');
  assert.equal(await evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'),true);
  await cdp('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  const patchMaintenance=body=>fetch(base+'/api/saas/maintenance/'+encodeURIComponent(maintenanceId),{method:'PATCH',headers:{Origin:'https://rec.example.invalid','Content-Type':'application/json',Cookie:'gl_session='+adminToken},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  assert.equal(await evaluate('!!document.querySelector("select[id^=maintenance-status-]")'),true);
  assert.equal((await patchMaintenance({status:'completed',version:0})).status,409);
  assert.equal((await patchMaintenance({status:'in_progress',version:0})).status,200);
  assert.equal((await patchMaintenance({status:'cancelled',version:0})).status,409);
  await page('/saas/maintenance','Maintenance de flotte','21-maintenance-en-cours');
  assert.equal(await evaluate('Array.from(document.querySelectorAll("tbody tr")).some(r=>r.innerText.includes("Vidange recette CI")&&r.innerText.includes("En cours"))'),true);
  assert.equal((await patchMaintenance({status:'completed',version:1})).status,200);
  await page('/saas/maintenance','Maintenance de flotte','22-maintenance-terminee');
  assert.equal(await evaluate('Array.from(document.querySelectorAll("tbody tr")).some(r=>r.innerText.includes("Vidange recette CI")&&r.innerText.includes("Terminée")&&r.innerText.includes("État final")&&!r.querySelector("select"))'),true);
  const maintenanceHistoryPath='/saas/maintenance/'+encodeURIComponent(maintenanceId)+'/history';
  assert.equal(await evaluate('Array.from(document.querySelectorAll("tbody a")).some(a=>a.textContent==="Journal"&&a.getAttribute("href")?.endsWith("/history"))'),true);
  await page(maintenanceHistoryPath,'Journal de maintenance','23-maintenance-journal');
  assert.equal(await evaluate('document.body.innerText.includes("En cours → Terminée")&&document.body.innerText.includes("Planifiée → En cours")'),true);
  assert.equal(await evaluate('document.querySelectorAll("ol li").length'),2);
  const tmsCustomerResponse=await fetch(base+'/api/saas/customers',{method:'POST',headers:{Origin:'https://rec.example.invalid','Content-Type':'application/json',Cookie:'gl_session='+adminToken},body:JSON.stringify({name:'Client TMS recette'}),signal:AbortSignal.timeout(15000)});
  assert.equal(tmsCustomerResponse.status,201);
  const tmsCustomer=(await tmsCustomerResponse.json()).data;
  const tmsFixture={customerId:tmsCustomer.id,eventId:'ci-browser-tms-001',origin:'Conakry',destination:'Kankan',pickupFrom:'2026-12-08T08:00:00Z',pickupUntil:'2026-12-08T10:00:00Z',deliveryUntil:'2026-12-09T18:00:00Z',weightKg:12000};
  const tmsRequest=body=>fetch(base+'/api/saas/transport-orders',{method:'POST',headers:{Origin:'https://rec.example.invalid','Content-Type':'application/json',Cookie:'gl_session='+adminToken},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  assert.equal((await tmsRequest(tmsFixture)).status,201);
  assert.equal((await tmsRequest(tmsFixture)).status,200);
  assert.equal((await tmsRequest({...tmsFixture,weightKg:13000})).status,409);
  await page('/saas/transport-orders','Ordres de transport','24-tms');
  assert.equal(await evaluate('Array.from(document.querySelectorAll("tbody tr")).filter(r=>r.innerText.includes("Client TMS recette")&&r.innerText.includes("Kankan")&&r.innerText.includes("12000 kg")&&r.innerText.includes("Brouillon")).length'),1);
  assert.equal(await evaluate('!!document.querySelector("select[name=customerId]")'),true);
  await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await page('/saas/transport-orders','Ordres de transport','25-tms-mobile');
  assert.equal(await evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'),true);
  await cdp('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  const wmsRequest=(path,body)=>fetch(base+path,{method:'POST',headers:{Origin:'https://rec.example.invalid','Content-Type':'application/json',Cookie:'gl_session='+adminToken},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  const wmsFixture={code:'CI-WMS-001',name:'Entrepôt recette',country:'GN'};
  const wmsResponse=await wmsRequest('/api/saas/warehouses',wmsFixture);
  assert.equal(wmsResponse.status,201);
  const wmsId=(await wmsResponse.json()).data.id;
  assert.equal((await wmsRequest('/api/saas/warehouses',wmsFixture)).status,409);
  const wmsLocations='/saas/warehouses/'+encodeURIComponent(wmsId)+'/locations';
  assert.equal((await wmsRequest('/api'+wmsLocations,{code:'STK-01',name:'Zone recette',kind:'storage'})).status,201);
  await page('/saas/warehouses','Gestion des entrepôts','26-wms');
  assert.equal(await evaluate('document.body.innerText.includes("CI-WMS-001")'),true);
  await page(wmsLocations,'Emplacements','27-wms-emplacements');
  assert.equal(await evaluate('document.body.innerText.includes("STK-01")&&document.body.innerText.includes("Zone recette")'),true);
  await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await page(wmsLocations,'Emplacements','28-wms-mobile');
  assert.equal(await evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'),true);
  await cdp('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await page('/saas/members', 'Membres', '03-membres');
  await page('/saas/logistics', 'Clients et expéditions', '04-logistique');
  await page('/saas/billing', 'Gestion commerciale', '05-facturation');
  await page('/saas/billing/journal', 'Journal financier', '06-journal');
  await page('/saas/billing/mobile', 'Suivi Mobile Money', '07-mobile-money');
  await page('/saas/commercial', 'Paramètres commerciaux', '08-parametres');
  await session('recipe-client@example.invalid');
  await page('/saas/portal', 'Mes expéditions', '09-portail-client');
  await expectNavigation(['/saas','/saas/portal','/saas/activity']);
  assert.equal(await evaluate('document.body.innerText.includes("Mamou")'), false, 'Hidden shipment visible');
  await page('/saas/fleet', 'Accès refusé');
  await page('/saas/drivers', 'Accès refusé');
  await page('/saas/assignments','Accès refusé');
  await page('/saas/fuel','Accès refusé');
  await page('/saas/maintenance','Accès refusé');
  await page('/saas/transport-orders','Accès refusé');
  await page('/saas/warehouses','Accès refusé');
  await page(wmsLocations,'Accès refusé');
  await page(maintenanceHistoryPath,'Accès refusé');
  await page(positionPath,'Accès refusé');
  await session('recipe-driver@example.invalid');
  await cdp('Emulation.setDeviceMetricsOverride', {width: 390, height: 844, deviceScaleFactor: 1, mobile: true});
  await page('/saas/missions', 'Mes missions', '10-missions-mobile');
  await expectNavigation(['/saas','/saas/missions','/saas/activity']);
  await page('/saas/fleet', 'Accès refusé');
} finally {
  socket?.close();
  chrome.kill();
  await new Promise(resolve => {if (chrome.exitCode !== null || chrome.signalCode !== null) resolve(); else {chrome.once('exit', resolve); setTimeout(resolve, 3000);}});
  await rm(profile, {recursive: true, force: true, maxRetries: 3});
}
