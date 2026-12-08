function run(source) {
  const select = new Function(source + '\nreturn p11IncidentSheet_;')();
  const header = Array(34).fill('');
  header[0]='วันเวลาที่บันทึก'; header[32]='รหัสเหตุการณ์'; header[33]='AI สรุปรายงาน';
  const named={getSheetId:()=>42,getRange:()=>({getDisplayValues:()=>[header]})};
  const decoy={getSheetId:()=>900};
  const book={getSheetByName:n=>n==='รายงานเหตุการณ์'?named:null,getSheets:()=>[decoy,named]};
  const assert=x=>{if(!x) throw Error('wrong outcome')};
  const rejects=fn=>{let caught=false;try{fn()}catch(e){caught=true}assert(caught)};
  assert(select(book,42)===named);
  assert(select({...book,getSheets:()=>[named,decoy]},42)===named);
  rejects(()=>select({...book,getSheetByName:()=>null},42));
  rejects(()=>select(book,900));
  for(const i of [0,32,33]) {
    const old=header[i];header[i]='wrong';rejects(()=>select(book,42));header[i]=old;
  }
  return 7;
}
if(typeof require!=='undefined' && require.main===module){
  const fs=require('node:fs'), path=require('node:path');
  console.log('Passed '+run(fs.readFileSync(path.resolve(__dirname,'../../apps-script/P11IncidentDestination.gs'),'utf8'))+' synthetic destination tests');
}
