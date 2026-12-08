/**
 * gas-mock.js — จำลอง Apps Script แบบในหน่วยความจำสำหรับทดสอบ (ไม่เชื่อมต่อ Google จริง)
 * รองรับเฉพาะเมธอดที่โค้ด P-11 ใช้
 */
const vm = require('vm');
const fs = require('fs');

class MockRange {
  constructor(sheet, row, col, nr, nc) { Object.assign(this, { sheet, row, col, nr, nc }); }
  getValues() {
    const out = [];
    for (let r = 0; r < this.nr; r++) {
      const line = [];
      for (let c = 0; c < this.nc; c++) line.push(this.sheet._get(this.row + r, this.col + c));
      out.push(line);
    }
    return out;
  }
  getValue() { return this.sheet._get(this.row, this.col); }
  setValues(v) {
    if (v.length !== this.nr || v.some(l => l.length !== this.nc)) throw new Error('setValues size mismatch');
    v.forEach((line, r) => line.forEach((x, c) => this.sheet._set(this.row + r, this.col + c, x)));
    return this;
  }
  setValue(x) { this.sheet._set(this.row, this.col, x); return this; }
  setNumberFormat(f) { this.sheet.formats[`${this.row},${this.col}`] = f; return this; }
}

let sheetSeq = 0;
class MockSheet {
  constructor(name, rows, maxCols) {
    this.sheetId = ++sheetSeq; this.name = name; this.rows = rows.map(r => r.slice()); this.formats = {};
    this.maxCols = maxCols || Math.max(...rows.map(r => r.length), 1);
    this.writes = [];
  }
  _get(r, c) { if (c > this.maxCols) throw new Error('column out of range ' + c); return (this.rows[r - 1] && this.rows[r - 1][c - 1] !== undefined) ? this.rows[r - 1][c - 1] : ''; }
  _set(r, c, v) {
    if (c > this.maxCols) throw new Error('column out of range ' + c);
    while (this.rows.length < r) this.rows.push([]);
    const row = this.rows[r - 1]; while (row.length < c) row.push('');
    row[c - 1] = v; this.writes.push({ r, c, v });
  }
  getSheetId() { return this.sheetId; }
  getName() { return this.name; }
  getRange(r, c, nr, nc) { return new MockRange(this, r, c, nr || 1, nc || 1); }
  getLastRow() { for (let i = this.rows.length; i > 0; i--) if (this.rows[i - 1].some(x => String(x) !== '')) return i; return 0; }
  getLastColumn() { let m = 0; this.rows.forEach(r => r.forEach((x, i) => { if (String(x) !== '') m = Math.max(m, i + 1); })); return m; }
  getMaxColumns() { return this.maxCols; }
  insertColumnsAfter(after, n) { if (after !== this.maxCols) throw new Error('mock only appends'); this.maxCols += n; }
  appendRow(values) { const r = this.getLastRow() + 1; values.forEach((v, i) => this._set(r, i + 1, v)); return this; }
  getDataRange() { return this.getRange(1, 1, Math.max(this.getLastRow(), 1), Math.max(this.getLastColumn(), 1)); }
}

class MockSpreadsheet {
  constructor(id, sheets) { this.id = id; this.sheets = sheets; }
  getId() { return this.id; }
  getSheetByName(n) { return this.sheets.find(s => s.name === n) || null; }
  insertSheet(n) { const s = new MockSheet(n, [], 26); this.sheets.push(s); return s; }
}

function makeEnv({ active, byId = {}, user = '', props = {}, mailFails = false, mailQuota = 100 } = {}) {
  const mails = [];
  const logs = [];
  const propStore = Object.assign({}, props);
  let lockHeld = false;
  const env = {
    console: { log: (...a) => logs.push(['log', a.join(' ')]), warn: (...a) => logs.push(['warn', a.join(' ')]), error: (...a) => logs.push(['error', a.join(' ')]) },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => active,
      openById: (id) => { if (!byId[id]) throw new Error('no access ' + id); return byId[id]; },
    },
    Sheets: { Spreadsheets: { batchUpdate: ({requests}, id) => {
      if (env.__failBatchId === id) throw new Error('batch rejected');
      const file = byId[id];
      if (!file) throw new Error('missing file');
      const instructions = requests.map(req => {
        const op = req.updateCells || req.appendCells;
        const sheet = file.sheets.find(s => s.sheetId === (op.start?.sheetId ?? op.sheetId));
        if (!sheet || op.fields !== 'userEnteredValue') throw new Error('invalid request');
        const rn = op.start ? op.start.rowIndex + 1 : sheet.getLastRow() + 1;
        const cn = op.start ? op.start.columnIndex + 1 : 1;
        return [sheet, rn, cn, op.rows.map(r => r.values.map(c => c.userEnteredValue.stringValue ?? c.userEnteredValue.numberValue))];
      });
      instructions.forEach(([sheet,r,c,vals]) => sheet.getRange(r,c,vals.length,vals[0].length).setValues(vals));
      if (env.__loseReceiptId === id) throw new Error('transport lost after commit');
      return {};
    } } },
    Session: { getActiveUser: () => ({ getEmail: () => env.__user }), getEffectiveUser: () => ({ getEmail: () => 'owner@mahidol.ac.th' }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in propStore ? propStore[k] : null), setProperty: (k, v) => { propStore[k] = String(v); }, getProperties: () => Object.assign({}, propStore) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => { if (lockHeld) return false; lockHeld = true; return true; }, waitLock: () => { if (lockHeld) throw new Error('lock timeout'); lockHeld = true; }, releaseLock: () => { lockHeld = false; } }) },
    MailApp: {
      sendEmail: (o) => { if (env.__mailFails) throw new Error('mock mail failure'); mails.push(o); },
      getRemainingDailyQuota: () => mailQuota,
    },
    Utilities: {
      formatDate: (d, tz, f) => d.toISOString(),
      getUuid: () => 'uuid-' + Math.random().toString(36).slice(2),
    },
    HtmlService: {
      createTemplateFromFile: (f) => ({ evaluate: () => ({ setTitle() { return this; }, addMetaTag() { return this; }, __file: f }) }),
      createHtmlOutput: (h) => ({ __html: h, setTitle() { return this; } }),
    },
    Date, JSON, Math, String, Object, Array, Number, RegExp, Error,
  };
  env.__user = user; env.__mailFails = mailFails; env.__mails = mails; env.__logs = logs; env.__props = propStore;
  vm.createContext(env);
  return env;
}

function load(env, file) { vm.runInContext(fs.readFileSync(file, 'utf8'), env, { filename: file }); }

module.exports = { MockSheet, MockSpreadsheet, makeEnv, load };
