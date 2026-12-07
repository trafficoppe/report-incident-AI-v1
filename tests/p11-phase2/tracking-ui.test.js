/**
 * ทดสอบหน้า Tracking.html ในเบราว์เซอร์ โดยจำลอง google.script.run (ไม่เรียกเซิร์ฟเวอร์จริง)
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');
const OUT = process.env.OUT_JSON || '';
const results = [];
let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser.close(); if (OUT) fs.writeFileSync(OUT, JSON.stringify(results, null, 2)); });
function run(name, fn) {
  test(name, async () => {
    try { await fn(); results.push({ suite: 'หน้าติดตาม ระยะ 2 (UI)', name, status: 'PASS' }); }
    catch (e) { results.push({ suite: 'หน้าติดตาม ระยะ 2 (UI)', name, status: 'FAIL', note: e.message.split('\n')[0] }); throw e; }
  });
}

const tpl = fs.readFileSync(path.resolve(__dirname, '../../apps-script/phase2-tracking/Tracking.html'), 'utf8');
const STUB = `<script>
window.__calls = [];
function runner(){ var ok=null, fail=null; var r = new Proxy({}, { get: function(_, k){
  if (k==='withSuccessHandler') return function(f){ ok=f; return r; };
  if (k==='withFailureHandler') return function(f){ fail=f; return r; };
  return function(){ var args=[].slice.call(arguments); window.__calls.push([k,args]); setTimeout(function(){ ok(window.__api[k].apply(null,args)); }, 300); };
}}); return r; }
window.google = { script: { get run(){ return runner(); } } };
window.__api = {
  api_getCase: function(code){ return { ok:true, user:'editor1@mahidol.ac.th', role:'editor', incident:{code:code, incidentDate:'2026-12-01', type:'เพลิงไหม้', location:'<img src=x onerror=window.__xss=1>'},
    record:{ caseStatus:'เปิด' }, version: 1, editable:['caseStatus','repairTicket'], notifyEnabled:false, canNotify:true,
    fields:[{key:'caseStatus',group:'ภาพรวม',label:'สถานะงานติดตาม',type:'enum',values:['เปิด','อยู่ระหว่างดำเนินการ','ปิดงาน']},{key:'repairTicket',group:'การแก้ไข',label:'เลขใบแจ้งซ่อม',type:'text'},{key:'coshemRef',group:'COSHEM',label:'เลขอ้างอิง COSHEM',type:'text'}] }; },
  api_saveCase: function(){ return { ok:true, version:2, changed:1 }; },
  api_sendAssignmentNotice: function(){ return { ok:true, status:'disabled', message:'ระบบแจ้งเตือนทางอีเมลยังปิดอยู่' }; }
};
</script>`;

run('เปิดงานจากลิงก์ ?code= กดบันทึกรัว ๆ ส่งคำขอเดียว ช่องที่ไม่มีสิทธิ์แก้ถูกล็อก', async () => {
  const html = tpl.replace('<?= initialCode ?>', JSON.stringify('INC-20261201-100000')).replace('<head>', '<head>' + STUB);
  const page = await browser.newPage();
  await page.route('**/*', r => r.request().url() === 'http://ui.test/' ? r.fulfill({ contentType: 'text/html', body: html }) : r.abort());
  await page.goto('http://ui.test/');
  await page.waitForSelector('#f_caseStatus', { timeout: 3000 });
  assert.equal(await page.$eval('#f_coshemRef', e => e.disabled), true);
  assert.equal(await page.evaluate(() => window.__xss || 0), 0, 'ข้อความจากชีตถูก escape');
  await page.selectOption('#f_caseStatus', 'อยู่ระหว่างดำเนินการ');
  await page.evaluate(() => { const b = document.getElementById('saveBtn'); b.click(); b.click(); b.click(); });
  await page.waitForTimeout(900);
  const saves = await page.evaluate(() => window.__calls.filter(c => c[0] === 'api_saveCase'));
  assert.equal(saves.length, 1);
  assert.deepEqual(saves[0][1][1], { caseStatus: 'อยู่ระหว่างดำเนินการ' });
  assert.equal(saves[0][1][3], 1, 'ส่ง version ที่โหลดมา');
  assert.match(await page.textContent('#notifyNote'), /ยังปิดอยู่/);
  await page.close();
});
