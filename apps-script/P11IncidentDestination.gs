/**
 * Route the existing incident append to its named sheet, not the first tab.
 * Trial in an isolated workbook before changing the existing deployment.
 */
function p11IncidentSheet_(book, expectedSheetId) {
  var sheet = book.getSheetByName('รายงานเหตุการณ์');
  if (!sheet || sheet.getSheetId() !== expectedSheetId) throw new Error('ไม่พบแท็บรายงานเหตุการณ์ที่ตั้งค่าไว้');
  var header = sheet.getRange(1, 1, 1, 34).getDisplayValues()[0];
  if (header[0] !== 'วันเวลาที่บันทึก' || header[32] !== 'รหัสเหตุการณ์' || header[33] !== 'AI สรุปรายงาน') {
    throw new Error('หัวคอลัมน์รายงานเหตุการณ์ไม่ตรง กรุณาแจ้งผู้ดูแล');
  }
  return sheet;
}
