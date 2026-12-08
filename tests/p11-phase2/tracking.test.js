/**
 * ทดสอบหน้าติดตาม (ระยะ 2) กับสเปรดชีตจำลอง — ข้อมูลสมมติ ไม่แตะชีตจริง ไม่ส่งอีเมลจริง
 */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const { MockSheet, MockSpreadsheet, makeEnv, load } = require('./gas-mock');

const CODE_GS = path.resolve(__dirname, '../../apps-script/phase2-tracking/Code.gs');
const OUT = process.env.OUT_JSON || '';
const results = [];
after(() => { if (OUT) fs.writeFileSync(OUT, JSON.stringify(results, null, 2)); });
function run(name, fn) {
  test(name, async () => {
    try { await fn(); results.push({ suite: 'หน้าติดตาม ระยะ 2', name, status: 'PASS' }); }
    catch (e) { results.push({ suite: 'หน้าติดตาม ระยะ 2', name, status: 'FAIL', note: e.message.split('\n')[0] }); throw e; }
  });
}
const J = o => JSON.parse(JSON.stringify(o));

const MAIN_HEADER = ['วันเวลาที่บันทึก', 'ชื่อผู้รายงาน', 'วันที่เกิดเหตุ', 'สถานที่เกิดเหตุ', 'ประเภทเหตุการณ์', 'รหัสเหตุการณ์', 'AI สรุปรายงาน', ...Array.from({length:27}, (_,i) => 'หัวคอลัมน์จำลอง '+i)];
function setup({ user = 'editor1@mahidol.ac.th', sharing = 'PRIVATE', notify = 'false', publicHeaders = true, publish = 'true', dupCode = false, mailFails = false } = {}) {
  const header = MAIN_HEADER.concat(publicHeaders ? ['สถานะติดตาม P-11', 'อัปเดตติดตามล่าสุด'] : []);
  const mainRows = [header,
    ['01/12/2026 10:00:00', 'ผู้รายงานสมมติ', '2026-12-01', 'จุดสมมติ A', 'เพลิงไหม้', 'INC-20261201-100000', 'AI สมมติ'],
    ['01/12/2026 11:00:00', 'ผู้รายงานสมมติ', '2026-12-01', 'จุดสมมติ B', 'อุบัติเหตุทั่วไป', 'INC-20261201-110000', 'AI สมมติ']];
  if (dupCode) mainRows.push(['01/12/2026 12:00:00', 'x', '2026-12-01', 'จุดสมมติ C', 'อื่นๆ', 'INC-20261201-110000', '']);
  const main = new MockSpreadsheet('MAIN', [new MockSheet('รายงานเหตุการณ์', mainRows, 50)]);
  const restricted = new MockSpreadsheet('RESTR', [
    new MockSheet('ACL', [['email', 'role', 'active', 'note'],
      ['editor1@mahidol.ac.th', 'editor', true, ''], ['admin1@mahidol.ac.th', 'admin', true, ''],
      ['viewer1@mahidol.ac.th', 'viewer', true, ''], ['old@mahidol.ac.th', 'editor', false, '']], 4)]);
  const env = makeEnv({ byId: { MAIN: main, RESTR: restricted }, user, mailFails,
    props: { MAIN_SPREADSHEET_ID: 'MAIN', RESTRICTED_SPREADSHEET_ID: 'RESTR', TRACKING_URL: 'https://script.google.com/a/macros/mahidol.ac.th/s/MOCK/exec', ALLOWED_DOMAIN: 'mahidol.ac.th', NOTIFY_ENABLED: notify, PUBLISH_SUMMARY: publish } });
  env.DriveApp = { getFileById: () => ({ getSharingAccess: () => env.__sharing }) };
  env.__sharing = sharing;
  load(env, CODE_GS);
  const setupEnvUser = env.__user; env.__user = 'admin1@mahidol.ac.th';
  env.__sharing = 'PRIVATE'; env.p11t_setupRestricted_(); env.__sharing = sharing;
  env.__user = setupEnvUser;
  const tab = n => restricted.getSheetByName(n);
  return { env, main, restricted, tab, mainSheet: main.getSheetByName('รายงานเหตุการณ์') };
}
const C1 = 'INC-20261201-100000', C2 = 'INC-20261201-110000';
let rid = 0; const req = () => 'req-0000000' + (++rid);

run('ไม่ได้ลงชื่อเข้าใช้ / บัญชีนอกมหิดล: ปฏิเสธ', () => {
  const a = setup({ user: '' });
  assert.equal(J(a.env.api_getCase(C1)).error, 'unauthenticated');
  const b = setup({ user: 'someone@gmail.com' });
  assert.equal(J(b.env.api_getCase(C1)).error, 'unauthenticated');
  assert.equal(J(b.env.api_saveCase(C1, { caseStatus: 'เปิด' }, req(), 0)).error, 'unauthenticated');
});

run('บัญชีมหิดลที่ไม่มีสิทธิ์ / สิทธิ์ถูกปิด: ปฏิเสธ', () => {
  const a = setup({ user: 'stranger@mahidol.ac.th' });
  assert.equal(J(a.env.api_getCase(C1)).error, 'forbidden');
  const b = setup({ user: 'old@mahidol.ac.th' });
  assert.equal(J(b.env.api_saveCase(C1, { caseStatus: 'เปิด' }, req(), 0)).error, 'forbidden');
  assert.equal(b.tab('Cases').getLastRow(), 1, 'ไม่มีการเขียน');
});

run('viewer ดูได้แต่แก้ไม่ได้', () => {
  const { env, tab } = setup({ user: 'viewer1@mahidol.ac.th' });
  const g = J(env.api_getCase(C1));
  assert.equal(g.ok, true); assert.deepEqual(g.editable, []);
  assert.equal(J(env.api_saveCase(C1, { caseStatus: 'เปิด' }, req(), 0)).error, 'forbidden');
  assert.equal(tab('Cases').getLastRow(), 1);
});

run('editor บันทึกด้วยรหัสเดิม แล้วอ่านกลับได้ / มี AuditLog / เขียนกลับชีตหลักเฉพาะสถานะสรุป', () => {
  const { env, tab, mainSheet } = setup();
  const before = J(mainSheet.rows);
  const s = J(env.api_saveCase(C1, { caseStatus: 'อยู่ระหว่างดำเนินการ', coshemReceipt: 'ส่งแล้ว รอตอบรับ', coshemSentAt: '2026-12-01 10:20', coshemRef: 'CS-สมมติ-01', restrictedNotes: 'ชื่อพยานสมมติ' }, req(), 0));
  assert.equal(s.ok, true, s.message); assert.equal(s.version, 1); assert.equal(s.publicWriteback, 'written');
  const g = J(env.api_getCase(C1));
  assert.equal(g.record.coshemRef, 'CS-สมมติ-01');
  assert.equal(g.record.eofficeRef, '', 'eOffice แยกจาก COSHEM ไม่ถูกเติมเอง');
  assert.equal(g.record.updatedBy, 'editor1@mahidol.ac.th');
  assert.equal(tab('AuditLog').getLastRow(), 1 + 5);
  const after = J(mainSheet.rows);
  // เปลี่ยนเฉพาะ 2 ช่องสถานะสรุปของแถว C1
  const diffs = [];
  after.forEach((r, i) => r.forEach((v, j) => { if (((before[i] || [])[j] ?? '') !== v) diffs.push([i, j, v]); }));
  assert.deepEqual(diffs.map(d => [d[0], d[1]]), [[1, 34], [1, 35]]);
  assert.equal(diffs[0][2], 'อยู่ระหว่างดำเนินการ');
  assert.ok(!JSON.stringify(after).includes('ชื่อพยานสมมติ'), 'ข้อมูลจำกัดสิทธิ์ไม่ไปชีตหลัก');
});

run('รหัสไม่พบในชีตหลัก: error และไม่เขียนอะไร', () => {
  const { env, tab } = setup();
  const r = J(env.api_saveCase('INC-29991231-000000', { caseStatus: 'เปิด' }, req(), 0));
  assert.equal(r.error, 'code-not-found');
  assert.equal(tab('Cases').getLastRow(), 1); assert.equal(tab('AuditLog').getLastRow(), 1);
});

run('รหัสซ้ำในชีตหลัก: error ไม่เลือกแถวเอง และไม่เขียนอะไร', () => {
  const { env, tab, mainSheet } = setup({ dupCode: true });
  const before = J(mainSheet.rows);
  const r = J(env.api_saveCase(C2, { caseStatus: 'เปิด' }, req(), 0));
  assert.equal(r.error, 'code-duplicate');
  assert.equal(J(env.api_getCase(C2)).error, 'code-duplicate');
  assert.equal(tab('Cases').getLastRow(), 1);
  assert.deepEqual(J(mainSheet.rows), before);
});

run('กดบันทึกซ้ำด้วย requestId เดิม: ไม่บันทึกซ้ำ', () => {
  const { env, tab } = setup();
  const id = req();
  const a = J(env.api_saveCase(C1, { caseStatus: 'เปิด' }, id, 0));
  const b = J(env.api_saveCase(C1, { caseStatus: 'เปิด' }, id, 0));
  assert.equal(a.version, 1); assert.equal(b.duplicate, true);
  assert.equal(tab('Cases').getLastRow(), 2); assert.equal(tab('AuditLog').getLastRow(), 2);
});

run('แก้ทับงานที่คนอื่นเพิ่งบันทึก (version เก่า): conflict', () => {
  const { env } = setup();
  env.api_saveCase(C1, { caseStatus: 'เปิด' }, req(), 0);
  const r = J(env.api_saveCase(C1, { caseStatus: 'อยู่ระหว่างดำเนินการ' }, req(), 0));
  assert.equal(r.error, 'conflict');
});

run('ปิดงานไม่ได้เพียงเพราะแจ้งซ่อม / COSHEM ยังไม่ส่งผล', () => {
  const { env } = setup();
  let v = J(env.api_saveCase(C1, { correctiveStatus: 'แจ้งซ่อมแล้ว', repairTicket: 'RP-สมมติ-9', caseStatus: 'ปิดงาน' }, req(), 0));
  assert.equal(v.error, 'cannot-close');
  v = J(env.api_saveCase(C1, { investigationLead: 'COSHEM', coshemReceipt: 'รับเรื่องแล้ว', correctiveStatus: 'แก้ไขแล้ว', effectivenessResult: 'ได้ผล' }, req(), 0));
  assert.equal(v.ok, true);
  v = J(env.api_saveCase(C1, { caseStatus: 'ปิดงาน' }, req(), 1));
  assert.equal(v.error, 'cannot-close'); assert.match(v.message, /COSHEM/);
  v = J(env.api_saveCase(C1, { coshemReceipt: 'ได้รับผลสอบสวนแล้ว', caseStatus: 'ปิดงาน' }, req(), 1));
  assert.equal(v.ok, true, v.message);
});

run('ผู้รับผิดชอบที่ได้รับมอบหมาย (ไม่อยู่ใน ACL): แก้ได้เฉพาะช่องของตน และไม่เห็นข้อมูลจำกัดสิทธิ์', () => {
  const { env } = setup();
  env.api_saveCase(C1, { correctiveOwner: 'Owner.X@mahidol.ac.th', restrictedNotes: 'ข้อมูลสุขภาพสมมติ' }, req(), 0);
  env.__user = 'owner.x@mahidol.ac.th';
  const g = J(env.api_getCase(C1));
  assert.equal(g.role, 'owner');
  assert.equal(g.record.restrictedNotes, undefined);
  assert.ok(!g.fields.some(f => f.key === 'witnessRecordRef'));
  assert.equal(J(env.api_saveCase(C1, { correctiveStatus: 'อยู่ระหว่างแก้ไข' }, req(), 1)).ok, true);
  assert.equal(J(env.api_saveCase(C1, { caseStatus: 'ปิดงาน' }, req(), 2)).error, 'forbidden-field');
  env.__user = 'other@mahidol.ac.th';
  assert.equal(J(env.api_getCase(C1)).error, 'forbidden');
});

run('ค่าผิดรายการ อีเมลนอกโดเมน และข้อความขึ้นต้นด้วย = ถูกกัน', () => {
  const { env, tab } = setup();
  assert.equal(J(env.api_saveCase(C1, { caseStatus: 'ปิดแล้วโดย AI' }, req(), 0)).error, 'invalid-value');
  assert.equal(J(env.api_saveCase(C1, { correctiveOwner: 'x@gmail.com' }, req(), 0)).error, 'invalid-value');
  assert.equal(J(env.api_saveCase(C1, { coshemSentAt: '1/12/2026' }, req(), 0)).error, 'invalid-value');
  assert.equal(J(env.api_saveCase(C1, { notAField: '1' }, req(), 0)).error, 'invalid-field');
  assert.equal(J(env.api_saveCase(C1, { repairTicket: '=HYPERLINK("x")' }, req(), 0)).ok, true);
  assert.equal(J(env.api_getCase(C1)).record.repairTicket, "'=HYPERLINK(\"x\")");
  assert.equal(tab('AuditLog').getLastRow(), 2);
});

run('สเปรดชีตจำกัดสิทธิ์ถูกแชร์ด้วยลิงก์: หยุดทำงาน', () => {
  const { env, tab } = setup({ sharing: 'ANYONE_WITH_LINK' });
  assert.equal(J(env.api_getCase(C1)).error, 'restricted-shared');
  assert.equal(J(env.api_saveCase(C1, { caseStatus: 'เปิด' }, req(), 0)).error, 'restricted-shared');
  const d = setup({ sharing: 'DOMAIN_WITH_LINK' });
  assert.equal(J(d.env.api_getCase(C1)).error, 'restricted-shared');
  assert.equal(tab('Cases').getLastRow(), 1);
});

run('ชีตหลักยังไม่มีคอลัมน์สถานะสรุป: บันทึกได้ ข้ามการเขียนกลับ', () => {
  const { env, mainSheet } = setup({ publicHeaders: false });
  const before = J(mainSheet.rows);
  const r = J(env.api_saveCase(C1, { caseStatus: 'เปิด' }, req(), 0));
  assert.equal(r.ok, true); assert.equal(r.publicWriteback, 'skipped-no-header');
  assert.deepEqual(J(mainSheet.rows), before);
});

run('แจ้งเตือนปิดอยู่ (ค่าเริ่มต้น): ไม่ส่งอีเมล บันทึก DISABLED', () => {
  const { env, tab } = setup();
  env.api_saveCase(C1, { correctiveOwner: 'owner.x@mahidol.ac.th' }, req(), 0);
  const n = J(env.api_sendAssignmentNotice(C1));
  assert.equal(n.status, 'disabled');
  assert.equal(env.__mails.length, 0);
  assert.equal(tab('NotifyLog').rows[1][4], 'DISABLED');
});

run('แจ้งเตือนเปิด: ส่งครั้งเดียวต่อการมอบหมาย มีเฉพาะรหัสและลิงก์', () => {
  const { env } = setup({ notify: 'true' });
  env.api_saveCase(C1, { correctiveOwner: 'owner.x@mahidol.ac.th', restrictedNotes: 'ชื่อพยานสมมติ' }, req(), 0);
  assert.equal(J(env.api_sendAssignmentNotice(C1)).status, 'sent');
  assert.equal(J(env.api_sendAssignmentNotice(C1)).status, 'already-sent');
  assert.equal(env.__mails.length, 1);
  const m = J(env.__mails[0]);
  assert.equal(m.to, 'owner.x@mahidol.ac.th');
  assert.match(m.body, /INC-20261201-100000/); assert.match(m.body, /\?code=INC-20261201-100000/);
  for (const bad of ['จุดสมมติ', 'ผู้รายงานสมมติ', 'เพลิงไหม้', 'ชื่อพยานสมมติ']) assert.ok(!m.body.includes(bad) && !m.subject.includes(bad), bad);
  // เปลี่ยนผู้รับผิดชอบ = การมอบหมายใหม่ ส่งได้อีกครั้ง
  env.api_saveCase(C1, { correctiveOwner: 'owner.y@mahidol.ac.th' }, req(), 1);
  assert.equal(J(env.api_sendAssignmentNotice(C1)).status, 'sent');
  assert.equal(env.__mails.length, 2);
});

run('อีเมลล้มเหลว: ข้อมูลที่บันทึกไม่หาย บันทึก FAILED และส่งใหม่ได้', () => {
  const { env, tab } = setup({ notify: 'true', mailFails: true });
  const s = J(env.api_saveCase(C1, { correctiveOwner: 'owner.x@mahidol.ac.th', caseStatus: 'เปิด' }, req(), 0));
  assert.equal(s.ok, true);
  const n = J(env.api_sendAssignmentNotice(C1));
  assert.equal(n.ok, true); assert.equal(n.status, 'failed');
  assert.equal(J(env.api_getCase(C1)).record.caseStatus, 'เปิด');
  assert.equal(tab('NotifyLog').rows[1][4], 'FAILED');
  env.__mailFails = false;
  assert.equal(J(env.api_sendAssignmentNotice(C1)).status, 'sent');
});

run('viewer และผู้รับผิดชอบส่งแจ้งเตือนเองไม่ได้', () => {
  const { env } = setup({ notify: 'true' });
  env.api_saveCase(C1, { correctiveOwner: 'owner.x@mahidol.ac.th' }, req(), 0);
  env.__user = 'viewer1@mahidol.ac.th';
  assert.equal(J(env.api_sendAssignmentNotice(C1)).error, 'forbidden');
  env.__user = 'owner.x@mahidol.ac.th';
  assert.equal(J(env.api_sendAssignmentNotice(C1)).error, 'forbidden');
  assert.equal(env.__mails.length, 0);
});

run('ตั้งค่าคอลัมน์สถานะสรุปในชีตหลัก: ต่อท้าย ไม่แตะคอลัมน์เดิม รันซ้ำไม่เปลี่ยน', () => {
  const { env, mainSheet } = setup({ publicHeaders: false });
  const before = J(mainSheet.rows);
  const r = J(env.p11t_setupPublicHeaders_());
  assert.equal(r.ok, true); assert.equal(r.startCol, 35);
  assert.deepEqual(J(mainSheet.rows[0].slice(0, 34)), before[0]);
  assert.deepEqual(J(mainSheet.rows[0].slice(34)), ['สถานะติดตาม P-11', 'อัปเดตติดตามล่าสุด']);
  assert.equal(J(env.p11t_setupPublicHeaders_()).already, true);
});

run('atomic batch rejected: leaves Cases and AuditLog unchanged', () => {
 const {env, tab} = setup();
 env.__failBatchId='RESTR';
 assert.equal(env.api_saveCase(C1,{caseStatus:'เปิด'},req(),0).error,'write-unconfirmed');
 assert.equal(tab('Cases').getLastRow(),1);
 assert.equal(tab('AuditLog').getLastRow(),1);
});
run('lost receipt after commit: same request acknowledges without duplication', () => {
 const {env,tab} = setup();
 const id=req(); env.__loseReceiptId='RESTR';
 assert.equal(env.api_saveCase(C1,{caseStatus:'เปิด'},id,0).error,'write-unconfirmed');
 env.__loseReceiptId='';
 assert.equal(env.api_getCase(C1).publicWriteback,'pending');
 assert.equal(env.api_saveCase(C1,{caseStatus:'เปิด'},id,0).duplicate,true);
 assert.equal(tab('Cases').getLastRow(),2);
 assert.equal(tab('AuditLog').getLastRow(),2);
 assert.equal(env.api_saveCase(C1,{caseStatus:'ปิดงาน'},id,0).error,'request-conflict');
 env.__user='stranger@mahidol.ac.th';
 assert.equal(env.api_saveCase(C1,{caseStatus:'เปิด'},id,0).error,'forbidden');
});
run('summary failure leaves details saved; authorized retry updates summary only', () => {
 const {env,tab,mainSheet}=setup();
 const before=J(mainSheet.rows); env.__failBatchId='MAIN';
 const res=env.api_saveCase(C1,{caseStatus:'เปิด'},req(),0);
 assert.equal(res.ok,true); assert.equal(res.publicWriteback,'pending');
 assert.equal(env.api_getCase(C1).publicWriteback,'pending');
 assert.equal(env.api_getCase(C1).canSyncSummary,true);
 env.__user='viewer1@mahidol.ac.th';
 assert.equal(env.api_getCase(C1).canSyncSummary,false);
 assert.equal(env.api_syncSummary(C1).error,'forbidden');
 env.__user='editor1@mahidol.ac.th';
 assert.deepEqual(mainSheet.rows,before);
 env.__failBatchId='';
 assert.equal(env.api_syncSummary(C1).publicWriteback,'written');
 assert.equal(env.api_getCase(C1).publicWriteback,'written');
 assert.equal(env.__mails.length,0);
 assert.equal(tab('Cases').getLastRow(),2);
 assert.equal(tab('AuditLog').getLastRow(),2);
});
run('publish feature defaults off and does not write main sheet', () => {
 const {env,mainSheet}=setup({publish:''}); const before=J(mainSheet.rows);
 assert.equal(env.api_saveCase(C1,{caseStatus:'เปิด'},req(),0).publicWriteback,'disabled');
 assert.deepEqual(mainSheet.rows,before);
});
