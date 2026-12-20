const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const tick=()=>new Promise(resolve=>setImmediate(resolve));

async function setup(t){
 const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://example.test/',runScripts:'outside-only'});
 const w=dom.window,d=w.document,$=id=>d.getElementById(id);
 t.after(()=>w.close());
 w.structuredClone=structuredClone;
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
 w.HTMLDialogElement.prototype.close=function(){this.open=false};
 const records=['T-1','T-2'].map(id=>({id,revision:7,data:{
  id,cells:{C5:id,C6:'2026-03-21',C15:'BAC X3 PRO',C151:'Pass'},
  results:{CO2:{combined:178}},attachments:[{id:'a'}],history:[],custom:'keep'
 }}));
 const db={records,calls:[],fail:false};
 w.BamcoCentral={
  ready:()=>true,user:()=>({id:'test-editor'}),
  all:async table=>table==='emission_tests'?structuredClone(records):[],
  request:async(path,{method,body,prefer})=>{
   db.calls.push({method,path,prefer});
   if(db.fail)throw Error('offline');
   const params=new URL('https://example.test/'+path).searchParams;
   const record=records.find(item=>'eq.'+item.id===params.get('id'));
   if(!record||'eq.'+record.revision!==params.get('revision'))return [];
   record.data=structuredClone(body.data);record.id=body.id;record.revision++;
   return [structuredClone(record)];
  }
 };
 for(const script of ['form-schema','r83-form-adjustments','vehicle-defaults','register'])w.eval(fs.readFileSync(script+'.js','utf8'));
 await tick();
 const button=(id='T-1')=>d.querySelector('[data-action="proforma"][data-id="'+id+'"]');
 const submit=async value=>{$('proformaNumber').value=value;await $('proformaForm').onsubmit({preventDefault(){}});};
 return {w,d,$,db,button,submit};
}

test('proforma is column eight, saves only on confirmation and preserves raw laboratory data',async t=>{
 const {w,d,$,db,button,submit}=await setup(t);
 assert.deepEqual([...d.querySelectorAll('.register-table th')].slice(-2).map(th=>th.textContent),['Action','Proforma Invoice']);
 const old=structuredClone(db.records);
 assert.equal(button().closest('td').cellIndex,7);
 assert.equal(button().closest('td').dataset.label,'Proforma Invoice');
 assert.equal(button().classList.contains('is-issued'),false);
 button().querySelector('path').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
 assert.equal($('proformaDialog').open,true);
 assert.equal($('testDialog').open,false);
 assert.equal($('proformaNumber').value,'');
 await submit('   ');
 assert.equal(db.calls.length,0);
 assert.equal($('proformaDialog').open,true);
 $('cancelProforma').click();
 assert.equal($('proformaDialog').open,false);
 button().click();
 await submit('  0004/ISQI-۵  ');
 assert.deepEqual(db.calls,[{method:'PATCH',path:'emission_tests?id=eq.T-1&revision=eq.7',prefer:'return=representation'}]);
 assert.equal($('proformaDialog').open,false);
 assert.equal(button().textContent,'0004/ISQI-۵');
 assert(button().classList.contains('is-issued'));
 assert.equal(button('T-2').textContent,'');
 assert.deepEqual(db.records[1],old[1]);
 const {labProformaNumber,history,updatedAt,...rest}=db.records[0].data;
 assert.equal(labProformaNumber,'0004/ISQI-۵');
 assert.equal(history[0].actor,'test-editor');
 assert.equal(history[0].after,labProformaNumber);
 const {history:previousHistory,...expected}=old[0].data;
 assert.deepEqual(rest,expected);
 assert.equal(w.localStorage.length,0);
 w.dispatchEvent(new w.Event('bamco:central-ready'));await tick();
 button().click();
 assert.equal($('proformaNumber').value,labProformaNumber);
 await submit('00-09 <b>test</b>');
 assert.match(db.calls[1].path,/revision=eq\.8$/);
 assert.equal(button().textContent,'00-09 <b>test</b>');
 assert.equal(button().querySelector('b'),null);
 d.querySelector('[data-action="edit"][data-id="T-1"]').click();
 d.querySelector('[data-key="cells.C5"]').value='RENAMED';
 await $('testForm').onsubmit({preventDefault(){}});
 assert.equal(button('RENAMED').textContent,'00-09 <b>test</b>');
 assert.equal(db.records[0].data.labProformaNumber,'00-09 <b>test</b>');
});

test('proforma stays unsaved after network failure or concurrent edit and clears on session lock',async t=>{
 const {w,$,db,button,submit}=await setup(t);
 button().click();db.fail=true;await submit('009/A');await tick();
 assert.match($('proformaError').textContent,/offline/);
 assert.equal($('proformaNumber').value,'009/A');
 assert.equal(button().textContent,'');
 db.fail=false;db.records[0].revision++;db.records[0].data.labProformaNumber='external';
 await submit('009/A');await tick();
 assert.match($('proformaError').textContent,/changed/);
 assert.equal($('proformaDialog').open,true);
 assert.equal($('proformaNumber').value,'009/A');
 assert.equal(button().textContent,'external');
 await submit('retry');
 assert.equal(db.calls.length,2);
 assert.equal(db.records[0].data.labProformaNumber,'external');
 w.dispatchEvent(new w.CustomEvent('bamco:central-locked',{detail:{message:'Access removed'}}));
 assert.equal($('proformaDialog').open,false);
 assert.equal($('proformaNumber').value,'');
 assert.equal($('testRows').querySelector('td').colSpan,8);
});
