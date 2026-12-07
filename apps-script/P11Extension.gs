/**
 * P11Extension.gs — ส่วนเสริมตาม OPPE-01-P-11 (ระยะที่ 1)
 *
 * วางเป็น "ไฟล์ใหม่" ในโปรเจกต์ Apps Script "ฟอร์มรายงานเหตุการณ์AI"
 * ไม่แทนที่ไฟล์เดิม ไม่แก้ doPost ส่วนบันทึกเดิม ไม่แก้ AI และไม่แก้อีเมลเดิม
 *
 * การทำงาน
 *  - ฟอร์มรุ่นใหม่ส่ง { data: <ข้อมูลเดิม>, p11: <ข้อมูลใหม่> }
 *    โค้ดเดิมอ่านเฉพาะ data จึงทำงานเหมือนเดิม
 *  - หลังโค้ดเดิมบันทึกแถวและสร้างรหัสเหตุการณ์ (คอลัมน์ AG) แล้ว
 *    ให้เรียก p11_afterSave(payload, incidentCode) หนึ่งบรรทัด (ดู README)
 *  - ฟังก์ชันนี้เขียนเฉพาะคอลัมน์ใหม่ต่อท้าย (หาโดยชื่อหัวคอลัมน์)
 *    ไม่แตะ A:AH ไม่เขียนทับช่องที่มีค่าแล้ว
 *  - ฟอร์มรุ่นเก่าที่ไม่ส่ง p11: ข้ามโดยไม่ทำอะไร
 *  - หากรหัสไม่พบหรือพบมากกว่า 1 แถว: หยุด ไม่เลือกแถวเอง และคืนค่า error
 *  - ข้อผิดพลาดของส่วนนี้ไม่ทำให้การบันทึกเดิมล้ม (ผู้เรียกครอบ try/catch)
 */

var P11_CONFIG = {
  // ใช้เมื่อสคริปต์ไม่ได้ผูกกับชีต (getActiveSpreadsheet คืน null)
  SPREADSHEET_ID: '1LD5AVbwLV2RplbUYNlzY529rkN41dgvvqcXzGjBFBW8',
  SHEET_NAME: 'รายงานเหตุการณ์',
  CODE_HEADER: 'รหัสเหตุการณ์',
  MAX_LEN: 500,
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
    assessment: ['เหตุทั่วไป', 'เข้าเกณฑ์แจ้งทันที', 'ยังไม่แน่ใจ'],
    causeStatus: ['ยังไม่ทราบ', 'มีข้อมูลเบื้องต้น'],
    areaReturnStatus: ['ไม่มีการกั้นหรือปิดพื้นที่', 'ยังไม่คืนพื้นที่', 'คืนพื้นที่แล้ว'],
    coshemStatus: ['ยังไม่ได้แจ้ง', 'แจ้งแล้ว รอตอบรับ', 'COSHEM รับเรื่องแล้ว']
  }
};

/** ทำความสะอาดข้อความ: ตัดอักขระควบคุม จำกัดความยาว กันสูตร */
function p11_clean_(v) {
  if (v === null || v === undefined) return '';
  var s = String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
  if (s.length > P11_CONFIG.MAX_LEN) s = s.substring(0, P11_CONFIG.MAX_LEN);
  if (/^[=+\-@]/.test(s)) s = "'" + s; // กันการตีความเป็นสูตร
  return s;
}

function p11_isDate_(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s); }
function p11_isTime_(s) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(s); }

/**
 * แปลง payload.p11 เป็นค่าตามหัวคอลัมน์ ตรวจค่าที่เลือกได้ตามรายการ
 * คืน { ok, values: {header: value}, reason }
 */
function p11_buildValues_(p11) {
  var A = P11_CONFIG.ALLOWED;
  var src = {};
  Object.keys(p11 || {}).forEach(function (k) { src[k] = p11_clean_(p11[k]); });

  if (p11.applicable === false) {
    // ประเภทที่ไม่ใช้ P-11 บันทึกเฉพาะเวอร์ชันฟอร์ม
    var onlyVer = {};
    onlyVer['เวอร์ชันฟอร์ม P-11'] = src.formVersion || 'unknown';
    return { ok: true, values: onlyVer };
  }

  var enumKeys = ['assessment', 'causeStatus', 'areaReturnStatus', 'coshemStatus'];
  for (var i = 0; i < enumKeys.length; i++) {
    var k = enumKeys[i];
    if (src[k] && A[k].indexOf(src[k]) === -1) {
      return { ok: false, reason: 'invalid-value:' + k };
    }
  }

  // คืนพื้นที่: บันทึกผู้ยืนยัน/วันเวลา/เงื่อนไข เฉพาะเมื่อ "คืนพื้นที่แล้ว" เท่านั้น
  if (src.areaReturnStatus !== 'คืนพื้นที่แล้ว') {
    src.areaConfirmer = ''; src.areaReturnDate = ''; src.areaReturnTime = ''; src.areaConditions = '';
  }
  src._areaReturnAt = '';
  if (src.areaReturnDate || src.areaReturnTime) {
    if (!p11_isDate_(src.areaReturnDate) || !p11_isTime_(src.areaReturnTime)) return { ok: false, reason: 'invalid-area-return-datetime' };
    src._areaReturnAt = src.areaReturnDate + ' ' + src.areaReturnTime;
  }

  // COSHEM: วันเวลา/ช่องทาง/ผู้รับ/อ้างอิง มีได้เฉพาะเมื่อแจ้งแล้ว
  var notified = src.coshemStatus === 'แจ้งแล้ว รอตอบรับ' || src.coshemStatus === 'COSHEM รับเรื่องแล้ว';
  if (!notified) {
    src.coshemDate = ''; src.coshemTime = ''; src.coshemChannel = ''; src.coshemReceiver = ''; src.coshemRef = '';
  }
  src._coshemAt = '';
  if (src.coshemDate || src.coshemTime) {
    if (!p11_isDate_(src.coshemDate) || !p11_isTime_(src.coshemTime)) return { ok: false, reason: 'invalid-coshem-datetime' };
    src._coshemAt = src.coshemDate + ' ' + src.coshemTime;
  }
  if (src.causeStatus !== 'มีข้อมูลเบื้องต้น') src.causeSource = '';

  var values = {};
  P11_CONFIG.NEW_HEADERS.forEach(function (h) { values[h.header] = src[h.key] || ''; });
  return { ok: true, values: values };
}

/**
 * เรียกหลังโค้ดเดิมบันทึกแถวและได้รหัสเหตุการณ์แล้ว
 * @param {Object} payload  ออบเจกต์ที่ parse จาก e.postData.contents ทั้งก้อน
 * @param {string} incidentCode  รหัสเหตุการณ์ที่โค้ดเดิมเขียนลงคอลัมน์ AG
 * @return {{ok:boolean, skipped?:string, reason?:string, row?:number}}
 */
function p11_afterSave(payload, incidentCode) {
  if (!payload || !payload.p11 || typeof payload.p11 !== 'object') {
    return { ok: true, skipped: 'no-p11' }; // ฟอร์มรุ่นเก่า
  }
  var code = String(incidentCode || '').trim();
  if (!code) return p11_fail_('missing-code', code);

  var p11 = payload.p11;
  var type = payload.data && payload.data.incidentType ? String(payload.data.incidentType) : '';
  if (P11_CONFIG.EXCLUDED_TYPES.indexOf(type) !== -1 && p11.applicable !== false) {
    p11 = { formVersion: p11.formVersion, applicable: false }; // ยึดประเภทเหตุจากข้อมูลเดิม
  }
  var built = p11_buildValues_(p11);
  if (!built.ok) return p11_fail_(built.reason, code);

  var sheet = p11_sheet_();
  if (!sheet) return p11_fail_('sheet-not-found', code);

  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); });

  var codeCols = [];
  headers.forEach(function (h, i) { if (h === P11_CONFIG.CODE_HEADER) codeCols.push(i + 1); });
  if (codeCols.length !== 1) return p11_fail_('code-header-not-unique', code);

  var targetCols = {};
  var headerNames = Object.keys(built.values);
  for (var i = 0; i < headerNames.length; i++) {
    var hn = headerNames[i];
    var idx = [];
    headers.forEach(function (h, j) { if (h === hn) idx.push(j + 1); });
    if (idx.length !== 1) return p11_fail_('header-missing-or-duplicate:' + hn, code);
    targetCols[hn] = idx[0];
  }

  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return p11_fail_('code-not-found', code);
  var codes = sheet.getRange(2, codeCols[0], lastRow - 1, 1).getValues();
  var rows = [];
  for (var r = 0; r < codes.length; r++) {
    if (String(codes[r][0]).trim() === code) rows.push(r + 2);
  }
  if (rows.length === 0) return p11_fail_('code-not-found', code);
  if (rows.length > 1) return p11_fail_('code-duplicate', code);
  var row = rows[0];

  // ห้ามเขียนทับ: ทุกช่องเป้าหมายต้องว่าง
  for (var k = 0; k < headerNames.length; k++) {
    var cell = sheet.getRange(row, targetCols[headerNames[k]]);
    if (String(cell.getValue()).trim() !== '') return p11_fail_('target-not-empty:' + headerNames[k], code);
  }
  for (var m = 0; m < headerNames.length; m++) {
    var v = built.values[headerNames[m]];
    if (v === '') continue;
    var c = sheet.getRange(row, targetCols[headerNames[m]]);
    c.setNumberFormat('@'); // เก็บเป็นข้อความ ไม่ให้ชีตแปลงวันเวลาเอง
    c.setValue(v);
  }
  return { ok: true, row: row };
}

function p11_sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(P11_CONFIG.SPREADSHEET_ID);
  return ss.getSheetByName(P11_CONFIG.SHEET_NAME);
}

function p11_fail_(reason, code) {
  console.warn('P11 not saved: ' + reason + ' code=' + code);
  return { ok: false, reason: reason };
}

/**
 * ตรวจอย่างเดียว ไม่เขียนอะไร — ให้เจ้าของบัญชีกด Run ดูผลใน Execution log ก่อนตั้งค่า
 */
function p11_checkSetup() {
  var r = p11_inspect_();
  console.log(JSON.stringify(r, null, 2));
  return r;
}

/**
 * ตั้งหัวคอลัมน์ใหม่ต่อท้าย AH (ครั้งเดียว) — เจ้าของบัญชีกด Run เองหลังอนุมัติ
 * ไม่แตะ A:AH ไม่ย้ายคอลัมน์ ไม่เติมข้อมูลย้อนหลัง
 */
function p11_setupHeaders() {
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
    var data = sheet.getRange(2, startCol, lastRow - 1, avail).getValues();
    for (var r = 0; r < data.length; r++) for (var c = 0; c < data[r].length; c++) {
      if (String(data[r][c]).trim() !== '') return { ok: false, reason: 'target-columns-have-data', row: r + 2, col: startCol + c };
    }
  }
  return { ok: true, alreadySetUp: false, startCol: startCol, willAddColumns: Math.max(0, startCol + n - 1 - maxCols) };
}
