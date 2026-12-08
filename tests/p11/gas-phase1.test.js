/**
 * P-11 extension tests with synthetic Sheets and lock objects. No network.
 */
function runSuite(source) {
  const verdicts = [];
  const check = (condition, name) => {
    if (!condition) throw new Error(name);
    verdicts.push(name);
  };
  const id = 'INC-20261208-110000';
  function fixture(options = {}) {
    let rows, writes = 0, releases = 0, max = 50;
    const sheet = {
      getLastColumn: () => rows[0].length,
      getLastRow: () => rows.length,
      getMaxColumns: () => max,
      insertColumnsAfter(_, n) { max += n; },
      getRange(row, col, nr = 1, nc = 1) {
        const cell = (r, c) => rows[r]?.[c] ?? '';
        return {
          getValues: () => Array.from({length: nr}, (_, r) =>
            Array.from({length: nc}, (_, c) => cell(row+r-1,col+c-1))),
          getFormulas: () => [Array(nc).fill(options.formula ? '=1' : '')],
          getValue: () => cell(row-1,col-1),
          createTextFinder(code) {
            return {
              matchEntireCell() { return this; }, matchCase() { return this; },
              findAll: () => Array.from({length:nr}, (_,r) => row+r)
                .filter(r => cell(r-1,col-1) === code).map(r => ({getRow:()=>r}))
            };
          },
          setNumberFormat() {},
          setValues(data) {
            writes++;
            if (options.fail) throw new Error('synthetic failure');
            if (!options.noCommit) data.forEach((line,r) => line.forEach((val,c) => {
              rows[row+r-1][col+c-1] = val;
            }));
            return this;
          }
        };
      }
    };
    const book = { getSheetByName: () => sheet };
    const gas = { getActiveSpreadsheet: () => book, flush() {} };
    const lockSvc = { getScriptLock: () => ({
      tryLock: () => !options.busy,
      releaseLock: () => { releases++; }
    })};
    const api = new Function('SpreadsheetApp', 'LockService', 'console', source +
      '\nreturn { P11_CONFIG, p11_afterSave, p11_inspect_, p11_setupHeaders };')(gas,lockSvc,{warn(){},log(){}});
    const originalHeaders = api.P11_CONFIG.EXPECTED_ORIGINAL_HEADERS.slice();
    const newHeaders = api.P11_CONFIG.NEW_HEADERS.map(h => h.header);
    const row = Array(34).fill('');
    row[0] = 'legacy timestamp'; row[32] = id; row[33] = 'legacy AI';
    rows = [originalHeaders.concat(options.noHeaders ? [] : newHeaders), row];
    const template = {
      formVersion:'p11-phase1-2026-12', applicable:true, assessment:'เหตุทั่วไป',
      causeStatus:'ยังไม่ทราบ', areaReturnStatus:'ไม่มีการกั้นหรือปิดพื้นที่'
    };
    return {
      rows, api, writes:()=>writes, releases:()=>releases,
      call: (more={}, type='อุบัติเหตุจำลอง') => api.p11_afterSave({data:{incidentType:type},p11:{...template,...more}}, id)
    };
  }
  const a=fixture();
  check(a.api.p11_afterSave({data:{}}, id).status==='skipped' && a.writes()===0,'legacy no write');
  check(a.call({applicable:false},'บังคับล้อ').status==='skipped' && a.writes()===0,'server excludes unrelated type');
  check(a.call().status==='saved' && a.writes()===1 && a.rows[1][33]==='legacy AI','single batch + legacy intact');
  check(a.call().replayed && a.writes()===1,'exact replay');
  check(a.call({causeStatus:'มีข้อมูลเบื้องต้น'}).reason==='target-conflict' && a.writes()===1,'no overwrite');
  const b=fixture();
  check(b.call({actionTaken:'PRIVATE synthetic detail'}).status==='restricted-details-pending' &&
    !b.rows[1].includes('PRIVATE synthetic detail'),'free text excluded and not marked fully saved');
  const c=fixture();
  check(c.call({assessment:'เข้าเกณฑ์แจ้งทันที'}).reason==='coshem-status-required','requires actual status');
  check(c.call({coshemStatus:'COSHEM รับเรื่องแล้ว',coshemDate:'2026-12-08',coshemTime:'10:30',
    coshemChannel:'โทรศัพท์'}).reason==='coshem-notification-details-required','receiver required for acknowledgement');
  check(c.call({areaReturnStatus:'คืนพื้นที่แล้ว',areaReturnDate:'2026-02-30',areaReturnTime:'10:30',
    areaConfirmer:'ตัวอย่าง',areaConditions:'ตัวอย่าง'}).reason==='area-return-details-required','impossible date');
  check(c.call({areaReturnStatus:'คืนพื้นที่แล้ว',areaReturnDate:'2026-02-28',areaReturnTime:'10:30',
    areaConfirmer:'ตัวอย่าง',areaConditions:'ตัวอย่าง'}).status==='restricted-details-pending' &&
    c.rows[1].includes('2026-02-28 10:30'),'valid date saved, details not public');
  const d=fixture(); d.rows.push(d.rows[1].slice());
  check(d.call().reason==='code-duplicate' && d.writes()===0,'duplicate retained for reconciliation');
  const e=fixture(); e.rows[0][33]='changed';
  check(e.call().reason==='headers-changed-or-duplicate' && e.writes()===0,'schema mismatch');
  const f=fixture({fail:true});
  check(f.call().reason==='write-unconfirmed' && f.rows[1].length===34 && f.releases()===1,'write failure releases lock');
  const g=fixture({noCommit:true});
  check(g.call().reason==='readback-unconfirmed' && g.releases()===1,'unconfirmed readback');
  const h=fixture({formula:true});
  check(h.call().reason==='target-has-formula' && h.writes()===0,'no write over formula');
  const j=fixture({busy:true});
  check(j.call().reason==='busy' && j.writes()===0,'busy lock');
  const i=fixture({noHeaders:true});
  check(i.call().reason==='headers-missing' && i.api.p11_setupHeaders().ok && i.rows[0].length===50,'setup preserves original headers');
  return verdicts;
}

if (typeof require !== 'undefined' && require.main === module) {
  const { readFileSync } = require('node:fs');
  const { resolve } = require('node:path');
  const results = runSuite(readFileSync(resolve(__dirname,'../../apps-script/P11Extension.gs'),'utf8'));
  console.log(results.length + ' synthetic cases passed: ' + results.join(', '));
}
