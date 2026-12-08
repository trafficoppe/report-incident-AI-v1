module.exports = function runF1101(f, assert) {
  const hash = f['index.html'];
  assert(!hash.includes('ไม่ทราบเวลาเกิดเหตุ'));
  assert(hash.includes('id="p11StatsCategory"') && hash.includes('value="">ไม่ระบุ'));
  assert(!/<select id="p11StatsCategory"[^>]*\brequired\b/.test(hash));
  assert(hash.includes('script.js?v=f1101-stats-1') && hash.includes('p11.js?v=f1101-stats-1'));

  const log = {warn(){}};
  const win = {};
  const fields = {incidentType:{value:'อุบัติเหตุทั่วไป'},p11StatsCategory:{value:''}};
  const doc = {readyState:'loading',addEventListener(){},getElementById(n){return fields[n] || null},querySelector(){return null}};
  new Function('window','document','console',f['p11.js'])(win,doc,log);
  const helpers = new Function('console',f['apps-script/P11Extension.gs'] + '\n' + f['apps-script/P11Stats.gs'] + '\nreturn {P11_CONFIG,P11_STATS,p11_prepareAppend_,p11_prepareAppendWithStats_,p11_receiptWithStats_};')(log);
  const {P11_CONFIG:c,P11_STATS:s,p11_prepareAppend_:legacy,p11_prepareAppendWithStats_:prep,p11_receiptWithStats_:receipt} = helpers;
  const legacyCols = c.EXPECTED_ORIGINAL_HEADERS.concat(c.NEW_HEADERS.map(h=>h.header));
  const headings = legacyCols.concat(s.RESERVED,[s.HEADER]);
  const sheet = (h,formula=[]) => ({getMaxColumns:()=>h.length,getLastColumn:()=>h.length,getRange:()=>({
    getDisplayValues:()=>[h],getFormulas:()=>[formula],getValues:()=>[h]
  })});
  const fixtures = sheet(headings);
  const d = {incidentType:'อุบัติเหตุทั่วไป',incidentTime:'08:00',reportedTime:'08:01',arrivalTime:'08:02'};
  const d0 = { ...d };
  let p = win.p11BuildBody(d);
  assert.deepEqual(p,{data:d});
  assert.deepEqual(prep(fixtures,p,d.incidentType),legacy(fixtures,p,d.incidentType));
  assert.deepEqual(receipt(prep(fixtures,p,d.incidentType)),{status:'skipped'});
  let appendCount = 0;
  const rows = [Array.from({length:50},(_,i)=>'historic-'+i)];
  const rowBefore = rows[0].slice();
  const rowA = Array.from({length:34},(_,i)=>'new-'+i);
  const send = (payload, sh=fixtures, type=d.incidentType) => {
     const result = prep(sh,payload,type);
     rows.push(result.status==='ready'?rowA.concat(result.values):rowA.slice()); appendCount++;
     return receipt(result);
  }
  for (const label of s.ALLOWED) {
    fields.p11StatsCategory.value=label;
    p = win.p11BuildBody(d);
    assert.deepEqual(d,d0);
    assert.equal(p.p11.statsCategory,label);
    assert.deepEqual(send(p),{status:'skipped',statsStatus:'saved'});
    const row=rows[rows.length-1];
    assert.equal(row.length,53);
    assert.deepEqual(row.slice(0,34),rowA);
    assert.equal(row[50],'');
    assert.equal(row[51],'');
    assert.equal(row[52],label);
  }
  assert.deepEqual(rows[0],rowBefore);
  assert.equal(rows[0][52],undefined);
  assert.equal(appendCount,4);

  p.p11.assessment='เหตุทั่วไป';
  assert.deepEqual(send(p),{status:'saved',statsStatus:'saved'});
  assert.equal(rows[rows.length-1][34],'เหตุทั่วไป');
  assert.equal(rows[rows.length-1][52],s.ALLOWED[3]);
  p.p11.statsCategory='=HYPERLINK("https://invalid.local","free text")';
  assert.deepEqual(send(p),{status:'saved',statsStatus:'unconfirmed',statsReason:'invalid-stat-selection'});
  assert.equal(rows[rows.length-1].length,50);

  p.p11.statsCategory=s.ALLOWED[1];
  assert.deepEqual(send(p,sheet(legacyCols)),{status:'saved',statsStatus:'unconfirmed',statsReason:'stats-header-missing'});
  assert.equal(rows[rows.length-1].length,50);
  assert.equal(send(p,sheet(headings.slice(0,-1).concat('other column'))).statsReason,'stats-header-mismatch');
  assert.equal(send(p,sheet(headings,Array(52).fill('').concat('=A1'))).statsReason,'stats-header-mismatch');
  assert.equal(send(p,sheet(headings.concat(s.HEADER))).statsStatus,'unconfirmed');
  assert.equal(send(p,fixtures,'บังคับล้อ').statsStatus,'unconfirmed');
  assert.equal(rows[rows.length-1].length,34);
  assert.equal(send({...p,p11:{...p.p11,formVersion:'wrong'}}).statsStatus,'unconfirmed');

  fields.incidentType.value='บังคับล้อ';
  assert.deepEqual(win.p11BuildBody(d),{data:d});
  fields.incidentType.value='ปรับ รปภ.';
  assert.deepEqual(win.p11BuildBody(d),{data:d});
  fields.incidentType.value='';
  assert.deepEqual(win.p11BuildBody(d),{data:d});

  const control = f['script.js'].match(/        const supplementPayload = payload\.p11;[\s\S]+?(?=        if \(supplementPayload\?\.applicable)/)[0];
  const outcome = new Function('payload','resData',control + '\nreturn { missingBaseSupplement: !!missingBaseSupplement, missingStats };');
  const statsOnly = {p11:{formVersion:'p11-phase1-2026-12',applicable:true,statsCategory:s.ALLOWED[0]}};
  assert.deepEqual(outcome(statsOnly,{p11:{status:'skipped',statsStatus:'saved'}}),{missingBaseSupplement:false,missingStats:false});
  assert.deepEqual(outcome(statsOnly,{p11:{status:'skipped'}}),{missingBaseSupplement:false,missingStats:true});
  assert.deepEqual(outcome({p11:{assessment:'เหตุทั่วไป',statsCategory:s.ALLOWED[0]}},{p11:{status:'saved',statsStatus:'unconfirmed'}}),{missingBaseSupplement:false,missingStats:true});
  assert.deepEqual(outcome({p11:{assessment:'เหตุทั่วไป'}},{p11:{status:'saved'}}),{missingBaseSupplement:false,missingStats:false});
  assert.deepEqual(outcome({},{}),{missingBaseSupplement:false,missingStats:false});
  return {syntheticScenarios:'21 functional, legacy and receipt scenarios'};
};
