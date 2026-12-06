const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom'),ExcelJS=require('exceljs');
const grades=require('../emission-grades.js'),regression=require('../regression.js');
const fixture=(id='one',model='BAC X3 PRO',co2=160)=>{const r={id,cells:{C5:id,C6:'1405/08/01',C15:model,C21:'M1',C110:1278,E103:co2,C103:300,D103:80,gradeVan:'No',gradeAutomatic:'No',gradeAWD:'No'}};grades.calculate(r).forEach((result,s)=>result.bands.forEach((b,i)=>r.cells[grades.key(s+1,i)]=b.high));return r};
function browser(files,records=[],presets=[]){const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://example.test',runScripts:'outside-only'}),w=dom.window;w.structuredClone=structuredClone;w.scrollTo=()=>{};w.ExcelJS=ExcelJS;w.requestAnimationFrame=fn=>fn();w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false};w.BamcoCentral={ready:()=>true,user:()=>({id:'tester'}),all:async table=>table==='emission_vehicle_defaults'?structuredClone(presets):records.map(data=>({id:data.id,revision:1,data:structuredClone(data)})),request:async(path,options)=>{w.lastWrite=structuredClone(options.body);return [{...options.body,revision:2}]},ask(){}};const charts=[];w.Chart=class{constructor(el,config){this.id=el.id;this.config=config;charts.push(this)}destroy(){this.destroyed=true}};for(const f of files)w.eval(fs.readFileSync(f,'utf8'));return {dom,w,d:w.document,charts};}
const common=['form-schema.js','r83-form-adjustments.js','co2-engine.js','emission-grades.js','regression.js'];
test('product stages match calculator and use Combined CO2; all A–G+ upper boundaries are inclusive',()=>{
 const record=fixture(),both=grades.calculate(record);assert.equal(both[0].g,167);assert.equal(both[1].g,163);assert.equal(both[0].bands[7].high,183.70000000000002);
 for(const stage of [1,2]){const result=grades.evaluate(record,stage);assert.equal(result.co2,160);assert.equal(result.grade,'G');for(let i=0;i<8;i++){assert.equal(grades.classify(result.values[i],result.values),grades.grades[i]);assert.equal(grades.classify(result.values[i]+1e-6,result.values),grades.grades[i+1]||'Above G+');assert.equal(grades.position(result.values[i],result.values),i+1)}}
 record.cells.gradeAutomatic='Yes';record.cells.gradeAWD='Yes';assert.equal(grades.calculate(record)[0].g,167*1.1);
 record.cells.C21='N1';record.cells.C110=1431;assert.throws(()=>grades.calculate(record),/allowance rule/);record.cells.gradeTable2Rule='Single 5%';assert.equal(grades.calculate(record)[0].g,224*1.05);record.cells.gradeTable2Rule='5% per case';assert.equal(grades.calculate(record)[1].g,217*1.1);
 delete record.cells.gradeAWD;assert.throws(()=>grades.calculate(record),/permanent AWD/);
});
test('partial/invalid stage limits never produce a grade, manual limits and legacy mass remain usable',()=>{
 const r=fixture();r.cells.gradeStage1_7='';assert.match(grades.evaluate(r,1).error,/eight/);r.cells.gradeStage1_7=100;assert.match(grades.bounds(r,1).error,/increasing/);for(let i=0;i<8;i++)r.cells[grades.key(1,i)]=(i+1)*25;r.cells.E103=0;assert.equal(grades.evaluate(r,1).grade,'A');r.cells.E103=-1;assert.match(grades.evaluate(r,1).error,/invalid/);r.cells.C90=1390;r.cells.C110=160;r.cells.E103=160;assert.equal(grades.mass(r),1390);assert.equal(grades.bounds({cells:{}},1).empty,true);r.cells.E103='';r.results={CO2:{combined:160}};assert.match(grades.evaluate(r,2).error,/missing/);
});
test('linear intercept, nonlinear curvature, recent three points and degenerate inputs',()=>{
 const linear=regression.fit([{x:1,y:12},{x:2,y:14},{x:3,y:16}]);assert.equal(linear.predict(4),18);assert.equal(linear.r2,1);
 const quadratic=regression.fit([1,2,3,4].map(x=>({x,y:2*x*x+3*x+4})),'nonlinear');assert.ok(Math.abs(quadratic.predict(5)-69)<1e-9);
 const last=regression.fit([{x:1,y:100},{x:2,y:10},{x:3,y:20},{x:4,y:30}],'last3');assert.equal(last.n,3);assert.equal(last.predict(5),40);
 assert.ok(regression.fit([{x:1,y:1}]).error);assert.ok(regression.fit([{x:1,y:1},{x:2,y:2}],'nonlinear').error);assert.ok(regression.fit([{x:1,y:1},{x:1,y:2}]).error);assert.ok(regression.fit([{x:1,y:1},{x:2,y:2}],'last3').error);
 const stable=regression.fit([1,2,3].map(x=>({x:1e9+x,y:x*x})),'nonlinear');assert.ok(Math.abs(stable.predict(1e9+4)-16)<1e-8);
});
test('real XLSX template/export/import share independent Type, Variant, Version and both full stage limits',async t=>{
 const {dom,w}=browser([...common,'excel-export.js','excel-import.js']);t.after(()=>dom.window.close());
 const r=fixture();Object.assign(r.cells,{vehicleType:'NX21',vehicleVariant:'A2',vehicleVersion:'003',C16:'legacy / unsplit',C94:0});r.attachments=[{name:'report.pdf',kind:'lab',at:'1405/08/01'}];
 const bytes=await w.BAMCOExcel.buildWorkbook(r).xlsx.writeBuffer(),workbook=new ExcelJS.Workbook();await workbook.xlsx.load(bytes);const imported=w.BAMCOExcelImport.parseWorksheet(workbook.worksheets[0]);
 for(const key of ['vehicleType','vehicleVariant','vehicleVersion','C16','C94',...Array.from({length:8},(_,i)=>grades.key(1,i)),...Array.from({length:8},(_,i)=>grades.key(2,i))])assert.equal(imported.cells[key],r.cells[key],key);
 const template=w.BAMCOExcel.buildWorkbook({cells:{}},{template:true}),labels=[];template.worksheets[0].eachRow(row=>labels.push(row.getCell(2).value));for(const label of ['Commercial Name','Type','Variant','Version','G+ upper limit (g/km)'])assert.ok(labels.includes(label),label);assert.equal(labels.filter(x=>x==='G+ upper limit (g/km)').length,2);
 const old=new ExcelJS.Workbook();await old.xlsx.load(Buffer.from(JSON.parse(fs.readFileSync('tests/fixtures/legacy-template.json','utf8')),'base64'));old.worksheets[0].eachRow(row=>{if(row.getCell(2).value==='Unique test ID')row.getCell(3).value='legacy-import';if(String(row.getCell(2).value).startsWith('Date'))row.getCell(3).value='1405/08/01';if(row.getCell(2).value==='Variant / Version')row.getCell(3).value='old-combined';});const legacy=w.BAMCOExcelImport.parseWorksheet(old.worksheets[0]);assert.equal(legacy.cells.C16,'old-combined');assert.equal(legacy.cells.vehicleVariant,undefined);
});
test('known inputs are reused before section 16; stage limits update automatically, stay locked and save full precision',async t=>{
 const {dom,w,d}=browser([...common,'vehicle-defaults.js','register.js'],[fixture()]);t.after(()=>dom.window.close());await new Promise(setImmediate);d.querySelector('[data-action="edit"]').click();
 const field=k=>d.querySelector('[data-key="cells.'+k+'"]'),output=k=>d.querySelector('[data-calculated="cells.'+k+'"]');
 assert.ok(field('vehicleType'));assert.ok(field('vehicleVariant'));assert.ok(field('vehicleVersion'));
 assert.equal(d.getElementById('calculateGradeLimits'),null);assert.equal(d.querySelector('.grade-calculator-tools'),null);assert.equal(field('gradeStage1_6'),null);assert.equal(output('gradeStage1_6').textContent,'167');
 const inputs=d.querySelector('[data-record-section="14"]');assert.match(inputs.textContent,/Mass in Running Order/);assert.match(inputs.textContent,/1,278/);assert.equal(inputs.querySelector('[data-key="cells.E103"]'),null);assert.equal(inputs.querySelector('[data-key="cells.C110"]'),null);
 field('C110').value='1400';field('C110').dispatchEvent(new w.Event('input',{bubbles:true}));assert.ok(Number(output('gradeStage1_6').textContent)>167);assert.ok(Number(output('gradeStage2_6').textContent)>163);assert.match(d.querySelector('[data-grade-summary="1"]').textContent,/Combined CO₂/);
 field('gradeAWD').value='';field('gradeAWD').dispatchEvent(new w.Event('change',{bubbles:true}));assert.match(d.getElementById('gradeInputStatus').textContent,/permanent AWD/);assert.equal(output('gradeStage1_6').textContent,'—');assert.equal(output('gradeStage2_7').textContent,'—');
 field('gradeAWD').value='No';field('gradeAWD').dispatchEvent(new w.Event('change',{bubbles:true}));const exact=grades.calculate({cells:{C21:'M1',C110:1400,gradeVan:'No',gradeAutomatic:'No',gradeAWD:'No'}})[0].bands[1].high;
 await d.getElementById('testForm').onsubmit({preventDefault(){}});assert.equal(w.lastWrite.data.cells.gradeStage1_1,exact);
});
test('missing values can be entered in section 15 and stay synchronized with original fields; clearing mass clears stale limits',async t=>{
 const {dom,w,d}=browser([...common,'vehicle-defaults.js','register.js'],[]);t.after(()=>dom.window.close());await new Promise(setImmediate);d.getElementById('createTest').click();
 const section=d.querySelector('[data-record-section="14"]'),field=k=>section.querySelector('[data-key="cells.'+k+'"]'),set=(k,v)=>{field(k).value=v;field(k).dispatchEvent(new w.Event('input',{bubbles:true}))};
 set('C21','M1');set('C110','1278');const co2=d.querySelector('[data-key="cells.E103"]');co2.value='160';co2.dispatchEvent(new w.Event('input',{bubbles:true}));set('gradeVan','No');set('gradeAutomatic','No');set('gradeAWD','No');
 assert.equal(d.querySelector('[data-key="cells.C110"]').value,'1278');assert.equal(d.querySelector('[data-key="cells.E103"]').value,'160');assert.equal(d.querySelector('[data-calculated="cells.gradeStage1_6"]').textContent,'167');assert.match(d.querySelector('[data-grade-summary="2"]').textContent,/grade: G/);
 set('C110','');assert.equal(d.querySelector('[data-calculated="cells.gradeStage1_6"]').textContent,'—');assert.equal(d.querySelector('[data-key="cells.C110"]').value,'');
 set('C110','1431');set('C21','N1');assert.equal(d.querySelector('[data-grade-commercial]').hidden,false);assert.match(d.getElementById('gradeInputStatus').textContent,/allowance rule/);set('gradeTable2Rule','Single 5%');assert.equal(d.querySelector('[data-calculated="cells.gradeStage1_6"]').textContent,'224');
 await d.getElementById('testForm').onsubmit({preventDefault(){}});assert.equal(w.lastWrite.data.cells.gradeStage2_6,217);assert.equal(w.lastWrite.data.cells.C110,1431);
});
test('vehicle defaults compute locked limits from checked inputs, persist them and reuse them in new tests',async t=>{
 const {dom,w,d}=browser([...common,'vehicle-defaults.js','register.js'],[fixture()]);t.after(()=>dom.window.close());await new Promise(setImmediate);d.getElementById('vehicleDefaults').click();d.querySelector('[data-default-model="BAC X3 PRO"]').click();
 for(const [key,value] of [['C21','M1'],['C110','1278'],['gradeVan','No'],['gradeAutomatic','Yes'],['gradeAWD','No']]){const checkbox=d.querySelector('[data-fixed="cells.'+key+'"]');checkbox.checked=true;checkbox.dispatchEvent(new w.Event('change',{bubbles:true}));const controls=d.querySelectorAll('[data-key="cells.'+key+'"]');controls[controls.length-1].value=value;controls[controls.length-1].dispatchEvent(new w.Event('input',{bubbles:true}));assert.ok([...controls].every(c=>!c.disabled&&c.value===value));}
 assert.equal(d.querySelector('[data-fixed="cells.gradeStage1_6"]'),null);assert.equal(d.querySelector('[data-calculated="cells.gradeStage1_6"]').textContent,'175.35');
 await d.getElementById('testForm').onsubmit({preventDefault(){}});assert.equal(w.lastWrite.cells.gradeStage1_6,167*1.05);assert.equal(w.lastWrite.cells.C90,undefined);
 d.getElementById('createTest').click();const vehicle=d.getElementById('vehiclePreset');vehicle.value='BAC X3 PRO';vehicle.dispatchEvent(new w.Event('change',{bubbles:true}));assert.equal(d.querySelector('[data-calculated="cells.gradeStage1_6"]').textContent,'175.35');
});
test('unambiguous existing transmission and drive values are reused and ambiguous changes prompt for missing features',async t=>{
 const record=fixture();delete record.cells.gradeAutomatic;delete record.cells.gradeAWD;record.cells.C30='CVT';record.cells.C31='FWD';
 const {dom,w,d}=browser([...common,'vehicle-defaults.js','register.js'],[record]);t.after(()=>dom.window.close());await new Promise(setImmediate);d.querySelector('[data-action="edit"]').click();
 const input=k=>d.querySelector('[data-key="cells.'+k+'"]');assert.equal(input('gradeAutomatic').tagName,'SELECT');assert.equal(input('gradeAWD').tagName,'SELECT');assert.equal(input('gradeAutomatic').value,'Yes');assert.equal(input('gradeAWD').value,'No');assert.equal(d.querySelector('[data-calculated="cells.gradeStage1_6"]').textContent,'175.35');
 input('C30').value='Manual';input('C30').dispatchEvent(new w.Event('input',{bubbles:true}));assert.equal(input('gradeAutomatic').value,'No');assert.equal(d.querySelector('[data-calculated="cells.gradeStage1_6"]').textContent,'167');
 input('C31').value='AWD';input('C31').dispatchEvent(new w.Event('change',{bubbles:true}));assert.ok(input('gradeAWD'));assert.equal(d.querySelector('[data-calculated="cells.gradeStage1_6"]').textContent,'—');
 input('gradeAWD').value='Yes';input('gradeAWD').dispatchEvent(new w.Event('change',{bubbles:true}));assert.equal(d.querySelector('[data-calculated="cells.gradeStage1_6"]').textContent,'175.35');
 assert.equal(grades.feature({cells:{C30:'CVT',gradeAutomatic:'No'}},'gradeAutomatic'),'No');assert.equal(grades.feature({cells:{C31:'4WD'}},'gradeAWD'),'');
});
test('defaults exclude measured Combined CO2, expose all three Yes/No selects, and omit empty stage summaries',async t=>{
 const record=fixture(),presets=[{id:'bac x3 pro',model:'BAC X3 PRO',cells:{C21:'M1',C110:1278,C30:'CVT',C31:'FWD',gradeVan:'No',E103:999},revision:1}];
 const {dom,w,d}=browser([...common,'vehicle-defaults.js','register.js'],[record],presets);t.after(()=>dom.window.close());await new Promise(setImmediate);d.getElementById('vehicleDefaults').click();d.querySelector('[data-default-model="BAC X3 PRO"]').click();
 assert.equal(d.querySelector('[data-key="cells.E103"]'),null);assert.equal(d.querySelector('[data-fixed="cells.E103"]'),null);assert.equal(d.querySelector('[data-grade-summary]'),null);
 for(const key of ['gradeVan','gradeAutomatic','gradeAWD']){const select=d.querySelector('[data-key="cells.'+key+'"]');assert.equal(select.tagName,'SELECT');assert.deepEqual([...select.options].map(o=>o.value),['','Yes','No']);assert.ok(d.querySelector('[data-fixed="cells.'+key+'"]'));}
 const fixed=d.querySelector('[data-fixed="cells.gradeAutomatic"]');fixed.checked=true;fixed.dispatchEvent(new w.Event('change',{bubbles:true}));const select=d.querySelector('[data-key="cells.gradeAutomatic"]');assert.equal(select.value,'Yes');assert.equal(select.disabled,false);select.value='No';select.dispatchEvent(new w.Event('change',{bubbles:true}));assert.equal(d.querySelector('[data-calculated="cells.gradeStage1_6"]').textContent,'167');
 await d.getElementById('testForm').onsubmit({preventDefault(){}});assert.equal(w.lastWrite.cells.E103,undefined);assert.equal(w.lastWrite.cells.gradeAutomatic,'No');
 d.getElementById('createTest').click();const vehicle=d.getElementById('vehiclePreset');vehicle.value='BAC X3 PRO';vehicle.dispatchEvent(new w.Event('change',{bubbles:true}));assert.equal(d.querySelector('[data-key="cells.E103"]').value,'');assert.ok([...d.querySelectorAll('[data-grade-summary]')].every(el=>el.hidden));assert.equal(record.cells.E103,160);
});
test('Excel import calculates missing stage outputs and replaces manually altered derived values',async t=>{
 const {dom,w}=browser([...common,'excel-export.js','excel-import.js']);t.after(()=>dom.window.close());const r=fixture();for(const stage of [1,2])for(let i=0;i<8;i++)delete r.cells[grades.key(stage,i)];
 const wb=w.BAMCOExcel.buildWorkbook(r),ws=wb.worksheets[0];ws.eachRow(row=>{if(row.getCell(2).value==='G upper limit (g/km)')row.getCell(3).value=999;});const result=w.BAMCOExcelImport.parseWorksheet(ws);assert.equal(result.cells.gradeStage1_6,167);assert.equal(result.cells.gradeStage2_6,163);assert.equal(result.cells.gradeStage1_7,167*1.1);
});
test('dashboard starts empty; only one vehicle is selected and Apply commits the selection',async t=>{
 const records=['A','B'].flatMap((model,k)=>[1,2,3].map(i=>{const r=fixture(model+i,model,140+i*2);Object.assign(r.cells,{C6:'1405/08/0'+i,E99:k*100+i*10,C19:i*100,C57:20+i,C58:23+i});return r}));
 const {dom,w,d,charts}=browser([...common,'dashboard-live.js'],records);t.after(()=>dom.window.close());await new Promise(setImmediate);d.getElementById('dashboardTab').click();assert.equal(d.querySelectorAll('#dashboardPanel canvas').length,0);assert.equal(d.querySelector('.dashboard-kpis'),null);
 const select=model=>{const input=[...d.querySelectorAll('[data-vehicle]')].find(x=>x.dataset.vehicle===model);input.checked=true;input.dispatchEvent(new w.Event('change',{bubbles:true}))};select('A');assert.equal(d.querySelectorAll('#dashboardPanel canvas').length,0);d.getElementById('applyDashboardFilters').click();assert.ok(d.getElementById('temperatureEnvironment'));assert.equal(d.getElementById('forecastMethod').options.length,3);for(const id of ['temperatureEnvironment','humidityEnvironment','pressureEnvironment']){const c=charts.filter(c=>c.id===id).at(-1);if(c){assert.equal(c.config.type,'scatter');assert.equal(c.config.options.scales.x.title.text,'Combined CO₂ (g/km)');assert.equal(c.config.data.datasets[0].data[0].x,142);}}select('B');assert.ok(d.getElementById('temperatureEnvironment'));d.getElementById('applyDashboardFilters').click();assert.ok(d.getElementById('temperatureEnvironment'));assert.equal(d.querySelectorAll('[data-vehicle]:checked').length,1);assert.equal(d.querySelector('[data-vehicle]:checked').dataset.vehicle,'B');for(const vehicle of [0])for(const stage of [1,2]){const id='gradeChart'+vehicle+'Stage'+stage;assert.ok(d.getElementById(id));const chart=charts.filter(c=>c.id===id).at(-1);assert.ok(chart.config.data.datasets.every(ds=>ds.label.startsWith('Stage '+stage)));assert.equal(chart.config.options.scales.y.title.text,'Combined CO₂ (g/km)');const axis={};chart.config.options.scales.y.afterBuildTicks(axis);assert.equal(axis.ticks.length,8);assert.equal(axis.ticks[0].value,grades.calculate(records[0])[stage-1].bands[0].high);assert.equal(chart.config.options.scales.y.grid.display,false);assert.equal(chart.config.options.scales.x.grid.display,false);assert.equal(chart.config.options.scales.y.ticks.callback(112.43930880000002),'112.44');assert.equal(chart.config.data.datasets[0].data[0].y,142);assert.ok(d.getElementById(id).closest('article').contains(d.getElementById('gradeForecastMethod')));assert.equal(d.getElementById(id).closest('article').querySelector('p'),null);}
 const trend=charts.filter(c=>c.id==='timeTrend').at(-1).config.data.datasets,forecasts=trend.filter(x=>x.label.includes('Next test forecast'));assert.equal(forecasts.length,1);for(const chart of charts.filter(c=>!c.destroyed))for(const ds of chart.config.data.datasets.filter(ds=>ds.regression||/forecast/i.test(ds.label))){assert.equal(ds.borderColor,'#d62828');assert.equal(ds.backgroundColor,'#d62828');assert.equal(ds.borderWidth,1);assert.equal(ds.borderDash.length,0);assert.equal(ds.tension,0);}assert.equal(forecasts[0].data.at(-1).y,140);assert.equal(forecasts[0].label,'B · Next test forecast');assert.equal(d.getElementById('timeTrendNote'),null);assert.ok(d.getElementById('mileageRelation').closest('.wide'));assert.ok(d.getElementById('temperatureRelation').closest('.wide'));
 for(const id of ['forecastMethod','gradeForecastMethod','mileageForecastMethod','temperatureForecastMethod']){assert.deepEqual([...d.getElementById(id).options].map(x=>x.value),['linear','nonlinear','last3']);d.getElementById(id).value='nonlinear';d.getElementById(id).dispatchEvent(new w.Event('change',{bubbles:true}))}
 d.getElementById('resetDashboardFilters').click();assert.equal(d.querySelectorAll('#dashboardPanel canvas').length,0);
});
test('grade result row follows Final result, recalculates live and saves both stages without changing Pass/Fail',async t=>{
 const r=fixture();r.cells.C151='Pass';
 const {dom,w,d}=browser([...common,'vehicle-defaults.js','register.js'],[r]);t.after(()=>dom.window.close());await new Promise(r=>setTimeout(r,5));
 d.querySelector('[data-action="edit"]').click();
 const output=d.querySelector('[data-calculated="cells.gradeCalculation"]');assert.ok(output);assert.match(output.textContent,/Stage 1: G · Stage 2: G/);
 assert.equal(output.closest('tr').previousElementSibling.querySelector('[data-key]').dataset.key,'cells.C151');
 const measured=d.querySelector('[data-key="cells.E103"]');measured.value='110';measured.dispatchEvent(new w.Event('input',{bubbles:true}));assert.match(output.textContent,/Stage 1: B · Stage 2: B/);
 d.getElementById('saveRecord').click();await new Promise(r=>setTimeout(r,5));assert.equal(w.lastWrite.data.cells.C151,'Pass');assert.equal(w.lastWrite.data.cells.gradeResult1,'B');assert.equal(w.lastWrite.data.cells.gradeResult2,'B');
});
test('bulk defaults preserve identity, raw results, Pass/Fail and other models; missing CO2 stays unassessed',()=>{
 const apply=require('../apply-defaults.js'),r=fixture();Object.assign(r.cells,{C151:'Fail',C17:'unique-vin',C90:1400});r.results={CO2:{combined:160}};
 const preset={id:'bac x3 pro',model:'BAC X3 PRO',revision:4,cells:{C21:'M1',C110:1290,C30:'CVT',C31:'FWD',gradeVan:'No',E103:999,C151:'Pass',C5:'bad',C17:'bad'}};
 const plan=apply.prepare(r,preset,{actor:'tester'});for(const k of ['C5','C6','C15','C17','E103','C103','D103','C151'])assert.deepEqual(plan.record.cells[k],r.cells[k]);assert.deepEqual(plan.record.results,r.results);assert.equal(plan.record.cells.C90,1290);assert.equal(plan.record.cells.gradeResult1,'F');assert.equal(plan.record.cells.gradeResult2,'F');assert.equal(r.cells.C110,1278);assert.ok(plan.changes.every(c=>c.presetRevision===4));assert.equal(apply.prepare(plan.record,preset,{actor:'tester'}).changes.length,0);
 const missing=structuredClone(r);missing.cells.E103='';const unassessed=apply.prepare(missing,preset,{actor:'tester'});assert.equal(unassessed.assessed,false);assert.equal(unassessed.record.cells.gradeResult1,'');assert.match(unassessed.record.cells.gradeCalculation,/Not assessed/);
 assert.throws(()=>apply.prepare(fixture('other','Other'),preset,{actor:'tester'}),/does not match/);assert.throws(()=>apply.prepare(r,preset,{}),/authenticated/);
});
test('bulk action uses authenticated revision-guarded writes only for the selected vehicle',async t=>{
 const r=fixture(),other=fixture('other','Other');const preset={id:'bac x3 pro',model:'BAC X3 PRO',revision:4,cells:{C21:'M1',C110:'1290',C30:'CVT',C31:'FWD',gradeVan:'No'}};
 const {dom,w,d}=browser([...common,'vehicle-defaults.js','apply-defaults.js','register.js'],[r,other],[preset]);t.after(()=>dom.window.close());await new Promise(r=>setTimeout(r,5));
 d.getElementById('vehicleDefaults').click();d.querySelector('[data-default-model="BAC X3 PRO"]').click();d.getElementById('applySavedDefaults').click();await new Promise(r=>setTimeout(r,10));assert.equal(w.lastWrite.data.id,'one');assert.equal(w.lastWrite.data.cells.gradeResult1,'F');assert.equal(w.lastWrite.data.cells.C151,r.cells.C151);assert.match(d.querySelector('#dialogNotice').textContent,/1 tests updated/);
});
test('all requested charts forecast; environment cycle switches only measured phase, with CO2 on x',async t=>{
 const records=[1,2,3,4].map(i=>{const r=fixture('env'+i,'X3',150+i*2);Object.assign(r.cells,{C6:'1405/08/0'+i,E99:.2+i*.01,C19:100*i,C57:20+i,C58:30+i,C59:7+i,C60:10+i,C61:1000+i,C62:1010+i});return r});
 const {dom,w,d,charts}=browser([...common,'dashboard-live.js'],records);t.after(()=>dom.window.close());await new Promise(setImmediate);d.getElementById('dashboardTab').click();d.querySelector('[data-vehicle]').checked=true;d.querySelector('[data-vehicle]').dispatchEvent(new w.Event('change',{bubbles:true}));d.getElementById('applyDashboardFilters').click();
 const latest=id=>charts.filter(c=>c.id===id&&!c.destroyed).at(-1).config;
 for(const id of ['co2Mass','mileageRelation','temperatureRelation','temperatureEnvironment','humidityEnvironment','pressureEnvironment']){const c=latest(id);assert.ok(c.data.datasets.some(ds=>/Forecast/.test(ds.label)));for(const ds of c.data.datasets.filter(ds=>ds.regression||/Forecast/.test(ds.label))){assert.equal(ds.borderColor,'#d62828');assert.equal(ds.borderWidth,1);}}
 for(const [id,y] of [['temperatureEnvironment',31],['humidityEnvironment',11],['pressureEnvironment',1011]]){const phase=d.getElementById(id+'Phase');assert.deepEqual([...phase.options].map(o=>o.text),['Urban','Extra Urban']);phase.value='p2';phase.dispatchEvent(new w.Event('change',{bubbles:true}));const c=latest(id);assert.equal(c.data.datasets[0].label,'Extra Urban');assert.equal(c.data.datasets[0].data[0].x,152);assert.equal(c.data.datasets[0].data[0].y,y);assert.equal(c.options.scales.x.title.text,'Combined CO₂ (g/km)');const select=d.getElementById(id+'Forecast');assert.equal(select.options.length,3);select.value='last3';select.dispatchEvent(new w.Event('change',{bubbles:true}));assert.ok(latest(id).data.datasets.some(ds=>/Forecast/.test(ds.label)));}
 assert.equal(d.getElementById('massForecastMethod').options.length,3);assert.ok(!d.getElementById('dashboardPanel').textContent.includes('Separate series'));
});
test('new A5PRO and Pickup Rely defaults start unselected; all form and Excel fields align',async t=>{
 const source={id:'bac x3 pro',model:'BAC X3 PRO',revision:3,cells:{C14:'X3 manufacturer',C21:'M1',C30:'CVT',C31:'FWD',C110:1290,gradeVan:'No',gradeStage1_0:112}};
 const {dom,w,d}=browser([...common,'vehicle-defaults.js','register.js','excel-export.js','excel-import.js'],[fixture('a','A5PRO'),fixture('b','Pickup Rely')],[source]);t.after(()=>dom.window.close());await new Promise(setImmediate);
 const expected=[];
 d.getElementById('vehicleDefaults').click();
 for(const model of ['A5PRO','Pickup Rely']){
  d.querySelector('[data-default-model="'+model+'"]').click();
  assert.deepEqual([...new Set([...d.querySelectorAll('[data-fixed]:checked')].map(e=>e.dataset.fixed.slice(6)))].sort(),expected);
  for(const key of expected)assert.equal(d.querySelector('[data-key="cells.'+key+'"]').value,'',key);
  assert.equal(w.lastWrite,undefined);
 }
 const visible=Array.from(w.EMISSION_SCHEMA.groups.flatMap(([,f])=>f)).filter(([key,,type])=>type!=='computed'||key==='cells.C111'||key==='cells.gradeCalculation'||/^cells\.gradeStage[12]_\d$/.test(key));
 const defaultsKeys=[...new Set([...d.querySelectorAll('[data-field]')].map(e=>e.dataset.field))].sort();
 assert.deepEqual(defaultsKeys,[...visible.filter(([key])=>!['cells.E103','cells.gradeCalculation'].includes(key)).map(([key])=>key)].sort());
 d.getElementById('cancelDialog').click();d.getElementById('createTest').click();
 assert.deepEqual([...new Set([...d.querySelectorAll('[data-field]')].map(e=>e.dataset.field))].sort(),visible.map(([key])=>key).sort());
 const readLabels=wb=>{const labels=[];wb.worksheets[0].eachRow(row=>{const v=row.getCell(2).value;if(v&&!row.getCell(1).value&&!['FIELD','FILE NAME','Calculated grade'].includes(v))labels.push(v)});return labels.sort()};
 for(const template of [true,false]){const wb=w.BAMCOExcel.buildWorkbook({id:'parity',cells:{}},{template});assert.deepEqual(readLabels(wb),visible.map(([,label])=>label).sort());const lab=[];wb.worksheets[0].eachRow(row=>{if(row.getCell(2).value==='Laboratory')lab.push(row.getCell(3).dataValidation.formulae[0])});assert.match(lab[0],/ISQI/);}
});
test('95% future-observation intervals match independent SciPy references for all three models',()=>{
 const points=[11,14,13,18,16,22].map((y,i)=>({x:i+1,y}));
 for(const [method,lower,upper,df] of [['linear',14.895276081265308,29.638057252068045,4],['nonlinear',10.180662349901585,38.01933765009838,3],['last3',-53.09850006964368,98.43183340297699,1]]){
  const interval=regression.fit(points,method).predictionInterval(7);assert.equal(interval.df,df);assert.equal(interval.level,.95);assert.ok(Math.abs(interval.lower-lower)<1e-8);assert.ok(Math.abs(interval.upper-upper)<1e-8);
 }
 assert.match(regression.fit(points.slice(0,2),'linear').predictionInterval(3).error,/at least 3/);
 assert.match(regression.fit(points.slice(0,3),'nonlinear').predictionInterval(4).error,/at least 4/);
 const shifted=regression.fit(points.map(p=>({x:p.x+1e9,y:p.y})),'nonlinear').predictionInterval(1e9+7);assert.ok(Math.abs(shifted.upper-38.01933765009838)<1e-7);
});
test('all forecast charts draw red capped prediction intervals, include bounds in click tooltips and fit the full interval',async t=>{
 const values=[160,164,162,169,166,172],records=values.map((co2,i)=>{const r=fixture('pi'+i,'X3',co2);Object.assign(r.cells,{C6:'1405/08/0'+(i+1),E99:co2/1000,C19:100*(i+1),C57:20+i+(i%2),C58:22+i,C59:7+i/4,C60:8+i/4,C61:1000+i%3,C62:1010+i});return r});
 const {dom,w,d,charts}=browser([...common,'dashboard-live.js'],records);t.after(()=>dom.window.close());await new Promise(setImmediate);d.getElementById('dashboardTab').click();const vehicle=d.querySelector('[data-vehicle]');vehicle.checked=true;vehicle.dispatchEvent(new w.Event('change',{bubbles:true}));d.getElementById('applyDashboardFilters').click();
 const ids=['co2Mass','timeTrend','gradeChart0Stage1','gradeChart0Stage2','mileageRelation','temperatureRelation','temperatureEnvironment','humidityEnvironment','pressureEnvironment'];
 for(const method of ['linear','nonlinear','last3']){
  for(const id of ['massForecastMethod','forecastMethod','gradeForecastMethod','mileageForecastMethod','temperatureForecastMethod','temperatureEnvironmentForecast','humidityEnvironmentForecast','pressureEnvironmentForecast']){d.getElementById(id).value=method;d.getElementById(id).dispatchEvent(new w.Event('change',{bubbles:true}));}
  for(const id of ids){const config=charts.filter(c=>c.id===id&&!c.destroyed).at(-1).config,dataset=config.data.datasets.find(ds=>ds.data.some(p=>p?.predictionInterval)),point=dataset.data.find(p=>p?.predictionInterval),interval=point.predictionInterval;assert.ok(!interval.error,id);assert.ok(interval.lower<=point.y&&interval.upper>=point.y);
   const axis=config.options.scales.y;assert.ok((axis.min??axis.suggestedMin)<=interval.lower);assert.ok((axis.max??axis.suggestedMax)>=interval.upper);
   const tooltip=config.options.plugins.tooltip.callbacks.label({dataset,raw:point,parsed:point,dataIndex:dataset.data.indexOf(point)});assert.ok(tooltip.some(line=>line==='95% prediction interval'));assert.ok(tooltip.some(line=>line.startsWith('Lower: ')));assert.ok(tooltip.some(line=>line.startsWith('Upper: ')));assert.deepEqual(Array.from(config.options.events),['click']);
   const segments=[],ctx={save(){},restore(){},beginPath(){},rect(){},clip(){},setLineDash(){},moveTo(x,y){segments.push(['M',x,y])},lineTo(x,y){segments.push(['L',x,y])},stroke(){}};
   config.plugins.find(p=>p.id==='predictionIntervals').beforeDatasetsDraw({ctx,chartArea:{left:0,top:0,width:500,height:500},scales:{x:{getPixelForValue:x=>x},y:{getPixelForValue:y=>y}},data:config.data,isDatasetVisible:()=>true});assert.equal(ctx.strokeStyle,'#d62828');assert.equal(segments.length,6);assert.equal(segments[0][1],point.x);assert.equal(segments[1][1],point.x);
  }
 }
});
