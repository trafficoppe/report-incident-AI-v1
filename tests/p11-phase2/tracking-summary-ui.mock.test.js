const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
test('tracking UI preserves saved result while summary is pending then retries only summary (DOM mock)',()=>{
 const html=fs.readFileSync(path.resolve(__dirname,'../../apps-script/phase2-tracking/Tracking.html'),'utf8');
 const source=html.match(/<script>([\s\S]*?)<\/script>/)[1].replace('<?= initialCode ?>','""');
 const nodes={};
 const el=id=>nodes[id]??={innerHTML:'',value:'',style:{},addEventListener(_,f){this.fn=f;}};
 const calls=[];
 const code='INC-20261201-100000';
 el('code').value=code;
 let saved=false, summary='no-record';
 const api={api_getCase:()=>({ok:true,incident:{code},version:saved?2:1,editable:['caseStatus'],
   record:{caseStatus:saved?'อยู่ระหว่างดำเนินการ':'เปิด'},fields:[],publicWriteback:summary,canSyncSummary:saved}),
   api_saveCase:()=>{saved=true;summary='pending';return {ok:true,version:2,publicWriteback:'pending'};},
   api_syncSummary:()=>{summary='written';return {ok:true,publicWriteback:'written'};}};
 const google={script:{get run(){
   let cb;
   return new Proxy({}, {get(o,k,r){
      if(k==='withSuccessHandler')return f=>{cb=f;return r;};
      if(k==='withFailureHandler')return ()=>r;
      return (...args)=>{calls.push([k,...args]);cb(api[k](...args));};
   }});
 }}};
 new Function('document','google','window',source)({getElementById:el},google,{});
 el('loadBtn').fn();
 el('f_caseStatus').value='อยู่ระหว่างดำเนินการ';
 el('saveBtn').fn();
 assert.equal(el('syncBtn').hidden,false);
 assert.match(el('msg').innerHTML,/รายละเอียดบันทึกแล้ว แต่สรุปในชีตหลักยังไม่อัปเดต/);
 // Reinitialize the same script to simulate a fresh tab and an ordinary load with no save callback.
 const fresh={};
 const next=id=>fresh[id]??={innerHTML:'',value:'',style:{},addEventListener(_,f){this.fn=f;}};
 new Function('document','google','window',source)({getElementById:next},google,{});
 next('code').value=code;
 next('loadBtn').fn();
 assert.equal(next('syncBtn').hidden,false);
 assert.match(next('msg').innerHTML,/รายละเอียดบันทึกแล้ว แต่สรุปในชีตหลักยังไม่อัปเดต/);
 next('syncBtn').fn();
 assert.equal(next('syncBtn').hidden,true);
 assert.match(next('msg').innerHTML,/อัปเดตสรุปในชีตหลักแล้ว/);
 assert.equal(calls.filter(x=>x[0]==='api_saveCase').length,1);
 assert.deepEqual(calls.filter(x=>x[0]==='api_syncSummary'),[['api_syncSummary',code]]);
});
