(function(){
 'use strict';
 const GAS=['CO','THC','NMHC','NOx'];
 const ALL=[...GAS,'CO2','PM','PN','CH4'];
 const UNIT={CO:'g/km',THC:'g/km',NMHC:'g/km',NOx:'g/km',CO2:'g/km',PM:'g/km',PN:'#/km',CH4:'g/km'};
 const ROW={CO:99,THC:100,NMHC:101,NOx:102,CO2:103,PM:104,PN:105,CH4:106};
 const LIMIT_CELL={CO:'C123',THC:'C124',NMHC:'C125',NOx:'C126',PM:'C134',PN:'C135'};
 const CATEGORY_LIMITS={M1:{CO:1,THC:.1,NMHC:.068,NOx:.06},N1:{CO:2.27,THC:.16,NMHC:.108,NOx:.082}};
 const COLORS=['#206c56','#4f82a5','#d28743','#936db0','#c45d70','#329b94','#8c7b31','#60758a'];
 const FORECAST_COLOR='#d62828';
 const PHASE_COLORS={p1:'#24866a',p2:'#397fb5',combined:'#d27a2c'};
 const state={rows:[],vehicles:new Set(),pendingVehicles:new Set(),from:'',to:'',pendingFrom:'',pendingTo:'',phasePollutant:'CO',trendPollutant:'CO',mileagePollutant:'CO',temperaturePollutant:'CO',ecuPollutant:'ALL',forecast:'linear',mileageForecast:'linear',temperatureForecast:'linear',gradeForecast:'linear',massForecast:'linear',temperatureEnvironmentPhase:'p1',humidityEnvironmentPhase:'p1',pressureEnvironmentPhase:'p1',temperatureEnvironmentForecast:'linear',humidityEnvironmentForecast:'linear',pressureEnvironmentForecast:'linear',loaded:false,preview:false};
 const charts=[];
 const $=id=>document.getElementById(id);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const n=v=>v!==''&&v!=null&&Number.isFinite(Number(v))?Number(v):null;
 const fmt=(v,d=3)=>v==null?'Unknown':Number(v).toLocaleString('en-US',{maximumFractionDigits:d});
 const cell=(r,k)=>r.cells?.[k];
 const value=(r,...keys)=>{for(const k of keys){const v=k.startsWith('C')?cell(r,k):r[k];if(v!==undefined&&v!==null&&v!=='')return v}return ''};
 function phaseValue(r,p,phase='combined'){const col=phase==='p1'?'C':phase==='p2'?'D':'E',worksheet=n(cell(r,col+ROW[p]));return Object.prototype.hasOwnProperty.call(r.cells||{},col+ROW[p])?worksheet:n(r.results?.[p]?.[phase])}
 function category(r){const raw=String(value(r,'vehicleClass','category','C21')).toUpperCase().replace(/\s/g,'');return raw.startsWith('M1')?'M1':raw.startsWith('N1')?'N1':''}
 function limitValue(r,p){const configured=CATEGORY_LIMITS[category(r)]?.[p];return configured??n(r.limits?.[p]??r['limit'+p]??(LIMIT_CELL[p]?cell(r,LIMIT_CELL[p]):null))}
 function meanPair(a,b){const values=[a,b].filter(x=>x!=null);return values.length?values.reduce((s,x)=>s+x,0)/values.length:null}
 function co2Mass(r){return r.co2!=null&&r.mass>0?r.co2/r.mass:null}
 function normalize(r){
  const t1=n(cell(r,'C57')),t2=n(cell(r,'C58')),h1=n(cell(r,'C59')),h2=n(cell(r,'C60')),p1=n(cell(r,'C61')),p2=n(cell(r,'C62'));
  return {...r,id:String(value(r,'id','C5')||'—'),date:String(value(r,'date','C6')),model:String(value(r,'model','C15')||'Unknown vehicle'),ecu:String(value(r,'ecu','calibration','C41')||'Unknown'),mileage:n(value(r,'mileage','C19')),co2:phaseValue(r,'CO2','combined')??n(r.co2Weighted),mass:window.EmissionGrades.mass(r),category:category(r),temp1:t1,temp2:t2,temperature:meanPair(t1,t2),humidity1:h1,humidity2:h2,humidity:meanPair(h1,h2),pressure1:p1,pressure2:p2,pressure:meanPair(p1,p2),driverViolation:n(cell(r,'C114')),driverErrors:n(cell(r,'C115')),driverErrorsWithin:n(cell(r,'C116'))};
 }
 function filtered(){return state.rows.filter(r=>state.vehicles.has(r.model)&&(!state.from||r.date>=state.from)&&(!state.to||r.date<=state.to))}
 function models(){return [...new Set(state.rows.map(r=>r.model).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'en'))}
 function clearCharts(){while(charts.length)charts.pop().destroy()}
 function pollutantSelect(id,current,all=false){return '<label class="chart-control">Pollutant<select id="'+id+'">'+(all?'<option value="ALL" '+(current==='ALL'?'selected':'')+'>All regulated gases</option>':'')+ALL.map(p=>'<option value="'+p+'" '+(p===current?'selected':'')+'>'+p+'</option>').join('')+'</select></label>'}
 function card(no,title,subtitle,id,controls='',wide=false){return '<article class="dashboard-card '+(wide?'wide':'')+'"><div class="dashboard-card-head"><div><h3>'+esc(title)+'</h3>'+(subtitle?'<p>'+esc(subtitle)+'</p>':'')+'</div><div class="dashboard-card-actions">'+controls+'</div></div><div class="chart-box"><canvas id="'+id+'"></canvas></div></article>'}
 function categoryOf(v){return state.rows.find(r=>r.model===v)?.category}
 function compatible(v,set){
  const first=set.values().next().value;
  return !first||first===v||!!categoryOf(first)&&categoryOf(first)===categoryOf(v);
 }
 function selectionLabel(){return [...state.pendingVehicles].join(', ')||'Select a vehicle'}
 function vehiclePicker(){
  return '<div class="dashboard-vehicle-control"><span id="dashboardVehicleLabel" class="dashboard-vehicle-label">Commercial Name</span><details class="dashboard-multi-select"><summary><strong id="dashboardVehicleValue">'+esc(selectionLabel())+'</strong></summary><div class="vehicle-options">'+models().map(v=>'<label><input type="checkbox" data-vehicle="'+esc(v)+'" '+(state.pendingVehicles.has(v)?'checked':'')+'>'+esc(v)+' · '+esc(categoryOf(v)||'Unknown class')+'</label>').join('')+'</div></details></div>';
 }
 function distanceCell(record,p){
  const result=phaseValue(record,p),limit=limitValue(record,p),unit=UNIT[p];
  if(result==null)return '<td class="unknown">No result</td>';
  if(limit==null||limit<=0)return '<td class="unknown"><strong>'+fmt(result,4)+' '+unit+'</strong><small>No limit available</small></td>';
  const margin=limit-result,ratio=100*margin/limit,cls=margin<0?'over':ratio<=20?'near':'ok';
  return '<td class="'+cls+'" title="Result: '+fmt(result,4)+' '+unit+' | Limit: '+fmt(limit,4)+' '+unit+'"><strong>'+(margin>=0?'+':'')+fmt(margin,4)+' '+unit+'</strong><small>'+(ratio>=0?'+':'')+fmt(ratio,1)+'%</small></td>';
 }
 const resultIcons={
  Pass:'<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="#e5f4ec" stroke="#18804e" stroke-width="2"/><circle cx="14" cy="16" r="1.8" fill="#18804e"/><circle cx="26" cy="16" r="1.8" fill="#18804e"/><path d="M11.5 23 Q20 34 28.5 23" fill="none" stroke="#18804e" stroke-width="2.3" stroke-linecap="round"/></svg>',
  Fail:'<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="#ffe7e7" stroke="#c34648" stroke-width="2"/><path d="M11 15 L16 16 M24 16 L29 15" fill="none" stroke="#c34648" stroke-width="2" stroke-linecap="round"/><circle cx="14" cy="18.5" r="1.5" fill="#c34648"/><circle cx="26" cy="18.5" r="1.5" fill="#c34648"/><path d="M13 29 Q20 21 27 29" fill="none" stroke="#c34648" stroke-width="2" stroke-linecap="round"/><path d="M29 20 Q25 26 29 27.5 Q33 26 29 20" fill="#d2575b"/></svg>',
  Unknown:'<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="#eef0f3" stroke="#788291" stroke-width="2"/><path d="M14 15a6 6 0 1 1 9 5q-3 1-3 4" stroke="#646f7e" stroke-width="2.5" fill="none" stroke-linecap="round"/><circle cx="20" cy="29" r="1.6" fill="#646f7e"/></svg>',
  Total:'<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="#dbece8"/><path d="M12 12h16v18H12z M16 9h8v6h-8z M16 20h8 M16 25h6" stroke="#226157" stroke-width="2" fill="#eef8f5" stroke-linejoin="round" stroke-linecap="round"/></svg>'
 };
 function resultIcon(key){
  return '<span role="img" aria-label="'+key+'" title="'+key+'" style="display:inline-block;width:28px;height:28px;vertical-align:middle;line-height:0">'+resultIcons[key].replace('<svg ','<svg width="28" height="28" ')+'</span>';
 }
 function resultSummary(counts){
  const badges=[['Total','Total tests','#204e46'],['Pass','Passed','#176946'],['Fail','Failed','#ae343d'],['Unknown','Unknown','#525d6d']];
  return '<div role="group" aria-label="Test results" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,145px),1fr));gap:10px;padding:12px 8px;background:#f2f7f6;border:1px solid #e4efeb;border-radius:10px;margin-top:12px">'+
   badges.map(([key,label,color])=>'<div style="display:flex;align-items:center;justify-content:center;gap:8px;color:'+color+'">'+resultIcon(key)+'<span style="font-size:14px;font-weight:600">'+label+'</span><strong style="font-size:21px;color:inherit;font-variant-numeric:tabular-nums">'+counts[key]+'</strong></div>').join('')+'</div>';
 }
 function heatmapHTML(list){
  const counts={Total:list.length,Pass:0,Fail:0,Unknown:0};
  const rows=list.map(r=>{
   const verdict=window.EmissionRegisterMath?.result(r);
   const key=verdict==='Pass'||verdict==='Fail'?verdict:'Unknown';
   counts[key]++;
   return '<tr><th scope="row" style="text-align:left;padding-right:20px;color:#000">'+esc(r.id)+'</th>'+
    '<td style="white-space:nowrap;min-width:0;text-align:left;padding:9px 23px 9px 4px">'+esc(r.date||'—')+'</td>'+
    '<td style="min-width:58px;text-align:center;padding:4px 65px 4px 12px">'+resultIcon(key)+'</td>'+
    GAS.map(p=>distanceCell(r,p)).join('')+'</tr>';
  }).join('');
  return '<article class="dashboard-card wide"><div class="dashboard-card-head"><h3>Distance to Emission Limit</h3></div><div class="dashboard-heatmap"><table><thead><tr>'+
   '<th scope="col" style="color:#696969;width:1%;text-align:left;padding-right:20px">Test ID</th><th scope="col" style="color:#696969;width:1%;text-align:left;padding-left:4px;padding-right:23px">Test Date</th>'+
   '<th scope="col" style="color:#696969;width:1%;text-align:center;padding:8px 65px 8px 12px">Result</th>'+
   GAS.map(p=>'<th scope="col" style="color:#696969;text-align:center">'+p+'</th>').join('')+
   '</tr></thead><tbody>'+rows+'</tbody></table></div>'+resultSummary(counts)+'</article>';
 }
 function regressionSelect(id,current){return '<label class="chart-control">Prediction<select id="'+id+'">'+Object.entries(window.EmissionRegression.labels).map(([key,label])=>'<option value="'+key+'" '+(key===current?'selected':'')+'>'+label+'</option>').join('')+'</select></label>'}
 function environmentControls(id){return pollutantSelect(id+'Pollutant',state[id+'Pollutant']||'CO2')+'<label class="chart-control">Cycle<select id="'+id+'Phase"><option value="p1" '+(state[id+'Phase']==='p1'?'selected':'')+'>Urban</option><option value="p2" '+(state[id+'Phase']==='p2'?'selected':'')+'>Extra Urban</option></select></label>'+regressionSelect(id+'Forecast',state[id+'Forecast'])}
 function gradeCharts(list){return '<section class="dashboard-section"><article class="dashboard-card wide grade-card"><div class="dashboard-card-head"><h3>CO₂ Grades</h3><div class="dashboard-card-actions">'+regressionSelect('gradeForecastMethod',state.gradeForecast)+'</div></div><div class="dashboard-unit-grid grade-stack">'+[1,2].map(stage=>'<div class="dashboard-unit-chart"><strong>Stage '+stage+'</strong><div class="chart-box"><canvas id="gradeChart0Stage'+stage+'"></canvas></div></div>').join('')+'</div></article></section>'}

 function sectionsHTML(list){
  const single=state.vehicles.size===1;
  if(!single)return '<section class="dashboard-section"><h2 class="dashboard-section-title">Comparison · '+esc(categoryOf([...state.vehicles][0]))+'</h2>'+
   card(3,'Combined CO₂ / Mass in Running Order','','co2Mass',regressionSelect('massForecastMethod',state.massForecast),true)+'</section>'+gradeCharts(list)+'<section class="dashboard-section">'+
   card(5,'Time Trend and Next-Test Forecast','Combined only','timeTrend',pollutantSelect('trendPollutant',state.trendPollutant)+regressionSelect('forecastMethod',state.forecast),true)+'</section>';
  return '<section class="dashboard-section"><h2 class="dashboard-section-title">Emission Results and Legal Limits</h2><div class="dashboard-grid">'+
   '<article class="dashboard-card wide"><div class="dashboard-card-head"><div><h3>Urban / Extra Urban / Combined</h3></div><div class="dashboard-card-actions">'+pollutantSelect('phasePollutant',state.phasePollutant)+'</div></div><div class="dashboard-unit-grid">'+[['phase1Chart','Urban'],['phase2Chart','Extra Urban'],['combinedChart','Combined']].map(([id,label])=>'<div class="dashboard-unit-chart"><strong>'+esc(label)+'</strong><div class="chart-box"><canvas id="'+id+'"></canvas></div></div>').join('')+'</div></article>'+
   card(3,'Combined CO₂ / Mass in Running Order','','co2Mass',regressionSelect('massForecastMethod',state.massForecast),true)+heatmapHTML(list)+'</div></section>'+gradeCharts(list)+
  '<section class="dashboard-section"><h2 class="dashboard-section-title">Prediction and Engineering Relationships</h2><div class="dashboard-grid">'+
   card(5,'Time Trend and Next-Test Forecast','Combined only','timeTrend',pollutantSelect('trendPollutant',state.trendPollutant)+regressionSelect('forecastMethod',state.forecast),true)+
   card(11,'Mileage vs Pollutant','','mileageRelation',pollutantSelect('mileagePollutant',state.mileagePollutant)+regressionSelect('mileageForecastMethod',state.mileageForecast),true)+
   card(12,'Temperature vs Pollutant','','temperatureRelation',pollutantSelect('temperaturePollutant',state.temperaturePollutant)+regressionSelect('temperatureForecastMethod',state.temperatureForecast),true)+
   '</div></section>'+(single?'<section class="dashboard-section"><h2 class="dashboard-section-title">Test Environment</h2><div class="environment-charts-grid">'+
   [['Temperature','temperatureEnvironment'],['Absolute Humidity','humidityEnvironment'],['Barometric Pressure','pressureEnvironment']].map(([title,id])=>card(0,title,'',id,environmentControls(id))).join('')+'</div></section>':'');
 }
 // A4 PDF made locally from high-resolution report pages. No remote conversion.
 function reportPDF(pages,width,height){
  const chunks=[],offsets=[0],encoder=new TextEncoder();
  let length=0;
  function put(data){
   const bytes=typeof data==='string'?encoder.encode(data):data;
   chunks.push(bytes);length+=bytes.length;
  }
  function object(id,body,stream){
   offsets[id]=length;
   put(id+' 0 obj\n<< '+body+(stream?' /Length '+stream.length:'')+' >>\n');
   if(stream){put('stream\n');put(stream);put('\nendstream\n')}
   put('endobj\n');
  }
  put('%PDF-1.4\n%âãÏÓ\n');
  object(1,'/Type /Catalog /Pages 2 0 R');
  object(2,'/Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+']');
  pages.forEach((bytes,i)=>{
   const id=3+i*3;
   object(id,'/Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Sheet '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R');
   object(id+1,'/Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',bytes);
   object(id+2,'',encoder.encode('q 595.28 0 0 841.89 0 0 cm /Sheet Do Q'));
  });
  const start=length;
  put('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
  offsets.slice(1).forEach(n=>put(String(n).padStart(10,'0')+' 00000 n \n'));
  put('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
  return new Blob(chunks,{type:'application/pdf'});
 }
 function exportResults(list){
  const root=$('dashboardPanel'),models=[...state.vehicles],single=models.length===1;
  const pages=[],sheet=document.createElement('canvas'),W=1000,H=1414;
  sheet.width=W*2;sheet.height=H*2;
  const ctx=sheet.getContext('2d',{alpha:false});
  ctx.scale(2,2);
  const ink='#183c40',green='#136b54',muted='#526c70',pale='#edf5f2',red='#a6343e';
  const date=new Date().toLocaleDateString('en-CA');
  const dates=list.map(r=>r.date).filter(Boolean).sort();
  const range=(state.from||dates[0]||'—')+'  –  '+(state.to||dates.at(-1)||'—');
  const name=models.join('   /   ');
  function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
  function write(value,x,y,size=17,color=ink,bold=false,max=900,align='left'){
   ctx.fillStyle=color;ctx.textAlign=align;ctx.font=(bold?'bold ':'')+size+'px Arial, sans-serif';
   ctx.fillText(String(value),x,y,max);
  }
  function start(title){
   rect(0,0,W,H,'white');rect(0,0,W,10,green);
   write('BAMCO   /   EMISSION TEST ENGINEERING',50,55,17,green,true);
   write(state.preview?'SAMPLE DATA':'TEST REPORT',950,55,16,muted,true,250,'right');
   write(title,50,106,33,ink,true);
   write(name,50,145,20,green,true,580);
   write(range,950,145,18,muted,false,310,'right');
   rect(50,165,900,2,'#d7e5df');
  }
  function finish(){
   rect(50,1346,900,2,'#d7e5df');
   write('BAM Automotive    /    Generated '+date,50,1380,15,muted);
   write('PAGE  '+String(pages.length+1).padStart(2,'0'),950,1380,15,green,true,160,'right');
   const jpeg=atob(sheet.toDataURL('image/jpeg',.95).split(',')[1]);
   pages.push(Uint8Array.from(jpeg,c=>c.charCodeAt(0)));
  }
  const status=r=>window.EmissionRegisterMath?.result(r)||'Not assessed';
  const count=rows=>{
   const outcomes=rows.map(status),passed=outcomes.filter(v=>v==='Pass').length,failed=outcomes.filter(v=>v==='Fail').length;
   return [rows.length,passed,failed,rows.length-passed-failed];
  };
  const labels=['Total tests','Passed','Failed','Unknown'],colors=[ink,green,red,muted];
  start(single?'Emission test results':'Vehicle comparison');
  count(list).forEach((value,i)=>{
   const x=50+i*228;
   rect(x,190,216,94,[pale,'#e1f4eb','#fbecee','#eff2f5'][i]);
   write(labels[i],x+16,220,17,colors[i],true);
   write(value,x+16,267,34,colors[i],true);
  });
  const kpis=[...root.querySelectorAll('.dashboard-kpi')].slice(2);
  write(kpis.map(el=>el.querySelector('span').textContent+'  '+el.querySelector('strong').textContent).join('     /     '),50,318,17,muted);
  let y=357;
  function heading(){
   write(single?'Distance to Emission Limit':'Results by vehicle',50,y,22,ink,true);
   y+=18;
   rect(50,y,900,42,ink);
   const titles=single?['Test ID','Test Date','Result',...GAS]:['Commercial Name',...labels];
   const columns=single?[60,295,402,490,620,750,880]:[60,460,595,730,865];
   titles.forEach((v,i)=>write(v,columns[i],y+27,16,'white',true,300,i?'center':'left'));
   y+=44;
  }
  heading();
  const items=single?list:models;
  items.forEach((r,index)=>{
   if(y+54>1280){finish();start(single?'Emission test results  /  continued':'Vehicle comparison  /  continued');y=210;heading()}
   rect(50,y,900,52,index%2?'#f4f7f6':'#fafcfb');
   if(single){
    write(r.id,60,y+32,15,ink,true,177);
    write(r.date||'—',295,y+32,16,ink,false,102,'center');
    const v=status(r),key=v==='Pass'?1:v==='Fail'?2:3;
    write(key===3?'Unknown':v,400,y+32,15,colors[key],true,75,'center');
    GAS.forEach((p,i)=>{
     const el=document.createElement('tr');el.innerHTML=distanceCell(r,p);
     const cell=el.firstElementChild,x=490+i*130;
     const [bg,fg]=({ok:['#def2e6',green],near:['#fff0c9','#815400'],over:['#f8d9da',red],unknown:['#eef2ef',muted]})[cell.className];
     rect(x-63,y,126,52,bg);
     const lines=cell.children.length?[...cell.children].map(c=>c.textContent):[cell.textContent];
     lines.forEach((t,j)=>write(t,x,y+(lines.length===1?32:21+j*21),j?14:15,fg,!j,118,'center'));
    });
   }else{
    write(r,60,y+33,18,ink,true,325);
    count(list.filter(row=>row.model===r)).forEach((v,i)=>write(v,460+i*135,y+33,19,colors[i],true,110,'center'));
   }
   y+=54;
  });
  write(single?'Positive margin = below limit. Negative margin = above limit. Result follows the Test Register.':'Results follow the Test Register. Each vehicle uses its own test sequence.',50,y+30,16,muted);
  finish();
  // Redraw at a fixed size so paper output does not depend on the screen width.
  let cursor=0;
  for(const box of root.querySelectorAll('.chart-box')){
   const card=box.closest('.dashboard-card');
   const heading=card.querySelector('h3').textContent;
   const unit=box.closest('.dashboard-unit-chart')?.querySelector('strong')?.textContent;
   const controls=[...card.querySelectorAll('select')].map(el=>el.selectedOptions[0]?.textContent).filter(Boolean);
   const lines=(box.nextElementSibling?.textContent||'').split('\n').filter(Boolean);
   const height=510+24*Math.min(lines.length,18);
   if(!cursor||cursor+height>1330){
    if(cursor)finish();
    start('Engineering charts');cursor=192;
   }
   rect(50,cursor,900,70,pale);
   write(heading+(unit?'   /   '+unit:''),66,cursor+29,20,ink,true,870);
   write(controls.join('   ·   '),66,cursor+55,16,green,false,870);
   const canvas=box.querySelector('canvas'),source=charts.find(c=>c.canvas===canvas);
   if(source){
    const target=document.createElement('canvas');target.width=900;target.height=392;
    const cfg=source.config;
    const copy=new Chart(target,{type:cfg.type,data:Chart.helpers.clone(cfg.data),plugins:cfg.plugins,
     options:{...Chart.helpers.clone(cfg.options),responsive:false,animation:false,events:[],devicePixelRatio:2}});
    try{ctx.drawImage(target,50,cursor+78,900,392)}finally{copy.destroy()}
   }else write(box.textContent.trim()||'No chart data available.',65,cursor+130,18,muted);
   cursor+=484;
   for(const line of lines){
    if(cursor>1310){finish();start(heading+'  /  continued');cursor=210}
    const marked=/^[✓✕] /.test(line);
    if(marked)write(line[0],60,cursor,19,line[0]==='✓'?green:red,true,22);
    write(marked?line.slice(2):line,marked?86:60,cursor,16,muted,false,marked?854:880);cursor+=24;
   }
   cursor+=26;
  }
  if(cursor)finish();
  const blob=reportPDF(pages,sheet.width,sheet.height);
  const link=document.createElement('a');link.href=URL.createObjectURL(blob);
  link.download='BAMCO_Emission_'+(single?models[0]:'Comparison').replace(/[^\p{L}\d_-]+/gu,'_')+'_'+date.replaceAll('/','-')+'.pdf';
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),60000);
 }
 function render(){
  const root=$('dashboardPanel');if(!root)return;clearCharts();const list=filtered();
  const over=list.filter(r=>ALL.some(p=>{const v=phaseValue(r,p,'combined'),l=limitValue(r,p);return v!=null&&l>0&&v>l})).length;
  const envValid=list.filter(r=>r.temp1>=20&&r.temp1<=30&&r.temp2>=20&&r.temp2<=30&&r.humidity1>5.5&&r.humidity1<=12.2&&r.humidity2>5.5&&r.humidity2<=12.2).length;
  root.innerHTML=(state.preview?'<div class="dashboard-demo-notice">Preview mode uses the bundled sample record. Open this module from BAMCO Task Management for live central data.</div>':'')+
   '<section class="dashboard-filter-bar"><div class="dashboard-filter-grid">'+vehiclePicker()+'<label>From Solar Date<input id="dfFrom" inputmode="numeric" placeholder="1405/01/01" value="'+esc(state.pendingFrom)+'"></label><label>To Solar Date<input id="dfTo" inputmode="numeric" placeholder="1405/12/29" value="'+esc(state.pendingTo)+'"></label><div class="dashboard-filter-actions"><button class="btn" id="applyDashboardFilters">Apply</button><button class="btn" id="resetDashboardFilters">Reset</button>'+(list.length?'<button class="btn" id="exportResultsPDF" title="Download applied dashboard results" disabled>Export PDF</button>':'')+'</div></div></section>'+
   (state.vehicles.size?'<div class="dashboard-kpis">'+[['Filtered Tests',list.length],['Vehicles',new Set(list.map(r=>r.model)).size],['Tests Above a Limit',over],['Environment Valid',envValid],['Categories',new Set(list.map(r=>r.category).filter(Boolean)).size]].map((x,i)=>'<div class="dashboard-kpi '+(i===2&&over?'alert':'')+'"><span>'+x[0]+'</span><strong>'+x[1]+'</strong></div>').join('')+'</div>':'')+
   (list.length?sectionsHTML(list):'<div class="dashboard-empty">'+(state.vehicles.size?'No tests match the selected vehicle and Solar Hijri date range.':'Select a Commercial Name above to display charts.')+'</div>');
  bind();if(list.length){const first=root.querySelector('canvas');requestAnimationFrame(()=>{if(first?.isConnected){
   draw(list);
   const button=$('exportResultsPDF');
   button.disabled=false;
   button.onclick=()=>{
    button.disabled=true;button.textContent='Preparing…';
    requestAnimationFrame(()=>{
     try{exportResults(list)}catch(error){console.error(error);alert('PDF export failed. '+error.message)}
     finally{button.disabled=false;button.textContent='Export PDF'}
    });
   };
  }})};rendered=true;
 }
 function bind(){
  $('applyDashboardFilters').onclick=()=>{state.vehicles=new Set(state.pendingVehicles);state.from=state.pendingFrom;state.to=state.pendingTo;render()};
  const boxes=document.querySelectorAll('[data-vehicle]');
  function sync(){
   $('dashboardVehicleValue').textContent=selectionLabel();
   boxes.forEach(b=>{
    b.disabled=!compatible(b.dataset.vehicle,state.pendingVehicles);
    b.parentElement.style.opacity=b.disabled?'.45':'1';
   });
  }
  boxes.forEach(b=>b.onchange=()=>{
   if(b.checked)state.pendingVehicles.add(b.dataset.vehicle);
   else state.pendingVehicles.delete(b.dataset.vehicle);
   sync();
  });
  sync();
  $('dfFrom').oninput=e=>{state.pendingFrom=e.target.value.trim()};$('dfTo').oninput=e=>{state.pendingTo=e.target.value.trim()};
  $('resetDashboardFilters').onclick=()=>{state.vehicles.clear();state.pendingVehicles.clear();state.from='';state.to='';state.pendingFrom='';state.pendingTo='';render()};
  const controls={phasePollutant:'phasePollutant',trendPollutant:'trendPollutant',mileagePollutant:'mileagePollutant',temperaturePollutant:'temperaturePollutant',ecuPollutant:'ecuPollutant',forecastMethod:'forecast',mileageForecastMethod:'mileageForecast',temperatureForecastMethod:'temperatureForecast',gradeForecastMethod:'gradeForecast',massForecastMethod:'massForecast',...Object.fromEntries(['temperatureEnvironment','humidityEnvironment','pressureEnvironment'].flatMap(id=>[[id+'Pollutant',id+'Pollutant'],[id+'Phase',id+'Phase'],[id+'Forecast',id+'Forecast']]))};
  for(const [id,key] of Object.entries(controls)){if($(id))$(id).onchange=e=>{const top=window.scrollY;state[key]=e.target.value;render();requestAnimationFrame(()=>{$(id)?.focus({preventScroll:true});window.scrollTo(0,top)})}}
 }
 function emptyCanvas(id,message='Insufficient data to draw this chart.'){const canvas=$(id);if(canvas)canvas.parentElement.innerHTML='<div class="dashboard-chart-empty">'+esc(message)+'</div>'}
 function rangeBand(min,max,label){return {id:'band'+min+max+label,afterDraw(chart){const y=chart.scales.y;if(!y)return;const top=y.getPixelForValue(max),bottom=y.getPixelForValue(min),area=chart.chartArea,ctx=chart.ctx;ctx.save();ctx.fillStyle='#5ca67d1d';ctx.fillRect(area.left,top,area.right-area.left,bottom-top);ctx.strokeStyle='#4d9a70';ctx.setLineDash([5,4]);for(const py of [top,bottom]){ctx.beginPath();ctx.moveTo(area.left,py);ctx.lineTo(area.right,py);ctx.stroke()}ctx.fillStyle='#347754';ctx.font='11px "Times New Roman"';ctx.fillText(label,area.left+5,top+13);ctx.restore()}}}
 function limitLines(entries,unit){
  const lines=[];for(const entry of entries){if(entry.value==null||lines.some(x=>x.value===entry.value))continue;lines.push(entry)}
  return {id:'limitLines'+lines.map(x=>x.value).join('-'),afterDatasetsDraw(chart){const y=chart.scales.y,area=chart.chartArea;if(!y||!area)return;const ctx=chart.ctx;ctx.save();lines.forEach((line,index)=>{const py=y.getPixelForValue(line.value);if(py<area.top||py>area.bottom)return;const color=index?'#9a6672':'#c16f2a',label=(line.category?line.category+' ':'')+'Limit '+fmt(line.value,4)+' '+unit;ctx.strokeStyle=color;ctx.lineWidth=2;ctx.setLineDash([7,5]);ctx.beginPath();ctx.moveTo(area.left,py);ctx.lineTo(area.right,py);ctx.stroke();ctx.setLineDash([]);ctx.font='11px "Times New Roman"';const width=ctx.measureText(label).width+10,x=Math.max(area.left+4,area.right-width-4),textY=Math.max(area.top+12,py-6);ctx.fillStyle='rgba(255,255,255,.9)';ctx.fillRect(x-4,textY-11,width,15);ctx.fillStyle=color;ctx.fillText(label,x,textY)});ctx.restore()}};
 }
 // Decorative halo only; its radius does not represent statistical uncertainty.
 function forecastHalos(){return {id:'forecastHalos',beforeDatasetsDraw(chart){
  const {ctx,chartArea:a,scales:{x,y}}=chart;if(!a||!x||!y)return;
  ctx.save();ctx.beginPath();ctx.rect(a.left,a.top,a.width,a.height);ctx.clip();
  chart.data.datasets.forEach((dataset,i)=>{if(!chart.isDatasetVisible(i))return;for(const point of dataset.data){if(!point?.forecastPoint)continue;const px=x.getPixelForValue(point.x),py=y.getPixelForValue(point.y),gradient=ctx.createRadialGradient(px,py,3,px,py,17);gradient.addColorStop(0,'rgba(214,40,40,.28)');gradient.addColorStop(1,'rgba(214,40,40,0)');ctx.fillStyle=gradient;ctx.beginPath();ctx.arc(px,py,17,0,Math.PI*2);ctx.fill();}});ctx.restore();
 }}}
 function make(id,type,labels,datasets,unit,extra={}){
  const valid=datasets.some(d=>Array.isArray(d.data)&&d.data.some(v=>v!=null&&(typeof v!=='object'||(v.x!=null&&v.y!=null))));if(!valid)return emptyCanvas(id);
  if(!window.Chart)return emptyCanvas(id,'Chart library failed to load; please refresh.');
  const scales=extra.scales||{x:{grid:{display:false}},y:{beginAtZero:extra.beginAtZero!==false,title:{display:true,text:unit},grid:{color:'#e7eeea'}}};
  if(type!=='scatter'){scales.x??={};scales.x.ticks={...scales.x.ticks,display:false}}
  const font={family:'Times New Roman',size:12};for(const axis of Object.values(scales)){if(!axis||typeof axis!=='object')continue;axis.ticks={...axis.ticks,font:{...font,...axis.ticks?.font}};axis.title={...(axis.title||{}),font}}
  const chart=new Chart($(id),{type,data:{labels,datasets:datasets.map((d,i)=>({borderWidth:2,tension:.22,pointRadius:type==='scatter'?4:3,backgroundColor:d.backgroundColor||COLORS[i%COLORS.length],borderColor:d.borderColor||COLORS[i%COLORS.length],...d}))},options:{responsive:true,maintainAspectRatio:false,animation:false,devicePixelRatio:Math.min(window.devicePixelRatio||1,1.5),events:['click'],interaction:{mode:'nearest',intersect:true},plugins:{legend:{onClick:()=>{},display:extra.showLegend!==false,position:'bottom',labels:{usePointStyle:true,boxWidth:8,font}},tooltip:{filter:item=>!item.dataset.regression,backgroundColor:'#173b38',padding:11,cornerRadius:8,titleFont:font,bodyFont:font,callbacks:{
   title(items){const item=items[0];return item?.dataset.meta?.[item.dataIndex]?.id||item?.label||''},
   label(c){
    const meta=c.dataset.meta?.[c.dataIndex],lines=[c.dataset.label+': '+(id.startsWith('gradeChart')&&state.vehicles.size>1?[...EmissionGrades.grades,'Above G+'][c.parsed.y]:fmt(c.parsed.y,5))+(unit?' '+unit:'')];
    if(type==='scatter')lines.push(scales.x.title.text+': '+fmt(c.parsed.x,4));
    if(meta?.details)lines.push(...meta.details);
    if(meta?.date)lines.push('Date: '+meta.date);
    if(meta?.vehicle&&meta.vehicle!==c.dataset.label)lines.push('Vehicle: '+meta.vehicle);
    if(meta?.category)lines.push('Category: '+meta.category);
    if(meta?.limit!=null)lines.push('Limit: '+fmt(meta.limit,4)+' '+UNIT[meta.pollutant]);
    return lines;
   }
  }}},scales,...extra.options},plugins:[...(extra.plugins||[]),forecastHalos()]});charts.push(chart);return chart;
 }
 function meta(r,p){return {id:r.id,date:r.date,vehicle:r.model,category:r.category,pollutant:p,limit:p?limitValue(r,p):null}}
 function thinBars(id,list,p,phase,label){
  const values=list.map(r=>phaseValue(r,p,phase)),limits=list.map(r=>limitValue(r,p)),max=Math.max(0,...values.filter(v=>v!=null),...limits.filter(v=>v!=null));
  const comparing=state.vehicles.size>1,datasets=(comparing?[...state.vehicles]:[label]).map((vehicle,i)=>({label:vehicle,data:list.map((r,j)=>!comparing||r.model===vehicle?values[j]:null),backgroundColor:comparing?COLORS[i%COLORS.length]:PHASE_COLORS[phase],borderColor:comparing?COLORS[i%COLORS.length]:PHASE_COLORS[phase],borderWidth:1,maxBarThickness:12,categoryPercentage:.58,barPercentage:.7,meta:list.map(r=>meta(r,p))}));
  return make(id,'bar',list.map(r=>r.id),datasets,UNIT[p],{showLegend:comparing,plugins:[limitLines(list.map((r,i)=>({value:limits[i],category:r.category})),UNIT[p])],scales:{x:{grid:{display:false}},y:{beginAtZero:true,suggestedMax:max?max*1.18:undefined,title:{display:true,text:UNIT[p]},grid:{color:'#e7eeea'}}},options:{layout:{padding:{top:12,bottom:8}}}})
 }
 function average(values){const a=values.filter(v=>v!=null);return a.length?a.reduce((s,v)=>s+v,0)/a.length:null}
 function chronological(list){return list.slice().sort((a,b)=>a.date.localeCompare(b.date,'en')||a.id.localeCompare(b.id,'en'))}
 function fitNote(id,notes){
  if(!$(id))return;const box=$(id).closest('.chart-box');
  const note=document.createElement('div');
  note.style.cssText='white-space:pre-line;font-size:13px;line-height:1.75;padding:10px;color:#234843;background:#f2f7f6;border-radius:8px;margin-top:8px';
  note.innerHTML=notes.map(line=>esc(line).replace(/^([✓✕]) /,(_,mark)=>
   '<span aria-hidden="true" style="color:'+(mark==='✓'?'#13764c':'#bd343b')+';font-size:16px;font-weight:bold;margin-right:5px">'+mark+'</span> ')).join('\n');
  box.after(note);
 }
 function fitLabel(vehicle,fit){
  const prefix=state.vehicles.size>1?vehicle+' · ':'';
  if(!Number.isFinite(fit.r))return prefix+'Pearson correlation cannot be calculated from these data.';
  const verdict=!Number.isFinite(fit.p)?'There are too few tests to assess significance':
   fit.p<0.05?'The linear correlation is statistically significant':'The linear correlation is not statistically significant';
  const mark=Number.isFinite(fit.p)?(fit.p<0.05?'✓ ':'✕ '):'';
  return mark+prefix+verdict+' (Pearson r = '+fit.r.toFixed(3)+').';
 }
 function forecastColor(vehicle){return state.vehicles.size>1?COLORS[[...state.vehicles].indexOf(vehicle)%COLORS.length]:FORECAST_COLOR}
 function fitDataset(label,points,fit,vehicle){return {label,data:points,borderColor:forecastColor(vehicle),backgroundColor:forecastColor(vehicle),borderWidth:1,showLine:true,borderDash:state.vehicles.size>1?[5,4]:[],tension:0,pointRadius:0,pointHitRadius:0,regression:true}}
 function predictionSeries(points,method,label,vehicle,xLabel,nextX,notes){
  const fit=window.EmissionRegression.analyze(points,method);notes.push(fitLabel(vehicle||label,fit));if(fit.error)return [];
  const curve=Array.from({length:41},(_,i)=>{const x=fit.min+(fit.max-fit.min)*i/40;return {x,y:fit.predict(x)}}),series=[fitDataset(label+' · '+window.EmissionRegression.labels[method],curve,fit,vehicle)];
  const x=nextX??fit.max+Math.max((fit.max-fit.min)*.05,Math.abs(fit.max)*.01,.01),y=fit.predict(x);
  if(Number.isFinite(y)&&y>=0)series.push({label:label+' · Forecast',data:[{x:fit.max,y:fit.predict(fit.max)},{x,y,forecastPoint:true}],borderColor:forecastColor(vehicle),backgroundColor:forecastColor(vehicle),borderWidth:1,borderDash:[],showLine:true,tension:0,pointRadius:[0,5],meta:[{id:'Fitted estimate',vehicle},{id:'Forecast',vehicle,details:[window.EmissionRegression.labels[method],xLabel+': '+fmt(x,5),'Estimate outside the observed range']}]});
  return series;
 }
 function drawMass(list){
  const notes=[],datasets=[...state.vehicles].flatMap((vehicle,i)=>{const records=chronological(list.filter(r=>r.model===vehicle)),points=records.map((r,j)=>({x:j+1,y:co2Mass(r)})),color=COLORS[i%COLORS.length];return [{label:vehicle,data:points,showLine:true,tension:0,borderColor:color,backgroundColor:color,pointRadius:4,meta:records.map(r=>meta(r,'CO2'))},...predictionSeries(points,state.massForecast,vehicle,vehicle,'Test sequence',records.length+1,notes)]});
  make('co2Mass','scatter',[],datasets,'g/km per kg',{scales:{x:{type:'linear',title:{display:true,text:'Test sequence within each vehicle'},ticks:{precision:0}},y:{beginAtZero:false,title:{display:true,text:'Combined CO₂ / Mass (g/km per kg)'}}}});fitNote('co2Mass',notes);
 }
 function drawTrend(list){
  const p=state.trendPollutant,notes=[],datasets=[];
  [...state.vehicles].forEach((vehicle,i)=>{
   const records=chronological(list.filter(r=>r.model===vehicle)),color=COLORS[i%COLORS.length],points=records.map((r,j)=>({x:j+1,y:phaseValue(r,p)})),fit=window.EmissionRegression.analyze(points,state.forecast);
   datasets.push({label:vehicle,data:points,backgroundColor:color,borderColor:color,showLine:true,tension:0,meta:records.map(r=>meta(r,p))});notes.push(fitLabel(vehicle,fit));
   if(!fit.error){const next=records.length+1,prediction=fit.predict(next),curveEnd=Number.isFinite(prediction)&&prediction>=0?next:fit.max,curve=Array.from({length:81},(_,j)=>{const x=fit.min+(curveEnd-fit.min)*j/80;return {x,y:fit.predict(x)}});datasets.push(fitDataset(vehicle+' · '+window.EmissionRegression.labels[state.forecast],curve,fit,vehicle));
    if(Number.isFinite(prediction)&&prediction>=0){datasets.push({label:vehicle+' · Next test forecast',data:[{x:next,y:prediction,forecastPoint:true}],showLine:false,tension:0,borderDash:[],borderWidth:1,pointStyle:'circle',pointRadius:5,borderColor:forecastColor(vehicle),backgroundColor:forecastColor(vehicle),meta:[{id:'Next test forecast',vehicle,details:[window.EmissionRegression.labels[state.forecast],'Estimate based on recorded tests']} ]});}
   }
  });
  make('timeTrend','scatter',[],datasets,UNIT[p],{scales:{x:{type:'linear',title:{display:true,text:'Test sequence within each vehicle'},ticks:{precision:0}},y:{beginAtZero:true,title:{display:true,text:p+' ('+UNIT[p]+')'}}}});fitNote('timeTrend',notes);
 }
 // Use each test's actual g/km boundaries; changing vehicle mass never mislabels a point.
 function gradeBands(entries,base=0){return {id:'gradeBands',beforeDraw(chart){
  const {ctx,chartArea:area,scales:{x,y}}=chart;if(!area||!entries.length)return;
  const anchors=[{pixel:area.left,values:entries[0].result.values},...entries.map(e=>({pixel:x.getPixelForValue(e.x),values:e.result.values})),{pixel:area.right,values:entries.at(-1).result.values}];
  ctx.save();ctx.beginPath();ctx.rect(area.left,area.top,area.width,area.height);ctx.clip();
  for(let i=0;i<9;i++){
   const color=window.EmissionGrades.colors[Math.min(i,7)],upper=a=>i===8?area.top:y.getPixelForValue(a.values[i]),lower=a=>y.getPixelForValue(i===0?base:a.values[i-1]);
   ctx.beginPath();anchors.forEach((a,j)=>j?ctx.lineTo(a.pixel,upper(a)):ctx.moveTo(a.pixel,upper(a)));[...anchors].reverse().forEach(a=>ctx.lineTo(a.pixel,lower(a)));ctx.closePath();ctx.globalAlpha=.10;ctx.fillStyle=color;ctx.fill();
   if(i<8){ctx.globalAlpha=.45;ctx.strokeStyle=color;ctx.lineWidth=1;ctx.beginPath();anchors.forEach((a,j)=>j?ctx.lineTo(a.pixel,upper(a)):ctx.moveTo(a.pixel,upper(a)));ctx.stroke();}
   const last=anchors.at(-1),top=Math.max(area.top,upper(last)),bottom=Math.min(area.bottom,lower(last));
   if(bottom-top>18){ctx.globalAlpha=1;ctx.fillStyle=color;ctx.textAlign='right';ctx.font='bold 12px "Times New Roman"';ctx.fillText(i===8?'Above G+':window.EmissionGrades.grades[i],area.right-8,(top+bottom)/2+4);}
  }
  ctx.restore();
 }}}

 function compareGrades(list){
  const grades=[...EmissionGrades.grades,'Above G+'];
  for(const stage of [1,2]){
   const id='gradeChart0Stage'+stage,notes=[],datasets=[];
   [...state.vehicles].forEach((vehicle,i)=>{
    const rows=chronological(list.filter(r=>r.model===vehicle)),color=COLORS[i%COLORS.length];
    const fit=EmissionRegression.analyze(rows.map((r,j)=>({x:j+1,y:EmissionGrades.combined(r)})),state.gradeForecast);
    const data=[],info=[];
    let latest;
    rows.forEach((r,j)=>{
     const result=EmissionGrades.evaluate(r,stage);
     if(result.error)return;
     latest=result;
     data.push({x:j+1,y:grades.indexOf(result.grade)});
     info.push({...meta(r),details:[result.grade+' · '+result.co2+' g/km']});
    });
    if(!latest){notes.push(vehicle+' · No valid grades.');return}
    notes.push(fitLabel(vehicle,fit));
    datasets.push({label:vehicle,data,meta:info,borderColor:color,backgroundColor:color,showLine:true,tension:0});
    const x=rows.length+1,y=fit.predict?.(x);
    if(Number.isFinite(y)&&y>=0){
     const grade=EmissionGrades.classify(y,latest.values);
     datasets.push({label:vehicle+' · Forecast',data:[data.at(-1),{x,y:grades.indexOf(grade),forecastPoint:true}],meta:[info.at(-1),{vehicle,details:[grade+' · '+fmt(y)+' g/km']}],borderColor:color,backgroundColor:color,borderDash:[4,4],pointRadius:[0,6],pointStyle:'triangle',showLine:true,tension:0});
    }
   });
   // Each model has its own CO₂ thresholds. Center the shared grade bands on ordinal ticks.
   const bands=[{x:1,result:{values:EmissionGrades.grades.map((_,i)=>i+.5)}}];
   make(id,'scatter',[],datasets,'',{plugins:[gradeBands(bands,-.5)],scales:{
    x:{type:'linear',ticks:{precision:0},title:{display:true,text:'Test sequence'}},
    y:{type:'linear',min:-.5,max:grades.length-.5,grid:{display:false},border:{display:false},
     afterBuildTicks:axis=>{axis.ticks=grades.map((_,value)=>({value}))},
     ticks:{autoSkip:false,callback:v=>grades[v]}}
   }});
   fitNote(id,notes);
  }
 }
 function drawGrades(list){
  if(state.vehicles.size>1)return compareGrades(list);
  [...state.vehicles].forEach((vehicle,index)=>{
   const records=chronological(list.filter(r=>r.model===vehicle));
   for(const stage of [1,2]){
    const id='gradeChart'+index+'Stage'+stage,datasets=[];
    const entries=records.map((r,i)=>({r,x:i+1,result:window.EmissionGrades.evaluate(r,stage)})).filter(e=>!e.result.error),color=stage===1?'#206c56':'#4f82a5';
    const points=entries.map(e=>({x:e.x,y:e.result.co2}));
    const details=(result)=>['Combined CO₂: '+fmt(result.co2,5)+' g/km','Stage '+stage+' grade: '+result.grade,...result.bands.map(b=>b.name+': '+(b.low===0?'0 ≤ ':fmt(b.low,5)+' < ')+'CO₂ ≤ '+fmt(b.high,5)+' g/km')];
    datasets.push({label:'Stage '+stage,data:points,showLine:true,tension:0,borderColor:color,backgroundColor:color,pointRadius:5,meta:entries.map(e=>({...meta(e.r),details:details(e.result)}))});
    const fit=window.EmissionRegression.analyze(records.map((r,i)=>({x:i+1,y:window.EmissionGrades.combined(r)})),state.gradeForecast);fitNote(id,[fitLabel(vehicle,fit)]);
    if(!fit.error&&entries.length){const latest=entries.at(-1),next=records.length+1,predicted=fit.predict(next);if(predicted>=0&&Number.isFinite(predicted)){const result={...latest.result,co2:predicted,grade:window.EmissionGrades.classify(predicted,latest.result.values)};datasets.push({label:'Stage '+stage+' · Forecast',data:[points.at(-1),{x:next,y:predicted,forecastPoint:true}],showLine:true,tension:0,borderColor:FORECAST_COLOR,backgroundColor:FORECAST_COLOR,borderWidth:1,borderDash:[],pointStyle:'circle',pointRadius:[0,5],meta:[{...meta(latest.r),details:details(latest.result)},{id:'Next test forecast',vehicle,details:[...details(result),'Assumes limits from '+latest.r.id]}]});}}
   const measured=entries.map(e=>e.result.co2),limits=entries.flatMap(e=>e.result.values),low=Math.min(...measured,...entries.map(e=>e.result.values[0])),high=Math.max(0,...measured,...limits,...datasets.flatMap(d=>d.data.map(p=>p.y))),padding=Math.max(10,(high-low)*.12);
   make(id,'scatter',[],datasets,'g/km',{plugins:[gradeBands(entries)],scales:{x:{type:'linear',grid:{display:false,drawTicks:false},border:{display:false},title:{display:true,text:'Test sequence'},ticks:{precision:0}},y:{min:Number.isFinite(low)?Math.max(0,Math.floor((low-padding)/10)*10):0,max:high+Math.max(2,(high-low)*.025),title:{display:true,text:'Combined CO₂ (g/km)'},grid:{display:false,drawTicks:false},border:{display:false},afterBuildTicks:axis=>{axis.ticks=[...new Set(limits)].sort((a,b)=>a-b).map(value=>({value}));},ticks:{autoSkip:false,callback:value=>Number(value).toFixed(2)}}}});

   }
  });
 }
 function draw(list){
  clearCharts();
  if(state.vehicles.size===1){  thinBars('phase1Chart',list,state.phasePollutant,'p1','Urban');thinBars('phase2Chart',list,state.phasePollutant,'p2','Extra Urban');thinBars('combinedChart',list,state.phasePollutant,'combined','Combined');}
  const dateSorted=chronological(list),vehicleNames=[...new Set(dateSorted.map(r=>r.model))];
  drawMass(dateSorted);
  drawGrades(list);drawTrend(list);
  if(state.vehicles.size>1)return;  scatterByVehicle('mileageRelation',dateSorted,state.mileagePollutant,r=>r.mileage,'Mileage (km)',state.mileageForecast);scatterByVehicle('temperatureRelation',dateSorted,state.temperaturePollutant,r=>r.temperature,'Mean ambient temperature (°C)',state.temperatureForecast);
  if(state.vehicles.size===1){environmentChart('temperatureEnvironment',dateSorted,'temp1','temp2','°C');environmentChart('humidityEnvironment',dateSorted,'humidity1','humidity2','g/kg dry air');environmentChart('pressureEnvironment',dateSorted,'pressure1','pressure2','mbar');}
 }
 function scatterByVehicle(id,list,p,xValue,xLabel,method){
  const notes=[],datasets=[...state.vehicles].flatMap((vehicle,i)=>{
   const records=list.filter(r=>r.model===vehicle&&xValue(r)!=null&&phaseValue(r,p)!=null),points=records.map(r=>({x:xValue(r),y:phaseValue(r,p)})),color=COLORS[i%COLORS.length];
   const measured={label:vehicle,data:points,backgroundColor:color,borderColor:color,meta:records.map(r=>meta(r,p))};
   return [measured,...predictionSeries(points,method,vehicle,vehicle,xLabel,undefined,notes)];
  });
  make(id,'scatter',[],datasets,UNIT[p],{scales:{x:{type:'linear',title:{display:true,text:xLabel}},y:{beginAtZero:true,title:{display:true,text:p+' ('+UNIT[p]+')'}}}});fitNote(id,notes);
 }
 function environmentChart(id,list,k1,k2,unit){
  const key=state[id+'Phase']==='p2'?k2:k1,label=state[id+'Phase']==='p2'?'Extra Urban':'Urban',color=state[id+'Phase']==='p2'?'#4f82a5':'#206c56'; 
  const p=state[id+'Pollutant']||'CO2',axis='Combined '+p+' ('+UNIT[p]+')';
  const records=chronological(list.filter(r=>phaseValue(r,p,'combined')!=null&&r[key]!=null)),points=records.map(r=>({x:phaseValue(r,p,'combined'),y:r[key]}));
  const values=points.map(p=>p.y),min=values.length?Math.min(...values):0,max=values.length?Math.max(...values):1,padding=Math.max(max-min,unit==='°C'?2:1)*.3;
  const ordered=records.map((r,i)=>({point:points[i],record:r})).sort((a,b)=>a.point.x-b.point.x);
  const notes=[],datasets=[{label,data:ordered.map(item=>item.point),meta:ordered.map(item=>meta(item.record,p)),borderColor:color,backgroundColor:color,pointRadius:4,showLine:false},...predictionSeries(points,state[id+'Forecast'],label,records[0]?.model,axis,undefined,notes)];
  make(id,'scatter',[],datasets,unit,{scales:{x:{type:'linear',title:{display:true,text:axis},grid:{display:false}},y:{beginAtZero:false,suggestedMin:min-padding,suggestedMax:max+padding,title:{display:true,text:unit},grid:{color:'#e7eeea'}}}});fitNote(id,notes);
 }

 let refreshPromise=null,lastFetch=0,lastSignature='',rendered=false;
 async function refresh(force=false){
  const root=$('dashboardPanel');if(!root||!window.BamcoCentral?.ready())return;if(refreshPromise)return refreshPromise;if(!force&&state.loaded&&Date.now()-lastFetch<30000)return;
  refreshPromise=(async()=>{try{const records=await window.BamcoCentral.all('emission_tests'),signature=JSON.stringify(records.map(x=>[x.id,x.revision]));lastFetch=Date.now();if(signature!==lastSignature||!state.loaded||state.preview){state.rows=records.map(x=>normalize(x.data||x));const types=new Map();
  for(const r of state.rows){
   if(!types.has(r.model))types.set(r.model,new Set());
   types.get(r.model).add(r.category);
  }
  for(const r of state.rows)if(types.get(r.model).size>1)r.model+=' ('+(r.category||'Unknown class')+')';
  for(const selection of [state.vehicles,state.pendingVehicles]){
   for(const v of selection)if(!models().includes(v))selection.delete(v);
   for(const v of selection)if(!compatible(v,selection))selection.delete(v);
  }
  state.loaded=true;state.preview=false;lastSignature=signature;rendered=false;if(!$('dashboardPanel').hidden)render()}}catch(error){if(!state.loaded&&!$('dashboardPanel').hidden)root.innerHTML='<div class="dashboard-loading">Failed to load dashboard data: '+esc(error.message)+'</div>'}finally{refreshPromise=null}})();return refreshPromise;
 }
 function rootWaiting(){const root=$('dashboardPanel');if(!root||state.loaded)return;root.innerHTML='<div class="dashboard-loading" role="status"><strong>Dashboard is waiting for an authorized database session.</strong><p>Open Emission Test from BAMCO Task Management to load live records.</p><div class="waiting-actions"><a class="btn primary" href="https://nazanin-ghaemizadeh.github.io/BAMCO-TASK-MANAGEMENT/" target="_blank" rel="noopener noreferrer">Open Task Management</a><button class="btn" id="previewDashboard" type="button">Preview with sample record</button></div></div>';if($('previewDashboard'))$('previewDashboard').onclick=()=>{state.rows=[normalize(structuredClone(window.BAMCO_R83_SAMPLE))];state.loaded=true;state.preview=true;render()}}
 function activate(name){const dashboard=name==='dashboard';$('dashboardPanel').hidden=!dashboard;$('registerPanel').hidden=dashboard;$('pageNotice').hidden=dashboard;$('createTest').hidden=dashboard;$('dashboardTab').classList.toggle('is-active',dashboard);$('registerTab').classList.toggle('is-active',!dashboard);$('dashboardTab').toggleAttribute('aria-current',dashboard);$('registerTab').toggleAttribute('aria-current',!dashboard);if(dashboard){if(state.loaded){if(!rendered)render();refresh()}else if(window.BamcoCentral?.ready())refresh(true);else rootWaiting()}}
 $('dashboardTab').onclick=()=>activate('dashboard');$('registerTab').onclick=()=>activate('register');
 window.addEventListener('bamco:central-ready',()=>refresh(true));window.addEventListener('bamco:emission-tests-updated',()=>refresh(true));window.addEventListener('bamco:central-locked',event=>{if(!$('dashboardPanel').hidden&&!state.preview)$('dashboardPanel').innerHTML='<div class="dashboard-loading">'+esc(event.detail?.message||'Database connection is unavailable.')+'</div>'});
 setInterval(()=>{if(document.visibilityState==='visible'&&!$('dashboardPanel').hidden&&window.BamcoCentral?.ready())refresh()},60000);
 if(window.BamcoCentral?.ready())refresh(true);
}());

