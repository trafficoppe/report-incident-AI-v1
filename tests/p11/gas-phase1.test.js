/**
 * ทดสอบ P11Extension.gs กับชีตจำลอง (ข้อมูลสมมติทั้งหมด ไม่แตะชีตจริง ไม่ส่งอีเมลจริง)
 */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const { MockSheet, MockSpreadsheet, makeEnv, load } = require('./gas-mock');

const ROOT = path.resolve(__dirname, '../..');
const EXT = path.join(ROOT, 'apps-script/P11Extension.gs');
const STANDIN = path.join(__dirname, 'legacy-standin.gs.js');
const OUT = process.env.OUT_JSON || '';
const results = [];
after(() => { if (OUT) fs.writeFileSync(OUT, JSON.stringify(results, null, 2)); });
function run(name, fn) {
  test(name, async () => {
    try { await fn(); results.push({ suite: 'apps-script ระยะ 1', name, status: 'PASS' }); }
    catch (e) { results.push({ suite: 'apps-script ระยะ 1', name, status: 'FAIL', note: e.message.split('\n')[0] }); throw e; }
  });
}

const ORIGINAL = ['วันเวลาที่บันทึก', 'ชื่อผู้รายงาน', 'เบอร์โทรผู้รายงาน', 'ชื่อผู้แจ้ง', 'เบอร์โทรผู้แจ้ง', 'ช่องทางรับแจ้ง', 'ประเภทผู้แจ้ง', 'หน่วยงานที่แจ้ง', 'วันที่เกิดเหตุ', 'เวลาเกิดเหตุ', 'เวลาได้รับแจ้ง', 'เวลาเข้าถึงที่เกิดเหตุ', 'สถานที่เกิดเหตุ', 'พิกัด (Lat, Lng)', 'ประเภทเหตุการณ์', 'พาหนะคันที่ 1', 'ประเภทผู้ขับขี่คันที่ 1', 'คู่กรณี/พาหนะคันที่ 2', 'ประเภทผู้ขับขี่คันที่ 2', 'การเสียหายของทรัพย์สิน', 'รายละเอียดทรัพย์สินเสียหาย', 'การมีผู้บาดเจ็บ/ผู้ป่วย', 'จำนวนคนเจ็บ/ป่วย', 'รายละเอียดผู้บาดเจ็บ/ป่วยทั้งหมด', 'สาเหตุของเหตุการณ์', 'วิธีการเคลื่อนย้าย', 'ส่งต่อสถานพยาบาลปลายทาง', 'เวลาที่รถบริการเข้าถึง', 'เวลาที่ส่งถึงสถานพยาบาล', 'รายละเอียดเหตุการณ์เพิ่มเติม', 'ลิงก์รูปภาพเหตุการณ์', 'ข้อมูลสรุป KPI', 'รหัสเหตุการณ์', 'AI สรุปรายงาน'];

function oldRow(code, type) {
  const r = ORIGINAL.map((_, i) => 'ค่าเดิมสมมติ-' + i);
  r[0] = '30/11/2026 09:00:00'; r[8] = '2026-11-30'; r[14] = type || 'อุบัติเหตุทั่วไป'; r[32] = code; r[33] = 'AI เดิม';
  return r;
}

function setup({ withNewHeaders = true, extraRows = [], maxCols } = {}) {
  const header = ORIGINAL.slice();
  const env0 = makeEnv({});
  load(env0, EXT);
  const NEW = env0.P11_CONFIG.NEW_HEADERS.map(h => h.header);
  if (withNewHeaders) header.push(...NEW);
  const rows = [header, oldRow('INC-20261130-090000'), oldRow('INC-20261130-091500', 'บังคับล้อ'), ...extraRows];
  const sheet = new MockSheet('รายงานเหตุการณ์', rows, maxCols || (withNewHeaders ? 50 : 35));
  const ss = new MockSpreadsheet('MOCK', [sheet]);
  const env = makeEnv({ active: ss });
  load(env, EXT);
  load(env, STANDIN);
  return { env, sheet, NEW };
}

const BASE_DATA = {
  recorderName: 'ผู้ทดสอบ สมมติ', recorderPhone: '000', reporterName: '', reporterPhone: '', reportedVia: 'วิทยุสื่อสาร', reporterType: 'รปภ.',
  reporterDepartment: 'หน่วยสมมติ', incidentDate: '2026-11-30', location: 'จุดสมมติ', incidentType: 'อุบัติเหตุทั่วไป', incidentTime: '23:50',
  reportedTime: '23:52', arrivalTime: '23:58', latitude: '13.79', longitude: '100.32', vehicle1Type: '', driver1: '', vehicle2Type: '', driver2: '',
  hasInjury: 'ไม่มี', injuredCount: '0', injuredDetails: 'ไม่มีผู้บาดเจ็บ/ป่วย', propertyDamage: '', propertyDamageDetails: '', transferMethod: '',
  destinationHospital: '', serviceArrivalTime: '', hospitalArrivalTime: '', incidentCause: 'ข้อเท็จจริงสมมติ', additionalDetails: '',
  imageBase64: '', imageMimeType: '', imageName: ''
};
const P11_FULL = {
  formVersion: 'p11-phase1-2026-12', applicable: true, assessment: 'เข้าเกณฑ์แจ้งทันที', causeStatus: 'มีข้อมูลเบื้องต้น', causeSource: 'ผู้แจ้ง',
  actionTaken: 'กั้นพื้นที่', coordinated: 'งานอาคาร', constraints: 'ไม่มี', areaReturnStatus: 'คืนพื้นที่แล้ว', areaConfirmer: 'หัวหน้างานอาคาร',
  areaReturnDate: '2026-12-01', areaReturnTime: '01:30', areaConditions: 'ไม่มี', coshemStatus: 'แจ้งแล้ว รอตอบรับ', coshemDate: '2026-12-01',
  coshemTime: '00:05', coshemChannel: 'โทรศัพท์', coshemReceiver: '', coshemRef: ''
};
const J = (o) => JSON.parse(JSON.stringify(o));
const post = (env, body) => env.doPost({ postData: { contents: JSON.stringify(body) } });
const colOf = (sheet, h) => sheet.rows[0].indexOf(h) + 1;
const snapshotAtoAH = (sheet) => sheet.rows.map(r => r.slice(0, 34));

run('ก่อน/หลัง: แถวเดิม A:AH และอีเมลเดิมเหมือนกันทุกช่อง (ฟอร์มใหม่)', () => {
  const A = setup(); A.env.__WITH_P11_HOOK = false;
  post(A.env, { data: BASE_DATA });
  const B = setup(); B.env.__WITH_P11_HOOK = true;
  post(B.env, { data: BASE_DATA, p11: P11_FULL });
  assert.deepEqual(snapshotAtoAH(B.sheet), snapshotAtoAH(A.sheet));
  assert.deepEqual(J(B.env.__mails), J(A.env.__mails));
  assert.equal(B.sheet.rows[3][colOf(B.sheet, 'ผลประเมินเบื้องต้น P-11') - 1], 'เข้าเกณฑ์แจ้งทันที');
});

run('ฟอร์มรุ่นเก่า (ไม่มี p11): ข้าม ไม่เขียนคอลัมน์ใหม่', () => {
  const { env, sheet } = setup(); env.__WITH_P11_HOOK = true;
  post(env, { data: BASE_DATA });
  const r = env.p11_afterSave({ data: BASE_DATA }, 'INC-20261201-101530');
  assert.deepEqual(J(r), { ok: true, skipped: 'no-p11' });
  assert.ok(sheet.rows[3].slice(34).every(v => v === '' || v === undefined));
});

run('บันทึกแล้วอ่านกลับด้วยรหัส: ค่าครบ วันเวลาเป็นข้อความ', () => {
  const { env, sheet } = setup(); env.__WITH_P11_HOOK = true;
  post(env, { data: BASE_DATA, p11: P11_FULL });
  const codeCol = colOf(sheet, 'รหัสเหตุการณ์');
  const row = sheet.rows.findIndex(r => r[codeCol - 1] === 'INC-20261201-101530');
  assert.equal(row, 3);
  const g = h => sheet.rows[row][colOf(sheet, h) - 1];
  assert.equal(g('วันเวลาคืนพื้นที่'), '2026-12-01 01:30');
  assert.equal(g('สถานะการแจ้ง COSHEM'), 'แจ้งแล้ว รอตอบรับ');
  assert.equal(g('วันเวลาแจ้ง COSHEM'), '2026-12-01 00:05');
  assert.equal(g('หน่วยงาน/ผู้รับเรื่อง COSHEM') || '', '');
  assert.equal(g('เวอร์ชันฟอร์ม P-11'), 'p11-phase1-2026-12');
  assert.equal(sheet.formats[`4,${colOf(sheet, 'วันเวลาแจ้ง COSHEM')}`], '@');
  // วันที่เกิดเหตุ (30 พ.ย.) ต่างจากวันที่บันทึก (1 ธ.ค.) — ไม่ถูกแก้
  assert.equal(sheet.rows[row][8], '2026-11-30');
});

run('AI ล้มเหลว: แถวเดิมยังบันทึก และข้อมูล P-11 ยังบันทึก', () => {
  const { env, sheet } = setup(); env.__WITH_P11_HOOK = true; env.__AI_MODE = 'fail';
  const res = post(env, { data: BASE_DATA, p11: P11_FULL });
  assert.equal(res.status, 'success');
  assert.equal(sheet.rows[3][33], 'AI สรุปไม่สำเร็จ');
  assert.equal(sheet.rows[3][colOf(sheet, 'การดำเนินการเบื้องต้น') - 1], 'กั้นพื้นที่');
});

run('มีรูปภาพ: ลิงก์รูปในคอลัมน์ AE ตามเดิม และ P-11 บันทึก', () => {
  const { env, sheet } = setup(); env.__WITH_P11_HOOK = true;
  post(env, { data: Object.assign({}, BASE_DATA, { imageBase64: 'AAAA', imageMimeType: 'image/png', imageName: 'PDPA_Blurred_x.png' }), p11: P11_FULL });
  assert.match(sheet.rows[3][30], /drive\.google\.com/);
  assert.equal(sheet.rows[3][colOf(sheet, 'สถานะการคืนพื้นที่') - 1], 'คืนพื้นที่แล้ว');
});

run('รหัสไม่พบ: หยุดและไม่เขียนแถวใด', () => {
  const { env, sheet } = setup();
  const before = JSON.stringify(sheet.rows);
  const r = env.p11_afterSave({ data: BASE_DATA, p11: P11_FULL }, 'INC-29991231-000000');
  assert.deepEqual(J(r), { ok: false, reason: 'code-not-found' });
  assert.equal(JSON.stringify(sheet.rows), before);
});

run('รหัสซ้ำ 2 แถว: หยุด ไม่เลือกแถวเอง', () => {
  const dup = 'INC-20261130-120000';
  const { env, sheet } = setup({ extraRows: [oldRow(dup), oldRow(dup)] });
  const before = JSON.stringify(sheet.rows);
  const r = env.p11_afterSave({ data: BASE_DATA, p11: P11_FULL }, dup);
  assert.deepEqual(J(r), { ok: false, reason: 'code-duplicate' });
  assert.equal(JSON.stringify(sheet.rows), before);
});

run('ไม่เขียนทับช่องที่มีค่าแล้ว (เรียกซ้ำรหัสเดิม)', () => {
  const { env, sheet } = setup(); env.__WITH_P11_HOOK = true;
  post(env, { data: BASE_DATA, p11: P11_FULL });
  const before = JSON.stringify(sheet.rows);
  const r = env.p11_afterSave({ data: BASE_DATA, p11: Object.assign({}, P11_FULL, { actionTaken: 'ค่าใหม่' }) }, 'INC-20261201-101530');
  assert.equal(r.ok, false); assert.match(r.reason, /^target-not-empty/);
  assert.equal(JSON.stringify(sheet.rows), before);
});

run('ยังไม่ตั้งหัวคอลัมน์ใหม่: ไม่เขียนอะไร และการบันทึกเดิมสำเร็จ', () => {
  const { env, sheet } = setup({ withNewHeaders: false }); env.__WITH_P11_HOOK = true;
  const res = post(env, { data: BASE_DATA, p11: P11_FULL });
  assert.equal(res.status, 'success');
  assert.equal(sheet.rows[3].length, 34);
  assert.ok(env.__logs.some(l => /header-missing/.test(l[1])));
});

run('ค่าที่ไม่อยู่ในรายการ หรือขึ้นต้นด้วย = ถูกกัน', () => {
  const { env, sheet } = setup();
  const bad = env.p11_afterSave({ data: BASE_DATA, p11: Object.assign({}, P11_FULL, { assessment: 'AI ตัดสินว่าร้ายแรง' }) }, 'INC-20261130-090000');
  assert.deepEqual(J(bad), { ok: false, reason: 'invalid-value:assessment' });
  const ok = env.p11_afterSave({ data: BASE_DATA, p11: Object.assign({}, P11_FULL, { actionTaken: '=IMPORTXML("http://x")' }) }, 'INC-20261130-090000');
  assert.equal(ok.ok, true);
  assert.equal(sheet.rows[1][colOf(sheet, 'การดำเนินการเบื้องต้น') - 1], "'=IMPORTXML(\"http://x\")");
});

run('ไม่ได้คืนพื้นที่: ไม่บันทึกผู้ยืนยัน/วันเวลา แม้ส่งค่ามา', () => {
  const { env, sheet } = setup();
  env.p11_afterSave({ data: BASE_DATA, p11: Object.assign({}, P11_FULL, { areaReturnStatus: 'ยังไม่คืนพื้นที่' }) }, 'INC-20261130-090000');
  assert.equal(sheet.rows[1][colOf(sheet, 'ผู้ยืนยันการคืนพื้นที่ (ตำแหน่ง/หน่วยงาน)') - 1] || '', '');
  assert.equal(sheet.rows[1][colOf(sheet, 'วันเวลาคืนพื้นที่') - 1] || '', '');
});

run('บังคับล้อ: บันทึกเฉพาะเวอร์ชันฟอร์ม แม้ฟอร์มส่งค่ามา', () => {
  const { env, sheet } = setup();
  env.p11_afterSave({ data: Object.assign({}, BASE_DATA, { incidentType: 'บังคับล้อ' }), p11: P11_FULL }, 'INC-20261130-091500');
  const tail = sheet.rows[2].slice(34).filter(v => v !== '' && v !== undefined);
  assert.deepEqual(tail, ['p11-phase1-2026-12']);
});

run('ตั้งหัวคอลัมน์: ตรวจก่อน ไม่แตะ A:AH เพิ่มคอลัมน์ได้ และรันซ้ำไม่เปลี่ยน', () => {
  const { env, sheet, NEW } = setup({ withNewHeaders: false, maxCols: 35 });
  const before = snapshotAtoAH(sheet);
  const chk = env.p11_checkSetup();
  assert.equal(chk.ok, true); assert.equal(chk.willAddColumns, 15);
  const r = env.p11_setupHeaders();
  assert.equal(r.ok, true);
  assert.deepEqual(snapshotAtoAH(sheet), before);
  assert.deepEqual(J(sheet.rows[0].slice(34)), J(NEW));
  assert.ok(sheet.rows.slice(1).every(row => row.slice(34).every(v => v === '' || v === undefined)), 'ไม่เติมข้อมูลย้อนหลัง');
  const again = env.p11_setupHeaders();
  assert.equal(again.alreadySetUp, true);
});

run('ตั้งหัวคอลัมน์: หยุดถ้าหัวเดิมเปลี่ยน หรือคอลัมน์เป้าหมายมีข้อมูล', () => {
  const a = setup({ withNewHeaders: false });
  a.sheet.rows[0][33] = 'AI สรุป (เปลี่ยนชื่อ)';
  assert.equal(a.env.p11_setupHeaders().reason, 'original-headers-changed');
  const b = setup({ withNewHeaders: false });
  b.sheet.rows[1][34] = 'ข้อมูลเดิมที่มีคนพิมพ์ไว้';
  const r = b.env.p11_setupHeaders();
  assert.equal(r.reason, 'target-columns-have-data');
  assert.equal(b.sheet.rows[0][34], undefined);
});
