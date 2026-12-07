/**
 * legacy-standin.gs.js — "ตัวแทน" doPost เดิม สำหรับทดสอบเท่านั้น
 * ไม่ใช่โค้ดจริงของโปรเจกต์ "ฟอร์มรายงานเหตุการณ์AI" (ยังเปิดโค้ดจริงไม่ได้)
 * เลียนแบบลำดับที่น่าจะเป็น: อ่าน data → เขียนแถว A:AH → สร้างรหัส AG → AI สรุป AH → อีเมลตามเกณฑ์เดิม
 * __AI_MODE = 'ok' | 'fail' ; __WITH_P11_HOOK = true/false ; __FIXED_NOW = เวลาสมมติ
 */
var __AI_MODE = 'ok';
var __WITH_P11_HOOK = false;
var __FIXED_NOW = '2026-12-01T10:15:30';
var __LEGACY_EMAIL_TYPES = ['อุบัติเหตุจากยานพาหนะ', 'เพลิงไหม้']; // เกณฑ์อีเมลเดิม (สมมติ) — การทดสอบตรวจว่าไม่ถูกเปลี่ยน

function legacy_code_(d) {
  var p = function (n) { return (n < 10 ? '0' : '') + n; };
  return 'INC-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}

function doPost(e) {
  var payload = JSON.parse(e.postData.contents);
  var data = payload.data;
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('รายงานเหตุการณ์');
  var now = new Date(__FIXED_NOW);
  var code = legacy_code_(now);
  var row = [
    '01/12/2026 10:15:30', data.recorderName, data.recorderPhone, data.reporterName, data.reporterPhone,
    data.reportedVia, data.reporterType, data.reporterDepartment, data.incidentDate, data.incidentTime,
    data.reportedTime, data.arrivalTime, data.location, data.latitude + ', ' + data.longitude, data.incidentType,
    data.vehicle1Type, data.driver1, data.vehicle2Type, data.driver2, data.propertyDamage, data.propertyDamageDetails,
    data.hasInjury, data.injuredCount, data.injuredDetails, data.incidentCause, data.transferMethod, data.destinationHospital,
    data.serviceArrivalTime, data.hospitalArrivalTime, data.additionalDetails,
    data.imageBase64 ? 'https://drive.google.com/file/d/MOCKFILEID/view' : '', 'KPI สมมติ', code, ''
  ];
  sheet.appendRow(row);
  var r = sheet.getLastRow();
  var ai = '';
  try {
    if (__AI_MODE === 'fail') throw new Error('mock AI failure');
    ai = 'สรุปโดย AI (สมมติ): ' + data.incidentType + ' ที่ ' + data.location;
  } catch (err) { ai = 'AI สรุปไม่สำเร็จ'; }
  sheet.getRange(r, 34).setValue(ai);

  if (__LEGACY_EMAIL_TYPES.indexOf(data.incidentType) !== -1) {
    MailApp.sendEmail({ to: 'legacy-recipient@example.invalid', subject: 'แจ้งเหตุ ' + code, body: ai });
  }

  // ===== บรรทัดเชื่อม P-11 (ระยะที่ 1) =====
  if (__WITH_P11_HOOK) {
    try { var p11r = p11_afterSave(payload, code); if (!p11r.ok) console.warn('P11: ' + p11r.reason); } catch (err) { console.error('P11 error: ' + err); }
  }
  // ========================================
  return { status: 'success' };
}
