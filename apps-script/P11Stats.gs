/**
 * P‑11 / F‑11‑01 supplemental statistics only. Existing incident type remains O.
 * Merge into confirmed v25 Code.gs via the two call-site substitutions in
 * README-F1101-stats.md. No data is written by these helpers themselves.
 */
var P11_STATS = {
  COL: 53,
  HEADER: 'หมวดสถิติเสริม F-11-01',
  RESERVED: ['สถานะติดตาม P-11', 'อัปเดตติดตามล่าสุด'],
  ALLOWED: ["อุบัติการณ์ทั่วไป","เหตุการณ์เกือบเกิดอุบัติเหตุ (Near Miss)","อุบัติการณ์ด้านสิ่งแวดล้อม","เหตุทรัพย์สินเสียหาย"]
};

function p11_prepareAppendWithStats_(sheet, payload, type) {
  var base = p11_prepareAppend_(sheet, payload, type);
  var p = payload && payload.p11;
  if (!p || !Object.prototype.hasOwnProperty.call(p, 'statsCategory') || p.statsCategory === '') return base;

  var extra = function(reason) {
    var result = Object.assign({}, base);
    result.statsStatus = 'unconfirmed';
    result.statsReason = reason;
    return result;
  };

  try {
    if (typeof p !== 'object' || Array.isArray(p) || p.applicable !== true ||
        p.formVersion !== 'p11-phase1-2026-12' ||
        typeof type !== 'string' || !type.trim() ||
        P11_CONFIG.EXCLUDED_TYPES.indexOf(type) >= 0 ||
        P11_STATS.ALLOWED.indexOf(p.statsCategory) < 0 ||
        (base.status !== 'ready' && base.status !== 'skipped')) {
      return extra('invalid-stat-selection');
    }
    var oldHeaders = P11_CONFIG.EXPECTED_ORIGINAL_HEADERS.concat(
      P11_CONFIG.NEW_HEADERS.map(function(def) { return def.header; })
    );
    var expected = oldHeaders.concat(P11_STATS.RESERVED, [P11_STATS.HEADER]);
    if (oldHeaders.length !== 50 || expected.length !== P11_STATS.COL ||
        sheet.getMaxColumns() < P11_STATS.COL || sheet.getLastColumn() < P11_STATS.COL) {
      return extra('stats-header-missing');
    }
    var header = sheet.getRange(1, 1, 1, sheet.getLastColumn());
    var values = header.getDisplayValues()[0], formulas = header.getFormulas()[0];
    if (!expected.every(function(val, i) { return values[i] === val && !formulas[i]; }) ||
        values.slice(P11_STATS.COL).some(function(val) {
          return expected.indexOf(String(val).trim()) >= 0;
        })) return extra('stats-header-mismatch');

    var supplement = base.status === 'ready' ? base.values : Array(16).fill('');
    if (!Array.isArray(supplement) || supplement.length !== 16) return extra('p11-column-count-mismatch');
    return {
      status: 'ready',
      baseStatus: base.status,
      statsStatus: 'ready',
      values: supplement.concat(['', '', p.statsCategory])
    };
  } catch (_) {
    return extra('stats-schema-unconfirmed');
  }
}

// Invoke only after the single append succeeds. A stats-only request has no
// base supplement to confirm even though the combined row was appended.
function p11_receiptWithStats_(prepared) {
  var result = prepared.status === 'ready' ?
    {status: prepared.baseStatus === 'skipped' ? 'skipped' : 'saved'} :
    {status: prepared.status};
  if (prepared.reason) result.reason = prepared.reason;
  if (prepared.statsStatus) result.statsStatus = prepared.statsStatus === 'ready' ? 'saved' : prepared.statsStatus;
  if (prepared.statsReason) result.statsReason = prepared.statsReason;
  return result;
}
