(function(){
 'use strict';
 const KEY='bamco-emission-exact-r83-v2',OLD_KEY='bamco-emission-exact-r83-v2',ARCHIVE='bamco-emission-deleted-tests-v1';
 const {groups:GROUPS,pollutants:P,units:UNIT}=window.EMISSION_SCHEMA;
 const $=id=>document.getElementById(id),clone=value=>structuredClone(value);
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const number=value=>value!==''&&value!=null&&Number.isFinite(Number(value))?Number(value):null;
 const display=value=>value==null||value===''?'—':typeof value==='number'?value.toLocaleString('en-US',{maximumSignificantDigits:7}):String(value);
 const FACES={
  Pass:'<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="#e5f4ec" stroke="#18804e" stroke-width="2"/><circle cx="14" cy="16" r="1.8" fill="#18804e"/><circle cx="26" cy="16" r="1.8" fill="#18804e"/><path d="M11.5 23 Q20 34 28.5 23" fill="none" stroke="#18804e" stroke-width="2.3" stroke-linecap="round"/></svg>',
  Fail:'<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="#ffe7e7" stroke="#c34648" stroke-width="2"/><path d="M11 15 L16 16 M24 16 L29 15" fill="none" stroke="#c34648" stroke-width="2" stroke-linecap="round"/><circle cx="14" cy="18.5" r="1.5" fill="#c34648"/><circle cx="26" cy="18.5" r="1.5" fill="#c34648"/><path d="M13 29 Q20 21 27 29" fill="none" stroke="#c34648" stroke-width="2" stroke-linecap="round"/><path d="M29 20 Q25 26 29 27.5 Q33 26 29 20" fill="#d2575b"/></svg>'
 };
 const central=window.BamcoCentral;
 let connected=false,storedTests=new Map(),refreshVersion=0,proformaTest=null;
 let rows=[],draft=null,original=null,cleanDraft=null,mode='open',pendingFiles=[],inputIndex=0,storageError='',saving=false,lastTrigger=null,autoFilled={};
 let gradeInputSignature=null,gradeInputError='';
 let vehicleDefaults=[],defaultsReady=false,fixedFields=new Set(),defaultsBaseline='',defaultsRevision=null,pendingVehicle=null,registerVehicle='',currentPage=1,pageSize='20',autoPageSize=5;
 const references=()=>window.EmissionVehicleDefaults.build(rows,vehicleDefaults);
 const configurable=path=>window.EmissionVehicleDefaults.configurable(path);
 function normalize(r){r.cells??={};r.id=r.cells.C5||r.id;r.date=solarDate(r.cells.C6||r.date);if(r.cells.C6)r.cells.C6=r.date;r.model=r.cells.C15||r.model;r.results??={};r.attachments??=[];r.history??=[];r.phaseData??={};r.limits??={};r.resultUnits??={};r.limitsUnits??={};return r}
 function combinedCO2(r){const direct=number(r?.results?.CO2?.combined),worksheet=number(r?.cells?.E103);return Object.prototype.hasOwnProperty.call(r?.cells||{},'E103')?worksheet:direct}
 function runningMass(r){const current=number(r?.cells?.C110),legacy=number(r?.cells?.C90),co2=combinedCO2(r);if(legacy>0&&current>0&&co2!=null&&Math.abs(current-co2)<0.01)return legacy;return current>0?current:legacy>0?legacy:null}
 function massRatio(r){const co2=combinedCO2(r),mass=runningMass(r);return co2>0&&mass>0?Number((co2/mass*100).toFixed(4)):''}
 function getSaved(){if(connected)return rows.map(clone);

  try{const raw=localStorage.getItem(KEY),legacy=raw?null:localStorage.getItem(OLD_KEY);let parsed=raw?JSON.parse(raw):legacy?JSON.parse(legacy):null;
   if(parsed&&!Array.isArray(parsed)&&Array.isArray(parsed.records))parsed=parsed.records;
   if(parsed!==null&&(!Array.isArray(parsed)||parsed.some(r=>!r||typeof r.id!=='string'||!r.id)))throw Error('The saved test register is not valid.');
   const data=parsed??[window.BAMCO_R83_SAMPLE];if(new Set(data.map(r=>r.id)).size!==data.length)throw Error('Duplicate test IDs were found in the saved register.');
   return data.map(normalize);
  }catch(e){storageError='Saved tests could not be read. The original data has been kept unchanged. '+e.message;return null}
 }
 function persist(data){/* Legacy device data remains untouched; confirmed records live in the database. */}
 async function refreshCentral(){
  const version=++refreshVersion;
  const [records,presets]=await Promise.all([central.all('emission_tests'),central.all('emission_vehicle_defaults').then(data=>({data}),error=>({error}))]);
  if(version!==refreshVersion)return;
  // Keep the original data alongside its revision. Display normalization may change legacy dates.
  storedTests=new Map(records.map(r=>[r.id,r]));
  rows=records.map(r=>normalize({...r.data,cells:{...r.data.cells},updatedAt:r.updated_at||r.data.updatedAt}));
  connected=true;storageError='';
  defaultsReady=!presets.error;if(defaultsReady)vehicleDefaults=presets.data.filter(item=>item.model&&item.cells);
  render();refreshReferenceOptions();$('pageNotice').textContent=presets.error?'Vehicle defaults could not be loaded. Reopen from Task Management before creating a test.':'';
 }
 async function saveCentral(record,isNew,previousId=record.id,revision=storedTests.get(previousId)?.revision){
  if(!connected||!central.ready())throw Error('Central connection is unavailable. Reopen from Task Management.');
  if(!isNew&&revision==null)throw Error('Refresh the test register before saving.');
  const payload={id:record.id,data:record,updated_by:central.user().id};
  if(isNew)payload.created_by=central.user().id;
  const path='emission_tests'+(isNew?'':'?id=eq.'+encodeURIComponent(previousId)+'&revision=eq.'+revision);
  const result=await central.request(path,{method:isNew?'POST':'PATCH',body:payload,prefer:'return=representation'});
  if(!result?.length)throw Error('This test changed on another device or access was removed. Reopen the latest record.');
  refreshVersion++;
  if(previousId!==record.id)storedTests.delete(previousId);
  storedTests.set(record.id,{...result[0],id:record.id,data:result[0].data??record});
 }

 function stable(value){if(value===null||typeof value!=='object')return JSON.stringify(value);if(Array.isArray(value))return '['+value.map(stable).join(',')+']';return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+stable(value[k])).join(',')+'}'}
 function getPath(object,path){return path.split('.').reduce((v,k)=>v?.[k],object)}
 function setPath(object,path,value){const parts=path.split('.'),last=parts.pop();let target=object;for(const key of parts){if(!target[key]||typeof target[key]!=='object')target[key]={};target=target[key]}target[last]=value}
 function phaseKeys(r){return Array.from({length:Math.max(1,Math.min(8,Number(r.cyclePhaseCount)||2))},(_,i)=>'p'+(i+1))}
 function phaseLabel(r,p){if(p==='combined')return 'Combined';return r.phaseNames?.[p]||((r.cycle==='WLTC'&&Number(r.cyclePhaseCount)===4)?['Low','Medium','High','Extra high'][Number(p.slice(1))-1]:r.cycle==='NEDC'&&Number(r.cyclePhaseCount)===2?['Urban','Extra urban'][Number(p.slice(1))-1]:'Phase '+p.slice(1))}
 function corrected(r,p){const raw=number(r.results?.[p]?.combined),factor=number(r.correctionFactor);return raw==null||factor==null||factor<=0?null:raw*factor}
 function explicitResult(value){const s=String(value||'').trim().toLowerCase();return ['pass','passed','Pass','Pass'].includes(s)?'Pass':['fail','failed','Fail','Fail'].includes(s)?'Fail':null}
 function result(r){
  const explicit=explicitResult(r.cells?.C151)||explicitResult(r.finalResult)||explicitResult(r.compliance);if(explicit)return explicit;
  if(!r.limitStandard||/not assigned|not assessed/i.test(r.limitStandard))return 'Not assessed';
  const applicable=P.filter(p=>number(r.limits?.[p]??r['limit'+p])!=null&&number(r.limits?.[p]??r['limit'+p])>=0);if(!applicable.length)return 'Not assessed';
  let assessed=0,failed=false;for(const p of applicable){const value=corrected(r,p),limit=number(r.limits?.[p]??r['limit'+p]);if(value==null||(r.resultUnits?.[p]||UNIT[p])!==(r.limitsUnits?.[p]||UNIT[p]))continue;assessed++;if(value>limit)failed=true}
  return failed?'Fail':assessed===applicable.length?'Pass':'Not assessed';
 }
 function statusHTML(r){const s=result(r);return s==='Pass'||s==='Fail'?'<span class="status-face '+s.toLowerCase()+'" role="img" aria-label="'+(s==='Pass'?'Pass · green smiling face':'Fail · red crying face')+'" title="'+esc(s)+'">'+FACES[s]+'<span>'+s+'</span></span>':'<span class="pending-status">Not assessed</span>'}
 const invoiceNumber=record=>String(record.labProformaNumber??'').trim();
 function proformaHTML(record){
  const value=invoiceNumber(record);
  const label=value?'Edit proforma invoice '+value:'Add proforma invoice number';
  const mark=value?'M6.5 12.5 10.5 16.5 18 8.5':'M8 8l8 8M16 8l-8 8';
  return '<button type="button" class="proforma-status'+(value?' is-issued':'')+'" data-action="proforma" data-id="'+esc(record.id)+'" aria-haspopup="dialog" aria-label="'+esc(label+' for test '+record.id)+'" title="'+esc(label)+'">'+
   '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+mark+'"/></svg>'+(value?'<bdi>'+esc(value)+'</bdi>':'')+'</button>';
 }
 function openProforma(id){
  const test=storedTests.get(id);
  if(!test||saving)return;
  if(!connected||!central.ready()){central.ask();$('pageNotice').textContent='Reconnect to Task Management to enter a proforma invoice.';return;}
  proformaTest=test;
  const input=$('proformaNumber');
  $('proformaTest').textContent='Test ID · '+id;
  $('proformaError').textContent='';
  input.value=invoiceNumber(test.data);
  $('proformaDialog').showModal();
  input.focus();input.select();
 }
 function closeProforma(){
  const id=proformaTest?.id;
  proformaTest=null;
  $('proformaDialog').close();
  $('proformaNumber').value='';$('proformaTest').textContent='';$('proformaError').textContent='';
  // Rendering after a save replaces the original button.
  const button=[...$('testRows').querySelectorAll('[data-action="proforma"]')].find(el=>el.dataset.id===id);
  button?.focus({preventScroll:true});
 }
 function proformaBusy(busy){
  saving=busy;
  $('proformaNumber').readOnly=busy;
  $('proformaForm').querySelectorAll('button').forEach(button=>button.disabled=busy);
  $('saveProforma').textContent=busy?'Saving…':'Save';
 }
 async function saveProforma(event){
  event.preventDefault();
  if(!proformaTest||saving)return;
  const {id,revision,data}=proformaTest;
  const input=$('proformaNumber'),error=$('proformaError'),value=input.value.trim(),before=invoiceNumber(data);
  if(!value){error.textContent='Enter the proforma invoice number.';input.focus();return;}
  if(value===before){closeProforma();return;}
  if(!connected||!central.ready()){central.ask();error.textContent='Reconnecting to Task Management. Try saving again once connected.';return;}
  if(storedTests.get(id)?.revision!==revision){error.textContent='This test has changed. Close this window and reopen the latest test.';return;}
  const at=new Date().toISOString();
  const entry={key:'labProformaNumber',before:before||null,after:value,at,actor:central.user().id,section:-1};
  const record={...data,labProformaNumber:value,updatedAt:at,history:[...(data.history||[]),entry]};
  error.textContent='';proformaBusy(true);
  try{
   await saveCentral(record,false,id,revision);
   if(!proformaTest)return;
   rows=rows.map(row=>String(row.id)===id?{...row,labProformaNumber:value,updatedAt:at,history:record.history}:row);
   render();closeProforma();
   $('pageNotice').textContent='Proforma invoice saved for test '+id+'.';
   window.dispatchEvent(new CustomEvent('bamco:emission-tests-updated',{detail:{id}}));
  }catch(e){
   if(proformaTest){
    error.textContent='Could not save the proforma invoice. '+e.message;
    if(connected&&central.ready())refreshCentral().catch(err=>{$('pageNotice').textContent='Refresh failed: '+err.message});
   }
  }finally{proformaBusy(false);}
 }
 function render(){
  const models=[...new Set(rows.map(r=>String(r.model||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'en'));
  if(registerVehicle&&!models.includes(registerVehicle)){registerVehicle='';currentPage=1;}
  $('registerVehicleFilter').innerHTML='<option value="">All vehicles</option>'+models.map(model=>'<option value="'+esc(model)+'">'+esc(model)+'</option>').join('');
  $('registerVehicleFilter').value=registerVehicle;
  const ordered=rows.filter(r=>!registerVehicle||String(r.model||'').trim()===registerVehicle).map(record=>({record,dateKey:dateSortKey(record.date)}));
  ordered.sort((a,b)=>b.dateKey-a.dateKey||String(b.record.id).localeCompare(String(a.record.id),'en'));
  const datedCount=ordered.filter(entry=>entry.dateKey>0).length;
  const size=rowsPerPage(),pages=Math.max(1,Math.ceil(ordered.length/size));currentPage=Math.max(1,Math.min(currentPage,pages));const start=(currentPage-1)*size;
  $('testRows').innerHTML=ordered.length?ordered.slice(start,start+size).map(({record:r},offset)=>{
   const index=start+offset;
   // Dated tests are displayed newest first. Undated tests follow all dated numbers.
   const rowNumber=index<datedCount?datedCount-index:index+1;
   return '<tr><td>'+rowNumber+'</td><td class="test-id">'+esc(r.id)+'</td><td>'+esc(display(r.date))+'</td><td>'+esc(display(r.model))+'</td><td class="vin-cell">'+esc(String(r.cells?.C17??r.vin??'').trim()||'—')+'</td><td>'+statusHTML(r)+'</td><td><div class="row-actions"><button class="row-action open" data-action="open" data-id="'+esc(r.id)+'">Open</button><button class="row-action" data-action="edit" data-id="'+esc(r.id)+'">Edit</button><button class="row-action excel" data-action="excel" data-id="'+esc(r.id)+'">Excel</button><button class="row-action delete" data-action="delete" data-id="'+esc(r.id)+'">Delete</button></div></td><td class="proforma-cell">'+proformaHTML(r)+'</td></tr>';
  }).join(''):(connected?'<tr><td colspan="8" class="empty-table">No tests recorded. Select Create Test to add a test.</td></tr>':'<tr><td colspan="8" class="empty-table">Connecting to the central database… Records are not available until the connection is confirmed.</td></tr>');
  $('createTest').disabled=false;if(storageError)$('pageNotice').textContent=storageError;
  const labels=[...document.querySelectorAll('.register-table thead th')].map(th=>th.textContent);
  document.querySelectorAll('#testRows tr').forEach(tr=>{if(tr.cells.length===labels.length)labels.forEach((label,index)=>tr.cells[index].dataset.label=label)});
  $('pageSummary').textContent=ordered.length?'Showing '+(start+1)+'–'+Math.min(start+size,ordered.length)+' of '+ordered.length+' tests':'0 tests';
  $('pageIndicator').textContent='Page '+currentPage+' of '+pages;$('previousPage').disabled=currentPage===1;$('nextPage').disabled=currentPage===pages;
 }
 function rowsPerPage(){if(pageSize!=='auto')return Number(pageSize);if($('registerPanel').hidden)return autoPageSize;const top=$('registerPanel').getBoundingClientRect().top;return autoPageSize=Math.max(1,Math.min(12,Math.floor((window.innerHeight-top-142)/(window.innerWidth<=760?360:window.innerWidth<=1110?95:76))))}
 function latinDigits(value){return String(value??'').replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))}
 function solarDate(value){const text=latinDigits(value).trim(),match=text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);if(!match)return text;if(Number(match[1])<1700)return match[1]+'/'+match[2].padStart(2,'0')+'/'+match[3].padStart(2,'0');const date=new Date(Date.UTC(+match[1],+match[2]-1,+match[3],12));const parts=new Intl.DateTimeFormat('en-US-u-ca-persian',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);return ['year','month','day'].map(type=>parts.find(p=>p.type===type).value).join('/');}
 function dateSortKey(value){const m=solarDate(value).match(/^(\d{4})\/(\d{2})\/(\d{2})$/);return m?Number(m.slice(1).join('')):0}

 function uuid(){if(window.crypto?.randomUUID)return window.crypto.randomUUID();const bytes=window.crypto?.getRandomValues?window.crypto.getRandomValues(new Uint8Array(16)):Array.from({length:16},()=>Math.floor(Math.random()*256));return [...bytes].map(x=>x.toString(16).padStart(2,'0')).join('')}
 function newTest(){return normalize({id:'',date:'',model:'',testStatus:'Draft',cells:{C5:'',C6:''}})}
 function field(label,path,type='text',options='',section=-1,valueOverride){
  if(path==='cells.C6'){type='text';label='Date (Solar Hijri)';}
  if(path==='cells.C9'){type='select';options=references().laboratories;}
  const inferred=gradeFeatureValue(path);if(inferred)valueOverride=inferred;
  const value=path==='cells.C111'?massRatio(draft):valueOverride!==undefined?valueOverride:getPath(draft,path),editable=['edit','create','defaults'].includes(mode),id='record-field-'+(++inputIndex);
  let cell;
  if(mode==='defaults'&&!configurable(path)&&!/^cells\.gradeStage[12]_\d$/.test(path)&&!inferred)cell='<span class="field-hint">'+(path==='cells.C15'?esc(draft.model):type==='computed'?'Calculated in each test':'Entered manually for each test')+'</span>';
  else if(!editable||type==='computed')cell='<span class="field-value" '+(type==='computed'?'data-calculated="'+esc(path)+'"':'')+'>'+esc(display(value))+'</span>';
  else{
   const readOnly=false;
   const attrs=(inferred?' data-derived-feature="true" ':'')+(mode==='defaults'&&!fixedFields.has(path)?' disabled ':'')+(path==='cells.C6'?' required placeholder="YYYY/MM/DD" inputmode="numeric" pattern="[0-9۰-۹٠-٩]{4}/[0-9۰-۹٠-٩]{2}/[0-9۰-۹٠-٩]{2}" ':'')+' autocomplete="off" autocorrect="off" spellcheck="false" id="'+id+'" data-key="'+esc(path)+'" data-section="'+section+'" '+(readOnly?'readonly ':'')+(path==='cells.C5'?'required maxlength="128" ':'')+(path==='cyclePhaseCount'?'min="1" max="8" ':'');
   if(path==='cells.C9'){
    cell='<select'+attrs+'>'+laboratoryOptions(value)+'</select>';
   }else if(type==='select'){
    const opts=Array.isArray(options)?[...options]:options.split('|').filter(Boolean);if(value!=null&&value!==''&&!opts.includes(String(value)))opts.unshift(String(value));
    cell='<select'+attrs+'><option value="">Select…</option>'+opts.map(v=>'<option value="'+esc(v)+'" '+(v===String(value)?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select>';
   }else if(type==='textarea'||(/notes|remarks|description|changes|cause|action|services|procedure|conditions|composition|purpose|configuration/i.test(label)&&type==='text')){
    cell='<textarea'+attrs+' rows="2">'+esc(value??'')+'</textarea>';
   }else{const precise=/^cells\.gradeStage[12]_\d$/.test(path)&&number(value)!=null,shown=precise?String(Number(Number(value).toFixed(6))):value??'';cell='<input'+attrs+' type="'+type+'" '+(type==='number'?'step="any" ':'')+(precise?'data-precise-value="'+esc(value)+'" data-displayed-value="'+shown+'" ':'')+'value="'+esc(shown)+'">';}
  }
  const fixed=mode==='defaults'&&configurable(path)?'<label class="fixed-toggle"><input type="checkbox" data-fixed="'+esc(path)+'" '+(fixedFields.has(path)?'checked ':'')+'aria-label="Use '+esc(label)+' as a default"><span>Fixed</span></label>':'';
  return '<tr data-field="'+esc(path)+'"'+(/^cells\.grade(?:Automatic|AWD)$/.test(path)?' data-grade-feature-row="'+path+'" data-inferred="'+Boolean(inferred)+'"':'')+(path==='cells.gradeTable2Rule'?' data-grade-commercial'+(draft.cells.C21==='M1'?' hidden':''):'')+(mode==='defaults'?' class="default-field'+(fixedFields.has(path)?' is-fixed':'')+'"':'')+'><th scope="row">'+(editable&&type!=='computed'&&!(mode==='defaults'&&!configurable(path))?'<label for="'+id+'">'+esc(label)+'</label>':esc(label))+fixed+'</th><td>'+cell+'</td></tr>';
 }
 function laboratoryOptions(value){
  const current=window.EmissionVehicleDefaults.laboratory(value),options=references().laboratories;
  if(current&&!options.some(option=>option.value===current))options.unshift({value:current,label:current});
  return '<option value="">Select a laboratory…</option>'+options.map(option=>'<option value="'+esc(option.value)+'" '+(option.value===current?'selected':'')+'>'+esc(option.label)+'</option>').join('');
 }
 function subheading(label){return '<tr class="subsection-row"><th colspan="2">'+esc(label)+'</th></tr>'}
 function extraRows(section){
  let html='';
  if(false&&section===10){for(const p of P){html+=subheading(p);html+=field(p+' · measurement unit','resultUnits.'+p,'select',[...new Set([draft.resultUnits[p]||UNIT[p],UNIT[p],'g/km','mg/km','#/km','ppm','%','g/test','mg/test'])].join('|'),section,draft.resultUnits[p]||UNIT[p]);for(const phase of [...phaseKeys(draft),'combined'])html+=field(p+' · '+phaseLabel(draft,phase),'results.'+p+'.'+phase,'number','',section);}}
  if(false&&section===11){for(const phase of phaseKeys(draft)){html+=subheading(phaseLabel(draft,phase));for(const [key,label] of [['distance','Distance (km)'],['duration','Duration (s)'],['fuel','Fuel consumption (L/100 km)'],['energy','Energy consumption (kWh/100 km)']])html+=field(label,'phaseData.'+phase+'.'+key,'number','',section);}}
  if(false&&section===14){for(const p of P){html+=subheading(p);html+=field(p+' · raw combined ('+(draft.resultUnits[p]||UNIT[p])+')','raw.'+p,'computed','',section,draft.results[p]?.combined);html+=field(p+' · corrected ('+(draft.resultUnits[p]||UNIT[p])+')','corrected.'+p,'computed','',section,corrected(draft,p));html+=field(p+' · limit','limits.'+p,'number','',section,draft.limits[p]??draft['limit'+p]??'');html+=field(p+' · limit unit','limitsUnits.'+p,'select',[...new Set([draft.limitsUnits[p]||UNIT[p],UNIT[p],'g/km','mg/km','#/km','ppm','%','g/test','mg/test'])].join('|'),section,draft.limitsUnits[p]||UNIT[p]);}}
  if(section===16){
   const files=[...draft.attachments,...pendingFiles.map(x=>({id:x.id,name:x.file.name,size:x.file.size,kind:'Attachment',pending:true}))];
   html+='<tr><th scope="row">Attached files</th><td><div class="attachment-list">'+(files.length?files.map(a=>'<div class="attachment-file"><span>'+esc(a.name)+'<small>'+esc(a.kind||'Attachment')+' · '+esc(display(Math.round(a.size/1024)))+' KB'+(a.pending?' · pending save':'')+'</small></span>'+(!a.pending?'<button type="button" class="row-action" data-download="'+esc(a.id)+'">Download</button>':'')+'</div>').join(''):'—')+'</div></td></tr>';
   if(mode==='edit'||mode==='create')html+='<tr><th scope="row"><label for="recordAttachments">Add attachments</label></th><td><input id="recordAttachments" type="file" multiple><p class="field-hint">Raw data, laboratory report, images, ECU files and other documents. Maximum 50 MB per file.</p></td></tr>';
  }
  return html;
 }
 function renderDialog(){
  inputIndex=0;syncGradeLimits();
  $('dialogMode').textContent=mode==='defaults'?'VEHICLE DEFAULTS':mode==='create'?'CREATE TEST':mode==='delete'?'DELETE TEST':mode==='edit'?'EDIT TEST':'TEST DETAILS';
  $('dialogTitle').textContent=mode==='defaults'?(draft.model||'Define fixed fields'):mode==='create'?'New emission test':draft.id;
  $('dialogBody').innerHTML=vehiclePicker()+(mode==='defaults'&&!draft.model?'':GROUPS.map(([name,fields],section)=>'<section class="record-section" data-record-section="'+section+'"><h3>'+String(section+1).padStart(2,'0')+' · '+esc(name)+'</h3><table class="field-table"><colgroup><col class="field-label-col"><col class="field-value-col"></colgroup><tbody>'+(name==='CO2 GRADE CALCULATOR INPUTS'?gradeInputRows(section):'')+fields.filter(([key,,type])=>(mode!=='defaults'||!['cells.E103','cells.gradeCalculation'].includes(key))&&(type!=='computed'||key==='cells.C111'||key==='cells.gradeCalculation'||/^cells\.gradeStage[12]_\d$/.test(key)||getPath(draft,key)!=null&&getPath(draft,key)!=='')).map(([key,label,type,opts])=>field(label,key,type||'text',opts||'',section)).join('')+'</tbody></table>'+gradeSection(name)+'</section>').join(''));
  $('saveRecord').hidden=!['edit','create','defaults'].includes(mode);$('saveRecord').textContent=mode==='defaults'?'Save Defaults':'Save Test';$('saveRecord').disabled=mode==='defaults'&&!draft.model;$('editRecord').hidden=mode!=='open';$('confirmDelete').hidden=mode!=='delete';$('cancelDialog').textContent=['edit','create','defaults'].includes(mode)?'Cancel':'Close';
  $('dialogNotice').className='';
  $('dialogNotice').textContent=mode==='defaults'?'Only checked fields are saved as defaults.':mode==='delete'?'Delete this test and remove it from the register?':mode==='create'?'':mode==='edit'?'Changes are applied when you select Save Test.':'';
 }
 function gradeFeatureValue(path){
  if(!window.EmissionGrades||!/^cells\.grade(?:Automatic|AWD)$/.test(path)||getPath(draft,path)||mode==='defaults'&&fixedFields.has(path))return '';
  return window.EmissionGrades.feature(mode==='defaults'?{cells:JSON.parse(defaultsSnapshot()).cells}:draft,path.slice(6));
 }
 function gradeInputRows(section){
  if(!window.EmissionGrades)return '';
  return [['cells.C21','Vehicle Category','select','M1|M2|M3|N1|N2|N3'],['cells.C110','Mass in Running Order (kg)','number','']].map(([path,label,type,options])=>{
   const value=path==='cells.E103'?window.EmissionGrades.combined(draft):getPath(draft,path);
   // Reuse a recorded value; only missing values need a second entry point.
   if(value!=null&&value!=='')return '<tr><th scope="row">'+esc(label)+'</th><td><span class="field-value" data-grade-reused="'+path+'">'+esc(display(value))+'</span></td></tr>';
   return field(label,path,type,options,section);
  }).join('');
 }
 function gradeSection(name){
  if(!window.EmissionGrades)return '';
  if(name==='CO2 GRADE CALCULATOR INPUTS')return '<p class="grade-input-status" id="gradeInputStatus" role="status" '+(!gradeInputError?'hidden':'')+'>'+esc(gradeInputError)+'</p>';
  const match=name.match(/CO2 GRADE LIMITS — STAGE (\d)/);if(!match||mode==='defaults')return '';
  const summary=gradeSummary(Number(match[1]));return '<div class="grade-result" data-grade-summary="'+match[1]+'" '+(!summary?'hidden':'')+'>'+summary+'</div>';
 }
 function gradeSummary(stage){
  const result=window.EmissionGrades.evaluate(draft,stage);
  return result.error?'':esc('Combined CO₂: '+display(result.co2)+' g/km · Stage '+stage+' grade: '+result.grade);
 }
 function syncGradeLimits(){
  if(!window.EmissionGrades||!draft)return;
  const inputCells=mode==='defaults'?JSON.parse(defaultsSnapshot()).cells:draft.cells;
  const source={cells:inputCells,results:mode==='defaults'?{}:draft.results},signature=stable(['C21','C110','C90','C30','C31','gradeVan','gradeAutomatic','gradeAWD','gradeTable2Rule'].map(k=>inputCells[k]??''));
  const changed=gradeInputSignature!==null&&signature!==gradeInputSignature;
  const calculation=window.EmissionGrades.update(source,{clearOnError:changed});gradeInputError=calculation.error||'';
  if(mode==='defaults')for(const stage of [1,2])for(let i=0;i<8;i++){const key=window.EmissionGrades.key(stage,i);if(source.cells[key]!=null)draft.cells[key]=source.cells[key];else if(changed)delete draft.cells[key];}
  gradeInputSignature=signature;
 }
 function vehiclePicker(){
  if(!['create','edit','defaults'].includes(mode))return '';
  const models=references().models,current=String(draft.cells?.C15||draft.model||'').trim();if(current&&!models.includes(current))models.unshift(current);
  if(mode==='defaults')return '<section class="vehicle-preset defaults-preset"><span class="vehicle-picker-label" id="defaultsVehicleLabel">Commercial Name</span><details class="vehicle-combobox" id="defaultsVehiclePicker"><summary id="defaultsVehicleTrigger" aria-labelledby="defaultsVehicleLabel defaultsVehicleName"><span class="vehicle-picker-icon" aria-hidden="true">'+vehicleIcon()+'</span><span id="defaultsVehicleName">'+esc(current||'Select a vehicle')+'</span><svg class="vehicle-picker-chevron" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7 5 5 5-5"/></svg></summary><div class="vehicle-menu"><div class="vehicle-search"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5"/><path d="m13 13 4 4"/></svg><input id="defaultsVehicle" type="text" autocomplete="off" maxlength="120" aria-label="Search commercial names" placeholder="Search or add a vehicle…"></div><div class="preset-vehicle-options" id="defaultsVehicleOptions" role="group" aria-label="Available vehicles">'+vehicleOptions('')+'</div></div></details><p class="preset-help">Select <strong>Fixed</strong> beside each field to reuse its value in new tests. Every copied value remains editable. Unchecked fields will be blank.</p><div class="defaults-summary"><span id="fixedCount">'+fixedFields.size+' fixed fields</span><div class="defaults-summary-actions"><button type="button" class="btn" id="applySavedDefaults" '+(!current?'disabled':'')+'>Apply saved defaults to existing tests</button><button type="button" class="btn" id="clearFixedFields" '+(!current?'disabled':'')+'>Clear selection</button></div></div></section>';
  return '<section class="vehicle-preset"><label for="vehiclePreset">Commercial Name</label><select id="vehiclePreset"><option value="">Select a vehicle…</option>'+models.map(model=>'<option value="'+esc(model)+'" '+(model===current?'selected':'')+'>'+esc(model)+'</option>').join('')+'</select><details id="vehiclePresetSources" class="preset-sources" hidden><summary>View copied fields</summary><div></div></details></section>';
 }
 function vehicleIcon(){return '<svg viewBox="0 0 24 24" fill="none"><path d="m5 9 2-5h10l2 5M5 9h14l2 3v6H3v-6l2-3Z"/><path d="M6 18v2m12-2v2M6 13h2m8 0h2"/></svg>'}
 function vehicleOptions(query){
  const key=window.EmissionVehicleDefaults.key,search=key(query),models=references().models;
  const matches=models.filter(model=>key(model).includes(search));
  let html=matches.map(model=>{
   const saved=vehicleDefaults.find(item=>key(item.model)===key(model)),count=Object.keys(saved?.cells||{}).length,selected=key(draft?.model)===key(model);
   return '<button type="button" class="vehicle-option'+(selected?' is-selected':'')+'" data-default-model="'+esc(model)+'" aria-pressed="'+selected+'"><span class="vehicle-option-icon" aria-hidden="true">'+vehicleIcon()+'</span><span class="vehicle-option-text"><strong>'+esc(model)+'</strong><small>'+(saved?count+' fixed fields':'No saved defaults')+'</small></span><svg class="vehicle-option-check" viewBox="0 0 20 20" aria-hidden="true"><path d="m4 10 4 4 8-8"/></svg></button>';
  }).join('');
  if(search&&!models.some(model=>key(model)===search))html+='<button type="button" class="vehicle-option vehicle-option-new" data-default-model="'+esc(query.trim())+'"><span class="vehicle-option-icon" aria-hidden="true">＋</span><span class="vehicle-option-text"><strong>Add '+esc(query.trim())+'</strong><small>Define defaults for a new vehicle</small></span></button>';
  return html||'<p class="preset-vehicle-options-empty">Type a model name to add a vehicle.</p>';
 }
 function chooseDefaultsVehicle(next){
  if(!next||next===draft.model){$('defaultsVehiclePicker').open=false;$('defaultsVehicleTrigger').focus();return;}
  $('defaultsVehiclePicker').open=false;
  if(dirty()){pendingVehicle=next;$('discardDialog').showModal()}else loadDefaults(next);
 }
 function closeVehiclePicker(){const picker=$('defaultsVehiclePicker');if(!picker?.open)return false;picker.open=false;$('defaultsVehicleTrigger').focus();return true;}
 function refreshReferenceOptions(){
  if(!draft||mode==='defaults')return;const catalog=references();
  for(const [select,values,placeholder] of [[$('vehiclePreset'),catalog.models,'Select a vehicle…']]){
   if(!select)continue;const current=select.value;if(current&&!values.includes(current))values.unshift(current);
   select.replaceChildren(new Option(placeholder,''),...values.map(value=>new Option(value,value)));select.value=current;
  }
  const lab=document.querySelector('#dialogBody select[data-key="cells.C9"]');if(lab)lab.innerHTML=laboratoryOptions(lab.value);
 }
 function applyVehicle(selected){
  if(!draft)return;collect();
  const preset=selected?references().defaults(selected):{model:'',cells:{}};draft.cells.C15=preset.model;draft.model=preset.model;
  for(const [key,value] of Object.entries(autoFilled)){if(String(draft.cells[key]??'')===String(value)){draft.cells[key]='';if(key==='C110')draft.cells.C90='';}}
  autoFilled={};const copied=[];
  for(const [key,value] of Object.entries(preset.cells)){if(String(draft.cells[key]??'').trim()===''){draft.cells[key]=clone(value);autoFilled[key]=clone(value);copied.push(key);}}
  document.querySelectorAll('#dialogBody [data-key]').forEach(el=>{const value=getPath(draft,el.dataset.key);if(el.tagName==='SELECT'&&value!=null&&value!==''&&![...el.options].some(option=>option.value===String(value)))el.add(new Option(String(value),String(value)));el.value=value??'';if(/^cells\.gradeStage[12]_\d$/.test(el.dataset.key)&&number(value)!=null){el.dataset.preciseValue=String(value);el.dataset.displayedValue=String(Number(Number(value).toFixed(6)));el.value=el.dataset.displayedValue}else{delete el.dataset.preciseValue;delete el.dataset.displayedValue}});
  refreshCalculations();
  const sources=$('vehiclePresetSources'),labels=Object.fromEntries(GROUPS.flatMap(([,fields])=>fields.map(([path,label])=>[path,label])));sources.hidden=!copied.length;
  sources.querySelector('div').innerHTML='<table><thead><tr><th>Field</th><th>Copied value</th></tr></thead><tbody>'+copied.map(key=>'<tr><td>'+esc(labels['cells.'+key]||key)+'</td><td>'+esc(preset.cells[key])+'</td></tr>').join('')+'</tbody></table>';
 }
 function defaultsSnapshot(){return stable({model:draft?.model||'',cells:Object.fromEntries([...fixedFields].filter(configurable).map(path=>[path.slice(6),getPath(draft,path)??'']))})}
 function loadDefaults(model){
  const key=window.EmissionVehicleDefaults.key(model),saved=vehicleDefaults.find(item=>item.id===key);
  gradeInputSignature=null;draft=normalize({id:'',model:saved?.model||model.trim(),cells:{...(saved?.cells||{}),C15:saved?.model||model.trim()}});
  fixedFields=new Set(Object.keys(saved?.cells||{}).map(cell=>'cells.'+cell).filter(configurable));
  defaultsRevision=saved?.revision??null;
  defaultsBaseline=defaultsSnapshot();renderDialog();collect();defaultsBaseline=defaultsSnapshot();$('dialogBody').scrollTop=0;$('defaultsVehicleTrigger').focus();
 }
 function openDefaults(){
  if(!connected||!defaultsReady){$('pageNotice').textContent='Vehicle defaults are not available. Reopen this page from Task Management.';central.ask();return;}
  mode='defaults';original=null;cleanDraft=null;pendingFiles=[];pendingVehicle=null;lastTrigger=$('vehicleDefaults');loadDefaults('');$('testDialog').showModal();document.body.classList.add('dialog-open');$('defaultsVehicleTrigger').focus();
 }
 async function saveDefaults(){
  collect();if(!draft.model)return notice('Choose a vehicle first.',true);
  const id=window.EmissionVehicleDefaults.key(draft.model),cells=JSON.parse(defaultsSnapshot()).cells;
  const blank=Object.keys(cells).find(key=>String(cells[key]).trim()==='');
  if(blank)return notice('Enter a value for every checked field, or clear its Fixed checkbox.',true);
  window.EmissionGrades?.update({cells});
  const payload={id,model:draft.model,cells,updated_by:central.user().id};if(defaultsRevision===null)payload.created_by=central.user().id;
  saving=true;$('saveRecord').disabled=true;
  try{
   const path='emission_vehicle_defaults'+(defaultsRevision===null?'':'?id=eq.'+encodeURIComponent(id)+'&revision=eq.'+defaultsRevision);
   const saved=await central.request(path,{method:defaultsRevision===null?'POST':'PATCH',body:payload,prefer:'return=representation'});
   if(!saved?.length)throw Error('These defaults changed on another device. Close and reopen the latest defaults before saving.');
   vehicleDefaults=vehicleDefaults.filter(item=>item.id!==id).concat(saved[0]);
   $('pageNotice').textContent='Defaults saved for '+draft.model+'. They will be used in new tests.';saving=false;finishClose();
  }catch(error){notice('Could not save defaults: '+error.message,true)}finally{saving=false;$('saveRecord').disabled=false;}
 }
 async function applySavedDefaults(){
  if(saving||mode!=='defaults')return;
  collect();if(defaultsSnapshot()!==defaultsBaseline)return notice('Save your defaults before applying them to existing tests.',true);
  if(!connected||!central.ready())return notice('Reopen from Task Management after signing in.',true);
  const model=draft.model;let updated=0,assessed=0,unchanged=0;
  saving=true;$('saveRecord').disabled=true;$('applySavedDefaults').disabled=true;
  try{
   const presets=await central.all('emission_vehicle_defaults'),preset=presets.find(p=>window.EmissionApplyDefaults.key(p.model)===window.EmissionApplyDefaults.key(model));
   if(!preset||preset.revision!==defaultsRevision)throw Error('Saved defaults changed. Close and reopen this form.');
   const records=await central.all('emission_tests'),matches=records.filter(r=>window.EmissionApplyDefaults.key(r.data.cells?.C15||r.data.model)===window.EmissionApplyDefaults.key(model));
   // Validate every record before the first write. Each write retains the database's revision and audit guards.
   const plans=matches.map(r=>({...r,plan:window.EmissionApplyDefaults.prepare(r.data,preset,{actor:central.user().id})}));
   for(const item of plans){
    if(item.plan.assessed)assessed++;
    if(!item.plan.changes.length){unchanged++;continue;}
    await saveCentral(item.plan.record,false,item.id,item.revision);updated++;
    notice('Updating '+model+': '+updated+' tests saved…');
   }
   await refreshCentral();window.dispatchEvent(new CustomEvent('bamco:emission-tests-updated'));
   notice(updated+' tests updated; '+unchanged+' already current. '+assessed+' graded; '+(matches.length-assessed)+' need Combined CO₂.');
  }catch(error){notice(updated+' tests saved before stopping. '+error.message+' You can safely retry.',true);}
  finally{saving=false;$('saveRecord').disabled=false;if($('applySavedDefaults'))$('applySavedDefaults').disabled=false;}
 }
 function focusFormStart(){
  const body=$('dialogBody');
  body.scrollTop=0;
  const first=body.querySelector('input[data-key]:enabled:not([readonly])');
  (first||body).focus();
  if(first?.type==='text')first.setSelectionRange(first.value.length,first.value.length);
 }
 function open(modeName,id,trigger){if(!connected&&modeName!=='create')return;if(modeName==='create'&&connected&&!defaultsReady){$('pageNotice').textContent='Vehicle defaults could not be loaded. Please reconnect before creating a test.';return;} const selected=id?rows.find(r=>r.id===id):null;if(id&&!selected)return;mode=modeName;gradeInputSignature=null;original=selected?clone(selected):null;draft=selected?clone(selected):newTest();autoFilled={};pendingVehicle=null;if(draft?.cells){const mass=runningMass(draft);if(mass>0)draft.cells.C110=mass;}pendingFiles=[];lastTrigger=trigger||document.activeElement;renderDialog();if(['edit','create'].includes(mode)){collect();cleanDraft=clone(draft)}else cleanDraft=null;$('testDialog').showModal();document.body.classList.add('dialog-open');focusFormStart();}
 function collectOne(el,changed=false){const key=el.dataset.key;if(!key||el.readOnly||el.disabled||el.dataset.derivedFeature&&!changed)return;if(changed)delete el.dataset.derivedFeature;const value=el.dataset.preciseValue!==undefined&&el.value===el.dataset.displayedValue?Number(el.dataset.preciseValue):el.type==='number'?(el.value===''?(key.startsWith('results.')||key.startsWith('limits.')?null:''):Number(el.value)):el.value;setPath(draft,key,value);if(changed){if(key==='cells.C110')draft.cells.C90=number(value)>0?Number(value):'';document.querySelectorAll('#dialogBody [data-key]').forEach(other=>{if(other!==el&&other.dataset.key===key)other.value=el.value});}}
 function collect(){document.querySelectorAll('#dialogBody [data-key]').forEach(el=>collectOne(el));syncGradeLimits();if(mode==='defaults')return;if(draft?.cells){draft.id=draft.cells.C5||draft.id;draft.date=solarDate(draft.cells.C6||'');draft.cells.C6=draft.date;draft.model=draft.cells.C15||'';const mass=runningMass(draft);draft.cells.C90=mass>0?mass:'';draft.cells.C111=massRatio(draft)}}
 function refreshCalculations(){
  syncGradeLimits();document.querySelectorAll('[data-calculated]').forEach(el=>{const key=el.dataset.calculated;if(key==='cells.C111')el.textContent=display(massRatio(draft));else if(key==='cells.gradeCalculation'||/^cells\.gradeStage[12]_\d$/.test(key))el.textContent=display(getPath(draft,key));});
  document.querySelectorAll('[data-grade-reused]').forEach(el=>el.textContent=display(el.dataset.gradeReused==='cells.E103'?window.EmissionGrades.combined(draft):getPath(draft,el.dataset.gradeReused)));
  document.querySelectorAll('[data-grade-summary]').forEach(el=>{const summary=gradeSummary(Number(el.dataset.gradeSummary));el.innerHTML=summary;el.hidden=!summary;});
  document.querySelectorAll('[data-grade-feature-row]').forEach(row=>{const path=row.dataset.gradeFeatureRow,inferred=gradeFeatureValue(path),control=row.querySelector('[data-key]');if(!control)return;if(inferred){control.value=inferred;control.dataset.derivedFeature='true';}else if(control.dataset.derivedFeature){delete control.dataset.derivedFeature;control.value=getPath(draft,path)??'';}row.dataset.inferred=String(Boolean(inferred));});
  document.querySelectorAll('[data-grade-commercial]').forEach(row=>row.hidden=draft.cells.C21==='M1');
  const status=$('gradeInputStatus');if(status){status.textContent=gradeInputError;status.hidden=!gradeInputError;}
 }
 function dirty(){if(!draft||!['edit','create','defaults'].includes(mode))return false;collect();if(mode==='defaults')return defaultsSnapshot()!==defaultsBaseline;return pendingFiles.length>0||stable(draft)!==stable(cleanDraft)}
 function close(){if(saving)return;if(dirty()){$('discardDialog').showModal();return}finishClose()}
 function finishClose(){$('discardDialog').close();$('testDialog').close();document.body.classList.remove('dialog-open');draft=null;original=null;cleanDraft=null;pendingFiles=[];pendingVehicle=null;lastTrigger?.focus?.()}
 function notice(message,error=false){$('dialogNotice').textContent=message;$('dialogNotice').className=error?'error':''}
 function changes(before,after){
  const diff=[];const walk=(a,b,prefix)=>{for(const key of new Set([...Object.keys(a||{}),...Object.keys(b||{})])){if(['history','updatedAt'].includes(key)&&!prefix)continue;const path=prefix?prefix+'.'+key:key,av=a?.[key],bv=b?.[key];if(stable(av)===stable(bv))continue;if(av&&bv&&typeof av==='object'&&typeof bv==='object'&&!Array.isArray(av)&&!Array.isArray(bv))walk(av,bv,path);else diff.push({key:path,before:clone(av??null),after:clone(bv??null)})}};walk(before||{},after||{},'');return diff;
 }
 let fileDatabase;
 function openFiles(){return fileDatabase??=new Promise((resolve,reject)=>{const request=indexedDB.open('bamco-emission-files',1);request.onupgradeneeded=()=>request.result.createObjectStore('files');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)})}
 async function putFile(id,file){const db=await openFiles();return new Promise((resolve,reject)=>{const tx=db.transaction('files','readwrite');tx.objectStore('files').put(file,id);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Attachment storage was interrupted.'))})}
 async function getFile(id){const db=await openFiles();return new Promise((resolve,reject)=>{const request=db.transaction('files','readonly').objectStore('files').get(id);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)})}
 async function downloadFile(id){
  try{const a=draft.attachments.find(x=>x.id===id);if(!a)throw Error('Attachment not found.');const file=a.path?await central.request('object/authenticated/emission-attachments/'+a.path,{storage:true,blob:true}):await getFile(id);if(!file)throw Error('The original file is not stored on this device.');const url=URL.createObjectURL(file),link=document.createElement('a');link.href=url;link.download=a.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  catch(e){notice(e.message,true)}
 }
 async function save(event){
  event.preventDefault();if(saving||!draft)return;if(!connected||!central.ready()){central.ask();notice('Restoring your Task Management session. Please save again after reconnecting.',true);return;}if(mode==='defaults')return saveDefaults();collect();if(window.EmissionGrades)for(const stage of [1,2]){const result=window.EmissionGrades.bounds(draft,stage);if(result.error&&!result.empty)return notice(result.error,true);}const id=String(draft.cells?.C5??'').trim();if(!id||id.length>128||id.includes('/'))return notice('Enter a unique test ID of up to 128 characters, without a slash.',true);
  if(!dateSortKey(draft.cells?.C6))return notice('Enter the test date as YYYY/MM/DD (Solar Hijri).',true);
  draft.id=id;draft.cells??={};draft.cells.C5=id;draft.date=solarDate(draft.cells.C6||'');draft.cells.C6=draft.date;draft.model=draft.cells.C15||'';let latest=getSaved();if(!latest)return notice(storageError,true);
  const previousId=mode==='edit'?original.id:id;
  const saved=latest.find(r=>r.id===previousId);
  if(latest.some(r=>r.id===id&&(mode==='create'||r.id!==previousId)))return notice('This test ID already exists. Choose a different ID.',true);
  if(mode==='edit'&&(!saved||stable(saved)!==stable(original)))return notice('This test changed in another window. Your edits are kept here; reopen the latest record before saving.',true);
  saving=true;$('saveRecord').disabled=true;
  try{
   const uploaded=[];for(const pending of pendingFiles){await putFile(pending.id,pending.file);uploaded.push({id:pending.id,testId:id,name:pending.file.name,size:pending.file.size,type:pending.file.type,kind:'Attachment',at:new Date().toISOString()})}draft.attachments.push(...uploaded);pendingFiles=[];
   const at=new Date().toISOString();draft.history=[...(original?.history||[]),...changes(original,draft).map(x=>({...x,at,actor:central.user()?.id||'unavailable',section:GROUPS.findIndex(([,fields])=>fields.some(([k])=>k===x.key.split('.')[0]))}))];draft.updatedAt=at;
   // Re-read after asynchronous file writes so unrelated edits are preserved.
   latest=getSaved();if(!latest)throw Error(storageError);const current=latest.find(r=>r.id===previousId);
   if(latest.some(r=>r.id===id&&(mode==='create'||r.id!==previousId)))throw Error('This test ID was created elsewhere. Choose a different ID.');
   if(mode==='edit'&&(!current||stable(current)!==stable(original)))throw Error('This test changed while saving. Your edits are kept here; reopen the latest record.');
   const next=mode==='create'?[...latest,clone(draft)]:latest.map(r=>r.id===previousId?clone(draft):r);
   await saveCentral(clone(draft),mode==='create',previousId);rows=next;render();window.dispatchEvent(new CustomEvent('bamco:emission-tests-updated',{detail:{id}}));$('pageNotice').textContent=id+' saved in central database.';saving=false;finishClose();
  }catch(e){notice('Could not save: '+e.message,true)}
  finally{saving=false;$('saveRecord').disabled=false}
 }
 async function remove(){
  if(!original||saving)return;try{const latest=getSaved();if(!latest)throw Error(storageError);const current=latest.find(r=>r.id===original.id);if(!current||stable(current)!==stable(original))throw Error('This test changed in another window. Reopen it before deleting.');
   const deleted=await central.request('emission_tests?id=eq.'+encodeURIComponent(original.id)+'&revision=eq.'+storedTests.get(original.id)?.revision,{method:'DELETE',prefer:'return=representation'});if(!deleted?.length)throw Error('Delete not confirmed. Refresh the latest record.');
   refreshVersion++;storedTests.delete(original.id);
   const next=latest.filter(r=>r.id!==original.id);persist(next);rows=next;render();$('pageNotice').textContent=original.id+' deleted.';finishClose();
  }catch(e){notice('Could not delete: '+e.message,true)}
 }

 $('createTest').onclick=()=>open('create',null,$('createTest'));
 $('vehicleDefaults').onclick=openDefaults;
 $('previousPage').onclick=()=>{currentPage--;render()};$('nextPage').onclick=()=>{currentPage++;render()};
 $('registerVehicleFilter').onchange=event=>{registerVehicle=event.target.value;currentPage=1;render()};
 $('pageSize').onchange=event=>{pageSize=event.target.value;currentPage=1;render()};
 $('registerTab').addEventListener('click',()=>setTimeout(render,0));window.addEventListener('load',()=>render());
 let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(pageSize==='auto')render()},100)});
 $('testRows').onclick=event=>{
  const action=event.target.closest('[data-action]');if(!action)return;
  if(action.dataset.action==='proforma')return openProforma(action.dataset.id);
  if(action.dataset.action==='excel')return window.BAMCOExcel?.exportOne(action.dataset.id);
  open(action.dataset.action,action.dataset.id,action);
 };
 $('proformaForm').onsubmit=saveProforma;
 $('closeProforma').onclick=$('cancelProforma').onclick=closeProforma;
 $('proformaDialog').addEventListener('cancel',event=>{event.preventDefault();if(!saving)closeProforma()});
 $('proformaNumber').oninput=()=>{$('proformaError').textContent=''};
 $('closeDialog').onclick=close;$('cancelDialog').onclick=close;
 $('testDialog').addEventListener('cancel',event=>{event.preventDefault();if(!closeVehiclePicker())close()});
 $('keepEditing').onclick=()=>{pendingVehicle=null;$('discardDialog').close()};$('discardChanges').onclick=()=>{if(pendingVehicle!==null){const next=pendingVehicle;pendingVehicle=null;$('discardDialog').close();loadDefaults(next)}else finishClose()};
 $('discardDialog').addEventListener('cancel',()=>{pendingVehicle=null});
 $('editRecord').onclick=()=>{mode='edit';renderDialog();collect();cleanDraft=clone(draft);focusFormStart()};
 $('testForm').onsubmit=save;$('confirmDelete').onclick=remove;
 $('dialogBody').addEventListener('click',event=>{if(event.target.closest('#applySavedDefaults'))applySavedDefaults()});
 $('dialogBody').addEventListener('input',event=>{if(event.target.id==='defaultsVehicle'){$('defaultsVehicleOptions').innerHTML=vehicleOptions(event.target.value);return;}if(event.target.dataset.key){collectOne(event.target,true);refreshCalculations()}});
 $('dialogBody').addEventListener('keydown',event=>{
  const picker=event.target.closest('.vehicle-combobox');if(!picker)return;
  if(event.key==='Escape'&&picker.open){event.preventDefault();event.stopPropagation();closeVehiclePicker();return;}
  const options=[...picker.querySelectorAll('[data-default-model]')],index=options.indexOf(event.target);
  if(event.key==='ArrowDown'||event.key==='ArrowUp'){
   event.preventDefault();picker.open=true;const next=event.key==='ArrowDown'?(index+1)%options.length:index<0?options.length-1:(index-1+options.length)%options.length;options[next]?.focus();
  }else if(event.key==='Enter'&&event.target.id==='defaultsVehicle'){
   event.preventDefault();const exact=options.find(option=>window.EmissionVehicleDefaults.key(option.dataset.defaultModel)===window.EmissionVehicleDefaults.key(event.target.value));(exact||options[0])?.click();
  }
 });
 document.addEventListener('click',event=>{const picker=$('defaultsVehiclePicker');if(picker?.open&&!picker.contains(event.target))picker.open=false;});
 $('dialogBody').addEventListener('focusout',event=>{const picker=event.target.closest('.vehicle-combobox');if(picker&&event.relatedTarget&&!picker.contains(event.relatedTarget))picker.open=false;});
 $('dialogBody').addEventListener('change',event=>{
  if(event.target.dataset.fixed){
   const path=event.target.dataset.fixed,checked=event.target.checked;collect();const selectedControl=event.target.closest('tr').querySelector('[data-key]');if(checked&&selectedControl?.dataset.derivedFeature){setPath(draft,path,selectedControl.value);delete selectedControl.dataset.derivedFeature;}if(checked)fixedFields.add(path);else fixedFields.delete(path);
   const control=event.target.closest('tr').querySelector('[data-key]');document.querySelectorAll('[data-fixed]').forEach(toggle=>{if(toggle.dataset.fixed===path){toggle.checked=checked;toggle.closest('tr').classList.toggle('is-fixed',checked);toggle.closest('tr').querySelector('[data-key]').disabled=!checked;}});$('fixedCount').textContent=fixedFields.size+' fixed fields';refreshCalculations();if(checked)control.focus();return;
  }
  if(event.target.id==='vehiclePreset'){applyVehicle(event.target.value);return;}
  if(event.target.dataset.key==='cells.C15'&&mode==='create'){applyVehicle(event.target.value);const picker=$('vehiclePreset');if(picker){if(![...picker.options].some(o=>o.value===draft.model))picker.add(new Option(draft.model,draft.model));picker.value=draft.model}return;}
  const input=event.target;if(input.dataset.key){collectOne(input,true);if(input.dataset.key==='cyclePhaseCount'||input.dataset.key==='cycle'){collect();const top=$('dialogBody').scrollTop;renderDialog();$('dialogBody').scrollTop=top}else refreshCalculations()}
  if(input.id==='recordAttachments'){const files=[...input.files];if(files.some(file=>file.size>52428800)){notice('Each attachment must be no larger than 50 MB.',true);input.value='';return}collect();pendingFiles.push(...files.map(file=>({id:uuid(),file})));const top=$('dialogBody').scrollTop;renderDialog();$('dialogBody').scrollTop=top}
 });
 $('dialogBody').addEventListener('click',event=>{const option=event.target.closest('[data-default-model]');if(option){chooseDefaultsVehicle(option.dataset.defaultModel);return;}if(event.target.closest('#clearFixedFields')){collect();fixedFields.clear();const top=$('dialogBody').scrollTop;renderDialog();$('dialogBody').scrollTop=top;return;}const button=event.target.closest('[data-download]');if(button)downloadFile(button.dataset.download)});
 window.addEventListener('storage',event=>{if(!connected&&event.key===KEY){const latest=getSaved();if(latest){rows=latest;render();if(draft&&original&&stable(rows.find(r=>r.id===original.id))!==stable(original))notice('This test changed in another window. Review the latest saved record before saving.',true)}}});
 window.addEventListener('beforeunload',event=>{if(dirty()||(proformaTest&&$('proformaNumber').value.trim()!==invoiceNumber(proformaTest.data))){event.preventDefault();event.returnValue=''}});
 window.addEventListener('bamco:central-ready',()=>refreshCentral().catch(error=>{connected=false;storageError=error.message;render()}));
 window.addEventListener('bamco:central-reconnecting',event=>{connected=false;storageError=event.detail.message;render();if(draft)notice('Reconnecting to Task Management. Your unsaved form is kept here.');});
 window.addEventListener('bamco:central-locked',event=>{refreshVersion++;connected=false;storedTests.clear();if(proformaTest)closeProforma();rows=[];vehicleDefaults=[];defaultsReady=false;storageError=event.detail.message;render();if(draft)finishClose();});
 $('pageNotice').textContent='';
 render();if(central.ready())refreshCentral().catch(error=>{storageError=error.message;render()});
 setInterval(()=>{if(connected&&!draft&&!proformaTest&&!saving&&document.visibilityState==='visible')refreshCentral().catch(error=>{$('pageNotice').textContent='Refresh failed: '+error.message})},30000);
 // Pure record-result logic for validation without modifying saved records.
 window.EmissionRegisterMath={result,corrected};
 window.EmissionImportRecord=async record=>{
  if(saving)throw Error('Another test is being saved. Please try again.');
  if(!connected||!central.ready()){central.ask();throw Error('Open Emission Test from Task Management after signing in.');}
  const r=normalize(clone(record)),id=String(r.id||'').trim();
  if(!id||id.length>128||id.includes('/'))throw Error('Enter a unique test ID of up to 128 characters, without a slash.');
  if(!dateSortKey(r.date))throw Error('Enter the test date as YYYY/MM/DD (Solar Hijri) or YYYY-MM-DD (Gregorian).');
  r.id=id;r.cells.C5=id;r.cells.C6=r.date;r.updatedAt=new Date().toISOString();
  r.history=[{at:r.updatedAt,actor:central.user().id,action:'Excel import'}];
  saving=true;
  try{await refreshCentral();if(rows.some(x=>x.id===id))throw Error('Test ID '+id+' already exists. No existing test was changed.');
   await saveCentral(r,true);rows.push(r);render();window.dispatchEvent(new CustomEvent('bamco:emission-tests-updated',{detail:{id}}));return id;
  }finally{saving=false;}
 };
 window.EmissionCentralRecords=()=>connected?rows.map(clone):[];
}());

