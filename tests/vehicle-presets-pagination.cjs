const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function setup(records=[],presets=[]){
 const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://example.test/',runScripts:'outside-only'}),w=dom.window,d=w.document;
 w.structuredClone=structuredClone;w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};
 const state={records:structuredClone(records),presets:structuredClone(presets),fail:false,conflict:false,writes:[]};
 w.BamcoCentral={ready:()=>true,user:()=>({id:'tester'}),ask(){},all:async table=>table==='emission_vehicle_defaults'?structuredClone(state.presets):state.records.map(data=>({id:data.id,data:structuredClone(data),revision:1})),request:async(path,options)=>{
  if(state.fail)throw Error('offline');state.writes.push({path,options});if(state.conflict)return [];
  if(path.startsWith('emission_vehicle_defaults')){const saved={...structuredClone(options.body),revision:2};state.presets=state.presets.filter(x=>x.id!==saved.id).concat(saved);return [saved]}
  if(options.method==='DELETE'){state.records=state.records.filter(x=>x.id!==decodeURIComponent(path.split('id=eq.')[1].split('&')[0]));return [{revision:2}]}
  const saved=structuredClone(options.body.data);state.records=state.records.filter(x=>x.id!==saved.id).concat(saved);return [{revision:2}];
 }};
 for(const name of ['form-schema.js','r83-form-adjustments.js','vehicle-defaults.js','register.js','keyboard-scroll.js'])w.eval(fs.readFileSync(name,'utf8'));
 await tick();return {dom,w,d,state,change(el,value){el.value=value;if(el.id==='defaultsVehicle'){el.dispatchEvent(new w.Event('input',{bubbles:true}));[...d.querySelectorAll('[data-default-model]')].find(x=>w.EmissionVehicleDefaults.key(x.dataset.defaultModel)===w.EmissionVehicleDefaults.key(value)).click();}else el.dispatchEvent(new w.Event('change',{bubbles:true}))},field:key=>d.querySelector('[data-key="cells.'+key+'"]')};
}
function fixed(ctx,key,value){const checkbox=ctx.d.querySelector('[data-fixed="cells.'+key+'"]');checkbox.checked=true;checkbox.dispatchEvent(new ctx.w.Event('change',{bubbles:true}));ctx.field(key).value=value;}
test('shared defaults persist per vehicle; fixed values, zero and custom lab remain editable in new tests',async t=>{
 const ctx=await setup([{id:'old',cells:{C15:'Vehicle A',C14:'Historical maker',C27:'1000',C17:'OLD-VIN'}}]);t.after(()=>ctx.dom.window.close());const {d,w,state,change,field}=ctx;
 d.getElementById('vehicleDefaults').click();change(d.getElementById('defaultsVehicle'),'Vehicle A');
 assert.equal(d.querySelector('[data-fixed="cells.C5"]'),null);assert.equal(d.querySelector('[data-key="cells.C6"]'),null);
 fixed(ctx,'C14','Chosen maker');fixed(ctx,'C94','0');fixed(ctx,'C50','225/65 R17');fixed(ctx,'C9','AIRIC Emission Lab EURO V');
 await d.getElementById('testForm').onsubmit({preventDefault(){}});
 assert.equal(d.getElementById('testDialog').open,false);assert.equal(state.presets.length,1);assert.equal(state.records.length,1);assert.equal(w.localStorage.length,0);
 assert.deepEqual(state.presets[0].cells,{C14:'Chosen maker',C94:'0',C50:'225/65 R17',C9:'AIRIC Emission Lab EURO V'});
 d.getElementById('createTest').click();const id=field('C5').value,date=field('C6').value;change(d.getElementById('vehiclePreset'),'Vehicle A');
 assert.equal(field('C14').value,'Chosen maker');assert.equal(field('C94').value,'0');assert.equal(field('C50').value,'225/65 R17');assert.equal(field('C9').value,'AIRIC Emission Lab EURO V');assert.equal(field('C17').value,'');assert.equal(field('C27').value,'');assert.equal(field('C5').value,id);assert.equal(field('C6').value,date);
 field('C14').value='Manual override';await d.getElementById('testForm').onsubmit({preventDefault(){}});assert.equal(state.presets[0].cells.C14,'Chosen maker');assert.equal(state.records.at(-1).cells.C14,'Manual override');
 d.querySelector('[data-action="edit"][data-id="old"]').click();assert.equal(field('C14').value,'Historical maker');d.getElementById('cancelDialog').click();
 d.getElementById('vehicleDefaults').click();change(d.getElementById('defaultsVehicle'),'Vehicle B');fixed(ctx,'C14','Maker B');await d.getElementById('testForm').onsubmit({preventDefault(){}});
 w.dispatchEvent(new w.Event('bamco:central-ready'));await tick();d.getElementById('vehicleDefaults').click();change(d.getElementById('defaultsVehicle'),'vehicle a');assert.equal(field('C14').value,'Chosen maker');
 d.getElementById('clearFixedFields').click();await d.getElementById('testForm').onsubmit({preventDefault(){}});assert.deepEqual(state.presets.find(x=>x.id==='vehicle a').cells,{});
 d.getElementById('createTest').click();change(d.getElementById('vehiclePreset'),'Vehicle A');assert.equal(field('C14').value,'');change(d.getElementById('vehiclePreset'),'Vehicle B');assert.equal(field('C14').value,'Maker B');
});
test('switch/discard, failed save and concurrent changes retain defaults draft until explicitly discarded',async t=>{
 const ctx=await setup([],[{id:'a',model:'A',cells:{C14:'Old'},revision:7}]);t.after(()=>ctx.dom.window.close());const {d,state,change,field}=ctx;
 d.getElementById('vehicleDefaults').click();change(d.getElementById('defaultsVehicle'),'A');field('C14').value='Unsaved';change(d.getElementById('defaultsVehicle'),'B');assert.equal(d.getElementById('discardDialog').open,true);d.getElementById('keepEditing').click();assert.equal(field('C14').value,'Unsaved');assert.equal(d.getElementById('defaultsVehicleName').textContent,'A');
 state.fail=true;await d.getElementById('testForm').onsubmit({preventDefault(){}});assert.equal(d.getElementById('testDialog').open,true);assert.match(d.getElementById('dialogNotice').textContent,/offline/);assert.equal(field('C14').value,'Unsaved');
 state.fail=false;state.conflict=true;await d.getElementById('testForm').onsubmit({preventDefault(){}});assert.match(state.writes.at(-1).path,/revision=eq.7/);assert.match(d.getElementById('dialogNotice').textContent,/changed on another device/);assert.equal(state.presets[0].cells.C14,'Old');
 change(d.getElementById('defaultsVehicle'),'B');d.getElementById('discardChanges').click();assert.equal(d.getElementById('testDialog').open,true);assert.equal(d.getElementById('defaultsVehicleName').textContent,'B');assert.equal(field('C14').value,'');
 fixed(ctx,'C14','');await d.getElementById('testForm').onsubmit({preventDefault(){}});assert.match(d.getElementById('dialogNotice').textContent,/Enter a value/);
});
test('pagination shows each record once with global numbering, clamps after deletion and resets on page-size change',async t=>{
 const ctx=await setup(Array.from({length:11},(_,i)=>({id:'test-'+String(i+1).padStart(2,'0'),cells:{C6:'1405/08/'+String(i+1).padStart(2,'0')}})));t.after(()=>ctx.dom.window.close());const {d,change}=ctx;
 assert.equal(d.getElementById('pageSize').value,'20');assert.equal(d.querySelectorAll('#testRows tr').length,11);
 change(d.getElementById('pageSize'),'5');assert.equal(d.querySelectorAll('#testRows tr').length,5);assert.equal(d.getElementById('previousPage').disabled,true);
 const seen=[];for(let page=0;page<3;page++){seen.push(...[...d.querySelectorAll('#testRows tr')].map(tr=>Number(tr.cells[0].textContent)));if(page<2)d.getElementById('nextPage').click()}
 assert.deepEqual(seen,[11,10,9,8,7,6,5,4,3,2,1]);assert.equal(d.getElementById('nextPage').disabled,true);
 d.querySelector('[data-action="delete"]').click();await d.getElementById('confirmDelete').onclick();assert.equal(d.getElementById('pageIndicator').textContent,'Page 2 of 2');assert.equal(d.querySelectorAll('#testRows tr').length,5);
 change(d.getElementById('pageSize'),'10');assert.equal(d.getElementById('pageIndicator').textContent,'Page 1 of 1');assert.equal(d.querySelectorAll('#testRows tr').length,10);
});

test('vehicle menu filters, supports keyboard selection and Escape, and applies 20 rows by default',async t=>{
 const ctx=await setup(Array.from({length:27},(_,i)=>({id:'record-'+i,cells:{C15:i%2?'BAC X3 PRO':'Pickup Rely'}})));
 t.after(()=>ctx.dom.window.close());const {d,w}=ctx;
 assert.equal(d.querySelectorAll('#testRows tr').length,20);assert.equal(d.getElementById('pageIndicator').textContent,'Page 1 of 2');
 d.getElementById('vehicleDefaults').click();const picker=d.getElementById('defaultsVehiclePicker');picker.open=true;
 const input=d.getElementById('defaultsVehicle');input.value='x3';input.dispatchEvent(new w.Event('input',{bubbles:true}));
 assert.equal(d.querySelector('[data-default-model]').dataset.defaultModel,'BAC X3 PRO');
 input.focus();input.dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));
 assert.equal(d.activeElement.dataset.defaultModel,'BAC X3 PRO');d.activeElement.click();
 assert.equal(d.getElementById('defaultsVehicleName').textContent,'BAC X3 PRO');
 d.getElementById('defaultsVehiclePicker').open=true;d.getElementById('defaultsVehicle').focus();
 d.activeElement.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
 assert.equal(d.getElementById('defaultsVehiclePicker').open,false);assert.equal(d.getElementById('testDialog').open,true);
 assert.equal(d.activeElement.id,'defaultsVehicleTrigger');
 const search=d.getElementById('defaultsVehicle');d.getElementById('defaultsVehiclePicker').open=true;search.value='New model';search.dispatchEvent(new w.Event('input',{bubbles:true}));search.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
 assert.equal(d.getElementById('defaultsVehicleName').textContent,'New model');
});
