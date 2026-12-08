/**
 * OPPE-01-P-11 ระยะที่ 2 — หน้าติดตามสำหรับเจ้าหน้าที่ (โปรเจกต์ Apps Script แยกใหม่)
 *
 * ติดตั้งเป็นโปรเจกต์ standalone แยกจาก "ฟอร์มรายงานเหตุการณ์AI" ไม่แตะ deployment เดิม
 * Deploy เป็น Web app: Execute as = Me (เจ้าของ), Who has access = Anyone within Mahidol University
 *
 * หลักการ
 *  - ตรวจตัวตนและสิทธิ์ที่เซิร์ฟเวอร์ทุกครั้ง (Session.getActiveUser + ตาราง ACL ในชีตจำกัดสิทธิ์)
 *  - หาเหตุด้วยรหัสเหตุการณ์เดิมเท่านั้น ไม่พบหรือพบซ้ำ = หยุดและแจ้ง error ไม่เลือกแถวเอง
 *  - ข้อมูลติดตามทั้งหมดเก็บในสเปรดชีตจำกัดสิทธิ์ (ไม่แชร์ด้วยลิงก์) ไม่ใช่แท็บหรือคอลัมน์ซ่อนในชีตหลัก
 *  - เขียนกลับชีตหลักเฉพาะสถานะสรุปที่เปิดเผยได้ 2 ช่อง
 *  - บันทึกทุกการแก้ไขลง AuditLog (ใคร แก้อะไร เมื่อไร ค่าเดิม/ค่าใหม่)
 *  - อีเมลมอบหมายงาน: ปิดไว้ (NOTIFY_ENABLED != 'true') ส่งเฉพาะรหัสเหตุและลิงก์ กันส่งซ้ำ แยกผลจากการบันทึก
 *
 * Script Properties ที่ต้องตั้ง (เจ้าของบัญชีตั้งเอง):
 *   MAIN_SPREADSHEET_ID        ชีตหลัก (รายงานเหตุการณ์)
 *   RESTRICTED_SPREADSHEET_ID  สเปรดชีตจำกัดสิทธิ์ที่สร้างใหม่ ไม่แชร์ด้วยลิงก์
 *   TRACKING_URL               URL /exec ของเว็บแอปนี้
 *   ALLOWED_DOMAIN             mahidol.ac.th
 *   NOTIFY_ENABLED             false  (เปิดเป็น true หลังยืนยันผู้รับและข้อความแล้วเท่านั้น)
 */

var P11T = {
  MAIN_SHEET_NAME: 'รายงานเหตุการณ์',
  MAIN_HEADERS: { code: 'รหัสเหตุการณ์', incidentDate: 'วันที่เกิดเหตุ', type: 'ประเภทเหตุการณ์', location: 'สถานที่เกิดเหตุ' },
  PUBLIC_HEADERS: { status: 'สถานะติดตาม P-11', updated: 'อัปเดตติดตามล่าสุด' },
  TABS: { ACL: 'ACL', CASES: 'Cases', AUDIT: 'AuditLog', NOTIFY: 'NotifyLog' },
  ACL_HEADERS: ['email', 'role', 'active', 'note'],
  AUDIT_HEADERS: ['timestamp', 'user', 'code', 'field', 'oldValue', 'newValue', 'requestId'],
  NOTIFY_HEADERS: ['timestamp', 'idempotencyKey', 'code', 'to', 'status', 'error', 'byUser'],
  ROLES: ['viewer', 'editor', 'admin'],
  MAX_LEN: 1000
};

// นิยามช่องข้อมูลติดตาม: group, type, allowed values, ใครแก้ได้ (editor = editor/admin, owner = ผู้รับผิดชอบที่ได้รับมอบหมายด้วย)
var P11T_FIELDS = [
  { key: 'caseStatus', group: 'ภาพรวม', label: 'สถานะงานติดตาม', type: 'enum', values: ['เปิด', 'อยู่ระหว่างดำเนินการ', 'รอผลตรวจประสิทธิผล', 'ปิดงาน'], edit: 'editor' },
  { key: 'tasCoordinationStatus', group: 'ภาพรวม', label: 'การประสานงานของ TAS', type: 'enum', values: ['ยังไม่เริ่ม', 'กำลังประสาน', 'ประสานครบแล้ว'], edit: 'editor' },
  { key: 'investigationLead', group: 'การสอบสวน', label: 'ผู้นำการสอบสวน', type: 'enum', values: ['ยังไม่กำหนด', 'COSHEM', 'TAS ร่วมกับเจ้าของพื้นที่', 'หน่วยงานเจ้าของเรื่อง'], edit: 'editor' },
  { key: 'investigationStatus', group: 'การสอบสวน', label: 'สถานะการสอบสวน', type: 'enum', values: ['ยังไม่เริ่ม', 'อยู่ระหว่างสอบสวน', 'ได้ผลสอบสวนแล้ว', 'ไม่ต้องสอบสวน'], edit: 'editor' },

  { key: 'coshemSentAt', group: 'COSHEM', label: 'วันเวลาส่งเรื่อง COSHEM', type: 'datetime', edit: 'editor' },
  { key: 'coshemRef', group: 'COSHEM', label: 'เลขอ้างอิง COSHEM', type: 'text', edit: 'editor' },
  { key: 'coshemReceipt', group: 'COSHEM', label: 'สถานะฝั่ง COSHEM', type: 'enum', values: ['ส่งแล้ว รอตอบรับ', 'รับเรื่องแล้ว', 'อยู่ระหว่างสอบสวน', 'ได้รับผลสอบสวนแล้ว', 'COSHEM แจ้งไม่สอบสวน'], edit: 'editor' },
  { key: 'coshemEvidenceRef', group: 'COSHEM', label: 'หลักฐานการส่ง/ตอบรับ COSHEM', type: 'ref', edit: 'editor' },

  { key: 'eofficeSentAt', group: 'eOffice', label: 'วันเวลานำส่ง eOffice', type: 'datetime', edit: 'editor' },
  { key: 'eofficeRef', group: 'eOffice', label: 'เลขอ้างอิง eOffice', type: 'text', edit: 'editor' },
  { key: 'eofficeReceipt', group: 'eOffice', label: 'สถานะ eOffice', type: 'enum', values: ['ส่งแล้ว รอรับเรื่อง', 'รับเรื่องแล้ว'], edit: 'editor' },
  { key: 'eofficeEvidenceRef', group: 'eOffice', label: 'หลักฐานการนำส่ง eOffice', type: 'ref', edit: 'editor' },

  { key: 'correctiveOwner', group: 'การแก้ไข', label: 'ผู้รับผิดชอบการแก้ไข (อีเมลมหิดล)', type: 'email', edit: 'editor' },
  { key: 'correctiveDue', group: 'การแก้ไข', label: 'กำหนดเสร็จ', type: 'date', edit: 'editor' },
  { key: 'correctiveStatus', group: 'การแก้ไข', label: 'สถานะการแก้ไข', type: 'enum', values: ['ยังไม่กำหนด', 'กำหนดมาตรการแล้ว', 'แจ้งซ่อมแล้ว', 'อยู่ระหว่างแก้ไข', 'แก้ไขแล้ว รอตรวจผล', 'แก้ไขแล้ว'], edit: 'owner' },
  { key: 'correctiveAction', group: 'การแก้ไข', label: 'มาตรการแก้ไข', type: 'text', edit: 'owner' },
  { key: 'repairTicket', group: 'การแก้ไข', label: 'เลขใบแจ้งซ่อม', type: 'text', edit: 'owner' },
  { key: 'effectivenessResult', group: 'การแก้ไข', label: 'ผลตรวจประสิทธิผล', type: 'enum', values: ['ได้ผล', 'ไม่ได้ผล ต้องแก้ไขเพิ่ม'], edit: 'editor' },
  { key: 'effectivenessNote', group: 'การแก้ไข', label: 'บันทึกผลตรวจประสิทธิผล', type: 'text', edit: 'editor' },

  { key: 'investigationReportRef', group: 'หลักฐาน', label: 'รายงานการสอบสวน', type: 'ref', edit: 'owner' },
  { key: 'witnessRecordRef', group: 'หลักฐาน', label: 'บันทึกพยาน (เก็บเฉพาะที่นี่)', type: 'ref', edit: 'editor' },
  { key: 'riskRegisterRef', group: 'หลักฐาน', label: 'ทะเบียนความเสี่ยง', type: 'ref', edit: 'owner' },
  { key: 'safetyAlertRef', group: 'หลักฐาน', label: 'Safety Alert', type: 'ref', edit: 'editor' },
  { key: 'managementReviewRef', group: 'หลักฐาน', label: 'การทบทวนฝ่ายบริหาร', type: 'ref', edit: 'editor' },
  { key: 'restrictedNotes', group: 'หลักฐาน', label: 'บันทึกจำกัดสิทธิ์ (ชื่อพยาน ข้อมูลสุขภาพ ฯลฯ)', type: 'text', edit: 'editor' }
];

var P11T_SYSTEM_COLS = ['code', 'version', 'assignmentVersion', 'createdAt', 'updatedAt', 'updatedBy'];

// ---------------------------------------------------------------- web app
function doGet(e) {
  var user = p11t_user_();
  if (!user) return HtmlService.createHtmlOutput('<p>ต้องลงชื่อเข้าใช้ด้วยบัญชีมหาวิทยาลัยมหิดล</p>').setTitle('ไม่มีสิทธิ์');
  var t = HtmlService.createTemplateFromFile('Tracking');
  t.initialCode = (e && e.parameter && e.parameter.code) ? String(e.parameter.code).slice(0, 40) : '';
  return t.evaluate().setTitle('ติดตามอุบัติการณ์ OPPE-01-P-11').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function p11t_props_() {
  var p = PropertiesService.getScriptProperties();
  var get = function (k) { var v = p.getProperty(k); return v == null ? '' : String(v); };
  return {
    mainId: get('MAIN_SPREADSHEET_ID'), restrictedId: get('RESTRICTED_SPREADSHEET_ID'),
    trackingUrl: get('TRACKING_URL'), domain: (get('ALLOWED_DOMAIN') || 'mahidol.ac.th').toLowerCase(),
    notifyEnabled: get('NOTIFY_ENABLED') === 'true',
    publishSummary: get('PUBLISH_SUMMARY') === 'true'
  };
}

function p11t_user_() {
  var email = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();
  var domain = p11t_props_().domain;
  if (!email || email.slice(-(domain.length + 1)) !== '@' + domain) return '';
  return email;
}

function p11t_err_(code, message) { var e = new Error(message); e.p11Code = code; return e; }

function p11t_restricted_() {
  var cfg = p11t_props_();
  if (cfg.restrictedId && cfg.restrictedId === cfg.mainId) throw p11t_err_('invalid-config', 'ต้องใช้ไฟล์จำกัดสิทธิ์แยกจากชีตหลัก');
  if (!cfg.restrictedId) throw p11t_err_('not-configured', 'ยังไม่ได้ตั้งค่าสเปรดชีตจำกัดสิทธิ์');
  // ต้องไม่แชร์ด้วยลิงก์หรือทั้งโดเมน
  var access = String(DriveApp.getFileById(cfg.restrictedId).getSharingAccess());
  if (access !== 'PRIVATE') throw p11t_err_('restricted-shared', 'สเปรดชีตจำกัดสิทธิ์ถูกแชร์ด้วยลิงก์หรือทั้งโดเมน (' + access + ') หยุดทำงานเพื่อป้องกันข้อมูลรั่ว');
  return SpreadsheetApp.openById(cfg.restrictedId);
}

function p11t_tab_(ss, name) {
  var sh = ss.getSheetByName(name);
  if (!sh) throw p11t_err_('not-configured', 'ไม่พบแท็บ ' + name + ' ในสเปรดชีตจำกัดสิทธิ์ (ให้รัน p11t_setupRestricted)');
  return sh;
}

function p11t_rows_(sh) {
  var lastRow = sh.getLastRow(), lastCol = sh.getLastColumn();
  if (lastRow < 1 || lastCol < 1) return { header: [], rows: [] };
  var v = sh.getRange(1, 1, lastRow, lastCol).getValues();
  return { header: v[0].map(function (h) { return String(h).trim(); }), rows: v.slice(1) };
}

/** สิทธิ์จาก ACL: คืน 'viewer' | 'editor' | 'admin' | '' */
function p11t_aclRole_(rss, email) {
  var t = p11t_rows_(p11t_tab_(rss, P11T.TABS.ACL));
  var iE = t.header.indexOf('email'), iR = t.header.indexOf('role'), iA = t.header.indexOf('active');
  var hits = t.rows.filter(function (r) {
    return String(r[iE]).trim().toLowerCase() === email && (r[iA] === true || String(r[iA]).toUpperCase() === 'TRUE');
  });
  if (hits.length !== 1) return ''; // ไม่มี หรือซ้ำ = ไม่ให้สิทธิ์
  var role = String(hits[0][iR]).trim().toLowerCase();
  return P11T.ROLES.indexOf(role) !== -1 ? role : '';
}

// ---------------------------------------------------------------- main sheet (read by code)
function p11t_mainRow_(code) {
  var cfg = p11t_props_();
  var sh = SpreadsheetApp.openById(cfg.mainId).getSheetByName(P11T.MAIN_SHEET_NAME);
  if (!sh) throw p11t_err_('not-configured', 'ไม่พบแท็บรายงานเหตุการณ์');
  var t = p11t_rows_(sh);
  var idx = {};
  Object.keys(P11T.MAIN_HEADERS).forEach(function (k) {
    var hits = []; t.header.forEach(function (h, i) { if (h === P11T.MAIN_HEADERS[k]) hits.push(i); });
    if (hits.length !== 1) throw p11t_err_('main-header', 'หัวคอลัมน์ "' + P11T.MAIN_HEADERS[k] + '" ไม่พบหรือซ้ำในชีตหลัก');
    idx[k] = hits[0];
  });
  var matches = [];
  t.rows.forEach(function (r, i) { if (String(r[idx.code]).trim() === code) matches.push(i); });
  if (matches.length === 0) throw p11t_err_('code-not-found', 'ไม่พบรหัสเหตุการณ์ ' + code);
  if (matches.length > 1) throw p11t_err_('code-duplicate', 'รหัสเหตุการณ์ ' + code + ' ซ้ำ ' + matches.length + ' แถว ระบบไม่เลือกแถวให้ กรุณาแจ้งผู้ดูแลตรวจชีต');
  var r = t.rows[matches[0]];
  var fmt = function (v) { return v instanceof Date ? Utilities.formatDate(v, 'Asia/Bangkok', 'yyyy-MM-dd') : String(v); };
  return {
    sheet: sh, header: t.header, rowNumber: matches[0] + 2,
    summary: { code: code, incidentDate: fmt(r[idx.incidentDate]), type: String(r[idx.type]), location: String(r[idx.location]) }
  };
}

// ---------------------------------------------------------------- cases (restricted)
function p11t_caseCols_() { return P11T_SYSTEM_COLS.concat(P11T_FIELDS.map(function (f) { return f.key; })); }

function p11t_findCase_(rss, code) {
  var sh = p11t_tab_(rss, P11T.TABS.CASES);
  var t = p11t_rows_(sh);
  var cols = p11t_caseCols_();
  if (t.header.join('|') !== cols.join('|')) throw p11t_err_('not-configured', 'หัวคอลัมน์แท็บ Cases ไม่ตรงกับที่ระบบต้องการ (ให้รัน p11t_setupRestricted)');
  var hits = [];
  t.rows.forEach(function (r, i) { if (String(r[0]).trim() === code) hits.push(i); });
  if (hits.length > 1) throw p11t_err_('case-duplicate', 'พบงานติดตามรหัส ' + code + ' ซ้ำในแท็บ Cases');
  var rec = {};
  if (hits.length === 1) {
    cols.forEach(function (c, j) {
      var v = t.rows[hits[0]][j];
      rec[c] = v instanceof Date ? Utilities.formatDate(v, 'Asia/Bangkok', 'yyyy-MM-dd HH:mm') : String(v);
    });
    rec.version = Number(rec.version) || 0;
    rec.assignmentVersion = Number(rec.assignmentVersion) || 0;
  }
  return { sheet: sh, rowNumber: hits.length ? hits[0] + 2 : 0, record: hits.length ? rec : null };
}

function p11t_effectiveRole_(aclRole, email, rec) {
  if (aclRole) return aclRole;
  if (rec && rec.correctiveOwner && String(rec.correctiveOwner).toLowerCase() === email) return 'owner';
  return '';
}

function p11t_canEdit_(role, field) {
  if (role === 'admin' || role === 'editor') return true;
  if (role === 'owner') return field.edit === 'owner';
  return false;
}

function p11t_visibleRecord_(role, rec) {
  // ผู้รับผิดชอบที่ไม่ได้อยู่ใน ACL ไม่เห็นบันทึกจำกัดสิทธิ์และบันทึกพยาน
  var out = {};
  if (!rec) return out;
  Object.keys(rec).forEach(function (k) {
    if (role === 'owner' && (k === 'restrictedNotes' || k === 'witnessRecordRef')) return;
    out[k] = rec[k];
  });
  return out;
}

// ---------------------------------------------------------------- validation
function p11t_clean_(v) {
  var s = String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (s.length > P11T.MAX_LEN) throw p11t_err_('too-long', 'ข้อความยาวเกิน ' + P11T.MAX_LEN + ' ตัวอักษร');
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function p11t_validate_(field, value, domain) {
  if (value === '') return '';
  switch (field.type) {
    case 'enum':
      if (field.values.indexOf(value) === -1) throw p11t_err_('invalid-value', field.label + ': ค่าไม่อยู่ในรายการ');
      return value;
    case 'date':
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw p11t_err_('invalid-value', field.label + ': รูปแบบวันที่ต้องเป็น YYYY-MM-DD');
      return value;
    case 'datetime':
      if (!/^\d{4}-\d{2}-\d{2} ([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw p11t_err_('invalid-value', field.label + ': รูปแบบต้องเป็น YYYY-MM-DD HH:MM');
      return value;
    case 'email':
      var v = value.toLowerCase();
      if (!/^[^@\s]+@[^@\s]+$/.test(v) || v.slice(-(domain.length + 1)) !== '@' + domain) throw p11t_err_('invalid-value', field.label + ': ต้องเป็นอีเมล @' + domain);
      return v;
    default:
      return value;
  }
}

/** กติกาปิดงาน: การแจ้งซ่อมอย่างเดียวไม่พอ */
function p11t_closeCheck_(rec) {
  if (rec.caseStatus !== 'ปิดงาน') return '';
  if (rec.correctiveStatus !== 'แก้ไขแล้ว') return 'ปิดงานไม่ได้: สถานะการแก้ไขต้องเป็น "แก้ไขแล้ว" (การแจ้งซ่อมยังไม่ถือว่าแก้ไขเสร็จ)';
  if (rec.effectivenessResult !== 'ได้ผล') return 'ปิดงานไม่ได้: ต้องบันทึกผลตรวจประสิทธิผลเป็น "ได้ผล"';
  if (rec.investigationLead === 'COSHEM' && ['ได้รับผลสอบสวนแล้ว', 'COSHEM แจ้งไม่สอบสวน'].indexOf(rec.coshemReceipt) === -1) {
    return 'ปิดงานไม่ได้: COSHEM เป็นผู้นำการสอบสวน ต้องได้รับผลสอบสวนหรือ COSHEM แจ้งไม่สอบสวนก่อน';
  }
  return '';
}

// ---------------------------------------------------------------- API (google.script.run)
function p11t_wrap_(fn) {
  try { return fn(); }
  catch (err) {
    if (err && err.p11Code) return { ok: false, error: err.p11Code, message: err.message };
    console.error(err && err.stack ? err.stack : err);
    return { ok: false, error: 'server-error', message: 'ระบบขัดข้อง ยังยืนยันผลไม่ได้ กรุณาโหลดงานเดิมเพื่อตรวจสอบ' };
  }
}

function api_getCase(code) {
  return p11t_wrap_(function () {
    var user = p11t_user_();
    if (!user) throw p11t_err_('unauthenticated', 'ต้องลงชื่อเข้าใช้ด้วยบัญชีมหาวิทยาลัยมหิดล');
    code = String(code || '').trim();
    if (!/^INC-\d{8}-\d{6}$/.test(code)) throw p11t_err_('invalid-code', 'รูปแบบรหัสเหตุการณ์ไม่ถูกต้อง');
    var rss = p11t_restricted_();
    var aclRole = p11t_aclRole_(rss, user);
    var found = p11t_findCase_(rss, code);
    var role = p11t_effectiveRole_(aclRole, user, found.record);
    if (!role) throw p11t_err_('forbidden', 'บัญชีนี้ไม่มีสิทธิ์ดูงานติดตาม');
    var main = p11t_mainRow_(code);
    var editable = P11T_FIELDS.filter(function (f) { return p11t_canEdit_(role, f); }).map(function (f) { return f.key; });
    var fields = P11T_FIELDS.filter(function (f) { return !(role === 'owner' && (f.key === 'restrictedNotes' || f.key === 'witnessRecordRef')); })
      .map(function (f) { return { key: f.key, group: f.group, label: f.label, type: f.type, values: f.values || null }; });
    return {
      ok: true, user: user, role: role, incident: main.summary,
      record: p11t_visibleRecord_(role, found.record), version: found.record ? found.record.version : 0,
      fields: fields, editable: editable,
      notifyEnabled: p11t_props_().notifyEnabled,
      canNotify: role === 'admin' || role === 'editor',
      publicWriteback: p11t_publicState_(main, found.record),
      canSyncSummary: !!found.record && p11t_props_().publishSummary && (role === 'admin' || role === 'editor')
    };
  });
}

/**
 * @param {string} code
 * @param {Object} updates  {fieldKey: value}
 * @param {string} requestId  สุ่มจากหน้าเว็บต่อการกดบันทึกหนึ่งครั้ง (กันกดซ้ำ)
 * @param {number} baseVersion  version ที่หน้าเว็บโหลดมา (กันเขียนทับงานคนอื่น)
 */
function api_saveCase(code, updates, requestId, baseVersion) {
  return p11t_wrap_(function () {
    var user = p11t_user_();
    if (!user) throw p11t_err_('unauthenticated', 'ต้องลงชื่อเข้าใช้ด้วยบัญชีมหาวิทยาลัยมหิดล');
    code = String(code || '').trim();
    requestId = String(requestId || '').trim();
    if (!/^INC-\d{8}-\d{6}$/.test(code)) throw p11t_err_('invalid-code', 'รูปแบบรหัสเหตุการณ์ไม่ถูกต้อง');
    if (!/^[A-Za-z0-9-]{8,64}$/.test(requestId)) throw p11t_err_('invalid-request', 'requestId ไม่ถูกต้อง');
    if (!updates || typeof updates !== 'object' || Array.isArray(updates)) throw p11t_err_('invalid-request', 'ไม่มีข้อมูลที่จะบันทึก');

    var lock = LockService.getScriptLock();
    if (!lock.tryLock(20000)) throw p11t_err_('busy', 'มีผู้บันทึกพร้อมกัน กรุณาลองใหม่');
    try {
      var rss = p11t_restricted_();
      var aclRole = p11t_aclRole_(rss, user);
      var found = p11t_findCase_(rss, code);
      var role = p11t_effectiveRole_(aclRole, user, found.record);
      if (!role || role === 'viewer') throw p11t_err_('forbidden', 'บัญชีนี้ไม่มีสิทธิ์แก้ไข');

      var main = p11t_mainRow_(code); // ตรวจว่ารหัสมีอยู่จริงและไม่ซ้ำ ก่อนเขียนอะไร

      var audit = p11t_tab_(rss, P11T.TABS.AUDIT);
      var at = p11t_rows_(audit);
      if (JSON.stringify(at.header) !== JSON.stringify(P11T.AUDIT_HEADERS)) {
        throw p11t_err_('audit-header', 'หัวตารางประวัติไม่ตรง กรุณาแจ้งผู้ดูแล');
      }
      var receipts = at.rows.filter(function(r) { return r[6] === requestId; });
      if (receipts.length) {
        if (!found.record || receipts.some(function(r) {
          return r[1] !== user || r[2] !== code ||
            !Object.prototype.hasOwnProperty.call(updates, r[3]) ||
            String(p11t_clean_(updates[r[3]])) !== String(r[5]);
        })) throw p11t_err_('request-conflict', 'รหัสคำขอนี้ไม่ตรงกับรายการเดิม');
        return { ok: true, duplicate: true, version: found.record.version,
          publicWriteback: p11t_tryPublish_(main, found.record.caseStatus, String(found.record.updatedAt).slice(0, 10)),
          message: 'คำขอนี้บันทึกไปแล้ว ไม่บันทึกซ้ำ' };
      }

      var current = found.record || { version: 0, assignmentVersion: 0 };
      if (Number(baseVersion) !== Number(current.version || 0)) {
        throw p11t_err_('conflict', 'มีผู้อื่นแก้ไขงานนี้หลังจากคุณเปิด กรุณาโหลดใหม่แล้วแก้อีกครั้ง');
      }

      var domain = p11t_props_().domain;
      var next = {};
      p11t_caseCols_().forEach(function (c) { next[c] = current[c] == null ? '' : current[c]; });
      var changes = [];
      Object.keys(updates).forEach(function (k) {
        var field = P11T_FIELDS.filter(function (f) { return f.key === k; })[0];
        if (!field) throw p11t_err_('invalid-field', 'ไม่รู้จักช่อง ' + k);
        if (!p11t_canEdit_(role, field)) throw p11t_err_('forbidden-field', 'บัญชีนี้แก้ช่อง "' + field.label + '" ไม่ได้');
        var v = p11t_validate_(field, p11t_clean_(updates[k]), domain);
        if (String(next[k]) !== v) { changes.push({ field: k, oldValue: String(next[k]), newValue: v }); next[k] = v; }
      });
      if (!changes.length) return { ok: true, unchanged: true, version: current.version || 0 };

      var closeErr = p11t_closeCheck_(next);
      if (closeErr) throw p11t_err_('cannot-close', closeErr);

      var now = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss');
      next.code = code;
      next.version = (Number(current.version) || 0) + 1;
      if (changes.some(function (c) { return c.field === 'correctiveOwner'; })) next.assignmentVersion = (Number(current.assignmentVersion) || 0) + 1;
      next.createdAt = current.createdAt || now;
      next.updatedAt = now;
      next.updatedBy = user;

      var values = [p11t_caseCols_().map(function (c) { return next[c] == null ? '' : next[c]; })];
      var cs = found.sheet;
      var rowNo = found.rowNumber || (cs.getLastRow() + 1);
      var auditRows = changes.map(function (c) { return [now, user, code, c.field, c.oldValue, c.newValue, requestId]; });
      var caseRequest = found.rowNumber
        ? { updateCells: { start: { sheetId: cs.getSheetId(), rowIndex: rowNo - 1, columnIndex: 0 },
            rows: p11t_batchRows_(values), fields: 'userEnteredValue' } }
        : { appendCells: { sheetId: cs.getSheetId(), rows: p11t_batchRows_(values), fields: 'userEnteredValue' } };
      try {
        Sheets.Spreadsheets.batchUpdate({ requests: [
          caseRequest,
          { appendCells: { sheetId: audit.getSheetId(), rows: p11t_batchRows_(auditRows), fields: 'userEnteredValue' } }
        ] }, rss.getId());
      } catch (_) {
        throw p11t_err_('write-unconfirmed', 'ยังยืนยันผลการบันทึกไม่ได้ กรุณาโหลดงานเดิมเพื่อตรวจสอบก่อนส่งซ้ำ');
      }

      var publicResult = p11t_tryPublish_(main, next.caseStatus, now.slice(0, 10));
      return { ok: true, version: next.version, changed: changes.length, publicWriteback: publicResult,
        assignmentChanged: next.assignmentVersion !== (Number(current.assignmentVersion) || 0) };
    } finally {
      lock.releaseLock();
    }
  });
}

function p11t_batchRows_(rows) {
  return rows.map(function(r) { return { values: r.map(function(v) {
    return { userEnteredValue: typeof v === 'number' ? { numberValue: v } : { stringValue: String(v) } };
  }) }; });
}

function p11t_tryPublish_(main, status, dateStr) {
  if (!p11t_props_().publishSummary) return 'disabled';
  try { return p11t_writePublic_(main, status, dateStr); }
  catch (_) { return 'pending'; }
}

/** หาตำแหน่งสองคอลัมน์เฉพาะหลัง AH เท่านั้น */
function p11t_publicColumn_(main) {
  var h = main.header;
  var s = h.indexOf(P11T.PUBLIC_HEADERS.status), u = h.indexOf(P11T.PUBLIC_HEADERS.updated);
  return s >= 34 && u === s + 1 && h.lastIndexOf(h[s]) === s && h.lastIndexOf(h[u]) === u ? s : -1;
}

function p11t_publicRowMatches_(main) {
  var codeIndex = main.header.indexOf(P11T.MAIN_HEADERS.code);
  return codeIndex >= 0 && main.sheet.getRange(main.rowNumber, codeIndex + 1).getValue() === main.summary.code;
}

function p11t_publicState_(main, rec) {
  if (!p11t_props_().publishSummary) return 'disabled';
  if (!rec) return 'no-record';
  try {
    var s = p11t_publicColumn_(main);
    if (s < 0) return 'skipped-no-header';
    if (!p11t_publicRowMatches_(main)) return 'pending';
    var values = main.sheet.getRange(main.rowNumber, s + 1, 1, 2).getValues()[0];
    return values[0] === (rec.caseStatus || '') && values[1] === String(rec.updatedAt).slice(0, 10) ?
      'written' : 'pending';
  } catch (_) { return 'pending'; }
}

/** เขียนเฉพาะค่าสถานะที่อนุญาต และอัปเดตทั้งคู่ในครั้งเดียว */
function p11t_writePublic_(main, status, dateStr) {
  var s = p11t_publicColumn_(main);
  if (s < 0) return 'skipped-no-header';
  if (!p11t_publicRowMatches_(main)) return 'pending';
  var allowed = ['เปิด', 'อยู่ระหว่างดำเนินการ', 'รอผลตรวจประสิทธิผล', 'ปิดงาน'];
  if ((status && allowed.indexOf(status) === -1) || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return 'pending';
  Sheets.Spreadsheets.batchUpdate({requests:[{updateCells:{
    start:{sheetId:main.sheet.getSheetId(),rowIndex:main.rowNumber-1,columnIndex:s},
    rows:p11t_batchRows_([[status || '', dateStr]]),fields:'userEnteredValue'
  }}]}, p11t_props_().mainId);
  return 'written';
}

function api_syncSummary(code) {
  return p11t_wrap_(function () {
    var user = p11t_user_();
    if (!user) throw p11t_err_('unauthenticated', 'ต้องลงชื่อเข้าใช้ด้วยบัญชีมหาวิทยาลัยมหิดล');
    if (!p11t_props_().publishSummary) return { ok: true, publicWriteback: 'disabled' };
    code = String(code || '').trim();
    if (!/^INC-\d{8}-\d{6}$/.test(code)) throw p11t_err_('invalid-code', 'รูปแบบรหัสเหตุการณ์ไม่ถูกต้อง');
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(5000)) throw p11t_err_('busy', 'มีผู้บันทึกพร้อมกัน กรุณาลองใหม่');
    try {
      var rss = p11t_restricted_();
      var role = p11t_aclRole_(rss, user);
      if (role !== 'editor' && role !== 'admin') throw p11t_err_('forbidden', 'บัญชีนี้ไม่มีสิทธิ์อัปเดตสรุป');
      var found = p11t_findCase_(rss, code);
      if (!found.record) throw p11t_err_('not-found', 'ยังไม่มีรายละเอียดที่บันทึกสำหรับเหตุนี้');
      return { ok: true, publicWriteback: p11t_tryPublish_(p11t_mainRow_(code), found.record.caseStatus,
        String(found.record.updatedAt).slice(0, 10)) };
    } finally { lock.releaseLock(); }
  });
}

/** ส่งอีเมลมอบหมายงาน: แยกจากการบันทึก กันส่งซ้ำด้วย idempotency key */
function api_sendAssignmentNotice(code) {
  return p11t_wrap_(function () {
    var user = p11t_user_();
    if (!user) throw p11t_err_('unauthenticated', 'ต้องลงชื่อเข้าใช้ด้วยบัญชีมหาวิทยาลัยมหิดล');
    code = String(code || '').trim();
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(20000)) throw p11t_err_('busy', 'มีผู้ใช้งานพร้อมกัน กรุณาลองใหม่');
    try {
      var rss = p11t_restricted_();
      var role = p11t_aclRole_(rss, user);
      if (role !== 'admin' && role !== 'editor') throw p11t_err_('forbidden', 'บัญชีนี้ไม่มีสิทธิ์ส่งแจ้งเตือน');
      var found = p11t_findCase_(rss, code);
      if (!found.record || !found.record.correctiveOwner) throw p11t_err_('no-owner', 'ยังไม่ได้มอบหมายผู้รับผิดชอบ');
      var to = found.record.correctiveOwner;
      var key = code + '|' + to + '|' + found.record.assignmentVersion;
      var log = p11t_tab_(rss, P11T.TABS.NOTIFY);
      var lt = p11t_rows_(log);
      var iK = lt.header.indexOf('idempotencyKey'), iSt = lt.header.indexOf('status');
      if (lt.rows.some(function (r) { return String(r[iK]) === key && String(r[iSt]) === 'SENT'; })) {
        return { ok: true, status: 'already-sent', message: 'ส่งแจ้งเตือนการมอบหมายครั้งนี้ไปแล้ว ไม่ส่งซ้ำ' };
      }
      var cfg = p11t_props_();
      var now = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss');
      var append = function (status, error) {
        log.getRange(log.getLastRow() + 1, 1, 1, 7).setValues([[now, key, code, to, status, error || '', user]]);
      };
      if (!cfg.notifyEnabled) {
        append('DISABLED', '');
        return { ok: true, status: 'disabled', message: 'ระบบแจ้งเตือนยังปิดอยู่ ยังไม่มีการส่งอีเมล', preview: p11t_message_(code, cfg.trackingUrl) };
      }
      if (!cfg.trackingUrl) throw p11t_err_('not-configured', 'ยังไม่ได้ตั้ง TRACKING_URL');
      var msg = p11t_message_(code, cfg.trackingUrl);
      try {
        MailApp.sendEmail({ to: to, subject: msg.subject, body: msg.body });
        append('SENT', '');
        return { ok: true, status: 'sent' };
      } catch (mailErr) {
        append('FAILED', String(mailErr && mailErr.message || mailErr).slice(0, 300));
        return { ok: true, status: 'failed', message: 'บันทึกข้อมูลแล้ว แต่ส่งอีเมลไม่สำเร็จ ลองส่งใหม่ได้' };
      }
    } finally {
      lock.releaseLock();
    }
  });
}

/** ข้อความแจ้งเตือน: มีเฉพาะรหัสเหตุและลิงก์ที่ต้องลงชื่อเข้าใช้ ไม่มีข้อมูลบุคคล (รอยืนยันข้อความ) */
function p11t_message_(code, url) {
  return {
    subject: '[TAS] มีงานติดตามเหตุ ' + code,
    body: 'มีงานติดตามเหตุรหัส ' + code + ' มอบหมายให้ท่าน\n' +
      'เปิดดูรายละเอียด (ต้องลงชื่อเข้าใช้ด้วยบัญชีมหาวิทยาลัยมหิดล): ' + url + '?code=' + encodeURIComponent(code) + '\n\n' +
      'อีเมลนี้ส่งอัตโนมัติจากระบบติดตามอุบัติการณ์ งานจราจรและความปลอดภัย'
  };
}

// ---------------------------------------------------------------- setup (เจ้าของบัญชีรันเอง)
/** สร้างแท็บและหัวคอลัมน์ในสเปรดชีตจำกัดสิทธิ์ที่สร้างไว้แล้ว (ไม่ลบหรือแก้ข้อมูลที่มีอยู่) */
function p11t_setupRestricted_() {
  var ss = p11t_restricted_();
  var access = 'PRIVATE';
  var plan = [[P11T.TABS.ACL, P11T.ACL_HEADERS], [P11T.TABS.CASES, p11t_caseCols_()], [P11T.TABS.AUDIT, P11T.AUDIT_HEADERS], [P11T.TABS.NOTIFY, P11T.NOTIFY_HEADERS]];
  var report = { sharingAccess: access, tabs: [] };
  plan.forEach(function (p) {
    var sh = ss.getSheetByName(p[0]);
    if (!sh) { sh = ss.insertSheet(p[0]); }
    var t = p11t_rows_(sh);
    if (t.header.length === 0) {
      if (sh.getMaxColumns() < p[1].length) sh.insertColumnsAfter(sh.getMaxColumns(), p[1].length - sh.getMaxColumns());
      sh.getRange(1, 1, 1, p[1].length).setValues([p[1]]);
      report.tabs.push(p[0] + ': created');
    }
    else if (t.header.join('|') === p[1].join('|')) report.tabs.push(p[0] + ': ok');
    else report.tabs.push(p[0] + ': HEADER MISMATCH — ไม่แก้ให้ ตรวจด้วยตนเอง');
  });
  if (access !== 'PRIVATE') report.warning = 'สเปรดชีตนี้ยังแชร์แบบ ' + access + ' ให้เปลี่ยนเป็น Restricted ก่อนใช้งาน';
  console.log(JSON.stringify(report, null, 2));
  return report;
}

/** เพิ่มหัวคอลัมน์สถานะสรุป 2 ช่องต่อท้ายชีตหลัก (ตรวจว่าคอลัมน์ว่างก่อน) */
function p11t_setupPublicHeaders_() {
  var cfg = p11t_props_();
  var sh = SpreadsheetApp.openById(cfg.mainId).getSheetByName(P11T.MAIN_SHEET_NAME);
  var lastCol = sh.getLastColumn();
  var header = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); });
  var want = [P11T.PUBLIC_HEADERS.status, P11T.PUBLIC_HEADERS.updated];
  if (header.indexOf(want[0]) !== -1 || header.indexOf(want[1]) !== -1) return { ok: true, already: true };
  var start = lastCol + 1;
  if (sh.getMaxColumns() < start + 1) sh.insertColumnsAfter(sh.getMaxColumns(), start + 1 - sh.getMaxColumns());
  var lastRow = sh.getLastRow();
  if (lastRow >= 2) {
    var data = sh.getRange(2, start, lastRow - 1, 2).getValues();
    if (data.some(function (r) { return String(r[0]).trim() !== '' || String(r[1]).trim() !== ''; })) return { ok: false, reason: 'target-columns-have-data' };
  }
  sh.getRange(1, start, 1, 2).setValues([want]);
  return { ok: true, startCol: start };
}
