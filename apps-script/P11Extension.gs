/** P‑11 optional, controlled intake fields. Prepare them before the one legacy append. */

var P11_CONFIG = {
  // ใช้เมื่อสคริปต์ไม่ได้ผูกกับชีต (getActiveSpreadsheet คืน null)
  SPREADSHEET_ID: '1LD5AVbwLV2RplbUYNlzY529rkN41dgvvqcXzGjBFBW8',
  SHEET_NAME: 'รายงานเหตุการณ์',
  CODE_HEADER: 'รหัสเหตุการณ์',
  EXCLUDED_TYPES: ['บังคับล้อ', 'ปรับ รปภ.'],

  // หัวคอลัมน์เดิม A:AH ที่ต้องตรงทุกตัวก่อนตั้งค่าคอลัมน์ใหม่
  EXPECTED_ORIGINAL_HEADERS: [
    'วันเวลาที่บันทึก', 'ชื่อผู้รายงาน', 'เบอร์โทรผู้รายงาน', 'ชื่อผู้แจ้ง', 'เบอร์โทรผู้แจ้ง',
    'ช่องทางรับแจ้ง', 'ประเภทผู้แจ้ง', 'หน่วยงานที่แจ้ง', 'วันที่เกิดเหตุ', 'เวลาเกิดเหตุ',
    'เวลาได้รับแจ้ง', 'เวลาเข้าถึงที่เกิดเหตุ', 'สถานที่เกิดเหตุ', 'พิกัด (Lat, Lng)', 'ประเภทเหตุการณ์',
    'พาหนะคันที่ 1', 'ประเภทผู้ขับขี่คันที่ 1', 'คู่กรณี/พาหนะคันที่ 2', 'ประเภทผู้ขับขี่คันที่ 2',
    'การเสียหายของทรัพย์สิน', 'รายละเอียดทรัพย์สินเสียหาย', 'การมีผู้บาดเจ็บ/ผู้ป่วย', 'จำนวนคนเจ็บ/ป่วย',
    'รายละเอียดผู้บาดเจ็บ/ป่วยทั้งหมด', 'สาเหตุของเหตุการณ์', 'วิธีการเคลื่อนย้าย', 'ส่งต่อสถานพยาบาลปลายทาง',
    'เวลาที่รถบริการเข้าถึง', 'เวลาที่ส่งถึงสถานพยาบาล', 'รายละเอียดเหตุการณ์เพิ่มเติม', 'ลิงก์รูปภาพเหตุการณ์',
    'ข้อมูลสรุป KPI', 'รหัสเหตุการณ์', 'AI สรุปรายงาน'
  ],

  // คอลัมน์ใหม่ต่อท้าย (AI:AX) — ลำดับนี้ใช้ตอนตั้งหัวคอลัมน์ครั้งแรกเท่านั้น
  // การเขียนข้อมูลหาคอลัมน์จากชื่อหัว ไม่ใช้ตำแหน่ง
  NEW_HEADERS: [
    { header: 'ผลประเมินเบื้องต้น P-11', key: 'assessment' },
    { header: 'สถานะข้อมูลสาเหตุ', key: 'causeStatus' },
    { header: 'ที่มาของข้อมูลสาเหตุ', key: 'causeSource' },
    { header: 'การดำเนินการเบื้องต้น', key: 'actionTaken' },
    { header: 'หน่วยงานที่ประสาน', key: 'coordinated' },
    { header: 'ข้อจำกัด/อันตรายคงเหลือ', key: 'constraints' },
    { header: 'สถานะการคืนพื้นที่', key: 'areaReturnStatus' },
    { header: 'ผู้ยืนยันการคืนพื้นที่ (ตำแหน่ง/หน่วยงาน)', key: 'areaConfirmer' },
    { header: 'วันเวลาคืนพื้นที่', key: '_areaReturnAt' },
    { header: 'เงื่อนไขการคืนพื้นที่', key: 'areaConditions' },
    { header: 'สถานะการแจ้ง COSHEM', key: 'coshemStatus' },
    { header: 'วันเวลาแจ้ง COSHEM', key: '_coshemAt' },
    { header: 'ช่องทางแจ้ง COSHEM', key: 'coshemChannel' },
    { header: 'หน่วยงาน/ผู้รับเรื่อง COSHEM', key: 'coshemReceiver' },
    { header: 'เลขอ้างอิง/หลักฐานตอบรับ COSHEM', key: 'coshemRef' },
    { header: 'เวอร์ชันฟอร์ม P-11', key: 'formVersion' }
  ],

  ALLOWED: {
    causeSource: ["ผู้แจ้ง","ผู้ประสบเหตุ","ผู้เห็นเหตุการณ์","เจ้าหน้าที่ที่ตรวจพบ","กล้องวงจรปิด","หลายแหล่ง"],
    actionTaken: ["ปฐมพยาบาลเบื้องต้น","กั้นพื้นที่","จัดการจราจร","ประสานรถพยาบาล","ช่วยเหลือและกั้นพื้นที่","ดำเนินการหลายอย่าง","ไม่ได้ดำเนินการ"],
    coordinated: ["ไม่ได้ประสาน","ศูนย์ศาลายา","หน่วยงานเจ้าของพื้นที่","งานอาคารหรือช่าง","หน่วยแพทย์ฉุกเฉิน","COSHEM","หลายหน่วยงาน"],
    constraints: ["ไม่มีข้อจำกัดที่ทราบ","ยังมีอันตรายคงเหลือ","รอหน่วยงานตรวจสอบ"],
    areaConfirmer: ["เจ้าของพื้นที่","หัวหน้างาน","เจ้าหน้าที่เทคนิค","หน่วยงานผู้รับผิดชอบ"],
    areaConditions: ["ไม่มีเงื่อนไขเพิ่มเติม","เปิดใช้บางส่วน","เปิดใช้โดยมีมาตรการควบคุม","เฝ้าระวังต่อ"],
    coshemChannel: ["โทรศัพท์","อีเมล","LINE","แจ้งด้วยตนเอง","ช่องทางอื่นที่กำหนด"],
    assessment: ['เหตุทั่วไป', 'เข้าเกณฑ์แจ้งทันที', 'ยังไม่แน่ใจ'],
    causeStatus: ['ยังไม่ทราบ', 'มีข้อมูลเบื้องต้น'],
    areaReturnStatus: ['ไม่มีการกั้นหรือปิดพื้นที่', 'ยังไม่คืนพื้นที่', 'คืนพื้นที่แล้ว'],
    coshemStatus: ['ยังไม่ได้แจ้ง', 'แจ้งแล้ว รอตอบรับ', 'COSHEM รับเรื่องแล้ว']
  }
};

// ชีตเดิมอ่านได้ผ่านลิงก์: ให้เขียนเฉพาะค่าควบคุมและวันเวลา
// รายละเอียดอิสระต้องใช้พื้นที่จำกัดสิทธิ์และเชื่อมด้วยรหัสเหตุการณ์เดิม
function p11_buildValues_(src, type) {
  if (!src || typeof src !== 'object' || Array.isArray(src) ||
      src.formVersion !== 'p11-phase1-2026-12') return { ok: false, reason: 'invalid-payload' };
  if (P11_CONFIG.EXCLUDED_TYPES.indexOf(type) !== -1) return { ok: true, skipped: 'excluded-type' };
  if (src.applicable !== true) return { ok: false, reason: 'invalid-applicability' };

  var safe = { formVersion: src.formVersion };
  var enums = Object.keys(P11_CONFIG.ALLOWED);
  for (var i = 0; i < enums.length; i++) {
    var k = enums[i], v = src[k];
    if (v === '' || v == null) continue;
    if (P11_CONFIG.ALLOWED[k].indexOf(v) === -1) return { ok: false, reason: 'invalid-selection' };
    safe[k] = v;
  }
  if (safe.causeStatus !== 'มีข้อมูลเบื้องต้น') delete safe.causeSource;
  if (safe.areaReturnStatus === 'คืนพื้นที่แล้ว') {
    safe._areaReturnAt = p11_datetime_(src.areaReturnDate, src.areaReturnTime);
    if ((src.areaReturnDate || src.areaReturnTime) && !safe._areaReturnAt) return { ok: false, reason: 'invalid-area-datetime' };
  } else {
    delete safe.areaConfirmer;
    delete safe.areaConditions;
  }
  if (safe.coshemStatus && safe.coshemStatus !== 'ยังไม่ได้แจ้ง') {
    safe._coshemAt = p11_datetime_(src.coshemDate, src.coshemTime);
    if ((src.coshemDate || src.coshemTime) && !safe._coshemAt) return { ok: false, reason: 'invalid-coshem-datetime' };
  } else {
    delete safe.coshemChannel;
  }
  if (!Object.keys(safe).some(function(k) { return k !== 'formVersion' && safe[k]; })) {
    return { ok: true, skipped: 'no-values' };
  }
  return { ok: true, values: P11_CONFIG.NEW_HEADERS.map(function(h) { return safe[h.key] || ''; }) };
}

function p11_datetime_(d, t) {
  if (typeof d !== 'string' || typeof t !== 'string' ||
      !/^20\d\d-\d\d-\d\d$/.test(d) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) return '';
  var date = new Date(d + 'T00:00:00Z');
  return !isNaN(date.getTime()) && date.toISOString().slice(0, 10) === d ? d + ' ' + t : '';
}

function p11_prepareAppend_(sheet, payload, type) {
  if (!payload || !Object.prototype.hasOwnProperty.call(payload, 'p11')) return {status: 'skipped'};
  try {
    var built = p11_buildValues_(payload.p11, type);
    if (!built.ok) return p11_fail_(built.reason);
    if (built.skipped) return {status:'skipped'};
    var expected = P11_CONFIG.EXPECTED_ORIGINAL_HEADERS.concat(P11_CONFIG.NEW_HEADERS.map(function(h){return h.header;}));
    if (sheet.getMaxColumns() < expected.length) return p11_fail_('headers-missing');
    var header = sheet.getRange(1,1,1,Math.max(expected.length,sheet.getLastColumn()));
    var values = header.getDisplayValues()[0];
    var formulas = header.getFormulas()[0];
    if (!expected.every(function(h,i){return h === String(values[i]).trim() && !formulas[i];}) ||
        values.slice(expected.length).some(function(h){return expected.indexOf(String(h).trim()) >=0;})) {
      return p11_fail_('headers-changed-or-duplicate');
    }
    return {status:'ready', values:built.values};
  } catch (err) { return p11_fail_('schema-unconfirmed'); }
}

function p11_sheet_() {
  return p11IncidentSheet_(SpreadsheetApp.openById(P11_CONFIG.SPREADSHEET_ID), 480256005);
}

function p11_fail_(reason) {
  console.warn('P11 not confirmed: ' + reason);
  return { ok: false, status: 'unconfirmed', reason: reason };
}

/**
 * ตรวจอย่างเดียว ไม่เขียนอะไร — ให้เจ้าของบัญชีกด Run ดูผลใน Execution log ก่อนตั้งค่า
 */
function p11_checkSetup_() {
  var r = p11_inspect_();
  console.log(JSON.stringify(r, null, 2));
  return r;
}

/**
 * ตั้งหัวคอลัมน์ใหม่ต่อท้าย AH (ครั้งเดียว) — เจ้าของบัญชีกด Run เองหลังอนุมัติ
 * ไม่แตะ A:AH ไม่ย้ายคอลัมน์ ไม่เติมข้อมูลย้อนหลัง
 */
function p11_setupHeaders_() {
  var r = p11_inspect_();
  if (!r.ok) { console.log(JSON.stringify(r, null, 2)); return r; }
  if (r.alreadySetUp) { console.log('ตั้งค่าไว้แล้ว ไม่เปลี่ยนแปลง'); return r; }
  var sheet = p11_sheet_();
  var startCol = P11_CONFIG.EXPECTED_ORIGINAL_HEADERS.length + 1; // AI
  var n = P11_CONFIG.NEW_HEADERS.length;
  var needCols = startCol + n - 1;
  if (sheet.getMaxColumns() < needCols) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), needCols - sheet.getMaxColumns());
  }
  sheet.getRange(1, startCol, 1, n).setValues([P11_CONFIG.NEW_HEADERS.map(function (h) { return h.header; })]);
  var done = { ok: true, wroteHeadersFromColumn: startCol, count: n };
  console.log(JSON.stringify(done));
  return done;
}

function p11_inspect_() {
  var sheet = p11_sheet_();
  if (!sheet) return { ok: false, reason: 'sheet-not-found' };
  var orig = P11_CONFIG.EXPECTED_ORIGINAL_HEADERS;
  var have = sheet.getRange(1, 1, 1, orig.length).getValues()[0].map(function (h) { return String(h).trim(); });
  var mismatch = [];
  for (var i = 0; i < orig.length; i++) if (have[i] !== orig[i]) mismatch.push({ col: i + 1, expected: orig[i], found: have[i] });
  if (mismatch.length) return { ok: false, reason: 'original-headers-changed', mismatch: mismatch };

  var startCol = orig.length + 1;
  var n = P11_CONFIG.NEW_HEADERS.length;
  var maxCols = sheet.getMaxColumns();
  var avail = Math.max(0, Math.min(n, maxCols - startCol + 1));
  var newHeaderNow = avail ? sheet.getRange(1, startCol, 1, avail).getValues()[0].map(function (h) { return String(h).trim(); }) : [];
  var want = P11_CONFIG.NEW_HEADERS.map(function (h) { return h.header; });
  if (avail === n && newHeaderNow.join('|') === want.join('|')) return { ok: true, alreadySetUp: true };
  if (newHeaderNow.some(function (h) { return h !== ''; })) return { ok: false, reason: 'target-header-cells-not-empty', found: newHeaderNow };

  var lastRow = sheet.getLastRow();
  if (avail && lastRow >= 2) {
    var existing = sheet.getRange(2, startCol, lastRow - 1, avail);
    var data = existing.getValues(), formulas = existing.getFormulas();
    for (var r = 0; r < data.length; r++) for (var c = 0; c < data[r].length; c++) {
      if (String(data[r][c]).trim() !== '' || formulas[r][c]) return { ok: false, reason: 'target-columns-have-data', row: r + 2, col: startCol + c };
    }
  }
  return { ok: true, alreadySetUp: false, startCol: startCol, willAddColumns: Math.max(0, startCol + n - 1 - maxCols) };
}
