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
 const api={api_getCase:()=>({ok:true,incident:{code},version:1,editable:['caseStatus'],record:{caseStatus:'เปิด'},fields:[]}),
   api_saveCase:()=>({ok:true,version:2,publicWriteback:'pending'}),
   api_syncSummary:()=>({ok:true,publicWriteback:'written'})};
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
 el('syncBtn').fn();
 assert.equal(el('syncBtn').hidden,true);
 assert.match(el('msg').innerHTML,/อัปเดตสรุปในชีตหลักแล้ว/);
 assert.equal(calls.filter(x=>x[0]==='api_saveCase').length,1);
 assert.deepEqual(calls.filter(x=>x[0]==='api_syncSummary'),[['api_syncSummary',code]]);
});
