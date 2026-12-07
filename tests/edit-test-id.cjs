const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),{JSDOM}=require('jsdom');
test('edit ID updates original row and preserves results; rejects duplicate and empty IDs',async t=>{
 const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://example.com',runScripts:'outside-only'}),w=dom.window,d=w.document;t.after(()=>w.close());
 w.structuredClone=structuredClone;w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
 let records=[{id:'OLD',data:{id:'OLD',cells:{C5:'OLD',C6:'1405/09/16',C15:'Pickup Rely'},results:{CO2:197.073},attachments:[],history:[]},revision:3},{id:'EXISTING',data:{id:'EXISTING',cells:{C5:'EXISTING',C6:'1405/09/16'}},revision:1}],calls=[];
 w.BamcoCentral={ready:()=>true,user:()=>({id:'tester'}),all:async table=>table==='emission_tests'?structuredClone(records):[],request:async(path,opts)=>{calls.push({path,opts});records[0]={id:opts.body.id,data:structuredClone(opts.body.data),revision:4};return[records[0]];}};
 for(const f of ['form-schema.js','r83-form-adjustments.js','vehicle-defaults.js','register.js'])w.eval(fs.readFileSync(f,'utf8'));
 await new Promise(r=>setImmediate(r));d.querySelector('[data-action="edit"][data-id="OLD"]').click();
 const id=d.querySelector('[data-key="cells.C5"]');assert.equal(id.readOnly,false);
 for(const value of ['','EXISTING']){id.value=value;await d.querySelector('#testForm').onsubmit({preventDefault(){}});assert.equal(calls.length,0);}
 id.value='NEW';d.querySelector('[data-key="cells.C6"]').value='1405/09/17';await d.querySelector('#testForm').onsubmit({preventDefault(){}});
 assert.equal(calls.length,1);assert.equal(calls[0].path,'emission_tests?id=eq.OLD&revision=eq.3');assert.equal(calls[0].opts.method,'PATCH');assert.equal(records[0].data.id,'NEW');assert.equal(records[0].data.cells.C5,'NEW');assert.equal(records[0].data.cells.C6,'1405/09/17');assert.equal(records[0].data.results.CO2,197.073);assert.equal(d.querySelectorAll('[data-action="edit"][data-id="OLD"]').length,0);assert.ok(d.querySelector('[data-action="edit"][data-id="NEW"]'));
});
