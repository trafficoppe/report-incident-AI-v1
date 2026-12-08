/**
 * ทดสอบฟอร์มด้วยเบราว์เซอร์จริง (Playwright) + จำลองเครือข่ายทั้งหมด
 * - ไม่มีคำขอใดออกไป Apps Script / Vision API / ชีตจริง: ทุก URL ที่ไม่รู้จักถูกตัดทิ้ง
 * - ใช้ข้อมูลสมมติทั้งหมด
 *
 * ใช้งาน:
 *   SITE_DIR=<โฟลเดอร์ฟอร์ม> TESTENV=<โฟลเดอร์ที่มี node_modules> node --test tests/p11/form.test.js
 *   EXPECT_P11=0 ใช้ตอนทดสอบโค้ดเดิม (main) เพื่อรันเฉพาะกรณีพฤติกรรมเดิม
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/npm-tools/node_modules/playwright');

const SITE_DIR = process.env.SITE_DIR || path.resolve(__dirname, '../..');
const TESTENV = process.env.TESTENV || '/home/claude/p11-testenv';
const EXPECT_P11 = process.env.EXPECT_P11 !== '0';
const OUT = process.env.OUT_JSON || '';
const NM = path.join(TESTENV, 'node_modules');

const LIBS = {
  'https://cdn.jsdelivr.net/npm/flatpickr': [path.join(NM, 'flatpickr/dist/flatpickr.min.js'), 'application/javascript'],
  'https://cdn.jsdelivr.net/npm/flatpickr/dist/flatpickr.min.css': [path.join(NM, 'flatpickr/dist/flatpickr.min.css'), 'text/css'],
  'https://cdn.jsdelivr.net/npm/sweetalert2@11': [path.join(NM, 'sweetalert2/dist/sweetalert2.all.min.js'), 'application/javascript'],
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js': [path.join(NM, 'leaflet/dist/leaflet.js'), 'application/javascript'],
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css': [path.join(NM, 'leaflet/dist/leaflet.css'), 'text/css'],
};
const PNG_1x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

let browser;
const results = [];
function record(name, status, note) { results.push({ suite: 'form', name, status, note: note || '' }); }

before(async () => { browser = await chromium.launch(); });
after(async () => {
  await browser.close();
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
});

async function openForm({ apiMode = 'ok', visionMode = 'ok' } = {}) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const sent = [];
  const blocked = [];
  const visionCalls = [];
  page.on('dialog', d => d.dismiss());
  await page.route('**/*', async (route) => {
    const req = route.request();
    const url = req.url();
    if (url.startsWith('http://site.test/')) {
      const rel = decodeURIComponent(url.replace('http://site.test/', '').split('?')[0]) || 'index.html';
      const fp = path.join(SITE_DIR, rel);
      if (!fs.existsSync(fp)) return route.fulfill({ status: 404, body: 'nf' });
      const type = fp.endsWith('.js') ? 'application/javascript' : fp.endsWith('.css') ? 'text/css' : 'text/html';
      return route.fulfill({ status: 200, contentType: type + '; charset=utf-8', body: fs.readFileSync(fp) });
    }
    if (LIBS[url]) return route.fulfill({ status: 200, contentType: LIBS[url][1], body: fs.readFileSync(LIBS[url][0]) });
    if (/tile\.openstreetmap\.org/.test(url)) return route.fulfill({ status: 200, contentType: 'image/png', body: PNG_1x1 });
    if (url.startsWith('https://vision.googleapis.com/')) {
      visionCalls.push(url.replace(/key=[^&]+/, 'key=<hidden>'));
      if (visionMode === 'fail') return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { message: 'mock vision failure' } }) });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ responses: [{ faceAnnotations: [{ boundingPoly: { vertices: [{ x: 1, y: 1 }, { x: 5, y: 1 }, { x: 5, y: 5 }, { x: 1, y: 5 }] } }] }] }) });
    }
    if (url.startsWith('https://script.google.com/')) {
      sent.push(JSON.parse(req.postData() || '{}'));
      if (apiMode === 'fail') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'error', message: 'mock save failure' }) });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'success' }) });
    }
    blocked.push(url);
    return route.abort();
  });
  await page.goto('http://site.test/index.html');
  // ไม่ให้หน้ารีโหลดหลังส่งสำเร็จ เพื่ออ่านผล
  await page.evaluate(() => { window.__reloaded = 0; });
  return { ctx, page, sent, blocked, visionCalls };
}

async function swalText(page) {
  return page.evaluate(() => {
    const el = document.querySelector('.swal2-popup');
    if (!el || !document.querySelector('.swal2-container')) return '';
    return (document.querySelector('.swal2-title')?.textContent || '') + ' | ' + (document.querySelector('.swal2-html-container')?.textContent || '');
  });
}
async function closeSwal(page) {
  await page.evaluate(() => { if (window.Swal && Swal.isVisible()) Swal.close(); });
  await page.waitForTimeout(150);
}
async function activeStep(page) { return page.evaluate(() => document.querySelector('.form-step.active')?.id); }
async function clickRadio(page, id) { await page.click(`label[for="${id}"]`); }

async function fillStep1(page, { type, incidentTime = '1705', assessmentId } = {}) {
  await page.fill('#recorderName', 'ผู้ทดสอบ สมมติ');
  await page.fill('#recorderPhone', '000-000-0000');
  await page.selectOption('#incidentType', type);
  if (incidentTime) await page.type('#incidentTime', incidentTime);
  const visible = async (sel) => page.$eval(sel, el => el.offsetParent !== null);
  if (await visible('#reportedTime')) await page.type('#reportedTime', '1706');
  if (await visible('#arrivalTime')) await page.type('#arrivalTime', '1710');
  await page.click('#recorderName'); // blur เวลา
  if (await visible('#reporterDepartment')) await page.fill('#reporterDepartment', 'หน่วยงานสมมติ');
  if (await visible('#location')) await page.fill('#location', 'จุดทดสอบสมมติ');
  await page.evaluate(() => { document.getElementById('latitude').value = '13.794400'; document.getElementById('longitude').value = '100.323500'; });
  if (assessmentId) await clickRadio(page, assessmentId);
}

async function next(page, stepId) {
  await page.evaluate((s) => navigateStep(s, 'forward'), stepId);
  await page.waitForTimeout(150);
}

async function submit(page) {
  await page.evaluate(() => {
    // กันรีโหลดหลังสำเร็จ
    window.location.reload = () => { window.__reloaded = (window.__reloaded || 0) + 1; };
  }).catch(() => {});
  await page.click('#submitBtn');
  await page.waitForTimeout(600);
}

const BASE_KEYS = ['recorderName', 'recorderPhone', 'reporterName', 'reporterPhone', 'reportedVia', 'reporterType', 'reporterDepartment',
  'incidentDate', 'location', 'incidentType', 'incidentTime', 'reportedTime', 'arrivalTime', 'latitude', 'longitude',
  'vehicle1Type', 'driver1', 'vehicle2Type', 'driver2', 'hasInjury', 'injuredCount', 'injuredDetails', 'propertyDamage',
  'propertyDamageDetails', 'transferMethod', 'destinationHospital', 'serviceArrivalTime', 'hospitalArrivalTime',
  'incidentCause', 'additionalDetails', 'imageBase64', 'imageMimeType', 'imageName'];

async function run(name, fn, { p11Only = false } = {}) {
  test(name, async (t) => {
    if (p11Only && !EXPECT_P11) { record(name, 'SKIP', 'ไม่มีในโค้ดเดิม'); t.skip(); return; }
    try { await fn(); record(name, 'PASS'); } catch (e) { record(name, 'FAIL', e.message.split('\n')[0]); throw e; }
  });
}

// ---------------------------------------------------------------- general case
async function generalFlow(page, { withP11 }) {
  await fillStep1(page, { type: 'อุบัติเหตุทั่วไป', assessmentId: withP11 ? 'p11a_general' : null });
  await next(page, 'step-1');
  assert.equal(await activeStep(page), 'step-3');
  await clickRadio(page, 'inj_no');
  await next(page, 'step-3');
  assert.equal(await activeStep(page), 'step-7');
  await page.fill('#incidentCause', 'ข้อเท็จจริงสมมติ: ผู้แจ้งเล่าว่าลื่นบนพื้นเปียก');
  await page.fill('#additionalDetails', 'รายละเอียดสมมติ');
  if (withP11) {
    await clickRadio(page, 'p11c_prelim');
    await page.fill('#p11CauseSource', 'ผู้แจ้ง');
    await page.fill('#p11ActionTaken', 'ปฐมพยาบาลเบื้องต้น วางป้ายเตือนพื้นเปียก');
    await page.fill('#p11Coordinated', 'งานอาคารสมมติ');
    await page.fill('#p11Constraints', 'ไม่มี');
    await clickRadio(page, 'p11r_none');
  }
}

run('เหตุทั่วไป: ส่งได้ และ data เดิมครบทุกคีย์ ค่าเดิมไม่เปลี่ยน', async () => {
  const { ctx, page, sent, blocked } = await openForm();
  await generalFlow(page, { withP11: EXPECT_P11 });
  await submit(page);
  assert.equal(sent.length, 1, 'ต้องส่ง 1 ครั้ง ' + (await swalText(page)));
  assert.deepEqual(Object.keys(sent[0].data), BASE_KEYS);
  assert.equal(sent[0].data.incidentCause, 'ข้อเท็จจริงสมมติ: ผู้แจ้งเล่าว่าลื่นบนพื้นเปียก');
  assert.equal(sent[0].data.incidentTime, '17:05');
  assert.equal(sent[0].data.reportedTime, '17:06');
  assert.equal(sent[0].data.arrivalTime, '17:10');
  if (EXPECT_P11) {
    assert.equal(sent[0].p11.assessment, 'เหตุทั่วไป');
    assert.equal(sent[0].p11.causeStatus, 'มีข้อมูลเบื้องต้น');
    assert.equal(sent[0].p11.causeSource, 'ผู้แจ้ง');
    assert.equal(sent[0].p11.areaReturnStatus, 'ไม่มีการกั้นหรือปิดพื้นที่');
    assert.equal(sent[0].p11.coshemStatus, '', 'เหตุทั่วไปไม่เปิดส่วน COSHEM เอง');
  } else {
    assert.equal(sent[0].p11, undefined);
  }
  fs.writeFileSync(path.join(require('os').tmpdir(), `p11-general-data-${EXPECT_P11 ? 'after' : 'before'}.json`), JSON.stringify(sent[0].data));
  assert.deepEqual(blocked.filter(u => !/favicon|fonts.googleapis|fonts.gstatic/.test(u)), []);
  await ctx.close();
});

run('เวลาเกิดเหตุยังบังคับกรอก และไม่มีตัวเลือก "ไม่ทราบเวลาเกิดเหตุ"', async () => {
  const { ctx, page } = await openForm();
  await fillStep1(page, { type: 'อุบัติเหตุทั่วไป', incidentTime: '', assessmentId: EXPECT_P11 ? 'p11a_general' : null });
  await next(page, 'step-1');
  assert.equal(await activeStep(page), 'step-1', 'ต้องไปต่อไม่ได้เมื่อเวลาเกิดเหตุว่าง');
  const html = await page.content();
  assert.ok(!html.includes('ไม่ทราบเวลาเกิดเหตุ'));
  assert.equal(await page.$eval('#incidentTime', el => el.value), '', 'ไม่เติม 00:00 ให้เอง');
  await ctx.close();
});

run('ไม่เลือกผลประเมินเบื้องต้น: ไปพาร์ทถัดไปไม่ได้ (ไม่มีค่าเริ่มต้น)', async () => {
  const { ctx, page } = await openForm();
  await fillStep1(page, { type: 'อุบัติเหตุทั่วไป' });
  const checked = await page.$$eval('input[name="p11Assessment"]', els => els.filter(e => e.checked).length);
  assert.equal(checked, 0);
  await next(page, 'step-1');
  assert.equal(await activeStep(page), 'step-1');
  assert.match(await swalText(page), /ผลประเมินเบื้องต้น/);
  await ctx.close();
}, { p11Only: true });

run('เข้าเกณฑ์แจ้งทันที: ขึ้นข้อความแจ้ง COSHEM ทันที และบันทึกสถานะ "แจ้งแล้ว" แยกจาก "รับเรื่องแล้ว"', async () => {
  const { ctx, page, sent } = await openForm();
  await fillStep1(page, { type: 'เพลิงไหม้', assessmentId: 'p11a_immediate' });
  assert.equal(await page.isVisible('#p11ImmediateBanner'), true);
  assert.match(await page.textContent('#p11ImmediateBanner'), /แจ้ง COSHEM ทันทีตามช่องทางที่กำหนด ไม่ต้องรอกรอกฟอร์มครบ/);
  await next(page, 'step-1');
  await clickRadio(page, 'inj_no');
  await next(page, 'step-3');
  assert.equal(await activeStep(page), 'step-7');
  assert.equal(await page.isVisible('#p11CoshemSection'), true);
  await clickRadio(page, 'p11c_unknown');
  await page.fill('#p11ActionTaken', 'กั้นพื้นที่ แจ้งหน่วยดับเพลิงสมมติ');
  await clickRadio(page, 'p11r_notyet');
  // ยังไม่เลือกสถานะ COSHEM → ส่งไม่ได้
  await submit(page);
  assert.equal(sent.length, 0);
  assert.match(await swalText(page), /สถานะการแจ้ง COSHEM/);
  await closeSwal(page);
  await clickRadio(page, 'p11s_sent');
  await submit(page);
  assert.equal(sent.length, 0, 'แจ้งแล้วต้องมีวันเวลาและช่องทาง');
  await closeSwal(page);
  await page.fill('#p11CoshemDate', '2026-12-01');
  await page.type('#p11CoshemTime', '1712');
  await page.fill('#p11CoshemChannel', 'โทรศัพท์');
  await submit(page);
  assert.equal(sent.length, 1, await swalText(page));
  const p = sent[0].p11;
  assert.equal(p.assessment, 'เข้าเกณฑ์แจ้งทันที');
  assert.equal(p.coshemStatus, 'แจ้งแล้ว รอตอบรับ');
  assert.equal(p.coshemDate, '2026-12-01');
  assert.equal(p.coshemTime, '17:12');
  assert.equal(p.coshemReceiver, '');
  assert.equal(p.areaReturnStatus, 'ยังไม่คืนพื้นที่');
  assert.equal(p.areaConfirmer, '');
  assert.equal(sent[0].data.incidentType, 'เพลิงไหม้');
  await ctx.close();
}, { p11Only: true });

run('ยังไม่แน่ใจ: ขึ้นข้อความแจ้งทันที และ "COSHEM รับเรื่องแล้ว" ต้องระบุหน่วยงานผู้รับ', async () => {
  const { ctx, page, sent } = await openForm();
  await fillStep1(page, { type: 'อุบัติเหตุทั่วไป', assessmentId: 'p11a_unsure' });
  assert.equal(await page.isVisible('#p11ImmediateBanner'), true);
  await next(page, 'step-1');
  await clickRadio(page, 'inj_no');
  await next(page, 'step-3');
  await clickRadio(page, 'p11c_unknown');
  await page.fill('#p11ActionTaken', 'ประเมินที่เกิดเหตุ');
  await clickRadio(page, 'p11r_none');
  await clickRadio(page, 'p11s_ack');
  await page.fill('#p11CoshemDate', '2026-12-01');
  await page.type('#p11CoshemTime', '0915');
  await page.fill('#p11CoshemChannel', 'โทรศัพท์');
  await submit(page);
  assert.equal(sent.length, 0);
  assert.match(await swalText(page), /ผู้รับเรื่อง/);
  await closeSwal(page);
  await page.fill('#p11CoshemReceiver', 'COSHEM (หน่วยสมมติ)');
  await submit(page);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].p11.coshemStatus, 'COSHEM รับเรื่องแล้ว');
  await ctx.close();
}, { p11Only: true });

run('ยังไม่ได้แจ้ง COSHEM ในเหตุเข้าเกณฑ์: เตือนแต่ไม่ขวางการส่ง และบันทึกตามจริง', async () => {
  const { ctx, page, sent } = await openForm();
  await fillStep1(page, { type: 'ไฟฟ้าลัดวงจร', assessmentId: 'p11a_immediate' });
  await next(page, 'step-1');
  await clickRadio(page, 'inj_no');
  await next(page, 'step-3');
  await clickRadio(page, 'p11c_unknown');
  await page.fill('#p11ActionTaken', 'ตัดไฟ กั้นพื้นที่');
  await clickRadio(page, 'p11r_notyet');
  await clickRadio(page, 'p11s_not');
  assert.equal(await page.isVisible('#p11CoshemNotYetWarn'), true);
  await submit(page);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].p11.coshemStatus, 'ยังไม่ได้แจ้ง');
  assert.equal(sent[0].p11.coshemDate, '');
  await ctx.close();
}, { p11Only: true });

run('คืนพื้นที่แล้ว: ต้องมีผู้ยืนยัน วันเวลา และเงื่อนไข ไม่มีค่าเริ่มต้น', async () => {
  const { ctx, page, sent } = await openForm();
  await generalFlow(page, { withP11: true });
  const checked = await page.$$eval('input[name="p11AreaReturn"]', els => els.filter(e => e.checked).map(e => e.value));
  assert.deepEqual(checked, ['ไม่มีการกั้นหรือปิดพื้นที่']); // เลือกโดยผู้ทดสอบใน generalFlow
  await clickRadio(page, 'p11r_done');
  assert.equal(await page.$eval('#p11AreaReturnDate', e => e.value), '', 'ไม่เติมวันที่ให้เอง');
  await submit(page);
  assert.equal(sent.length, 0);
  assert.match(await swalText(page), /ผู้ยืนยัน/);
  await closeSwal(page);
  await page.fill('#p11AreaConfirmer', 'หัวหน้างานอาคาร (สมมติ)');
  await page.fill('#p11AreaReturnDate', '2026-12-01');
  await page.type('#p11AreaReturnTime', '1830');
  await page.fill('#p11AreaConditions', 'ไม่มี');
  await submit(page);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].p11.areaReturnStatus, 'คืนพื้นที่แล้ว');
  assert.equal(sent[0].p11.areaReturnTime, '18:30');
  await ctx.close();
}, { p11Only: true });

run('บังคับล้อ: ไม่แสดงส่วน P-11 และส่งได้ตามเดิม', async () => {
  const { ctx, page, sent } = await openForm();
  await fillStep1(page, { type: 'บังคับล้อ' });
  if (EXPECT_P11) assert.equal(await page.isVisible('#p11AssessmentSection'), false);
  await next(page, 'step-1');
  assert.equal(await activeStep(page), 'step-7');
  await page.fill('#incidentCause', 'จอดในที่ห้ามจอด (สมมติ)');
  await submit(page);
  assert.equal(sent.length, 1, await swalText(page));
  assert.deepEqual(Object.keys(sent[0].data), BASE_KEYS);
  if (EXPECT_P11) assert.deepEqual(sent[0].p11, { formVersion: 'p11-phase1-2026-12', applicable: false });
  fs.writeFileSync(path.join(require('os').tmpdir(), `p11-clamp-data-${EXPECT_P11 ? 'after' : 'before'}.json`), JSON.stringify(sent[0].data));
  await ctx.close();
});

async function imageFlow(visionMode) {
  const { ctx, page, sent, visionCalls } = await openForm({ visionMode });
  await generalFlow(page, { withP11: EXPECT_P11 });
  const imgPath = path.join(require('os').tmpdir(), 'p11-test.png');
  // ภาพสมมติ 40x40
  fs.writeFileSync(imgPath, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACgAAAAoCAIAAAADnC86AAAAMklEQVR42u3NMQEAAAgDoK1/aI3hAQUIqP+mEolEIpFIJBKJRCKRSCQSiUQikUgkEolEcgYk5wPmJ5hTSQAAAABJRU5ErkJggg==', 'base64'));
  await page.setInputFiles('#incidentImage', imgPath);
  await page.waitForFunction(() => !document.getElementById('submitBtn').disabled, null, { timeout: 5000 });
  await closeSwal(page);
  await submit(page);
  assert.equal(visionCalls.length, 1);
  assert.equal(sent.length, 1, await swalText(page));
  assert.ok(sent[0].data.imageBase64.length > 100, 'ต้องมีรูปแนบ');
  assert.equal(sent[0].data.imageName, 'PDPA_Blurred_p11-test.png');
  await ctx.close();
}
run('แนบรูป + Vision API ทำงานปกติ: ส่งรูปที่ผ่านการเบลอได้', () => imageFlow('ok'));
run('แนบรูป + Vision API ล้มเหลว: ยังส่งรายงานได้', () => imageFlow('fail'));

run('บันทึกล้มเหลวฝั่งเซิร์ฟเวอร์: แจ้ง "ระบบขัดข้อง" และปุ่มส่งกลับมาใช้ได้', async () => {
  const { ctx, page, sent } = await openForm({ apiMode: 'fail' });
  await generalFlow(page, { withP11: EXPECT_P11 });
  await submit(page);
  assert.equal(sent.length, 1);
  assert.match(await swalText(page), /ระบบขัดข้อง/);
  assert.equal(await page.$eval('#submitBtn', b => b.disabled), false);
  await ctx.close();
});

run('เปลี่ยนจากเข้าเกณฑ์เป็นเหตุทั่วไป: ค่าที่ซ่อนอยู่ไม่ถูกส่ง', async () => {
  const { ctx, page, sent } = await openForm();
  await fillStep1(page, { type: 'อุบัติเหตุทั่วไป', assessmentId: 'p11a_immediate' });
  await next(page, 'step-1');
  await clickRadio(page, 'inj_no');
  await next(page, 'step-3');
  await clickRadio(page, 'p11s_ack');
  await page.fill('#p11CoshemReceiver', 'ค่าที่ไม่ควรถูกส่ง');
  await page.evaluate(() => navigateStep('step-7', 'backward'));
  await page.evaluate(() => navigateStep('step-3', 'backward'));
  await clickRadio(page, 'p11a_general');
  await next(page, 'step-1');
  await next(page, 'step-3');
  await clickRadio(page, 'p11c_unknown');
  await page.fill('#p11ActionTaken', 'ตรวจสอบพื้นที่');
  await clickRadio(page, 'p11r_none');
  await submit(page);
  assert.equal(sent.length, 1, await swalText(page));
  assert.equal(sent[0].p11.assessment, 'เหตุทั่วไป');
  assert.equal(sent[0].p11.coshemStatus, '');
  assert.equal(sent[0].p11.coshemReceiver, '');
  await ctx.close();
}, { p11Only: true });
