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
 const POINT_RADIUS=4;
 // One source of truth for both Chart.js and the specialist canvas plots.
 const CHART_FONT=Object.freeze({family:'"Times New Roman", Times, serif',size:12,style:'normal',weight:'normal'});
 const CHART_TEXT_COLOR='#666';
 const CHART_DPR=()=>Math.min(3,Math.max(2,window.devicePixelRatio||1));
 const chartFontCSS=()=>CHART_FONT.style+' '+CHART_FONT.weight+' '+CHART_FONT.size+'px '+CHART_FONT.family;
 const cycleSpecs=[['p1','Urban'],['p2','Extra Urban'],['combined','Combined']];
 const PHASE_COLORS={p1:'#24866a',p2:'#397fb5',combined:'#d27a2c'};
 const state={chapter:1,matrixPollutant:"CO",tradeX:'CO',tradeY:'NOx',yearBoxPollutant:'ALL',changePollutant:'CO',histogramPollutant:'CO',imrPollutant:'CO',rows:[],vehicles:new Set(),pendingVehicles:new Set(),from:'',to:'',pendingFrom:'',pendingTo:'',phasePollutant:'CO',trendPollutant:'CO',mileagePollutant:'CO',temperaturePollutant:'CO',ecuPollutant:'ALL',forecast:'linear',mileageForecast:'linear',temperatureForecast:'linear',gradeForecast:'linear',massForecast:'linear',temperatureEnvironmentPollutant:'CO',humidityEnvironmentPollutant:'CO',pressureEnvironmentPollutant:'CO',temperatureEnvironmentPhase:'p1',humidityEnvironmentPhase:'p1',pressureEnvironmentPhase:'p1',temperatureEnvironmentForecast:'linear',humidityEnvironmentForecast:'linear',pressureEnvironmentForecast:'linear',loaded:false,preview:false};
 const charts=[];
 const $=id=>document.getElementById(id);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const n=v=>String(v??'').trim()!==''&&v!=null&&Number.isFinite(Number(v))?Number(v):null;
 const fmt=(v,d=3)=>v==null?'Unknown':Number(v).toLocaleString('en-US',{maximumFractionDigits:d});
 const cell=(r,k)=>r.cells?.[k];
 const value=(r,...keys)=>{for(const k of keys){const v=k.startsWith('C')?cell(r,k):r[k];if(v!==undefined&&v!==null&&v!=='')return v}return ''};
 function phaseValue(r,p,phase='combined'){const col=phase==='p1'?'C':phase==='p2'?'D':'E',worksheet=n(cell(r,col+ROW[p]));return Object.prototype.hasOwnProperty.call(r.cells||{},col+ROW[p])?worksheet:n(r.results?.[p]?.[phase])}
 function category(r){const raw=String(value(r,'vehicleClass','category','C21')).toUpperCase().replace(/\s/g,'');return raw.startsWith('M1')?'M1':raw.startsWith('N1')?'N1':''}
 function limitValue(r,p){const configured=CATEGORY_LIMITS[category(r)]?.[p];return configured??n(r.limits?.[p]??r['limit'+p]??(LIMIT_CELL[p]?cell(r,LIMIT_CELL[p]):null))}
 function meanPair(a,b){const values=[a,b].filter(x=>x!=null);return values.length?values.reduce((s,x)=>s+x,0)/values.length:null}
 function co2Mass(r){return r.co2!=null&&r.mass>0?r.co2/r.mass:null}
 function solarDate(raw){
  const v=String(raw??'').trim().replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)&15));
  const m=v.match(/^(1[34]\d\d)[.\/-]?(\d{1,2})[.\/-]?(\d{1,2})$/);
  return m?[m[1],m[2].padStart(2,'0'),m[3].padStart(2,'0')].join('/'):v;
 }
 function normalize(r){
  const t1=n(cell(r,'C57')),t2=n(cell(r,'C58')),h1=n(cell(r,'C59')),h2=n(cell(r,'C60')),p1=n(cell(r,'C61')),p2=n(cell(r,'C62'));
  return {...r,id:String(value(r,'id','C5')||'—'),date:solarDate(value(r,'date','C6')),model:String(value(r,'model','C15')||'Unknown vehicle'),ecu:String(value(r,'ecu','calibration','C41')||'Unknown'),mileage:n(value(r,'mileage','C19')),co2:phaseValue(r,'CO2','combined')??n(r.co2Weighted),mass:window.EmissionGrades.mass(r),category:category(r),temp1:t1,temp2:t2,temperature:meanPair(t1,t2),humidity1:h1,humidity2:h2,humidity:meanPair(h1,h2),pressure1:p1,pressure2:p2,pressure:meanPair(p1,p2),driverViolation:n(cell(r,'C114')),driverErrors:n(cell(r,'C115')),driverErrorsWithin:n(cell(r,'C116'))};
 }
 function filtered(){return state.rows.filter(r=>state.vehicles.has(r.model)&&(!state.from||r.date>=solarDate(state.from))&&(!state.to||r.date<=solarDate(state.to)))}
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
 const gasNumber=v=>v.toLocaleString('en-US',{minimumFractionDigits:3,maximumFractionDigits:7});
 function complianceData(list){
  const rows=list.map(r=>GAS.map(p=>{
   const value=phaseValue(r,p),raw=limitValue(r,p),limit=raw>0?raw:null;
   const actual=value==null?'No result':gasNumber(value);
   if(value==null||!limit)return {actual,limit,cls:'unknown',label:value==null?'':'No limit available'};
   const pct=(value-limit)*100/limit;
   const cls=pct>0?'over':pct>=-20-1e-10?'near':'ok';
   const magnitude=Math.abs(pct);
   const label=pct===0?'At limit · 0%':(pct>0?'↑ ':'↓ ')+(magnitude<.05?'<0.1':fmt(magnitude,1))+'%';
   const tip=p+' | Actual: '+actual+' g/km | Limit: '+gasNumber(limit)+' g/km | Difference: '+(pct>0?'+':'')+gasNumber(value-limit)+' g/km';
   return {actual,limit,cls,label,pct,tip};
  }));
  const headers=GAS.map((_,i)=>{
   const limits=new Set(rows.map(row=>row[i].limit));
   return limits.size>1?'Per test':rows[0]?.[i].limit?gasNumber(rows[0][i].limit):'—';
  });
  const scale=100;
  rows.forEach(row=>row.forEach((c,i)=>{
   c.local=headers[i]==='Per test'?'Limit '+(c.limit?gasNumber(c.limit):'—'):'';
   c.width=50*Math.min(scale,Math.abs(c.pct||0))/scale;
  }));
  return {rows,headers,scale};
 }
 function distanceCell(c){
  const bar=c.pct==null?'':'<span class="delta-track" aria-hidden="true"><i style="'+(c.pct>0?'left':'right')+':50%;width:'+c.width+'%"></i></span>';
  return '<td class="'+c.cls+'" aria-label="'+esc(c.tip||c.actual)+'"><strong>'+c.actual+'</strong>'+
   (c.local?'<small>'+c.local+'</small>':'')+(c.label?'<small>'+esc(c.label)+'</small>':'')+bar+'</td>';
 }
 const resultIcons={
  Pass:'<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="#e5f4ec" stroke="#18804e" stroke-width="2"/><circle cx="14" cy="16" r="1.8" fill="#18804e"/><circle cx="26" cy="16" r="1.8" fill="#18804e"/><path d="M11.5 23 Q20 34 28.5 23" fill="none" stroke="#18804e" stroke-width="2.3" stroke-linecap="round"/></svg>',
  Fail:'<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="#ffe7e7" stroke="#c34648" stroke-width="2"/><path d="M11 15 L16 16 M24 16 L29 15" fill="none" stroke="#c34648" stroke-width="2" stroke-linecap="round"/><circle cx="14" cy="18.5" r="1.5" fill="#c34648"/><circle cx="26" cy="18.5" r="1.5" fill="#c34648"/><path d="M13 29 Q20 21 27 29" fill="none" stroke="#c34648" stroke-width="2" stroke-linecap="round"/><path d="M29 20 Q25 26 29 27.5 Q33 26 29 20" fill="#d2575b"/></svg>',
  Unknown:'<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="#eef0f3" stroke="#788291" stroke-width="2"/><path d="M14 15a6 6 0 1 1 9 5q-3 1-3 4" stroke="#646f7e" stroke-width="2.5" fill="none" stroke-linecap="round"/><circle cx="20" cy="29" r="1.6" fill="#646f7e"/></svg>',
  Total:'<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="#dbece8"/><path d="M12 12h16v18H12z M16 9h8v6h-8z M16 20h8 M16 25h6" stroke="#226157" stroke-width="2" fill="#eef8f5" stroke-linejoin="round" stroke-linecap="round"/></svg>'
 };
 function resultIcon(key){
  return '<span role="img" aria-label="'+key+'"  style="display:inline-block;width:28px;height:28px;vertical-align:middle;line-height:0">'+resultIcons[key].replace('<svg ','<svg width="28" height="28" ')+'</span>';
 }
 const pageSize=5;
 function bindCompliancePages(){
  const pager=$('compliancePages');
  if(!pager?.querySelector)return;
  const table=$('complianceTable'),rows=table.tBodies[0].rows;
  const prev=pager.querySelector('.prev'),next=pager.querySelector('.next'),status=pager.querySelector('span');
  let page=0;
  function show(n){
   page=Math.max(0,Math.min(n,Math.ceil(rows.length/pageSize)-1));
   const start=page*pageSize,end=Math.min(start+pageSize,rows.length);
   Array.from(rows).forEach((row,i)=>row.hidden=i<start||i>=end);
   prev.disabled=!page;
   next.disabled=end===rows.length;
   status.textContent=(start+1)+'–'+end+' of '+rows.length;
   table.style.marginBottom='calc('+ (pageSize-end+start)+' * (var(--test-height) + 5px))';
  }
  prev.onclick=()=>show(page-1);
  next.onclick=()=>show(page+1);
 }
 function heatmapHTML(list){
  const data=complianceData(list);
  const rows=list.map((r,index)=>{
   const verdict=window.EmissionRegisterMath?.result(r);
   const key=verdict==='Pass'||verdict==='Fail'?verdict:'Unknown';
   return '<tr'+(index>=pageSize?' hidden':'')+'><th scope="row">'+esc(r.id)+'</th>'+
    '<td>'+esc(r.date||'—')+'</td>'+
    '<td>'+resultIcon(key)+'</td>'+
    data.rows[index].map(distanceCell).join('')+'</tr>';
  }).join('');
  return '<article class="dashboard-card wide"><div class="dashboard-card-head"><h3>'+esc(titles.limits)+'</h3></div><div class="dashboard-heatmap"><table id="complianceTable" class="'+(data.headers.includes('Per test')?'mixed-limits':'')+'"><colgroup><col style="width:240px"><col style="width:105px"><col style="width:90px"><col span="4"></colgroup><thead><tr><th colspan="3" aria-hidden="true"></th>'+
   GAS.map(p=>'<th scope="col" style="color:#696969;text-align:center">'+p+' (g/km)</th>').join('')+
   '</tr><tr class="limit-band">'+
   '<th scope="col">Test ID</th><th scope="col">Test Date</th><th scope="col">Result</th>'+
   data.headers.map(h=>'<th>'+h+'</th>').join('')+
   '</tr></thead><tbody>'+rows+'</tbody></table><div class="delta-key"><span>More than 20% below</span><span>Within 20% below or at limit</span><span>Above limit</span><span>No result / limit</span></div></div>'+
   '<div class="compliance-footer">'+
   (list.length>pageSize?'<nav id="compliancePages" aria-label="Test pages"><button type="button" class="prev" disabled>Previous</button><span aria-live="polite">1–'+pageSize+' of '+list.length+'</span><button type="button" class="next">Next</button></nav>':'')+'</div></article>';
 }
 function regressionSelect(id,current){return '<label class="chart-control">Prediction<select id="'+id+'">'+Object.entries(window.EmissionRegression.labels).map(([key,label])=>'<option value="'+key+'" '+(key===current?'selected':'')+'>'+label+'</option>').join('')+'</select></label>'}
 function environmentControls(id){return pollutantSelect(id+'Pollutant',state[id+'Pollutant']||'CO')+'<label class="chart-control">Cycle<select id="'+id+'Phase"><option value="p1" '+(state[id+'Phase']==='p1'?'selected':'')+'>Urban</option><option value="p2" '+(state[id+'Phase']==='p2'?'selected':'')+'>Extra Urban</option>'+(id==='temperatureEnvironment'?'<option value="mean" '+(state[id+'Phase']==='mean'?'selected':'')+'>Mean</option>':'')+'</select></label>'+regressionSelect(id+'Forecast',state[id+'Forecast'])}
 function gradeCharts(list){return '<section class="dashboard-section"><article class="dashboard-card wide grade-card"><div class="dashboard-card-head"><h3>CO₂ Grades</h3><div class="dashboard-card-actions">'+regressionSelect('gradeForecastMethod',state.gradeForecast)+'</div></div><div class="dashboard-unit-grid grade-stack">'+[1,2].map(stage=>'<div class="dashboard-unit-chart"><strong class="stage-title">Stage '+stage+'</strong><div class="chart-box"><canvas id="gradeChart0Stage'+stage+'"></canvas></div></div>').join('')+'</div></article></section>'}

 const chaptersUI=[
  null,
  ['Overview','Executive Summary','M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'],
  ['Compliance','Emission Performance & Compliance','M12 2L3 6v6q0 6 9 10 9-4 9-10V6Z M8 12l3 3 5-6'],
  ['Energy','CO₂ Performance & Energy Efficiency','M14 2L4 14h7l-1 8 10-13h-7Z'],
  ['Engineering','Engineering Relationships','M3 19L20 4 M3 8h4v4H3z M15 14h4v4h-4z'],
  ['Forecasting','Emission Trends & Forecasting','M3 3v18h18 M6 16l5-6 4 3 7-9 M16 4h6v6'],
  ['AI Insights','AI Dashboard Analysis','M12 2L22 12 12 22 2 12Z']
 ];
 const titles={
  shares:'CO₂ Grade Distribution',pareto:'Pareto Chart of Emission Limit Exceedances',matrix:'Emission Correlation Matrix',
  limits:'Emission Compliance & Deviation from Legal Limits',cycles:'Emission Results by Driving Cycle',
  trade:'Emission Trade-off',yearBox:'Box Plot by Year',change:'Change Point Screening',histogram:'Histogram',imr:'I-MR Control Chart',
  mass:'Mass-Normalized CO₂ Emissions',stage1:'CO₂ Emission Grades – Stage 1',stage2:'CO₂ Emission Grades – Stage 2',
  mileage:'Vehicle Mileage vs Emissions',mean:'Mean Ambient Temperature vs Emissions',
  temperature:'Ambient Temperature vs Emissions by Cycle',humidity:'Absolute Humidity vs Emissions by Cycle',
  pressure:'Barometric Pressure vs Emissions by Cycle',trend:'Emission Trend & Next-Test Forecast'
 };
 // The dashboard and the PDF share both the data and the drawing code.
 const percent=x=>fmt(x,1)+'%';
 function gradeShares(list,vehicles,stageFilter=null){
  const grades=[...EmissionGrades.grades,'Above G+'];
  const colors=[...EmissionGrades.colors,'#511939'];
  const rows=[];
  for(const stage of stageFilter?[stageFilter]:[1,2])for(const vehicle of vehicles){
   const records=list.filter(r=>r.model===vehicle);
   const counts=grades.map(()=>0),members=grades.map(()=>[]);
   for(const r of records){
    // Use this test's recorded limits, not the latest vehicle or forecast limits.
    const grade=EmissionGrades.evaluate(r,stage).grade;
    const i=grades.indexOf(grade);
    if(i>=0){counts[i]++;members[i].push(insightTest(r,['CO2']))}
   }
   const total=counts.reduce((sum,n)=>sum+n,0);
   if(total)rows.push({stage,vehicle,counts,members,total,tests:records.length});
  }
  if(!rows.length)return null;
  if(!rows.some(r=>r.counts.at(-1))){grades.pop();colors.pop();rows.forEach(r=>r.counts.pop())}
  for(const row of rows){
   row.name=stageFilter?row.vehicle:'Stage '+row.stage;
   row.shares=row.counts.map(n=>100*n/row.total);
  }
  return {kind:'shares',rows,grades,colors,multi:!!stageFilter,stage:stageFilter};
 }
 function exceedancePareto(list){
  const affected=new Set();
  const bars=ALL.map(p=>{
   let count=0,assessed=0;const members=[];
   list.forEach((r,i)=>{
    const limit=limitValue(r,p),actual=phaseValue(r,p);
    if(!(limit>0)||actual==null)return;
    assessed++;
    if(actual>limit){count++;affected.add(i);members.push(insightTest(r,[p]))}
   });
   return {name:p,count,assessed,members};
  }).filter(b=>b.assessed).sort((a,b)=>b.count-a.count);
  if(!bars.length)return null;
  const total=bars.reduce((sum,b)=>sum+b.count,0);
  let running=0;
  for(const b of bars){running+=b.count;b.cumulative=total?100*running/total:null}
  return {kind:'pareto',bars,total,affected:affected.size};
 }
 // Draw the same icons in the dashboard and in the PDF, independent of installed fonts.
 const noteIcons={
  significant:{color:'#117850',path:'M6.5 12.3l3.6 3.6L17.8 8',label:'Significant'},
  nonsignificant:{color:'#bb3849',path:'M8 8l8 8M16 8l-8 8',label:'Not significant'},
  unavailable:{color:'#94600e',path:'M8.6 9a3.5 3.5 0 1 1 5.2 3.1Q12 13 12 14.3M12 17.6v.1',label:'Test unavailable'},
  best:{color:'#96701d',path:'M7 5h10v4a5 5 0 0 1-10 0zM7 7H4q0 5 4 5m9-5h3q0 5-4 5m-4 2v4m-3 1h6'},
  pareto:{color:'#24678a',path:'M6.7 17V7M12 17v-6.5M17.3 17v-3'},
 };
 const resultTones={
  significant:{bg:'#f3faf6',border:'#d8e9df',ink:'#205e45'},
  nonsignificant:{bg:'#fdf5f5',border:'#f0dce0',ink:'#91404e'},
  unavailable:{bg:'#fffbf3',border:'#eee3ca',ink:'#805c23'},
  best:{bg:'#faf7ed',border:'#eae2ca',ink:'#796021'},
  pareto:{bg:'#f2f7fb',border:'#d8e7f0',ink:'#315e7c'}
 };
 const resultPinPath='M9 3h6l-1 6 3 3v2h-4v7l-2-2v-5H7v-2l3-3z';
 function resultPin(){
  return '<span class="chart-result-pin" aria-hidden="true"><svg viewBox="0 0 24 24" width="17" height="17"><path d="'+resultPinPath+'" fill="currentColor" stroke="currentColor" stroke-width=".6" stroke-linejoin="round"/></svg></span>';
 }
 function paintResultSurface(ctx,kind,x,y,w,h){
  const tone=resultTones[kind]||resultTones.unavailable;
  ctx.save();ctx.fillStyle=tone.bg;ctx.strokeStyle=noteIcons[kind].color+'66';ctx.lineWidth=1.2;
  ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,10);else ctx.rect(x,y,w,h);ctx.fill();ctx.setLineDash([2,4]);ctx.stroke();ctx.setLineDash([]);
  const px=x+w-18,py=y+2;
  ctx.beginPath();ctx.arc(px,py,11,0,Math.PI*2);ctx.fillStyle='#ffffff';ctx.fill();ctx.strokeStyle=tone.border;ctx.lineWidth=1;ctx.stroke();
  ctx.translate(px,py);ctx.rotate(Math.PI/6);ctx.scale(.67,.67);ctx.translate(-12,-12);ctx.fillStyle=noteIcons[kind].color;ctx.fill(new Path2D(resultPinPath));ctx.restore();
 }
 function paintResultNote(ctx,note,x,y,w,h){
  const tone=resultTones[note.kind]||resultTones.unavailable;
  paintResultSurface(ctx,note.kind,x,y,w,h);
  paintNoteIcon(ctx,note.kind,x+26,y+h/2,24);
  ctx.save();ctx.font='17px "Times New Roman", serif';ctx.fillStyle=tone.ink;ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(note.text,x+47,y+h/2,w-60);ctx.restore();
 }
 function noteIcon(kind){
  const {color,path}=noteIcons[kind];
  return '<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" style="flex:none">'+
   '<circle cx="12" cy="12" r="11" fill="'+color+'"/><path d="'+path+'" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>';
 }
 function paintNoteIcon(ctx,kind,x,y,size){
  const {color,path}=noteIcons[kind];
  ctx.save();ctx.translate(x-size/2,y-size/2);ctx.scale(size/24,size/24);
  ctx.fillStyle=color;ctx.beginPath();ctx.arc(12,12,11,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#fff';ctx.lineWidth=2.4;ctx.lineCap='round';ctx.lineJoin='round';
  ctx.stroke(new Path2D(path));ctx.restore();
 }
 function paretoSummary({total,affected}){
  if(!total)return 'No exceedances were recorded in the assessed tests.';
  return total+' exceedance'+(total===1?'':'s')+' across '+affected+' test'+(affected===1?'':'s')+'.';
 }
 function correlations(list,selection){
  const gases=(selection==='ALL'?ALL:[selection]).map(p=>({
   label:p,values:list.map(r=>phaseValue(r,p))
  })).filter(v=>v.values.some(Number.isFinite));
  if(!gases.length)return null;
  const columns=selection==='ALL'?gases:gases.concat([['Temperature','temperature'],['Humidity','humidity'],['Pressure','pressure']]
   .map(([label,key])=>({label,values:list.map(r=>r[key])})));
  const cells=columns.map(()=>[]);
  let usable=false;
  for(let i=0;i<columns.length;i++)for(let j=i;j<columns.length;j++){
   const pairs=[],members=[];
   for(let k=0;k<list.length;k++){
    const x=columns[i].values[k],y=columns[j].values[k];
    if(Number.isFinite(x)&&Number.isFinite(y)){pairs.push({x,y});const t=insightTest(list[k],[...new Set([columns[i].label,columns[j].label].filter(p=>ALL.includes(p)))]);for(const [col,v] of [[columns[i],x],[columns[j],y]])if(!ALL.includes(col.label)&&!t.readings.some(m=>m.p===col.label))t.readings.push({p:col.label,value:v,limit:null,unit:{Temperature:'°C',Humidity:'g/kg dry air',Pressure:'mbar'}[col.label]||''});members.push(t)}
   }
   const {r,p}=pairs.length>=3?EmissionRegression.analyze(pairs,'linear'):{};
   const valid=Number.isFinite(r);
   if(i<gases.length&&i!==j&&valid)usable=true;
   const cell={members,n:pairs.length,r:valid?r:null,mark:i===j||!valid||!Number.isFinite(p)?'':p<.05?'✓':'✕'};
   cells[i][j]=cells[j][i]=cell;
  }
  if(!usable)return null;
  return {kind:'matrix',labels:columns.map(c=>c.label),cells,gasCount:gases.length,selection};
 }

 // Compare selected combined-cycle pollutants using paired observations only.
 const solarYear=r=>String(r.date||'').trim().match(/^([0-9]{4})(?:[/-]|$)/)?.[1]||null;
 const yearPalette=['#397fb5','#16765f','#d28743','#936db0','#c45d70','#329b94','#8c7b31','#60758a'];
 function yearKeys(list){return [...new Set(list.map(solarYear).filter(Boolean))].sort()}
 function insightTest(r,pollutants){
  return {id:r.id,date:r.date,model:r.model,category:r.category,mileage:r.mileage,result:window.EmissionRegisterMath?.result(r)||'Unknown',
   readings:pollutants.map(p=>({p,value:phaseValue(r,p),limit:limitValue(r,p),unit:UNIT[p]}))};
 }
 function tradeData(list,xp='NMHC',yp='NOx'){
  if(xp===yp)return null;
  const points=list.flatMap(r=>{
   const year=solarYear(r),x=phaseValue(r,xp),y=phaseValue(r,yp);
   return year&&Number.isFinite(x)&&Number.isFinite(y)?[{year,x,y,lx:limitValue(r,xp),ly:limitValue(r,yp),test:insightTest(r,[...new Set([xp,yp])])}]:[];
  });
  if(!points.length)return null;
  const years=[...new Set(points.map(r=>r.year))].sort();
  const assessed=points.filter(p=>p.lx>0&&p.ly>0),both=assessed.filter(p=>p.x>p.lx&&p.y>p.ly).length;
  const common=key=>points.every(p=>p[key]>0&&p[key]===points[0][key])?points[0][key]:null;
  const fit=points.length>=3?EmissionRegression.analyze(points,'linear'):{};
  return {kind:'trade',xp,yp,years,points,both,assessed:assessed.length,lx:common('lx'),ly:common('ly'),r:Number.isFinite(fit.r)?fit.r:null};
 }
 function quantile(sorted,q){
  const at=(sorted.length-1)*q,lo=Math.floor(at),hi=Math.ceil(at);
  return sorted[lo]+(sorted[hi]-sorted[lo])*(at-lo);
 }
 function yearBoxData(list,selection='ALL'){
  const years=yearKeys(list),boxes=[],pollutants=selection==='ALL'?GAS:[selection];
  const raw=selection!=='ALL'&&list.some(r=>Number.isFinite(phaseValue(r,selection))&&!(limitValue(r,selection)>0));
  const totals=years.map(y=>list.filter(r=>solarYear(r)===y).length);
  for(const [pi,p] of pollutants.entries())for(const [yi,year] of years.entries()){
   const records=list.filter(r=>solarYear(r)===year).flatMap(r=>{
    const v=phaseValue(r,p),lim=limitValue(r,p);
    return Number.isFinite(v)&&(raw||lim>0)?[{v:raw?v:100*v/lim,test:insightTest(r,[p])}]:[];
   }).sort((a,b)=>a.v-b.v);
   const values=records.map(r=>r.v);
   if(!values.length)continue;
   const q1=quantile(values,.25),med=quantile(values,.5),q3=quantile(values,.75),iqr=q3-q1;
   const low=values.find(v=>v>=q1-1.5*iqr),high=values.slice().reverse().find(v=>v<=q3+1.5*iqr);
   boxes.push({p,pi,yi,year,n:values.length,q1,med,q3,low,high,records,outliers:records.filter(r=>r.v<low||r.v>high)});
  }
  return boxes.length?{kind:'yearBox',years,boxes,pollutants,raw,totals}:null;
 }
 const boxValue=(d,v)=>d.raw?String(+v.toPrecision(6))+' '+UNIT[d.pollutants[0]]:percent(v);
 function annualDetails(data){
  if(data.kind==='trade')return [data.points.length+' paired tests',data.both+' above both limits out of '+data.assessed+' assessed',data.r==null?'Pearson r unavailable':'Pearson r = '+data.r.toFixed(2),data.xp+' limit '+(data.lx??'N/A')+', '+data.yp+' limit '+(data.ly??'N/A')];
  return data.boxes.map(b=>b.p+' '+b.year+': n = '+b.n+', median '+boxValue(data,b.med)+', Q1 '+boxValue(data,b.q1)+', Q3 '+boxValue(data,b.q3)+', '+b.outliers.length+' outliers');
 }


 const distributionKeys=['change','histogram','imr'];
 const meanOf=values=>values.reduce((sum,v)=>sum+v,0)/values.length;
 function distributionRows(list,p){
  return list.slice().sort((a,b)=>a.date.localeCompare(b.date,'en')||a.id.localeCompare(b.id,'en')).map((r,i)=>{
   const actual=phaseValue(r,p),limit=limitValue(r,p);
   return {i:i+1,v:Number.isFinite(actual)?actual:null,limit:limit>0?limit:null,test:insightTest(r,[p])};
  });
 }
 function commonSpec(rows){
  const valid=rows.filter(r=>r.v!=null);
  return valid.length&&valid.every(r=>r.limit!=null&&r.limit===valid[0].limit)?valid[0].limit:null;
 }
 function changeData(list,p){
  const rows=distributionRows(list,p),valid=rows.filter(r=>r.v!=null);
  if(valid.length<10)return null;
  const avg=meanOf(valid.map(r=>r.v));
  let sum=0,best=-1,split=0;
  for(let i=0;i<valid.length-1;i++){
   sum+=valid[i].v-avg;
   if(i+1<5||valid.length-i-1<5)continue;
   if(Math.abs(sum)>best){best=Math.abs(sum);split=i+1}
  }
  const scale=Math.max(...valid.map(r=>Math.abs(r.v)),Number.MIN_VALUE);
  const detected=best>scale*1e-10*valid.length;
  return {kind:'change',p,rows,n:valid.length,limit:commonSpec(rows),split:detected?valid[split-1].i:null,
   before:detected?meanOf(valid.slice(0,split).map(r=>r.v)):null,after:detected?meanOf(valid.slice(split).map(r=>r.v)):null,
   first:split,last:valid.length-split};
 }
 function normality(values){
  const n=values.length;
  if(n<8)return {n,reason:'At least 8 valid observations are needed.'};
  const mean=meanOf(values),scale=Math.max(...values.map(v=>Math.abs(v-mean)));
  if(!(scale>0))return {n,reason:'All observations are identical.'};
  const z=values.map(v=>(v-mean)/scale),m2=meanOf(z.map(v=>v*v)),m3=meanOf(z.map(v=>v**3)),m4=meanOf(z.map(v=>v**4));
  const skew=m3/m2**1.5,kurt=m4/m2**2,jb=n/6*(skew**2+(kurt-3)**2/4),p=Math.exp(-jb/2);
  return {n,jb,p};
 }
 function histogramDensity(values,low,high,step){
  if(values.length<2)return [];
  const sorted=values.slice().sort((a,b)=>a-b),mean=meanOf(values),sd=Math.sqrt(meanOf(values.map(v=>(v-mean)**2))*values.length/(values.length-1));
  if(!(sd>0))return [];
  const iqr=quantile(sorted,.75)-quantile(sorted,.25);
  const spread=iqr>0?Math.min(sd,iqr/1.34):sd,h=.9*spread*values.length**(-.2);
  if(!(h>0))return [];
  return Array.from({length:161},(_,i)=>{const x=low+(high-low)*i/160;return {x,y:step/(h*Math.sqrt(2*Math.PI))*values.reduce((sum,v)=>sum+Math.exp(-.5*((x-v)/h)**2),0)}});
 }
 function normalityNote(d){
  const a=d.normality;
  if(!Number.isFinite(a.p))return {kind:'unavailable',text:'Normality test unavailable'};
  const reject=a.p<.05;
  return {kind:reject?'nonsignificant':'significant',text:reject?'Normality is rejected':'Normality is accepted'};
 }
 function histogramData(list,p){
  const rows=distributionRows(list,p).filter(r=>r.v!=null);
  if(!rows.length)return null;
  const limit=commonSpec(rows),min=Math.min(...rows.map(r=>r.v),limit??Infinity),max=Math.max(...rows.map(r=>r.v),limit??-Infinity);
  const target=Math.max(5,Math.min(18,Math.ceil(Math.sqrt(rows.length)*1.5)));
  const raw=(max-min)/target||Math.max(Math.abs(max)*.1,.0001);
  const power=10**Math.floor(Math.log10(raw)),nice=[1,2,2.5,5,10].find(v=>v*power>=raw)*power;
  const step=limit!=null&&limit/4>=nice*.65&&limit/4<=nice*1.5?limit/4:nice;
  const origin=limit??0,start=origin+Math.floor((min-origin)/step+1e-10)*step;
  const count=Math.max(1,Math.ceil((max-start)/step-1e-10));
  const bins=Array.from({length:count},(_,i)=>({lo:start+i*step,hi:start+(i+1)*step,ok:0,over:0,unknown:0,records:{ok:[],over:[],unknown:[]}}));
  rows.forEach(r=>{
   const i=Math.max(0,Math.min(count-1,Math.floor((r.v-start)/step+1e-10)));
   const key=r.limit==null?'unknown':r.v>r.limit?'over':'ok';bins[i][key]++;bins[i].records[key].push(r.test);
  });
  const total=b=>b.ok+b.over+b.unknown;
  const modal=bins.reduce((a,b)=>total(b)>total(a)?b:a);
  const values=rows.map(r=>r.v),normalityResult=normality(values),density=histogramDensity(values,start,start+count*step,step);
  return {kind:'histogram',p,n:rows.length,bins,limit,normality:normalityResult,density,over:rows.filter(r=>r.limit!=null&&r.v>r.limit).length,unknown:rows.filter(r=>r.limit==null).length,modal,modalCount:total(modal)};
 }
 function imrData(list,p){
  const rows=distributionRows(list,p),valid=rows.filter(r=>r.v!=null);
  const ranges=rows.map((r,i)=>({i:r.i,v:i>0&&r.v!=null&&rows[i-1].v!=null?Math.abs(r.v-rows[i-1].v):null,tests:i>0?[rows[i-1].test,r.test]:[]}));
  const observed=ranges.filter(r=>r.v!=null);
  if(valid.length<3||observed.length<2)return null;
  const center=meanOf(valid.map(r=>r.v)),mr=meanOf(observed.map(r=>r.v)),sigma=mr/1.128;
  const upper=center+3*sigma,lower=center-3*sigma,mrUpper=3.267*mr;
  return {kind:'imr',p,rows,ranges,n:valid.length,m:observed.length,limit:commonSpec(rows),center,mr,upper,lower,mrUpper,
   iSignals:valid.filter(r=>r.v>upper||r.v<lower).length,mrSignals:observed.filter(r=>r.v>mrUpper).length};
 }
 function distributionDetails(d){
  const val=v=>v==null?'N/A':String(+v.toPrecision(5));
  const spec=d.limit==null?'No common legal limit':'Legal limit '+val(d.limit);
  if(d.kind==='change')return [d.p+', '+d.n+' valid tests',d.split==null?'No nonzero CUSUM candidate':'CUSUM candidate after test '+d.split+'; means '+val(d.before)+' and '+val(d.after),spec,'Exploratory screening, not a significance test'];
  if(d.kind==='histogram')return [d.p+', '+d.n+' valid tests',d.modalCount+' in modal bin '+val(d.modal.lo)+' to '+val(d.modal.hi),d.over+' above own limit; '+d.unknown+' missing limit',spec];
  return [d.p+', '+d.n+' observations and '+d.m+' adjacent ranges','I: CL '+val(d.center)+', UCL '+val(d.upper)+', LCL '+val(d.lower),'MR: CL '+val(d.mr)+', UCL '+val(d.mrUpper)+', LCL 0',d.iSignals+' I and '+d.mrSignals+' MR signals',spec];
 }

 function correlationColor(r){
  const target=r<0?[176,88,14]:[0,82,72];
  return 'rgb('+[246,248,246].map((c,k)=>Math.round(c+(target[k]-c)*Math.abs(r))).join(',')+')';
 }
 function matrixLegend(){
  const stops=[-1,0,1].map(correlationColor).join(',');
  return '<div class="matrix-scale" style="position:sticky;left:0;width:100%;padding-bottom:12px">'+
   '<div style="width:min(310px,74%);margin:auto;color:#345952;font-size:13px;font-weight:bold">'+
   '<div style="height:10px;border-radius:10px;background:linear-gradient(to right,'+stops+');box-shadow:inset 0 0 0 1px #163d3c12"></div>'+
   '<div style="display:flex;justify-content:space-between;margin-top:4px"><span>−1</span><span>0</span><span>+1</span></div></div></div>';
 }
 function matrixControls(){
  const option=(p,label)=>'<option value="'+p+'" '+(state.matrixPollutant===p?'selected':'')+'>'+label+'</option>';
  return '<label class="chart-control" style="display:grid">Pollutant<select id="matrixPollutant">'+
   option('ALL','All pollutants')+'<optgroup label="Environmental conditions">'+
   ALL.map(p=>option(p,p+' + Environment')).join('')+'</optgroup></select></label>';
 }
 function shareStages(multi){return multi?[1,2]:[null]}
 function shareCard(){
  if(state.vehicles.size===1)return insightCard('shares');
  return '<article class="dashboard-card wide"><div class="dashboard-card-head"><h3>'+titles.shares+'</h3></div>'+
   '<div class="dashboard-unit-grid grade-stack">'+shareStages(true).map(stage=>
    '<div class="dashboard-unit-chart"><strong class="stage-title">Stage '+stage+'</strong>'+
    '<div class="insight-frame" style="border-top:0;border-radius:0 0 15px 15px"><canvas role="img" aria-label="'+titles.shares+' Stage '+stage+'" id="insight-shares'+stage+'"></canvas></div></div>'
   ).join('')+'</div></article>';
 }
 function axisSelect(id,label,current){
  return '<label class="chart-control">'+label+'<select id="'+id+'">'+ALL.map(p=>'<option value="'+p+'" '+(p===current?'selected':'')+'>'+p+'</option>').join('')+'</select></label>';
 }
 function boxSelect(){
  const options=[['ALL','All regulated gases'],...GAS.map(p=>[p,p]),...ALL.filter(p=>!GAS.includes(p)).map(p=>[p,p])];
  return '<label class="chart-control">Pollutant<select id="yearBoxPollutant">'+options.map(([p,label])=>'<option value="'+p+'" '+(p===state.yearBoxPollutant?'selected':'')+'>'+label+'</option>').join('')+'</select></label>';
 }
 function insightCard(key){
  const controls=key==='matrix'?matrixControls():key==='trade'?axisSelect('tradeX','X-axis pollutant',state.tradeX)+axisSelect('tradeY','Y-axis pollutant',state.tradeY):key==='yearBox'?boxSelect():distributionKeys.includes(key)?pollutantSelect(key+'Pollutant',state[key+'Pollutant']):'';
  return '<article class="dashboard-card wide"><div class="dashboard-card-head"><h3>'+titles[key]+'</h3>'+
   (controls?'<div class="dashboard-card-actions">'+controls+'</div>':'')+
   '</div>'+(key==='imr'?'<div class="imr-plots">'+[['I','Individuals (I)'],['MR','Moving Range (MR)']].map(([part,label])=>'<div class="imr-plot"><div class="insight-frame"><canvas role="img" aria-label="'+label+'" id="insight-imr'+part+'"></canvas></div></div>').join('')+'</div>':'<div class="insight-frame"><canvas role="img" aria-label="'+titles[key]+'" id="insight-'+key+'"></canvas>'+(key==='matrix'?matrixLegend():'')+'</div>')+'</article>';
 }

 function inspectHits(title,targets,trigger){
  document.getElementById('insightDetailsDialog')?.remove();
  const dialog=document.createElement('dialog');dialog.id='insightDetailsDialog';
  dialog.setAttribute('aria-labelledby','insightDetailsTitle');
  const el=(tag,cls,content)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(content!=null)node.textContent=content;return node};
  const head=el('div','insight-details-head'),heading=el('h3','',title);heading.id='insightDetailsTitle';
  const close=el('button','insight-dialog-close','×');close.type='button';close.setAttribute('aria-label','Close');close.onclick=()=>dialog.close();head.append(heading,close);dialog.append(head);
  const main=el('div','insight-details-body');
  const info=[...new Set(targets.map(t=>t.label).filter(Boolean))];
  if(info.length)main.append(el('div','insight-details-context',info.join(' · ')));
  const byTest=new Map();
  for(const t of targets.flatMap(t=>t.tests).filter(Boolean)){
   const key=t.id+'|'+t.date,prior=byTest.get(key);
   if(prior){for(const m of t.readings||[])if(!prior.readings.some(x=>x.p===m.p&&x.value===m.value&&x.unit===m.unit))prior.readings.push(m)}
   else byTest.set(key,{...t,readings:[...(t.readings||[])]});
  }
  const tests=[...byTest.values()];
  if(!targets[0]?.forecast)main.append(el('div','insight-details-count',tests.length?tests.length+' test'+(tests.length===1?'':'s'):'No recorded test linked to this chart element.'));
  const number=v=>v==null?'—':String(+Number(v).toPrecision(8));
  for(const t of tests){
   const item=el('article','insight-test-card');
   const titleRow=el('div','insight-test-title');titleRow.append(el('strong','',t.id||'—'),el('span','insight-test-status '+(t.result==='Pass'?'pass':t.result==='Fail'?'fail':'unknown'),t.result));item.append(titleRow);
   item.append(el('div','insight-test-meta',[t.date,t.model,t.category,t.mileage!=null?number(t.mileage)+' km':null].filter(Boolean).join(' · ')));
   const table=el('table','insight-test-readings'),thead=el('thead'),header=el('tr');
   ['Pollutant','Result','Limit','Compliance'].forEach(v=>header.append(el('th','',v)));thead.append(header);table.append(thead);
   const tbody=el('tbody');for(const m of t.readings){
    const tr=el('tr'),status=m.value==null||!(m.limit>0)?'—':m.value>m.limit?'Above limit':'At / below limit';
    [m.p,number(m.value)+' '+m.unit,m.limit>0?number(m.limit)+' '+m.unit:'—',status].forEach((v,i)=>tr.append(el('td',i===3&&status!=='—'?(status==='Above limit'?'fail':'pass'):'',v)));tbody.append(tr);
   }table.append(tbody);item.append(table);main.append(item);
  }
  dialog.append(main);document.body.append(dialog);
  dialog.addEventListener('close',()=>{dialog.remove();if(trigger?.isConnected)trigger.focus({preventScroll:true})},{once:true});
  dialog.addEventListener('click',e=>{if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close()}});
  dialog.showModal();
 }
 function bindInsightHits(canvas,box,targets,title){
  let start=null,selected=0;
  canvas.tabIndex=0;
  canvas.setAttribute('aria-description','Select a point or bar for test details. Use arrow keys and Enter when focused.');
  function pick(e){
   const rect=canvas.getBoundingClientRect();
   const x=(e.clientX-rect.left)*parseFloat(canvas.style.width)/rect.width,y=(e.clientY-rect.top)*parseFloat(canvas.style.height)/rect.height;
   const pts=targets.filter(t=>t.type==='point'&&Math.hypot(x-t.x,y-t.y)<=t.radius);
   if(pts.length){
    const min=Math.min(...pts.map(t=>Math.hypot(x-t.x,y-t.y)));
    return pts.filter(t=>Math.hypot(x-t.x,y-t.y)<=min+2);
   }
   return targets.filter(t=>t.type==='rect'&&x>=t.x&&x<=t.x+t.w&&y>=t.y&&y<=t.y+t.h).slice(-1);
  }
  const down=e=>{start={x:e.clientX,y:e.clientY}};
  const click=e=>{if(start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>8){start=null;return}start=null;const hits=pick(e);if(hits.length)inspectHits(title,hits,canvas)};
  const move=e=>{if(e.pointerType==='mouse'&&e.buttons===0)canvas.style.cursor=pick(e).length?'pointer':''};
  const key=e=>{
   if(!targets.length)return;
   if(['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(e.key)){e.preventDefault();selected=(selected+(e.key==='ArrowRight'||e.key==='ArrowDown'?1:-1)+targets.length)%targets.length;canvas.setAttribute('aria-description',(targets[selected].label||'Test detail')+'; press Enter to inspect');}
   if(e.key==='Enter'||e.key===' '){e.preventDefault();inspectHits(title,[targets[selected]],canvas)}
  };
  box.addEventListener('pointerdown',down,true);box.addEventListener('click',click);box.addEventListener('pointermove',move);canvas.addEventListener('keydown',key);
  return ()=>{box.removeEventListener('pointerdown',down,true);box.removeEventListener('click',click);box.removeEventListener('pointermove',move);canvas.removeEventListener('keydown',key);document.getElementById('insightDetailsDialog')?.remove()};
 }

 function showInsight(key,data,stage=null){
  const id='insight-'+key+(stage||''),canvas=$(id),box=canvas.parentElement;
  const chartTitle=key==='imr'&&stage?(stage==='I'?'Individuals (I)':'Moving Range (MR)'):titles[key]+(stage?' Stage '+stage:'');
  if(!data){
   box.innerHTML='<div class="insight-empty">'+({
    shares:'No tests have both a valid CO₂ result and recorded grade limits.',
    pareto:'No results with an applicable emission limit.',
    matrix:'Insufficient data for correlation.',trade:'No paired results for the selected pollutants with a valid Solar Hijri year.',yearBox:'No valid results for this selection.',change:'At least 10 valid observations are needed (5 on each side).',histogram:'No valid emission results.',imr:'At least 3 observations and 2 adjacent moving ranges are needed.'
   })[key]+'</div>';
   return;
  }
  const annual=data.kind==='trade'||data.kind==='yearBox';
  const distribution=distributionKeys.includes(key);
  const details=distribution?distributionDetails(data):annual?annualDetails(data):data.kind==='shares'?data.rows.map(row=>row.name+' ('+row.total+' graded) '+data.grades.map((g,i)=>g+' '+percent(row.shares[i])).join(', ')):
   data.kind==='pareto'?data.bars.map(b=>b.name+' '+b.count+' of '+b.assessed+' above limit'+(b.cumulative==null?'':', cumulative '+percent(b.cumulative))):
   data.cells.flatMap((row,i)=>row.slice(i+1).map(({r,mark,n},j)=>data.labels[i]+' and '+data.labels[i+j+1]+(r==null?' unavailable':' r = '+r.toFixed(2)+', '+n+' observations, '+(mark==='✓'?'significant':'not significant'))));
  canvas.setAttribute('aria-label',chartTitle+'. '+details.join('. '));
  const minWidth=distribution?(key==='imr'?760:500):annual?Math.max(500,key==='yearBox'?130+data.pollutants.length*(data.years.length+1)*46:140+data.years.length*65):key==='matrix'?132+data.labels.length*76:key==='shares'?800:Math.max(600,164+data.bars.length*100);
  const height=distribution?440:annual?440+Math.max(0,Math.ceil((data.years.length+1)/4)-1)*24:key==='matrix'?64+data.labels.length*44:key==='shares'?148+data.rows.length*106:392;
  const interactive=true,targets=[];
  let previous=0;
  function paint(){
   const width=Math.max(minWidth,box.clientWidth-2);
   if(previous===width)return;
   previous=width;
   const ratio=CHART_DPR();
   canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
   canvas.style.width=width+'px';canvas.style.height=height+'px';
   const ctx=canvas.getContext('2d');
   ctx.scale(canvas.width/width,canvas.height/height);
   targets.length=0;paintInsight(ctx,key==='imr'?{...data,part:stage}:data,width,height,false,interactive?targets:null);
  }
  paint();
  if(interactive)charts.push({destroy:bindInsightHits(canvas,box,targets,chartTitle)});
  if(window.ResizeObserver){
   const observer=new ResizeObserver(paint);
   observer.observe(box);charts.push({destroy:()=>observer.disconnect()});
  }
 }
 function paintInsight(ctx,data,width,height,print,targets=null){
  ctx.save();
  const standard=distributionKeys.includes(data.kind)||data.kind==='trade'||data.kind==='yearBox';
  const ink=standard?CHART_TEXT_COLOR:'#163d3c',muted=standard?CHART_TEXT_COLOR:'#516c6a',light=standard?'#e7eeea':'#e1ebe7',teal='#16765f';
  const unit=print&&!standard?1.18:1;
  const text=(s,x,y,sz=14,color=ink,bold=false,align='center',max=width)=>{
   ctx.font=standard?chartFontCSS():(sz*unit)+'px '+CHART_FONT.family;
   ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;
   // Do not horizontally compress labels in the specialist plots.
   if(standard)ctx.fillText(String(s),x,y);else ctx.fillText(String(s),x,y,max);
  };
  const rect=(x,y,w,h,color,r=0)=>{
   ctx.fillStyle=color;
   if(!r||!ctx.roundRect){ctx.fillRect(x,y,w,h);return}
   ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
  };
  const line=(x,y,x2,y2,c=light,w=1)=>{
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke();
  };
  const dot=(x,y,color,r=5)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()};
  const pointHit=(x,y,tests,label)=>targets?.push({type:'point',x,y,radius:12*unit,tests,label});
  const rectHit=(x,y,w,h,tests,label)=>targets?.push({type:'rect',x,y,w,h,tests,label});
  function bottomLegend(items,left,right){
   const perRow=Math.min(4,Math.max(1,Math.floor((right-left)/(130*unit))));
   const rows=Math.ceil(items.length/perRow),rowHeight=24*unit;
   for(let i=0;i<rows;i++){
    const row=items.slice(i*perRow,(i+1)*perRow);
    const widths=row.map(([label])=>{ctx.font=chartFontCSS();return ctx.measureText(label).width+44*unit});
    let x=(left+right-widths.reduce((a,b)=>a+b,0))/2;
    const y=height-14*unit-(rows-1-i)*rowHeight;
    row.forEach(([label,c,pattern],j)=>{
     if(pattern==='dot'){dot(x+8*unit,y,c,4*unit)}
     else if(pattern==='box'){rect(x,y-5*unit,18*unit,10*unit,c)}
     else{ctx.save();if(Array.isArray(pattern))ctx.setLineDash(pattern.map(v=>v*unit));line(x,y,x+19*unit,y,c,2*unit);ctx.restore()}
     text(label,x+24*unit,y,12,ink,false,'left');x+=widths[j];
    });
   }
   return rows*rowHeight;
  }


  if(distributionKeys.includes(data.kind)){
   const d=data,p=d.p,measure=UNIT[p],red='#bb3849',blue='#397fb5',orange='#c47c26',green='#16765f',grey='#89999a';
   const left=77*unit,right=width-24*unit;
   const val=v=>v==null?'N/A':String(+v.toPrecision(5));
   const span=(values,includeZero=true)=>{
    let lo=Math.min(...values,includeZero?0:Infinity),hi=Math.max(...values,includeZero?0:-Infinity);
    if(!(hi>lo)){const pad=Math.max(Math.abs(hi)*.1,1e-6);lo-=pad;hi+=pad}
    const raw=(hi-lo)/5,power=10**Math.floor(Math.log10(raw)),step=[1,2,2.5,5,10].find(v=>v*power>=raw)*power;
    return {lo:Math.floor(lo/step+1e-10)*step,hi:Math.ceil(hi/step-1e-10)*step,step};
   };
   function dashed(x1,y1,x2,y2,c,pattern=[6,4]){ctx.save();ctx.setLineDash(pattern.map(v=>v*unit));line(x1,y1,x2,y2,c,1.8*unit);ctx.restore()}
   const legend=items=>bottomLegend(items,left,right);
   function axisLabel(label,x,y){ctx.save();ctx.translate(x,y);ctx.rotate(-Math.PI/2);text(label,0,0,13,ink,true);ctx.restore()}
   function yAxis(values,top,bottom,label,integer=false){
    const b=span(values),Y=v=>bottom-(v-b.lo)/(b.hi-b.lo)*(bottom-top);
    const step=integer?Math.max(1,b.step):b.step;
    for(let i=0,v=b.lo;i<25&&v<=b.hi+step/100;v=b.lo+(++i)*step){
     const y=Y(v);line(left,y,right,y,light);text(val(Math.abs(v)<step*1e-10?0:v),left-8*unit,y,12,muted,false,'right',left-13*unit);
    }
    line(left,top,left,bottom,muted);line(left,bottom,right,bottom,muted);
    axisLabel(label,15*unit,(top+bottom)/2);
    return Y;
   }
   if(d.kind==='histogram'){
    const legendHeight=legend([['At / below limit',green,'box'],['Above limit',red,'box'],['No limit',grey,'box'],...(d.limit!=null?[['Legal limit',red,[6,4]]]:[]),...(d.density.length?[['KDE',blue]]:[])]);
    const top=25*unit,bottom=height-48*unit-legendHeight;
    const total=b=>b.ok+b.over+b.unknown;
    const Y=yAxis([0,...d.bins.map(total),...d.density.map(v=>v.y)],top,bottom,'Tests',true);
    const low=d.bins[0].lo,high=d.bins.at(-1).hi,X=v=>left+(v-low)/(high-low)*(right-left);
    d.bins.forEach(b=>{
     let base=0;for(const [key,c] of [['ok',green],['over',red],['unknown',grey]]){
      const size=b[key];if(size){const x=X(b.lo)+1,y=Y(base+size),w=Math.max(1,X(b.hi)-X(b.lo)-2),h=Y(base)-y;rect(x,y,w,h,c);rectHit(x,y,w,h,b.records[key],p+' · '+val(b.lo)+' – '+val(b.hi)+' '+measure+' · '+({ok:'At / below limit',over:'Above limit',unknown:'No limit'})[key]);}base+=size;
     }
    });
    for(let i=1;i<d.density.length;i++){const a=d.density[i-1],b=d.density[i];line(X(a.x),Y(a.y),X(b.x),Y(b.y),blue,2.4*unit)}
     const skip=Math.max(1,Math.ceil(d.bins.length/6));
    for(let i=0;i<=d.bins.length;i++)if(i%skip===0||i===d.bins.length){
     const v=i===d.bins.length?high:d.bins[i].lo;text(val(v),X(v),bottom+13*unit,11,muted,false,'center',Math.max(34,(right-left)/7));
    }
    if(d.limit!=null){dashed(X(d.limit),top,X(d.limit),bottom,red);text('Limit '+val(d.limit),Math.min(right-2*unit,X(d.limit)+5*unit),top-8*unit,11,red,true,X(d.limit)>right-85*unit?'right':'left',100*unit)}
    text(p+' ('+measure+')',(left+right)/2,bottom+31*unit,13,ink,true);
   }else{
    const N=d.rows.length,X=i=>left+(i-1)/Math.max(1,N-1)*(right-left);
    function ticks(bottom,label){
     const step=Math.max(1,Math.ceil((N-1)/8));
     for(let i=1;i<=N;i+=step){if(N-i<step*.45&&i!==1)break;text(i,X(i),bottom+14*unit,12,muted)}
     if(N>1)text(N,right,bottom+14*unit,12,muted);
     if(label)text('Test sequence',(left+right)/2,bottom+32*unit,13,ink,true);
    }
    function series(rows,Y,outside){
     let prev=null;
     rows.forEach(r=>{
      if(r.v==null){prev=null;return}
      if(prev)line(X(prev.i),Y(prev.v),X(r.i),Y(r.v),green,1.6*unit);
      dot(X(r.i),Y(r.v),outside?.(r.v)?red:green,POINT_RADIUS);pointHit(X(r.i),Y(r.v),r.tests||[r.test],(r.tests?'Moving range':'Test '+r.i)+' · '+p+': '+val(r.v)+' '+measure);prev=r;
     });
    }
    if(d.kind==='change'){
     const legendHeight=legend([[p,green],...(d.split!=null?[['Segment means',orange]]:[]),...(d.limit!=null?[['Legal limit',red,[6,4]]]:[])]);
     const top=25*unit,bottom=height-48*unit-legendHeight;
     const Y=yAxis([...d.rows.filter(r=>r.v!=null).map(r=>r.v),d.limit??0],top,bottom,p+' ('+measure+')');
     if(d.limit!=null)dashed(left,Y(d.limit),right,Y(d.limit),red);
     series(d.rows,Y);
     if(d.split!=null){
      const mid=X(d.split+.5);line(left,Y(d.before),mid,Y(d.before),orange,3*unit);line(mid,Y(d.after),right,Y(d.after),orange,3*unit);
      dashed(mid,top,mid,bottom,ink,[2,3]);text('After test '+d.split,Math.min(mid+7*unit,right-4*unit),top+13*unit,12,ink,true,mid>right-100*unit?'right':'left',100*unit);
     }
     ticks(bottom,true);
    }else{
     const mr=d.part==='MR',center=mr?d.mr:d.center,upper=mr?d.mrUpper:d.upper,lower=mr?0:d.lower;
     const spec=mr?null:d.limit,observations=mr?d.ranges:d.rows;
     const legendHeight=legend([['Center line',blue],['Control limits',orange,[2,3]],...(spec!=null?[['Legal limit',red,[6,4]]]:[]),['Outside control',red,'dot']]);
     const top=25*unit,bottom=height-48*unit-legendHeight;
     const Y=yAxis([...observations.filter(r=>r.v!=null).map(r=>r.v),upper,lower,spec??0],top,bottom,(mr?'MR: |Change|':'I: '+p)+' ('+measure+')');
     line(left,Y(center),right,Y(center),blue,2*unit);
     [lower,upper].forEach(v=>dashed(left,Y(v),right,Y(v),orange,[2,3]));
     if(spec!=null)dashed(left,Y(spec),right,Y(spec),red);
     series(observations,Y,v=>v<lower||v>upper);
     ticks(bottom,true);
    }
   }
   ctx.restore();return;
  }

  if(data.kind==='trade'||data.kind==='yearBox'){
   const trade=data.kind==='trade',years=data.years,red='#b94754';
   const left=77*unit,right=width-24*unit,top=25*unit;
   const color=i=>yearPalette[i%yearPalette.length];
   const limitLabel=trade?[data.lx!=null?data.xp+' limit':null,data.ly!=null?data.yp+' limit':null].filter(Boolean).join(' / '):data.raw?null:'100% limit';
   const legendHeight=bottomLegend([...years.map((yr,i)=>[trade?yr:yr+' ('+data.totals[i]+(data.totals[i]===1?' test)':' tests)'),color(i),trade?'dot':'box']),...(limitLabel?[[limitLabel,red,[6,4]]]:[])],left,right);
   const bottom=height-48*unit-legendHeight;
   const bounds=(values,minimum=0)=>{
    let lo=Math.min(0,...values),hi=Math.max(minimum,...values);
    if(!(hi>lo))hi=lo+1;
    const raw=(hi-lo)/5,power=10**Math.floor(Math.log10(raw)),step=[1,2,2.5,5,10].find(v=>v*power>=raw)*power;
    return {lo:Math.floor(lo/step)*step,hi:Math.ceil(hi/step)*step,step};
   };
   const yValues=trade?data.points.map(p=>p.y).concat(data.ly??[]):data.boxes.flatMap(b=>[b.low,b.high,...b.outliers.map(r=>r.v)]);
   const axisNumber=v=>String(+v.toPrecision(5));
   const yb=bounds(yValues,trade||data.raw?0:100),Y=v=>bottom-(v-yb.lo)/(yb.hi-yb.lo)*(bottom-top);
   const xb=trade?bounds(data.points.map(p=>p.x).concat(data.lx??[])):null;
   const X=v=>left+(v-xb.lo)/(xb.hi-xb.lo)*(right-left);
   if(trade&&data.lx!=null&&data.ly!=null)rect(X(data.lx),top,right-X(data.lx),Y(data.ly)-top,'#b9475413');
   for(let v=yb.lo,i=0;v<=yb.hi+yb.step/100&&i<20;v=yb.lo+(++i)*yb.step){
    const y=Y(v);line(left,y,right,y,light);text(trade||data.raw?axisNumber(v):fmt(v,1),left-8*unit,y,12,muted,false,'right',left-13*unit);
   }
   line(left,top,left,bottom,muted);line(left,bottom,right,bottom,muted);
   ctx.save();ctx.translate(14*unit,(top+bottom)/2);ctx.rotate(-Math.PI/2);text(trade?data.yp+' ('+UNIT[data.yp]+')':data.raw?data.pollutants[0]+' ('+UNIT[data.pollutants[0]]+')':'Share of limit (%)',0,0,13,ink,true);ctx.restore();
   function dashed(x1,y1,x2,y2){ctx.save();ctx.setLineDash([6*unit,4*unit]);line(x1,y1,x2,y2,red,1.5*unit);ctx.restore()}
   if(trade){
    for(let v=xb.lo,i=0;v<=xb.hi+xb.step/100&&i<20;v=xb.lo+(++i)*xb.step){
     text(axisNumber(v),X(v),bottom+15*unit,12,muted);
    }
    text(data.xp+' ('+UNIT[data.xp]+')',(left+right)/2,bottom+34*unit,13,ink,true);
    if(data.lx!=null)dashed(X(data.lx),top,X(data.lx),bottom);
    if(data.ly!=null)dashed(left,Y(data.ly),right,Y(data.ly));
    data.points.forEach(p=>{ctx.globalAlpha=.85;dot(X(p.x),Y(p.y),color(years.indexOf(p.year)),POINT_RADIUS);ctx.globalAlpha=1;pointHit(X(p.x),Y(p.y),[p.test],p.year+' · '+p.test.id)});
   }else{
    if(!data.raw)dashed(left,Y(100),right,Y(100));
    const group=(right-left)/data.pollutants.length,slot=group/(years.length+1),bw=Math.min(40*unit,slot*.68);
    data.pollutants.forEach((p,pi)=>text(p,left+(pi+.5)*group,bottom+31*unit,13,ink,true));
    data.boxes.forEach(b=>{
     const x=left+(b.pi+.5)*group+(b.yi-(years.length-1)/2)*slot,c=color(b.yi);
     text('n='+b.n,x,bottom+12*unit,11,c,true);
     if(b.n===1){
      dot(x,Y(b.med),c,POINT_RADIUS);
      pointHit(x,Y(b.med),[b.records[0].test],b.year+' · '+b.p+' · '+boxValue(data,b.med));
      return;
     }
     line(x,Y(b.high),x,Y(b.low),c,1.4*unit);
     line(x-bw/3,Y(b.high),x+bw/3,Y(b.high),c,1.4*unit);
     line(x-bw/3,Y(b.low),x+bw/3,Y(b.low),c,1.4*unit);
     const upper=Y(b.q3),lower=Y(b.q1);
     rect(x-bw/2,upper,bw,Math.max(1,lower-upper),c+'30');
     ctx.strokeStyle=c;ctx.lineWidth=1.3*unit;ctx.strokeRect(x-bw/2,upper,bw,Math.max(1,lower-upper));
     line(x-bw/2,Y(b.med),x+bw/2,Y(b.med),c,2*unit);
     rectHit(x-bw/2-5*unit,Y(b.high)-6*unit,bw+10*unit,Math.max(12*unit,Y(b.low)-Y(b.high)+12*unit),b.records.map(r=>r.test),b.p+' · '+b.year+' · '+b.n+' tests · Median '+boxValue(data,b.med));
     b.outliers.forEach(r=>{dot(x,Y(r.v),c,POINT_RADIUS);pointHit(x,Y(r.v),[r.test],b.p+' · '+b.year+' · '+boxValue(data,r.v))});
    });
   }
   ctx.restore();return;
  }

  if(data.kind==='shares'){
   const {rows,grades,colors,multi}=data;
   const left=multi?Math.min(255,width*.23):145,right=width-29,w=right-left;
   const top=48,bottom=height*.56,step=(bottom-top)/rows.length;
   text('Share of graded tests',20,24,14,muted,true,'left');
   for(let j=0;j<=5;j++){
    const x=left+j*w/5;
    line(x,top,x,bottom);text(j*20+'%',x,bottom+17,13,muted);
   }
   rows.forEach((row,i)=>{
    const cy=top+(i+.5)*step,h=Math.min(print?62:46,step*.65);
    text(row.name,20,cy-9,15,ink,true,'left',left-32);
    text(row.total+' of '+row.tests+' graded',20,cy+11,13,muted,false,'left',left-32);
    let offset=0;
    row.shares.forEach((share,j)=>{
     if(!share)return;
     const x=left+offset*w/100,size=w*share/100;
     rect(x,cy-h/2,size,h,colors[j]);rectHit(x,cy-h/2,size,h,row.members[j],row.name+' · Stage '+row.stage+' · '+grades[j]+' · '+percent(share));
     if(offset)line(x,cy-h/2,x,cy+h/2,'#ffffffaa');
     const color=[2,3,4].includes(j)?'#132f29':'#ffffff';
     if(size>44*unit)text((size>(j===8?103:69)*unit?grades[j]+'  ':'')+percent(share),x+size/2,cy,14,color,true,'center',size-6);
     offset+=share;
    });
   });
   const tableTop=bottom+40,cw=w/grades.length,rh=(height-tableTop-15)/(rows.length+1);
   rect(12,tableTop,width-24,rh,'#eef5f2',6);
   text('Grade',22,tableTop+rh/2,14,ink,true,'left');
   grades.forEach((g,j)=>{
    const center=left+(j+.5)*cw,cy=tableTop+rh/2;
    dot(center-(j===8?cw*.37:16),cy,colors[j],5);
    text(g,center+5,cy,14,ink,true,'center',cw-22);
   });
   rows.forEach((row,i)=>{
    const cy=tableTop+(i+1.5)*rh;
    text(row.name,22,cy,14,ink,true,'left',left-30);
    row.shares.forEach((share,j)=>{text(percent(share),left+(j+.5)*cw,cy,14,share?ink:'#79908b',share>0,'center',cw-6);if(share)rectHit(left+j*cw,cy-rh/2,cw,rh,row.members[j],row.name+' · '+grades[j]+' · '+percent(share))});
    if(i<rows.length-1)line(16,cy+rh/2,width-16,cy+rh/2);
   });
  }else if(data.kind==='pareto'){
   const {bars,total}=data;
   const palette=['#c44349','#df882a','#377ea1','#19816a','#705997','#b05376','#998348','#488289'];
   const left=76,right=width-88,top=40,bottom=height-(print?122:65),step=(right-left)/bars.length;
   const interval=Math.max(1,Math.ceil(bars[0].count/5)),max=interval*5;
   function axisTitle(label,x,angle){
    ctx.save();ctx.translate(x,(top+bottom)/2);ctx.rotate(angle);
    text(label,0,0,15,ink,true,'center',bottom-top);
    ctx.restore();
   }
   axisTitle('Exceedances',21,-Math.PI/2);
   if(total)axisTitle('Cumulative share',width-21,Math.PI/2);
   for(let j=0;j<=5;j++){
    const y=bottom-j*(bottom-top)/5;
    line(left,y,right,y);
    text(interval*j,left-12,y,13,muted,false,'right',42);
    if(total)text(20*j+'%',right+10,y,13,muted,false,'left');
   }
   line(left,top,left,bottom);
   if(total)line(right,top,right,bottom);
   const points=[];
   bars.forEach((b,i)=>{
    const x=left+step*(i+.5),w=Math.min(124,step*.5),h=b.count*(bottom-top)/max;
    if(h){rect(x-w/2,bottom-h,w,h,palette[i],Math.min(h/2,5));rectHit(x-w/2,bottom-h,w,h,b.members,b.name+' · '+b.count+' exceedances');}
    const labelInside=h>=30;
    text(b.count,x,bottom-(labelInside?17:h+14),16,labelInside?'#fff':ink,true);
    text(b.name,x,bottom+18,15,ink,true);
    text(b.assessed+' assessed',x,bottom+40,12,muted,false,'center',step-4);
    if(total)points.push([x,bottom-(bottom-top)*b.cumulative/100,percent(b.cumulative),bottom-h]);
   });
   points.forEach(([x,y],i)=>{if(i)line(points[i-1][0],points[i-1][1],x,y,ink,2.4)});
   points.forEach(([x,y,label,barTop],i)=>{
    dot(x,y,ink,POINT_RADIUS);pointHit(x,y,bars.slice(0,i+1).flatMap(b=>b.members),'Cumulative exceedances · '+label);
    // Keep an unboxed label clear of both the rising line and the bar's edge.
    const rise=points[i+1]?y-points[i+1][1]:0;
    let labelY=y-Math.max(20*unit,11*unit+rise*22*unit/step);
    if(Math.abs(labelY-barTop)<11*unit)labelY=barTop-12*unit;
    text(label,x,labelY,14,labelY>barTop?'#fff':ink,true,'center',Math.min(64*unit,step*.5-4));
   });
   if(print)paintResultNote(ctx,{kind:'pareto',text:paretoSummary(data)},1,height-51,width-2,49);
  }else{
   const {labels,cells,gasCount}=data;
   const symbol=(mark,x,y,color)=>{
    if(mark==='✓'){
     line(x-4,y,x-1,y+3,color,1.8);
     line(x-1,y+3,x+5,y-4,color,1.8);
    }else{
     line(x-3.5,y-3.5,x+3.5,y+3.5,color,1.7);
     line(x-3.5,y+3.5,x+3.5,y-3.5,color,1.7);
    }
   };
   const left=112,right=width-20,top=44,bottom=height-(print?74:18);
   const w=(right-left)/labels.length,h=(bottom-top)/labels.length;
   function cellColors(r){
    if(r==null)return ['#f2f4f3','#81918b'];
    return [correlationColor(r),r>.57||r<-.76?'white':ink];
   }
   labels.forEach((label,i)=>{
    text(label,left+(i+.5)*w,top-18,14,i<gasCount?teal:ink,true,'center',w-5);
    text(label,left-12,top+(i+.5)*h,14,i<gasCount?teal:ink,true,'right',left-18);
    cells[i].forEach(({r,mark,members,n},j)=>{
     const x=left+w*j,y=top+h*i;
     const [background,color]=cellColors(r);
     rect(x+1,y+1,w-2,h-2,background,4);
     const label=r==null?'—':(Math.abs(r)<.005?0:r).toFixed(2);
     text(label,x+w/2-(mark?8:0),y+h/2,14,color,true,'center',w-24);
     if(mark)symbol(mark,x+w/2+19*unit,y+h/2,color);
     if(members.length)rectHit(x+1,y+1,w-2,h-2,members,labels[i]+' / '+labels[j]+' · Pearson r = '+label+' · n = '+n);
    });
   });
   if(print){
    const mid=width/2,y=height-52;
    const gradient=ctx.createLinearGradient(mid-180,0,mid+180,0);
    for(const r of [-1,0,1])gradient.addColorStop((r+1)/2,correlationColor(r));
    rect(mid-180,y,360,12,gradient,6);
    ['−1','0','+1'].forEach((label,i)=>text(label,mid+(i-1)*174,y+31,13,ink,true));
   }
  }
  ctx.restore();
 }
 function metrics(rows){
  const outcomes=rows.map(r=>window.EmissionRegisterMath?.result(r));
  const pass=outcomes.filter(v=>v==='Pass').length,fail=outcomes.filter(v=>v==='Fail').length;
  return [['Total Tests',rows.length],['Passed Tests',pass],['Failed Tests',fail],['Unassessed Tests',rows.length-pass-fail],
   ['Pass Rate',pass+fail?fmt(100*pass/(pass+fail),1)+'%':'—','Passed / (Passed + Failed)']];
 }
 function mascot(kind,size){
  const smile='<g fill="#203849" stroke="none"><circle cx="15" cy="22" r="1.7"/><circle cx="25" cy="22" r="1.7"/><ellipse cx="11" cy="25" rx="2.6" ry="1.6" fill="#ff9d9b"/><ellipse cx="29" cy="25" rx="2.6" ry="1.6" fill="#ff9d9b"/></g><path d="M17 26q3 4 6 0" fill="none"/>';
  const shapes={
   car:'<path fill="#71c8ff" d="M6 19l4-10q1-3 5-3h10q4 0 5 3l4 10"/><path fill="#e1faff" d="M10 17l3-7h14l3 7Z"/><rect x="6" y="27" width="7" height="9" rx="3" fill="#315573"/><rect x="27" y="27" width="7" height="9" rx="3" fill="#315573"/><rect x="3" y="16" width="34" height="16" rx="7" fill="#6bd7e0"/>'+smile,
   shield:'<path fill="#6ee3b5" d="M20 2Q28 7 36 8V18Q36 30 20 38Q4 30 4 18V8Q12 7 20 2Z"/><path d="M15 12l4 4 7-7" stroke="white" stroke-width="3" fill="none"/>'+smile,
   battery:'<rect x="15" y="2" width="10" height="6" rx="2" fill="#ff9f45"/><rect x="7" y="6" width="26" height="31" rx="7" fill="#ffdf72"/><path d="M22 8l-7 7h5l-2 5 8-8h-5Z" fill="#ff8b38" stroke="none"/>'+smile,
   flask:'<path fill="#e8e4ff" d="M14 5h12v10l10 15q2 6-5 6H9q-7 0-5-6l10-15Z"/><path fill="#ab95f7" stroke="none" d="M13 20q4-3 14 0l7 11q1 3-4 3H10q-5 0-4-3Z"/><path d="M12 5h16"/><circle cx="20" cy="12" r="2" fill="#65d9ce" stroke="none"/>'+smile,
   crystal:'<circle cx="20" cy="18" r="16" fill="#92dff4"/><path d="M10 32h20l3 5H7Z" fill="#bba7fa"/><path d="M14 8l2 4 4 1-4 2-2 4-2-4-4-2 4-1Z" stroke="none" fill="white"/><path d="M31 2v10m-5-5h10" stroke="#f4ad30" stroke-width="3"/>'+smile,
   list:'<rect x="6" y="5" width="28" height="32" rx="6" fill="#aadfff"/><rect x="13" y="2" width="14" height="8" rx="3" fill="#ffda75"/><path d="M13 15h14"/>'+smile,
   pass:'<circle cx="20" cy="20" r="17" fill="#7ae5ad"/><path d="M14 12l4 4 8-7" stroke="#18734c" stroke-width="3" fill="none"/>'+smile,
   fail:'<circle cx="20" cy="20" r="17" fill="#ff999e"/><path d="M10 15l6 2m8 0 6-2M11 21h5m8 0h5M15 30q5-6 10 0" fill="none"/><path d="M29 22q-6 8 0 9 6-1 0-9" fill="#b9eeff" stroke-width="1"/>',
   wait:'<circle cx="20" cy="20" r="17" fill="#ffda82"/><path fill="none" d="M16 11a4 4 0 1 1 6 4l-2 2M20 20v.2M12 25h3m10 0h3m-10 5h4"/>',
   rate:'<path fill="#ccbbff" d="M20 2l6 10 12 3-8 9 1 13-11-6-11 6 1-13-8-9 12-3Z"/>'+smile
  };
  return '<svg aria-hidden="true" viewBox="0 0 40 40" width="'+size+'" height="'+size+'" stroke="#254155" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+shapes[kind]+'</svg>';
 }
 function chapterIcon(n){if(n===6)return '<span aria-hidden="true" style="font-size:21px;color:#efa731">✦</span>';return mascot(['','car','shield','battery','flask','crystal'][n],22)}
 function section(n,html){
  return '<section class="dashboard-section report-section" role="tabpanel" tabindex="0" aria-labelledby="chapterTab'+n+'" id="reportChapter" data-section="'+n+'"><h2 class="dashboard-section-title"><span class="chapter-emblem">'+chapterIcon(n)+'</span><span>'+esc(chaptersUI[n][1])+'</span></h2>'+html+'</section>';
 }
 function overviewCards(list){
  const badges=['list','pass','fail','wait','rate'];
  return '<div class="dashboard-kpis">'+metrics(list).map(([label,v,hint],i)=>
   '<div class="dashboard-kpi" title="'+esc(hint||label)+'"><div class="metric-symbol">'+mascot(badges[i],34)+'</div><span>'+label+'</span><strong>'+v+'</strong></div>').join('')+'</div>';
 }
 let lastAI=null;
 function dashboardSnapshot(list){
  const round=x=>Number.isFinite(x)?+x.toPrecision(5):null;
  const avg=arr=>{const a=arr.filter(Number.isFinite);return a.length?round(a.reduce((s,v)=>s+v,0)/a.length):null};
  const outcome=r=>window.EmissionRegisterMath?.result(r);
  const vehicles=[...state.vehicles].map(model=>{
   const rows=list.filter(r=>r.model===model).sort((a,b)=>a.date.localeCompare(b.date,'en')||a.id.localeCompare(b.id,'en'));
   if(!rows.length)return null;
   const result=metrics(rows),assessed=rows.filter(r=>['Pass','Fail'].includes(outcome(r)));
   const pollutants={},mismatch=new Set(),above=new Set();
   const forecast=values=>{
    const points=values.map((y,i)=>({x:i+1,y})).filter(d=>Number.isFinite(d.y));
    const {best,scores,count}=EmissionRegression.compare(points);
    if(!best.length)return null;
    const estimate=EmissionRegression.analyze(points,best[0]).predict(values.length+1);
    return {winner:EmissionRegression.labels[best[0]],rollingRMSE:round(scores[best[0]]),validationTests:count,next:estimate>=0?round(estimate):null};
   };
   for(const p of ALL){
    const values=rows.map(r=>phaseValue(r,p)),valid=values.filter(Number.isFinite);
    if(!valid.length)continue;
    const limits=new Set();let assessedLimits=0,over=0,passOver=0,peak=-Infinity,peakDate,peakTestId;const exceedances=[];
    rows.forEach((r,i)=>{
     const v=values[i],limit=limitValue(r,p);
     if(!Number.isFinite(v))return;
     if(v>peak){peak=v;peakDate=r.date;peakTestId=r.id}
     if(!(limit>0))return;
     assessedLimits++;limits.add(limit);
     if(v>limit){above.add(i);over++;exceedances.push({testId:r.id,date:r.date,value:round(v),limit:round(limit),verdict:outcome(r)});if(outcome(r)==='Pass'){mismatch.add(i);passOver++}}
    });
    const m=correlations(rows,p),environment={};
    if(m)m.labels.slice(1).forEach((label,i)=>{const c=m.cells[0][i+1];if(c.r!=null)environment[label]={pearson:round(c.r),n:c.n,significant:c.mark?c.mark==='✓':null}});
    pollutants[p]={unit:UNIT[p],combinedN:valid.length,mean:avg(valid),peak,peakDate,peakTestId,limits:[...limits],assessedLimits,over,passOver,topExceedances:exceedances.sort((a,b)=>b.value/b.limit-a.value/a.limit).slice(0,3),
     urbanMean:avg(rows.map(r=>phaseValue(r,p,'p1'))),extraUrbanMean:avg(rows.map(r=>phaseValue(r,p,'p2'))),
     recent10Mean:valid.length>=10?avg(valid.slice(-10)):null,previous10Mean:valid.length>=20?avg(valid.slice(-20,-10)):null,
     environment,forecast:forecast(values)};
   }
   const grades=gradeShares(rows,[model]);
   return {model,category:rows[0].category,firstDate:rows[0].date,lastDate:rows.at(-1).date,latestTestId:rows.at(-1).id,tests:rows.length,pass:result[1][1],fail:result[2][1],unknown:result[3][1],passRate:result[4][1],
    last10AssessedPasses:assessed.length>=10?assessed.slice(-10).filter(r=>outcome(r)==='Pass').length:null,
    testsWithAnyExceedance:above.size,registeredPassWithExceedance:mismatch.size,pollutants,
    latestGrades:[1,2].flatMap(stage=>{const row=[...rows].reverse().find(r=>!EmissionGrades.evaluate(r,stage).error);if(!row)return [];const t=EmissionGrades.evaluate(row,stage),i=[...EmissionGrades.grades,"Above G+"].indexOf(t.grade),target=t.values[i-1]??null,gap=Number.isFinite(target)?Math.max(0,t.co2-target):null;return [{stage,testId:row.id,date:row.date,grade:t.grade,co2:t.co2,next:EmissionGrades.grades[i-1]||null,target,reductionGPerKm:gap,reductionPctOfCurrent:gap==null?null:round(100*gap/t.co2)}]}),meanCO2PerKg:avg(rows.map(co2Mass)),gradeCounts:grades?.rows.map(r=>({stage:r.stage,counts:Object.fromEntries(grades.grades.map((g,i)=>[g,r.counts[i]]))}))};
  }).filter(Boolean);
  return {vehicles};
 }
 const defaultEngineeringPrompt="Act as a senior Automotive Emissions, Powertrain Calibration, and Vehicle Homologation Engineer specializing in emission compliance, ECU/TCU calibration, combustion, exhaust aftertreatment, and fuel efficiency.\n\nAnalyze the filtered dashboard for each selected vehicle. Your objective is to identify likely engineering root causes, recommend practical corrective actions, increase the probability of passing the next official emissions test, and improve Stage 1 and Stage 2 CO₂ grades.\n\n**1. Data Integrity and Test Validity**\n\n- Verify recorded verdicts against measured combined emission values and applicable limits.\n- Flag any inconsistency for verification against the original test report, units, rounding rules, and applicable regulatory criteria.\n- Assess test repeatability, environmental conditions, sample size, missing values, and abnormal observations.\n- Do not exclude unfavorable results without technical justification.\n\n**2. Engineering Root Cause Analysis**\n\nEvaluate the most plausible causes of each observed emission pattern across the following areas, where applicable:\n\n- ECU calibration: air-fuel ratio, lambda control, fuel injection, ignition timing, cold-start enrichment, fuel trims, transient enrichment, and atmospheric compensation.\n- Engine hardware: injectors, spark plugs, ignition coils, compression, air intake, fuel pressure, oxygen sensors, MAP, MAF, and BARO sensors.\n- Exhaust aftertreatment: catalyst efficiency, light-off temperature, thermal management, catalyst aging, oxygen storage capacity, and exhaust leakage.\n- Transmission and energy efficiency: TCU calibration, gear-shift strategy, engine operating points, mechanical losses, rolling resistance, and fuel consumption.\n- Test conditions: temperature, pressure, humidity, soak duration, preconditioning, vehicle mass, fuel specification, dynamometer road-load settings, analyzer calibration, and driving-cycle conformity.\n- Production variability: component revisions, supplier changes, ECU/TCU software versions, vehicle mileage, and assembly inconsistencies.\n\nRank competing root cause hypotheses according to the available evidence. Classify diagnostic confidence as High, Medium, or Low. Never present an unverified hypothesis as a confirmed fault.\n\n**3. Emission Risk Assessment**\n\n- Prioritize pollutants based on exceedance frequency, exceedance magnitude, proximity to legal limits, recent trends, variability, and forecasted risk.\n- Cite actual numerical evidence, including counts, denominators, percentages, test IDs, dates, and units wherever available.\n- Compare urban and extra-urban emission patterns to identify operating conditions associated with elevated emissions.\n- Never apply combined emission limits directly to individual cycle results unless explicitly authorized by the applicable regulation.\n- Investigate simultaneous changes across pollutants and potential engineering trade-offs.\n- Treat correlations, change points, and forecasts as diagnostic evidence, not proof of causation.\n\n**4. Stage 1 and Stage 2 CO₂ Grade Improvement**\n\n- Evaluate each stage independently using its own applicable grading thresholds.\n- Use the latest valid CO₂ reading to calculate the exact reduction required in g/km and percentage terms to achieve the next grade.\n- Assess whether the required improvement is achievable through repeatability improvement, calibration optimization, or hardware and energy-efficiency improvements.\n- Identify practical measures to reduce fuel consumption without compromising emission compliance, drivability, durability, or safety.\n- If the vehicle already achieves Grade A, focus on maintaining repeatability and an adequate compliance margin.\n\n**5. Diagnostic Tests and Corrective Actions**\n\nFor each priority issue:\n\n- Identify the most likely engineering subsystem and specific technical parameters to investigate.\n- Recommend the simplest and most cost-effective diagnostic test first.\n- Specify which parameter should be measured or changed, which variables must remain constant, and which signals should be logged.\n- Where feasible, recommend controlled baseline-versus-modified A/B tests, changing only one factor at a time.\n- Propose a specific corrective action conditional on confirmation of the suspected root cause.\n- Define a measurable acceptance criterion for the next test and subsequent repeatability verification.\n- Evaluate potential adverse effects on other pollutants, CO₂, fuel consumption, drivability, and durability.\n- Do not recommend unauthorized changes to official driving cycles, vehicle loading, test procedures, emission-control functionality, or regulatory test conditions.\n- If essential diagnostic data are unavailable, explicitly identify the additional measurements required.\n\n**6. Output Requirements**\n\nReturn only a concise, engineering-oriented action table in English, ordered by descending priority.\n\nUse the following columns:\n\n| Priority | Observed Issue & Numerical Evidence | Suspected Root Cause & Confidence | Diagnostic Test | Corrective Action | Acceptance Criteria |\n\nProvide 3–5 actionable rows per selected vehicle. If multiple vehicles are selected, use a separate table under each vehicle name.\n\nAvoid generic recommendations such as “reduce emissions,” “improve engine performance,” or “conduct further tests.” Specify exactly what engineers should investigate, measure, validate, and correct.\n\nPrioritize regulatory compliance first, CO₂ grade improvement second, and long-term process stability third.\n\nBase all conclusions on available dashboard data. Do not invent measurements, test results, component failures, or regulatory requirements.";
 let promptDraft=defaultEngineeringPrompt;
 function aiPanel(){
  return `<article lang="en" dir="ltr" id="aiReview" style="background:white;border:1px solid #d5e6df;border-radius:18px;padding:clamp(15px,3vw,32px);color:#163f3a;box-shadow:0 6px 20px #163f3a08">
  <style>
  #aiReview button{font:bold 16px 'Times New Roman';border-radius:10px;padding:11px 17px;cursor:pointer}
  #aiReview button:disabled{opacity:.55;cursor:default}
  #aiReview .prompt-editor{margin:18px 0 16px;border:1px solid #cfe2dc;background:#fff;border-radius:16px;box-shadow:0 4px 14px #143d3408;overflow:hidden;transition:border-color .2s,box-shadow .2s}
  #aiReview .prompt-editor:focus-within{border-color:#2d8a70;box-shadow:0 0 0 3px #2688691a}
  #aiReview .prompt-editor label{display:flex;align-items:center;gap:10px;font:bold 17px 'Times New Roman';color:#165746;background:linear-gradient(110deg,#e6f5ee,#f6fbf9);border-bottom:1px solid #dcece5;padding:11px 17px;cursor:text}
  #aiReview .prompt-editor svg{background:#166a55;color:white;padding:7px;border-radius:10px;width:32px;height:32px;box-sizing:border-box}
  #aiReview textarea{display:block;box-sizing:border-box;width:100%;height:300px;min-height:180px;max-height:55vh;overflow-y:auto;resize:vertical;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;font:16px/1.65 'Times New Roman';background:linear-gradient(#fbfefc,#fff);color:#22433d;padding:15px clamp(14px,2vw,24px);border:0;outline:none;border-radius:0;scrollbar-width:thin;scrollbar-color:#75ae9c #eff7f3;caret-color:#147156}
  #aiReview textarea,#aiReview .action-copy{text-align:justify;text-align-last:left;hyphens:auto}
  @media(max-width:600px){#aiReview textarea{height:250px;max-height:48vh}}
  #aiReview .action-copy{display:block;width:100%;min-width:0}
  #aiReview table{border-collapse:separate;border-spacing:0;width:100%;table-layout:fixed;font:16px/1.45 'Times New Roman';border-radius:12px;overflow:hidden;border:1px solid #dbe8e4;color:#24463e}
  #aiReview th,#aiReview td{text-align:left;vertical-align:top;padding:13px 10px;overflow-wrap:anywhere;white-space:normal;border:0}
  #aiReview th{background:#185949;color:white}
  #aiReview tr:nth-child(even){background:#f2f8f6}
  #aiReview td:first-child span{display:inline-block;padding:3px 8px;border-radius:12px;font-weight:bold}
  @media(max-width:850px){#aiReview table,#aiReview tbody,#aiReview tr{display:block;width:auto}#aiReview thead{position:absolute;clip-path:inset(100%);width:1px;height:1px;overflow:hidden}#aiReview td{display:grid;grid-template-columns:31% minmax(0,1fr);justify-items:start;padding:7px 10px}#aiReview td:before{content:attr(data-label);font-weight:bold;color:#17624f}#aiReview tr{padding:9px 0;border-top:2px solid #c7e4dc}}
  </style>
  <div style="font-size:23px;font-weight:bold;border-bottom:1px solid #dfebe6;padding-bottom:17px;overflow-wrap:anywhere">${esc([...state.vehicles].join(' · '))}</div>
  <div class="prompt-editor"><label for="aiPrompt"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7M17 3a2.8 2.8 0 0 1 4 4L11 17l-5 1 1-5zM15 5l4 4"/></svg>Engineering prompt</label>
  <textarea id="aiPrompt" maxlength="12000" required></textarea></div>
  <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:12px"><small style="font-size:14px;color:#516b65;flex:1 1 240px">Your prompt, vehicle names, test IDs, dates and filtered dashboard summaries will be sent to OpenAI.</small><button type="button" id="runDashboardAI" style="background:#156a56;border:0;color:white">✦ Analyze Dashboard</button></div>
  <div id="dashboardAIResult" aria-live="polite"></div></article>`;
 }
 function actionTable(rows){
  const cols=[['priority','Priority',8],['issue','Observed Issue & Numerical Evidence',20],['cause','Suspected Root Cause & Confidence',20],['test','Diagnostic Test',18],['action','Corrective Action',18],['criteria','Acceptance Criteria',16]];
  const header='<thead><tr>'+cols.map(([,label,w])=>'<th scope="col" style="width:'+w+'%">'+label+'</th>').join('')+'</tr></thead>';
  const sections=[...state.vehicles].map(vehicle=>{
   const items=rows.filter(r=>r.vehicle===vehicle);
   if(!items.length)return '';
   const title=state.vehicles.size>1?'<h4 style="margin:22px 0 10px;color:#155f50;font-size:19px">'+esc(vehicle)+'</h4>':'';
   const body='<tbody>'+items.map(r=>'<tr>'+cols.map(([k,label])=>{
    const style=r.priority==='High'?'#ffebea;color:#a93240':r.priority==='Medium'?'#fff1d2;color:#8f5706':'#dcf4ea;color:#12654f';
    return '<td data-label="'+label+'">'+(k==='priority'?'<span style="background:'+style+'">'+esc(r[k])+'</span>':'<span class="action-copy">'+esc(r[k])+'</span>')+'</td>';
   }).join('')+'</tr>').join('')+'</tbody>';
   return title+'<div style="overflow-x:auto"><table aria-label="GPT improvement plan for '+esc(vehicle)+'">'+header+body+'</table></div>';
  }).join('');
  return '<h3 style="margin:24px 0 12px;color:#155f50">✦ GPT improvement plan</h3>'+sections;
 }
 function bindAI(list){
  const button=$('runDashboardAI'),out=$('dashboardAIResult'),input=$('aiPrompt');if(!button)return;
  input.value=promptDraft;
  const central=window.BamcoCentral;
  if(state.preview||!central?.ready()){button.disabled=input.disabled=true;out.textContent='Sign in through Task Management to analyze your dashboard.';return}
  const snapshot=dashboardSnapshot(list),scope=JSON.stringify([central.user()?.id,state.from,state.to,snapshot]);
  function paint(job){
   if(!out.isConnected||job.scope!==scope||job!==lastAI)return;
   input.readOnly=!!job.busy;
   button.disabled=!!job.busy||!input.value.trim();
   button.textContent=job.busy?'Analyzing…':job.error?'↻ Retry analysis':job.result?'↻ Refresh analysis':'✦ Analyze Dashboard';
   out.innerHTML=job.busy?'<p role="status">Analyzing your dashboard with GPT…</p>':job.error?'<p role="alert" style="color:#a3363d">'+esc(job.error)+'</p>':job.result?actionTable(job.result):'';
  }
  if(lastAI?.scope!==scope)lastAI={scope};
  lastAI.paint=paint;paint(lastAI);
  input.oninput=()=>{promptDraft=input.value;paint(lastAI={scope,paint})};
  button.onclick=async()=>{
   if(button.disabled)return;
   const job=lastAI={scope,busy:true,paint};paint(job);
   let timer;
   try{
    const response=await Promise.race([central.request('emission-dashboard-analysis',{method:'POST',body:{...snapshot,prompt:input.value.trim()}}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),55000)})]);
    if(!Array.isArray(response?.actions)||!response.actions.length||!response.actions.every(r=>['priority','vehicle','issue','cause','test','action','criteria'].every(k=>typeof r?.[k]==='string'&&r[k].trim())))throw Error(response?.error||'incomplete');
    job.result=response.actions;
   }catch(e){
    let code=e.message;try{code=JSON.parse(code).error}catch{}
    job.error=({configuration:'OpenAI key missing on server',key:'OpenAI key rejected',wait:'Please retry in 15 seconds',permission:'Emission dashboard permission required',session:'Reopen from Task Management',size:'Select fewer vehicles',model:'Check OpenAI model access',quota:'OpenAI API quota exhausted',timeout:'Connection timed out',incomplete:'Incomplete GPT response',provider:'OpenAI request declined',unavailable:'Analysis service unavailable'})[code]||'Connection failed. Reopen from Task Management and retry';
   }finally{clearTimeout(timer);job.busy=false;job.paint(job)}
  };
 }
 function sectionsHTML(list){
  const available=state.vehicles.size===1?[1,2,3,4,5,6]:[1,3,5,6];
  if(!available.includes(state.chapter))state.chapter=1;
  const nav='<nav class="chapter-nav" role="tablist" aria-label="Report chapters">'+available.map(n=>
   '<button type="button" role="tab" id="chapterTab'+n+'" aria-selected="'+(n===state.chapter)+'" aria-controls="reportChapter" tabindex="'+(n===state.chapter?0:-1)+'" data-chapter="'+n+'">'+chapterIcon(n)+chaptersUI[n][0]+'</button>').join('')+'</nav>';
  if(state.chapter===6)return nav+section(6,aiPanel(list));
  if(state.chapter===1)return nav+section(1,overviewCards(list));
  if(state.chapter===2){
  const panels='<div class="dashboard-unit-chart cycle-panel"><div class="chart-box"><canvas id="groupedCycles"></canvas></div><div class="cycle-legend" id="cycle-legend">'+cycleSpecs.map(([key,label])=>'<span><i aria-hidden="true" style="background:'+PHASE_COLORS[key]+'"></i>'+label+'</span>').join('')+'</div></div><input type="range" class="chart-scroll" id="cycleScroll" min="0" max="0" value="0" step="1" aria-label="Scroll through tests" aria-controls="groupedCycles" hidden>';
  const cycles='<article class="dashboard-card wide"><div class="dashboard-card-head"><div><h3>'+titles.cycles+'</h3></div><div class="dashboard-card-actions">'+pollutantSelect('phasePollutant',state.phasePollutant)+'</div></div><div class="dashboard-unit-grid">'+panels+'</div></article>';
  return nav+section(2,'<div class="dashboard-grid">'+heatmapHTML(list)+insightCard('pareto')+cycles+'</div>');
  }
  if(state.chapter===3)return nav+section(3,card(3,titles.mass,'','co2Mass',regressionSelect('massForecastMethod',state.massForecast),true)+gradeCharts(list)+shareCard());
  if(state.chapter===4)return nav+section(4,
   card(11,titles.mileage,'','mileageRelation',pollutantSelect('mileagePollutant',state.mileagePollutant)+regressionSelect('mileageForecastMethod',state.mileageForecast),true)+
   '<div class="environment-charts-grid">'+
   ['temperature','humidity','pressure'].map(key=>{
    const id=key+'Environment';
    return card(0,key==='temperature'&&state[id+'Phase']==='mean'?titles.mean:titles[key],'',id,environmentControls(id));
   }).join('')+'</div>'+insightCard('matrix')+'<div class="environment-charts-grid" style="margin-top:24px">'+insightCard('trade')+insightCard('yearBox')+insightCard('change')+insightCard('histogram')+insightCard('imr')+'</div>');
  return nav+section(5,card(5,titles.trend,'Combined only','timeTrend',pollutantSelect('trendPollutant',state.trendPollutant)+regressionSelect('forecastMethod',state.forecast),true));
 }
 // A4 PDF made locally from high-resolution report pages. No remote conversion.
 function reportPDF(pages,width,height,contents){
  const chunks=[],offsets=[0],encoder=new TextEncoder();
  let length=0;
  function put(data){
   const bytes=typeof data==='string'?encoder.encode(data):data;
   chunks.push(bytes);length+=bytes.size??bytes.length;
  }
  function object(id,body,stream){
   offsets[id]=length;
   put(id+' 0 obj\n<< '+body+(stream?' /Length '+(stream.size??stream.length):'')+' >>\n');
   if(stream){put('stream\n');put(stream);put('\nendstream\n')}
   put('endobj\n');
  }
  put('%PDF-1.4\n%âãÏÓ\n');
  const outline=3+3*pages.length,links=outline+1+contents.length;
  object(1,'/Type /Catalog /Pages 2 0 R /Outlines '+outline+' 0 R /PageMode /UseOutlines');
  object(2,'/Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+']');
  pages.forEach(({bytes,filter},i)=>{
   const id=3+i*3;
   object(id,'/Type /Page /Parent 2 0 R /MediaBox [0 0 841.89 595.28] /Resources << /XObject << /Sheet '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R'+(i===0?' /Annots ['+contents.map((_,j)=>(links+j)+' 0 R').join(' ')+']':' /Annots ['+(links+contents.length)+' 0 R]'));
   object(id+1,'/Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /'+filter,bytes);
   object(id+2,'',encoder.encode('q 841.89 0 0 595.28 0 0 cm /Sheet Do Q'));
  });
  object(outline,'/Type /Outlines /First '+(outline+1)+' 0 R /Last '+(links-1)+' 0 R /Count '+contents.length);
  contents.forEach(({title,page},i)=>{
   const key=outline+i+1,dest=' /Dest ['+(3+(page-1)*3)+' 0 R /Fit]';
   const label=title.replaceAll('₂','2').replace(/[^a-zA-Z0-9 &/-]/g,' ');
   object(key,'/Title ('+label+') /Parent '+outline+' 0 R'+(i?' /Prev '+(key-1)+' 0 R':'')+(key<links-1?' /Next '+(key+1)+' 0 R':'')+dest);
   const top=(1000-151-i*70)*595.28/1000;
   object(links+i,'/Type /Annot /Subtype /Link /Rect [383 '+(top-38)+' 812 '+top+'] /Border [0 0 0]'+dest);
  });
  object(links+contents.length,'/Type /Annot /Subtype /Link /Rect [370 5 470 31] /Border [0 0 0] /Dest [3 0 R /Fit]');
  const start=length;
  put('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
  offsets.slice(1).forEach(n=>put(String(n).padStart(10,'0')+' 00000 n \n'));
  put('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
  return new Blob(chunks,{type:'application/pdf'});
 }
 // Each vehicle selects its own lowest-error model within one report plot.
 function reportOptions(single,source=state){
  const values=(items)=>items.map(v=>[v,v]);
  const field=(key,label,options,initial)=>({key,label,options,initial:options.some(([v])=>v===initial)?initial:options[0][0]});
  const gas=(initial)=>field('p','Pollutant',values(ALL),initial);
  const pred=()=>field('method','Prediction',[['best','Best forecast (lowest RMSE)'],...Object.entries(EmissionRegression.labels)],'best');
  const stages=field('stage','Stage',[['1','Stage 1'],['2','Stage 2']],'1');stages.defaults=['1','2'];
  const item=(key,chapter,title,fields=[])=>({key,chapter,title,fields});
  const options=[item('overview',1,chaptersUI[1][1])];
  if(single)options.push(item('limits',2,titles.limits),item('pareto',2,titles.pareto),item('cycles',2,titles.cycles,[gas(source.phasePollutant)]));
  options.push(item('mass',3,titles.mass,[pred()]),item('grades',3,'CO₂ Grades',[stages,pred()]),item('shares',3,titles.shares));
  if(single){
   options.push(item('mileage',4,titles.mileage,[gas(source.mileagePollutant),pred()]));
   for(const id of ['temperature','humidity','pressure']){
    const k=id+'Environment',phases=[['p1','Urban'],['p2','Extra Urban'],...(id==='temperature'?[['mean','Mean']]:[])];
    options.push(item(id,4,titles[id],[gas(source[k+'Pollutant']||'CO'),field('phase','Cycle',phases,source[k+'Phase']),pred()]));
   }
   options.push(item('matrix',4,titles.matrix,[field('p','Pollutant',[['ALL','All pollutants'],...values(ALL)],source.matrixPollutant)]),
    item('trade',4,titles.trade,[field('x','X-axis pollutant',values(ALL),source.tradeX),field('y','Y-axis pollutant',values(ALL),source.tradeY)]),
    item('yearBox',4,titles.yearBox,[field('p','Pollutant',[['ALL','All regulated gases'],...values(ALL)],source.yearBoxPollutant)]));
   for(const k of distributionKeys)options.push(item(k,4,titles[k],[gas(source[k+'Pollutant'])]));
  }
  options.push(item('trend',5,titles.trend,[gas(source.trendPollutant),pred()]));
  return options;
 }
 function reportDefaultSelection(spec){
  return Object.fromEntries(spec.map(item=>[item.key,{enabled:true,fields:Object.fromEntries(item.fields.map(f=>[f.key,f.defaults||[f.initial]]))}]));
 }
 function reportPlan(single,selection){
  const chapters=[];
  const selected=(key)=>selection[key]?.enabled;
  const vals=(key,field)=>selection[key]?.fields[field]||[];
  const label=m=>m==='best'?'Best forecast':EmissionRegression.labels[m]||m;
  const versions=(key,build)=>vals(key,'method').map(m=>({...build(m),label:label(m)}));
  const pollutants=(key,build)=>vals(key,'p').map(p=>({title:p,plots:versions(key,m=>build(p,m))}));
  function add(number,key,groups){
   if(!selected(key)||!groups.length)return;
   let chapter=chapters.find(c=>c.number===number);
   if(!chapter){chapter={number,title:chaptersUI[number][1],groups:[]};chapters.push(chapter)}
   for(const group of groups)chapter.groups.push({...group,subtitle:titles[key]||(key==='grades'?titles['stage'+group.title.at(-1)]:key)});
  }
  if(single)add(2,'pareto',[{title:'',insights:list=>[exceedancePareto(list)]}]);
  if(single)add(2,'cycles',vals('cycles','p').map(p=>({title:p,plots:[{label:'Merged cycles',run:(r,list)=>r.thinBars('cycle',list,p)}]})));
  add(3,'mass',[{title:'CO₂ per kg',plots:versions('mass',m=>({options:{massForecast:m},run:(r,list)=>r.drawMass(r.chronological(list))}))}]);
  add(3,'grades',vals('grades','stage').map(stage=>({title:'Stage '+stage,plots:versions('grades',m=>({options:{gradeForecast:m},id:'gradeChart0Stage'+stage,run:(r,list)=>r.drawGrades(list)}))})));
  add(3,'shares',shareStages(!single).map(stage=>({title:stage?'Stage '+stage:'Share of graded tests',insights:(list,models)=>{
   const pages=[];for(let i=0;i<models.length;i+=3)pages.push(gradeShares(list,models.slice(i,i+3),stage));return pages;
  }})));
  add(5,'trend',pollutants('trend',(p,m)=>({options:{forecast:m,trendPollutant:p},run:(r,list)=>r.drawTrend(list)})));
  if(single){
   add(4,'mileage',pollutants('mileage',(p,m)=>({run:(r,list)=>r.scatterByVehicle('mileageRelation',r.chronological(list),p,v=>v.mileage,'Mileage (km)',m)})));
   for(const [key,a,b,unit] of [['temperature','temp1','temp2','°C'],['humidity','humidity1','humidity2','g/kg dry air'],['pressure','pressure1','pressure2','mbar']]){
    const id=key+'Environment';
    add(4,key,vals(key,'p').flatMap(p=>vals(key,'phase').map(phase=>({title:p+' / '+({p1:'Urban',p2:'Extra Urban',mean:'Mean'})[phase],plots:versions(key,m=>({options:{[id+'Pollutant']:p,[id+'Phase']:phase,[id+'Forecast']:m},run:(r,list)=>r.environmentChart(id,list,a,b,unit)}))}))));
   }
   add(4,'matrix',vals('matrix','p').map(p=>({title:p==='ALL'?'All pollutants':p+' + Environment',insights:list=>[correlations(list,p)]})));
   add(4,'trade',vals('trade','x').flatMap(x=>vals('trade','y').map(y=>({title:x+' vs '+y,insights:list=>[tradeData(list,x,y)]}))));
   add(4,'yearBox',vals('yearBox','p').map(p=>({title:p==='ALL'?'All regulated gases / Solar Hijri years':p+' / Solar Hijri years',insights:list=>[yearBoxData(list,p)]})));
   for(const [key,build] of [['change',changeData],['histogram',histogramData],['imr',imrData]])add(4,key,vals(key,'p').map(p=>({title:p,insights:list=>[build(list,p)]})));
  }
  return chapters.sort((a,b)=>a.number-b.number);
 }
 const reportChartDescriptions={
  overview:'Test outcomes and overall pass rate.',limits:'Measured emissions versus legal limits.',pareto:'Ranked frequency of emission limit exceedances.',
  cycles:'Compare emissions across driving cycles.',mass:'CO₂ emissions relative to vehicle mass.',grades:'Emission grades for each regulatory stage.',
  shares:'Percentage of tests in each grade.',mileage:'Relationship between mileage and emissions.',temperature:'Temperature and emission measurements by cycle.',
  humidity:'Absolute humidity and emissions.',pressure:'Barometric pressure and emissions.',matrix:'Pearson correlations across measured variables.',
  trade:'Paired emission measurements and legal limits.',yearBox:'Yearly spread, median and outliers.',change:'Screen for a shift in the emission level.',
  histogram:'Frequency distribution, density and normality.',imr:'Individual values and consecutive moving ranges.',trend:'Test sequence and forecast.'
 };
 function reportPreviewSample(key){
  const line=(d,c='#206c56')=>'<path d="'+d+'" stroke="'+c+'" stroke-width="2.1" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
  const rect=(x,y,w,h,c)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="2" fill="'+c+'"/>';
  const point=(x,y,c='#206c56')=>'<circle cx="'+x+'" cy="'+y+'" r="3" fill="'+c+'"/>';
  const axes='<path d="M22 13V100H242" stroke="#b6c8c0" fill="none"/>'+[30,52,75].map(y=>'<path d="M22 '+y+'H242" stroke="#e9efec"/>').join('');
  const series=[[30,70],[57,56],[84,65],[111,43],[138,55],[165,34],[192,42],[219,28]];
  const trend=line('M'+series.map(p=>p.join(' ')).join('L'))+series.map(p=>point(...p)).join('');
  let body=axes;
  if(key==='overview')body=[0,1,2].map((i)=>rect(13+i*81,34,72,48,['#e2efe9','#dbf0e2','#f4e3e3'][i])+'<path d="M'+(26+i*81)+' 48h39m-39 17h24" stroke="#78998a" stroke-width="3"/>').join('');
  else if(key==='limits'||key==='matrix')body=Array.from({length:5},(_,i)=>Array.from({length:5},(_,j)=>rect(36+j*36,9+i*19,33,16,['#dbeee2','#f8e7c9','#f0cdd1','#a8d7c6','#5b9c84'][(i*3+j*2)%5])).join('')).join('');
  else if(key==='histogram')body+=[13,32,55,78,66,34,14,7].map((h,i)=>rect(28+i*26,100-h,23,h,i<5?'#5c9b81':'#c97983')).join('')+line('M28 93Q58 75 82 44T130 22Q165 35 191 80T236 97','#397fb5');
  else if(key==='yearBox')body+=[0,1,2,3].map((i)=>{const x=43+i*49,y=33+i%2*13;return line('M'+x+' '+(y-12)+'V'+(y+52),'#5f8575')+rect(x-9,y,18,31,['#8ab8a4','#83b2cd'][i%2])+line('M'+(x-9)+' '+(y+15)+'h18','#356452')}).join('');
  else if(key==='trade'||['mileage','temperature','humidity','pressure'].includes(key))body+=series.flatMap(([x,y],i)=>[point(x,y,i%2?'#397fb5':'#206c56'),point(x+8,y+13-(i%3)*7,i%2?'#206c56':'#397fb5')]).join('')+(key==='trade'?'<path d="M22 42H242M163 13V100" stroke="#bd6572" stroke-dasharray="4 3"/>':line('M28 78L229 25','#d28743'));
  else if(key==='pareto'||key==='cycles')body+=[75,58,43,32,21,14].map((h,i)=>rect(29+i*35,100-h,25,h,['#5c9b81','#83b2cd','#d8a364'][key==='cycles'?i%3:0])).join('')+(key==='pareto'?line('M42 67L77 46L112 32L147 22L182 17L217 13','#315e7c'):'');
  else if(key==='shares')body=[0,1,2].map(i=>rect(23,18+i*31,65+i*10,19,'#79b69a')+rect(88+i*10,18+i*31,73-i*8,19,'#91b6d2')+rect(161+i*2,18+i*31,78-i*2,19,'#d7a56b')).join('');
  else if(key==='imr')body='<path d="M22 8V48H242M22 61V101H242M22 19H242M22 72H242" stroke="#b6c8c0" fill="none"/>'+line('M28 35L58 26L89 33L120 17L151 31L183 23L231 30')+line('M28 94L58 80L89 91L120 68L151 92L183 83L231 94','#397fb5');
  else if(key==='change')body+=line('M28 76L57 70L84 77L111 72L138 38L165 45L192 34L231 40')+'<path d="M128 13V100" stroke="#c47c26" stroke-dasharray="3 3"/>';
  else body+=trend;
  return '<svg viewBox="0 0 256 112" role="img" aria-label="Illustrative chart sample" xmlns="http://www.w3.org/2000/svg">'+body+'</svg>';
 }
 function reportPreviewImage(item,entry,list,source){
  const single=source.vehicles.size===1;
  const fields=Object.fromEntries(item.fields.map(f=>[f.key,[entry.fields[f.key]?.[0]||f.initial]]));
  const models=[...source.vehicles],images=[];
  const canvas=document.createElement('canvas'),w=700,h=355;
  function capture(paint,height=h){
   canvas.width=w;canvas.height=height;
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('Preview unavailable');
   ctx.fillStyle='#fff';ctx.fillRect(0,0,w,height);paint(ctx,w,height);images.push(canvas.toDataURL('image/png'));
  }
  function text(ctx,value,x,y,size=14,color='#315e50'){
   ctx.font=size+'px "Times New Roman", serif';ctx.fillStyle=color;ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(String(value),x,y);
  }
  try{
   if(item.key==='overview')capture(ctx=>{
    const stats=metrics(list);stats.forEach(([label,value],i)=>{const x=22+(i%3)*223,y=25+Math.floor(i/3)*151;ctx.fillStyle=['#edf5f2','#e1f4eb','#fbecee','#eff2f5','#e7f2f7'][i];ctx.fillRect(x,y,210,132);text(ctx,label,x+14,y+29,17);text(ctx,value,x+14,y+82,32)});
   },330);
   else if(item.key==='limits')capture(ctx=>{
    const d=complianceData(list);if(!d.rows.length)throw Error('No results');
    const rows=d.rows.slice(0,6);text(ctx,'Test ID',13,26);GAS.forEach((p,i)=>text(ctx,p,153+i*135,26));
    rows.forEach((row,i)=>{const y=45+i*46;text(ctx,list[i].id,13,y+19,13);row.forEach((cell,j)=>{const x=143+j*135;ctx.fillStyle=({ok:'#dceee2',near:'#f9edcf',over:'#f5d9de',unknown:'#eef1ef'})[cell.cls]||'#eef1ef';ctx.fillRect(x,y,126,40);text(ctx,cell.actual,x+8,y+20,14)})});
   });
   else{
    const groups=reportPlan(single,{[item.key]:{enabled:true,fields}}).flatMap(c=>c.groups);
    const group=groups[0];if(!group)throw Error('No preview');
    if(group.insights){
     const visuals=group.insights(list,models).filter(Boolean);
     if(!visuals.length)throw Error('Insufficient data');
     const d=visuals[0];
     if(d.kind==='imr')capture((ctx,w,h)=>{const gap=9,panel=(h-gap)/2;for(const [i,part] of ['I','MR'].entries()){ctx.save();ctx.translate(0,i*(panel+gap));paintInsight(ctx,{...d,part},w,panel,false);ctx.restore()}},530);
     else capture((ctx,w,h)=>paintInsight(ctx,d,w,h,false),d.kind==='matrix'?Math.max(330,64+d.labels.length*39):d.kind==='shares'?Math.max(300,148+d.rows.length*80):h);
    }else{
     const plot=group.plots[0],frame={id:plot.id,notes:[]};
     plot.run(chartRenderer({...source,vehicles:new Set(models),...plot.options},frame),list);
     if(!frame.config||!window.Chart)throw Error('Insufficient data');
     canvas.width=w;canvas.height=h;
     const config=frame.config;Object.assign(config.options,{responsive:false,animation:false,events:[],devicePixelRatio:1});
     const chart=new Chart(canvas,config);
     try{images.push(canvas.toDataURL('image/png'))}finally{chart.destroy()}
    }
   }
   if(!images.length)throw Error('No preview');
   return {markup:images.map(src=>'<img alt="'+esc(item.title)+' preview" src="'+src+'">').join(''),sample:false};
  }catch(e){return {markup:reportPreviewSample(item.key),sample:true}}
  finally{canvas.width=canvas.height=1}
 }
 function chooseReport(list,source){
  document.getElementById('reportOptionsDialog')?.remove();
  const spec=reportOptions(source.vehicles.size===1,source),selection=reportDefaultSelection(spec);
  const dialog=document.createElement('dialog');dialog.id='reportOptionsDialog';dialog.setAttribute('aria-labelledby','reportOptionsTitle');
  dialog.innerHTML='<form class="report-options-form"><header class="report-options-head"><div><h3 id="reportOptionsTitle">Configure PDF report</h3><p>Choose charts and the dropdown values to include.</p></div><button type="button" class="insight-dialog-close" aria-label="Close">×</button></header><div class="report-options-tools"><button type="button" data-bulk="current">Current selections</button><button type="button" data-bulk="all">Select all charts</button><button type="button" data-bulk="none">Clear all</button></div><div class="report-options-layout"><nav class="report-options-nav" aria-label="Report sections"></nav><div class="report-options-body"></div></div><footer class="report-options-footer"><div class="report-options-count" aria-live="polite"></div><button type="button" class="btn" data-cancel>Cancel</button><button type="submit" class="btn primary">Download PDF</button></footer></form>';
  const form=dialog.querySelector('form'),body=dialog.querySelector('.report-options-body'),count=dialog.querySelector('.report-options-count'),submit=dialog.querySelector('[type=submit]');
  const fields=(item)=>item.fields.map(f=>'<fieldset data-field="'+f.key+'"><legend>'+esc(f.label)+'</legend><div class="report-option-values">'+f.options.map(([value,label])=>'<label class="report-choice"><input type="checkbox" value="'+esc(value)+'" '+(selection[item.key].fields[f.key].includes(value)?'checked':'')+'><span>'+esc(label)+'</span></label>').join('')+'</div><button type="button" class="report-field-all">All / none</button></fieldset>').join('');
  const chapters=[1,2,3,4,5].filter(n=>spec.some(item=>item.chapter===n));
  const nav=dialog.querySelector('.report-options-nav');
  nav.innerHTML='<div class="report-nav-title">REPORT SECTIONS</div>'+chapters.map(n=>'<button type="button" class="report-nav-item" data-section="'+n+'">'+chapterIcon(n)+'<span>'+esc(chaptersUI[n][0])+'<small>'+spec.filter(item=>item.chapter===n).length+' items</small></span><i class="report-nav-count"></i></button>').join('');
  body.innerHTML=chapters.map(chapter=>{
   const items=spec.filter(x=>x.chapter===chapter);if(!items.length)return '';
   return '<section class="report-options-chapter" data-section="'+chapter+'" id="reportExportChapter'+chapter+'"><h4>'+chapterIcon(chapter)+'<span>'+esc(chaptersUI[chapter][0])+'</span><small>'+items.length+' items</small></h4><div class="report-chapter-cards">'+items.map(item=>'<article class="report-option-card" data-key="'+item.key+'"><header class="report-option-header"><label class="report-chart-toggle"><input type="checkbox" class="report-chart-check" checked><span>'+esc(item.title)+'</span></label><p class="report-chart-desc">'+esc(reportChartDescriptions[item.key]||'')+'</p></header><div class="report-option-main"><div class="report-option-visual"><div class="report-thumb" aria-label="Chart preview"><div class="report-thumb-media">'+reportPreviewSample(item.key)+'</div><span class="report-thumb-label is-sample">Illustrative sample</span></div><div class="report-badges"></div></div><div class="report-option-info">'+(item.fields.length?'<div class="report-option-fields">'+fields(item)+'</div>':'<p class="report-no-options">No additional settings required.</p>')+'</div></div></article>').join('')+'</div></section>';
  }).join('');
  const previewCache=new Map(),previewQueue=new Map();let previewScheduled=false;
  function queuePreview(item,entry,card){
   const signature=JSON.stringify(item.fields.map(f=>entry.fields[f.key]?.[0]||f.initial));
   const previous=previewCache.get(item.key);if(previous===signature){previewQueue.delete(item.key);return}
   previewQueue.set(item.key,{item,entry:{fields:structuredClone(entry.fields)},card,signature});
   if(!previewScheduled){previewScheduled=true;requestAnimationFrame(flushPreview)}
  }
  function flushPreview(){
   previewScheduled=false;if(!dialog.open){previewQueue.clear();return}
   const next=previewQueue.entries().next().value;if(!next)return;
   const [key,job]=next;previewQueue.delete(key);
   const p=reportPreviewImage(job.item,job.entry,list,source);
   if(job.card.isConnected){
    job.card.querySelector('.report-thumb-media').innerHTML=p.markup;
    const label=job.card.querySelector('.report-thumb-label');label.textContent=p.sample?'Illustrative sample':'Data preview';label.classList.toggle('is-sample',p.sample);
    previewCache.set(key,job.signature);
   }
   if(previewQueue.size){previewScheduled=true;requestAnimationFrame(flushPreview)}
  }
  function sync(){
   let n=0,invalid=false;
   for(const item of spec){
    const card=body.querySelector('[data-key="'+item.key+'"]'),enabled=card.querySelector('.report-chart-check').checked;
    selection[item.key].enabled=enabled;
    card.classList.toggle('is-disabled',!enabled);
    for(const f of item.fields){
     const field=card.querySelector('[data-field="'+f.key+'"]');field.disabled=!enabled;
     const checked=[...field.querySelectorAll('input:checked')].map(e=>e.value);selection[item.key].fields[f.key]=checked;
     if(enabled&&!checked.length)invalid=true;
    }
    const badges=card.querySelector('.report-badges');
    badges.innerHTML=item.fields.map(f=>{const values=selection[item.key].fields[f.key];const labels=values.map(v=>f.options.find(([k])=>k===v)?.[1]||v);const label=f.key==='method'&&values[0]==='best'?'Best forecast':labels[0]||'None';return '<span class="report-badge">'+esc(f.label)+': '+esc(label)+(labels.length>1?' +'+(labels.length-1):'')+'</span>'}).join('');
    if(enabled){n++;queuePreview(item,selection[item.key],card)}
   }
   for(const chapter of chapters){
    const members=spec.filter(x=>x.chapter===chapter),enabled=members.filter(x=>selection[x.key].enabled).length;
    nav.querySelector('[data-section="'+chapter+'"] .report-nav-count').textContent=enabled+'/'+members.length;
   }
   count.textContent=invalid?'Choose at least one value for each selected field.':n+' of '+spec.length+' items selected';
   submit.disabled=invalid||!n;
  }
  function syncChapter(){
   const top=body.getBoundingClientRect().top+36;
   const active=chapters.filter(n=>body.querySelector('#reportExportChapter'+n).getBoundingClientRect().top<=top).at(-1)||chapters[0];
   nav.querySelectorAll('.report-nav-item').forEach(button=>button.classList.toggle('is-active',Number(button.dataset.section)===active));
  }
  nav.addEventListener('click',e=>{
   const button=e.target.closest('.report-nav-item');if(!button)return;
   const section=body.querySelector('#reportExportChapter'+button.dataset.section);
   body.scrollTo({top:body.scrollTop+section.getBoundingClientRect().top-body.getBoundingClientRect().top-10,behavior:'smooth'});
  });
  body.addEventListener('scroll',syncChapter,{passive:true});
  dialog.querySelector('.insight-dialog-close').onclick=()=>dialog.close();
  dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();
  form.addEventListener('change',sync);
  form.addEventListener('click',e=>{
   const all=e.target.closest('.report-field-all');
   if(all){const boxes=[...all.closest('fieldset').querySelectorAll('input')],on=boxes.some(b=>!b.checked);boxes.forEach(b=>b.checked=on);sync();return}
   const bulk=e.target.closest('[data-bulk]')?.dataset.bulk;if(!bulk)return;
   for(const item of spec){
    const card=body.querySelector('[data-key="'+item.key+'"]');card.querySelector('.report-chart-check').checked=bulk!=='none';
    if(bulk==='current')for(const f of item.fields)card.querySelectorAll('[data-field="'+f.key+'"] input').forEach(b=>b.checked=(f.defaults||[f.initial]).includes(b.value));
   }sync();
  });
  document.body.append(dialog);sync();
  return new Promise(resolve=>{
   let result=null;
   form.onsubmit=e=>{e.preventDefault();sync();if(submit.disabled)return;result=structuredClone(selection);dialog.close()};
   dialog.addEventListener('close',()=>{dialog.remove();resolve(result)},{once:true});
   dialog.showModal();sync();syncChapter();
  });
 }
 let exporting=false;
 function mobileReport(){
  return !!(window.matchMedia?.('(pointer: coarse), (max-width: 760px)').matches||
   /Android|iPhone|iPad|iPod/i.test(window.navigator?.userAgent||'')||window.navigator?.maxTouchPoints>1);
 }
 function deliverReport(blob,filename){
  const download=document.createElement('a'),url=URL.createObjectURL(blob);
  download.href=url;download.download=filename;download.style.display='none';
  document.body.append(download);
  try{download.click()}finally{download.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
 }
 // Do not keep a browser-backed canvas snapshot for every page on mobile.
 async function encodeReportPage(canvas,ctx,mobile){
  const quality=mobile ? .86 : .91;
  try{
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
   if(blob?.size&&blob.type==='image/jpeg'){
    const bytes=mobile?new Uint8Array(await blob.arrayBuffer()):blob;
    if(!mobile||bytes[0]===255&&bytes[1]===216)return {bytes,filter:'DCTDecode'};
   }
  }catch(e){/* Some WebKit versions reject the asynchronous encoder. */}
  try{
   const url=canvas.toDataURL('image/jpeg',quality);
   if(url.startsWith('data:image/jpeg;base64,')){
    const raw=atob(url.slice(url.indexOf(',')+1));
    if(raw.charCodeAt(0)===255&&raw.charCodeAt(1)===216){
     const bytes=new Uint8Array(raw.length);
     for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
     return {bytes,filter:'DCTDecode'};
    }
   }
  }catch(e){/* Fall back to PDF-native lossless compression below. */}
  // Read small strips and compress RGB directly, bypassing both JPEG encoders.
  if(typeof CompressionStream==='undefined')throw Error('Image encoding unavailable. Please open this page in an updated browser.');
  let y=0;
  const stream=new ReadableStream({
   pull(controller){
    if(y>=canvas.height){controller.close();return}
    const h=Math.min(48,canvas.height-y);
    const pixels=ctx.getImageData(0,y,canvas.width,h).data;
    const rgb=new Uint8Array(canvas.width*h*3);
    for(let i=0,j=0;i<pixels.length;i+=4){
     rgb[j++]=pixels[i];rgb[j++]=pixels[i+1];rgb[j++]=pixels[i+2];
    }
    y+=h;controller.enqueue(rgb);
   }
  });
  const compressed=stream.pipeThrough(new CompressionStream('deflate'));
  return {bytes:new Uint8Array(await new Response(compressed).arrayBuffer()),filter:'FlateDecode'};
 }
 async function exportResults(list,selection,source,progress=()=>{}){
  if(!window.Chart)throw Error('Chart library unavailable. Please reload.');
  const contents=[];
  const root=$('dashboardPanel'),models=[...source.vehicles],single=models.length===1;
  const pages=[null],sheet=document.createElement('canvas'),W=1414,H=1000;
  const mobile=mobileReport(),scale=mobile?1:2;
  const target=document.createElement('canvas');
  try{
  sheet.width=Math.round(W*scale);sheet.height=Math.round(H*scale);
  const ctx=sheet.getContext('2d',{alpha:false});
  if(!ctx)throw Error('Insufficient memory for the report. Try a shorter date range.');
  ctx.scale(sheet.width/W,sheet.height/H);
  const ink='#183c40',green='#136b54',muted='#526c70',pale='#edf5f2',red='#a6343e';
  const date=new Date().toLocaleDateString('en-CA');
  const dates=list.map(r=>r.date).filter(Boolean).sort();
  const range=(source.from||dates[0]||'—')+'  –  '+(source.to||dates.at(-1)||'—');
  const name=models.join('   /   ');
  function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
  function write(value,x,y,size=17,color=ink,bold=false,max=900,align='left'){
   ctx.fillStyle=color;ctx.textAlign=align;ctx.font=(bold?'bold ':'')+size+'px Arial, sans-serif';
   ctx.fillText(String(value),x,y,max);
  }
  const palette=['#176653','#256580','#675590','#915b20','#106e76'];
  const pad=n=>String(n).padStart(2,'0');
  // Stroked 24-unit symbols keep the chapter key consistent in all viewers.
  function icon(title,x,y,size,color){
   const paths=[
    ['Pareto','M3 20V9H6V20Z M11 20V13H14V20Z M19 20V17H22V20Z M3 6L12 3L22 2'],
    ['Distribution','M3 5H21V10H3Z M3 14H21V19H3Z M10 5V10 M16 14V19'],
    ['Matrix','M3 3H21V21H3Z M9 3V21 M15 3V21 M3 9H21 M3 15H21'],
    ['cycles','M4 20V12H7V20Z M11 20V4H14V20Z M18 20V8H21V20Z'],
    ['Mass','M5 8H19L22 21H2Z M9 5A3 3 0 1 1 15 5A3 3 0 1 1 9 5 M9 14H15'],
    ['Grades','M3 4H21L18 8H3Z M3 11H16L13 15H3Z M3 18H11L9 21H3Z'],
    ['trend','M3 3V21H22 M6 16L11 10L15 13L22 5 M16 5H22V11'],
    ['Mileage','M3 18A10 10 0 1 1 21 18Z M12 15L17 9 M6 12H7 M12 6V7'],
    ['Mean','M2 12H6L10 4L14 20L18 12H22'],
    ['Temperature','M9 14V5A3 3 0 0 1 15 5V14A5 5 0 1 1 9 14 M12 17V9 M18 5H21 M18 9H20'],
    ['humidity','M12 2C10 6 4 11 4 15A8 8 0 0 0 20 15C20 11 14 6 12 2Z M8 15Q8 18 11 19'],
    ['pressure','M2 8H15A3 3 0 1 0 12 5 M2 12H20A2 2 0 1 1 18 14 M4 16H11A3 3 0 1 1 8 19'],
    ['','M6 4H3V22H21V4H18 M8 2H16V6H8Z M7 12L11 16L17 10']
   ];
   ctx.save();ctx.translate(x,y);ctx.scale(size/24,size/24);
   ctx.strokeStyle=color;ctx.lineWidth=1.8;ctx.lineCap='round';ctx.lineJoin='round';
   ctx.stroke(new Path2D(chaptersUI.find(c=>c&&c[1]===title)?.[2]||paths.find(([key])=>title.includes(key))[1]));ctx.restore();
  }
  function start(title,chapter=1,tag=''){
   const accent=palette[chapter%palette.length];
   rect(0,0,W,H,'white');rect(0,0,W,7,accent);
   rect(50,29,66,66,accent);icon(title,65,44,36,'white');
   write('BAMCO    /    EMISSION TEST ENGINEERING     •     '+(state.preview?'SAMPLE DATA':chaptersUI[chapter][0].toUpperCase()),139,49,15,accent,true);
   write(title,138,91,34,ink,true,865);
   write(tag,1364,84,29,accent,true,340,'right');
   write(name,50,136,18,ink,true,890);
   write(range+'    ·    Solar Hijri',1364,136,17,muted,false,400,'right');
   rect(50,154,1314,2,'#d7e5df');
  }
  async function finish(index=pages.length){
   if(index){
    rect(50,945,1314,2,'#d7e5df');
    write('BAM Automotive    /    '+date,50,978,16,muted);
    write('Contents   ↗',706,978,16,green,true,200,'center');
    write('PAGE   '+pad(index+1),1364,978,16,green,true,160,'right');
   }
   if(mobile&&index%4===0)await new Promise(resolve=>setTimeout(resolve,0));
   try{pages[index]=await encodeReportPage(sheet,ctx,mobile)}
   catch(error){throw Error('Page '+(index+1)+': '+error.message)}
  }
  const status=r=>window.EmissionRegisterMath?.result(r)||'Not assessed';
  const count=rows=>{
   const outcomes=rows.map(status),passed=outcomes.filter(v=>v==='Pass').length,failed=outcomes.filter(v=>v==='Fail').length;
   return [rows.length,passed,failed,rows.length-passed-failed];
  };
  const labels=['Total tests','Passed','Failed','Unknown'],colors=[ink,green,red,muted];
  function face(key,x,y,size=36){
   const color=colors[key];
   ctx.save();ctx.translate(x-size/2,y-size/2);ctx.scale(size/40,size/40);
   ctx.strokeStyle=color;ctx.lineWidth=2.2;ctx.lineCap='round';
   const circle=(cx,cy,r)=>{ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fill()};
   ctx.fillStyle=['', '#e1f4eb','#ffe5e6','#e9eef2'][key];
   circle(20,20,17);ctx.stroke();ctx.fillStyle=color;
   if(key===3){
    ctx.stroke(new Path2D('M14 15a6 6 0 1 1 9 5q-3 1-3 4'));circle(20,29,1.7);
   }else{
    circle(14,key===1?16:18,1.8);circle(26,key===1?16:18,1.8);
    ctx.stroke(new Path2D(key===1?'M11 23Q20 34 29 23':'M11 14L16 15 M24 15L29 14 M12 29Q19 21 26 29'));
    if(key===2)ctx.fill(new Path2D('M29 20Q23 29 29 29Q35 29 29 20Z'));
   }
   ctx.restore();
  }
  async function introduction(number,entry,sections,description){
   const accent=palette[number%palette.length];
   rect(0,0,W,H,'white');rect(0,0,W,340,'#102e3b');rect(0,0,18,340,accent);
   write('BAMCO     /     EMISSION TEST ENGINEERING',60,68,18,'#8ee1c2',true);
   write(chaptersUI[number][0].toUpperCase(),60,148,23,'#b3d4d7',true);
   write(entry.title,57,232,55,'white',true,1080);
   write(description,60,294,21,'#c7dde1',false,1090);
   rect(1180,94,152,152,accent);icon(entry.title,1211,125,90,'white');
   write(name,58,397,24,ink,true,835);
   write(range+'    ·    Solar Hijri',1355,397,18,muted,false,420,'right');
   rect(58,425,1298,2,'#d7e5df');
   if(number===1){
    write('Key Performance Indicators     /     '+list.length+' Total Tests',58,500,29,ink,true);
    const totals=count(list);
    for(let i=1;i<=3;i++){
     const x=58+(i-1)*436;
     rect(x,543,416,158,pale);face(i,x+68,622,78);
     write(labels[i],x+135,604,22,colors[i],true);
     write(totals[i],x+135,663,44,ink,true);
    }
    const stats=metrics(list);
    write('Pass Rate    '+stats[4][1],58,791,24,ink,true,1280);
    write('Pass rate excludes unassessed tests.',58,845,19,muted,false,1290);
   }else{
    write('In this chapter',58,485,26,ink,true);
    write(sections.reduce((sum,row)=>sum+row.count,0)+' CHARTS',1355,485,17,accent,true,230,'right');
    sections.forEach(({title,page},i)=>{
     const x=58+(i%2)*656,y=515+Math.floor(i/2)*51;
     rect(x,y,638,44,'#eff5f5');rect(x,y,5,44,accent);
     write(title,x+22,y+29,18,ink,true,489);
     write('p. '+pad(page),x+614,y+29,17,accent,true,105,'right');
    });
   }
   await finish(entry.page-1);
  }
  const descriptions=[null,null,
   'Review test outcomes, limit exceedances by pollutant and emissions by driving cycle.',
   'Compare mass-normalized CO₂, grade trends and grade shares for both stages.',
   'Explore emission relationships, yearly distributions, change points and statistical control.',
   'Each forecast uses the model with the lowest rolling RMSE for that vehicle and pollutant.'];
  const snapshot={...source,vehicles:new Set(models)};
  if(selection.overview?.enabled){
   const overview={number:1,title:chaptersUI[1][1],page:pages.length+1};contents.push(overview);
   await introduction(1,overview,[],'Review outcomes and the pass rate for the selected records.');
  }
  const includeLimits=single&&selection.limits?.enabled;
  const compliance={number:2,title:chaptersUI[2][1],page:pages.length+1};
  if(includeLimits){contents.push(compliance);pages.push(null)}
  if(includeLimits||!single&&selection.overview?.enabled){
  start(single?chaptersUI[2][1]:chaptersUI[1][1],single?2:1);
  count(list).forEach((value,i)=>{
   const x=50+i*332;
   rect(x,190,318,94,[pale,'#e1f4eb','#fbecee','#eff2f5'][i]);
   write(labels[i],x+16,220,17,colors[i],true);
   write(value,x+16,267,34,colors[i],true);
  });
  const matrix=single?complianceData(list):null;
  let y=332;
  function heading(){
   write(single?titles.limits:'Results by vehicle',50,y,22,ink,true);
   y+=18;
   rect(50,y,1314,42,ink);
   const columnLabels=single?['','','',...GAS.map(p=>p+' (g/km)')]:['Commercial Name',...labels];
   const columns=single?[65,394,535,714,900,1086,1272]:[65,600,820,1040,1260];
   columnLabels.forEach((v,i)=>write(v,columns[i],y+27,16,'white',true,300,i?'center':'left'));
   y+=44;
   if(single){
    rect(50,y,1314,30,'#deebe6');
    ['Test ID','Test Date','Result'].forEach((v,i)=>write(v,columns[i],y+20,16,ink,true,180,i?'center':'left'));
    matrix.headers.forEach((h,i)=>write(h,714+i*186,y+20,16,ink,true,170,'center'));
    y+=32;
   }
  }
  heading();
  const items=single?list:models;
  for(const [index,r] of items.entries()){
   if(y+54>902){await finish();start(single?chaptersUI[2][1]:chaptersUI[1][1],single?2:1,'Continued');y=210;heading()}
   rect(50,y,1314,52,index%2?'#f4f7f6':'#fafcfb');
   if(single){
    write(r.id,65,y+32,16,ink,true,252);
    write(r.date||'—',394,y+32,17,ink,false,125,'center');
    const v=status(r),key=v==='Pass'?1:v==='Fail'?2:3;
    face(key,535,y+26,38);
    GAS.forEach((p,i)=>{
     const c=matrix.rows[index][i],x=714+i*186;
     const [bg,fg]=({ok:['#def2e6',green],near:['#fff0c9','#815400'],over:['#f8d9da',red],unknown:['#eef2ef',muted]})[c.cls];
     rect(x-90,y,180,52,bg);
     write(c.actual,x,y+(c.label||c.local?18:32),16,fg,true,170,'center');
     write([c.label,c.local].filter(Boolean).join(' · '),x,y+35,14,fg,false,170,'center');
     if(c.pct!=null){
      rect(x-72,y+42,144,4,'#cbd7d4');
      const width=c.width*1.44;
      rect(c.pct>0?x:x-width,y+42,width,4,fg);
      rect(x-1,y+39,2,10,ink);
     }
    });
   }else{
    write(r,60,y+33,18,ink,true,325);
    count(list.filter(row=>row.model===r)).forEach((v,i)=>write(v,600+i*220,y+33,19,colors[i],true,110,'center'));
   }
   y+=54;
  }
  write(single?'↓ Below limit    |    ↑ Above limit    |    Amber = within 20% below or at limit. Result follows the Test Register.':'Results follow the Test Register. Each vehicle uses its own test sequence.',50,y+30,16,muted);
  await finish();
  }
  const chapters=reportPlan(single,selection),total=chapters.reduce((n,c)=>n+c.groups.length,0);
  let done=0;
  for(const [index,chapter] of chapters.entries()){
   const number=chapter.number,accent=palette[number%palette.length];
   const sections=number===2&&includeLimits?[{title:titles.limits,page:compliance.page+1,count:0}]:[];
   const entry=number===2&&includeLimits?compliance:{number,title:chapter.title,page:pages.length+1};
   for(const group of chapter.groups){
    if(group.insights){
     const visuals=group.insights(list,models).filter(Boolean);
     if(visuals.length){
      if(!sections.length){contents.push(entry);pages.push(null)}
      const section=sections.find(row=>row.title===group.subtitle);
      if(section)section.count+=visuals.length;
      else sections.push({title:group.subtitle,page:pages.length+1,count:visuals.length});
      for(const visual of visuals){
       start(group.subtitle,number,group.title);
       ctx.save();ctx.translate(50,175);
       if(visual.kind==='histogram'){
        paintInsight(ctx,visual,1314,674,true);paintResultNote(ctx,normalityNote(visual),1,686,1312,51);
       }else if(visual.kind==='imr'){
        // Identical panel renderer for screen and PDF; keep both on one report page.
        const panelHeight=350,gap=20;
        for(const [i,part] of ['I','MR'].entries()){
         ctx.save();ctx.translate(0,i*(panelHeight+gap));
         paintInsight(ctx,{...visual,part},1314,panelHeight,true);ctx.restore();
        }
       }else paintInsight(ctx,visual,1314,742,true);
       ctx.restore();
       await finish();
      }
     }
     if(!visuals.length){
      if(!sections.length){entry.page=pages.length+1;contents.push(entry);pages.push(null)}
      if(!sections.some(r=>r.title===group.subtitle))sections.push({title:group.subtitle,page:pages.length+1,count:0});
      start(group.subtitle,number,group.title);write('Insufficient data for the selected chart options.',70,240,23,muted);await finish();
     }
     progress(Math.round(++done/total*100));
     continue;
    }
    const frames=group.plots.map(plot=>{
     const frame={id:plot.id,notes:[]};
     plot.run(chartRenderer({...snapshot,...plot.options},frame),list);
     if(plot.label==='Best forecast'){
      const winners=frame.notes.map(n=>n.method).filter(Boolean);
      plot.label=!winners.length?'Observed data':winners.length===1&&frame.notes.length===1?EmissionRegression.labels[winners[0]]:'Best forecast per vehicle';
     }
     return {...frame,plot};
    }).filter(frame=>frame.config);
    if(!frames.length){
     if(!sections.length){entry.page=pages.length+1;contents.push(entry);pages.push(null)}
     if(!sections.some(r=>r.title===group.subtitle))sections.push({title:group.subtitle,page:pages.length+1,count:0});
     start(group.subtitle,number,group.title);write('Insufficient data for the selected chart options.',70,240,23,muted);await finish();
     progress(Math.round(++done/total*100));continue;
    }
    if(!sections.length){
     contents.push(entry);
     pages.push(null); // Reserve the opener until the section page numbers are known.
    }
    const existing=sections.find(row=>row.title===group.subtitle);
    if(existing)existing.count+=frames.length;
    else sections.push({title:group.subtitle,page:pages.length+1,count:frames.length});
    const perPage=models.length<=2?2:1;
    for(let offset=0;offset<frames.length;offset+=perPage){
     const plots=frames.slice(offset,offset+perPage).map(frame=>frame.plot);
     start(group.subtitle,number,group.title);
     const slot=Math.floor(774/plots.length);
     let overflow=[];
     for(const [i,plot] of plots.entries()){
      const top=172+i*slot;
      const frame=frames[offset+i];
      rect(50,top,268,slot-14,'#eff5f5');rect(50,top,5,slot-14,accent);
      write(plot.label,72,top+49,20,ink,true,225);
      const lines=frame.notes;
      const available=Math.floor((slot-94)/110);
      const limit=lines.length>available?available-1:available;
      lines.slice(0,limit).forEach(({kind,vehicle,r,comparison:c,method,error},j)=>{
       const y=top+92+j*110;
       const {color,label}=noteIcons[kind];
       const model=single?'':vehicle+'    /    ';
       paintResultSurface(ctx,kind,62,y-14,244,c?107:59);
       write(model+(r!=null?'r = '+r:'Pearson r unavailable'),75,y+5,16,ink,false,220);
       paintNoteIcon(ctx,kind,82,y+28,20);
       write(label,98,y+34,16,color,false,199);
       if(c){
        paintNoteIcon(ctx,c.best.length?'best':'unavailable',82,y+50,19);
        write(c.best.length>1&&method?'Tie · Selected: '+shortMethods[method]:bestLabel(c),98,y+55,15,ink,true,199);
        if(c.count)Object.entries(shortMethods).forEach(([key,name],i)=>{
         const x=71+114*(i%2),yy=y+71+16*Math.floor(i/2),won=c.best.includes(key);if(won)rect(x-2,yy-12,112,15,'#dcefe4');write(name+': '+(c.reasons[key]?'N/A':scoreText(c.scores[key])),x,yy,13,won?'#007643':muted,won,108);
        });
       }
      });
      if(lines.length>limit){
       write('More results on next page',72,top+105+limit*110,15,muted,false,224);
       overflow.push(...lines.slice(limit).map(({kind,text,comparison:c,error,method})=>({kind,text:plot.label+'    /    '+text+(c?'    /    '+bestLabel(c)+'    /    '+(error||'RMSE '+scoreText(c.scores[method])):'')})));
      }
      if(!lines.length)write('Test sequence',72,top+113,16,muted);
      const h=slot-22;
      {
       target.width=1030;target.height=h;
       const config=frame.config;
       Object.assign(config.options,{responsive:false,animation:false,events:[],devicePixelRatio:scale});
       const copy=new Chart(target,config);
       try{ctx.drawImage(target,334,top+3,1030,h)}finally{copy.destroy()}
      }
     }
     await finish();
     while(overflow.length){
      start(group.subtitle,number,group.title);
      overflow.splice(0,25).forEach(({kind,text},i)=>{
       paintNoteIcon(ctx,kind,60,197+i*28,21);
       write(text,78,203+i*28,17,ink,true,1275);
      });
      await finish();
     }
    }
    progress(Math.round(++done/total*100));
   }
   if(sections.length)await introduction(number,entry,sections,descriptions[number]);
  }
  if(includeLimits&&!chapters.some(c=>c.number===2))await introduction(2,compliance,[{title:titles.limits,page:compliance.page+1,count:0}],descriptions[2]);
  if(!contents.length||pages.some(p=>!p)&&pages.slice(1).some(p=>!p))throw Error('No report pages available for the selected options.');
  target.width=target.height=1;
  // The cover doubles as a linked chapter directory.
  rect(0,0,W,H,'#f6f9f8');rect(0,0,592,H,'#102e3b');
  rect(0,0,592,9,'#52d3ab');
  write('BAMCO',54,85,32,'white',true);
  write('ENGINEERING    /    '+(state.preview?'SAMPLE DATA':date),55,122,16,'#9cc9c8',true);
  // A continuous contour motif, independent of the test data.
  ctx.save();ctx.beginPath();ctx.rect(0,140,592,218);ctx.clip();
  for(let j=0;j<20;j++){
   ctx.beginPath();ctx.moveTo(-20,283+j*3);
   ctx.bezierCurveTo(172,318-j*8,253,86+j*13,397,220+j*5);
   ctx.bezierCurveTo(485,300+j*3,527,221-j*4,610,175+j*3);
   ctx.strokeStyle=j%5===0?'#64dbb5':'#28727a';ctx.lineWidth=j%5===0?2.3:1.2;ctx.stroke();
  }
  ctx.restore();
  write(single?'Emission test':'Vehicle',50,427,62,'white',true,493);
  write(single?'report':'comparison',50,493,62,'#76e0bc',true,493);
  write(name,54,557,24,'white',true,485);
  write(range+'    ·    Solar Hijri',54,598,18,'#c7dce0',false,490);
  count(list).forEach((v,i)=>{
   const x=54+(i%2)*253,y=668+Math.floor(i/2)*139;
   rect(x,y,222,3,['#8cb9d3','#65dbb0','#ff9690','#bccbd5'][i]);
   write(v,x,y+58,43,'white',true);
   write(labels[i],x,y+92,19,'#e1edee');
  });
  write('Contents',646,87,42,ink,true);
  write(pages.length+'   /   PAGES',1358,84,17,green,true,200,'right');
  write('Select a chapter to open it',648,124,17,muted);
  contents.forEach((entry,i)=>{
   const top=151+i*70,accent=palette[entry.number%palette.length];
   rect(644,top,718,64,'white');rect(644,top,4,64,accent);
   icon(entry.title,665,top+18,27,accent);
   write(entry.title,714,top+40,19,ink,true,538);
   write('p. '+pad(entry.page),1335,top+40,18,accent,true,86,'right');
  });
  write('Pearson correlation   /   Two-sided test at 5%',648,906,18,ink,true);
  for(const [kind,x] of [['significant',648],['nonsignificant',832],['unavailable',1060]]){
   paintNoteIcon(ctx,kind,x+10,940,21);
   write(noteIcons[kind].label,x+28,946,17,noteIcons[kind].color,true);
  }
  await finish(0);
  const blob=reportPDF(pages,sheet.width,sheet.height,contents);
  const filename='BAMCO_Emission_'+(single?models[0]:'Comparison').replace(/[^\p{L}\d_-]+/gu,'_')+'_'+date.replaceAll('/','-')+'.pdf';
  deliverReport(blob,filename);
  }finally{
   pages.length=0;
   target.width=target.height=sheet.width=sheet.height=1;
  }
 }
 function render(){
  const root=$('dashboardPanel');if(!root)return;clearCharts();const list=filtered();
  root.innerHTML=(state.preview?'<div class="dashboard-demo-notice">Preview mode uses the bundled sample record. Open this module from BAMCO Task Management for live central data.</div>':'')+
   '<section class="dashboard-filter-bar"><div class="dashboard-filter-grid">'+vehiclePicker()+'<label>From Solar Date<input id="dfFrom" inputmode="numeric" placeholder="1405/01/01" value="'+esc(state.pendingFrom)+'"></label><label>To Solar Date<input id="dfTo" inputmode="numeric" placeholder="1405/12/29" value="'+esc(state.pendingTo)+'"></label><div class="dashboard-filter-actions"><button class="btn" id="applyDashboardFilters">Apply</button><button class="btn" id="resetDashboardFilters">Reset</button>'+(list.length?'<button class="btn" id="exportResultsPDF" title="Choose charts and options for your PDF report" disabled>Export PDF</button>':'')+'</div></div></section>'+
   (list.length?sectionsHTML(list):'<div class="dashboard-empty">'+(state.vehicles.size?'No tests match the selected vehicle and Solar Hijri date range.':'Select a Commercial Name above to display charts.')+'</div>');
  bind();if(list.length){const first=root.querySelector('.report-section');
   // One separator between complete cards, including their notes and scroll rails.
   first?.querySelectorAll('article.dashboard-card').forEach((card,i)=>{if(!i)return;const separator=document.createElement('div');separator.className='chart-section-divider';separator.setAttribute('aria-hidden','true');card.before(separator)});requestAnimationFrame(()=>{if(first?.isConnected){
   draw(list);
   root.querySelectorAll(".dashboard-heatmap,.insight-frame").forEach(bindChartScroll);
   const button=$('exportResultsPDF');
   button.disabled=exporting;
   if(exporting)button.textContent='Preparing…';
   button.onclick=async()=>{
    if(exporting||document.getElementById('reportOptionsDialog'))return;
    const source={...state,vehicles:new Set(state.vehicles)},records=list.slice();
    const selection=await chooseReport(records,source);if(!selection)return;
    if(!source.preview&&!window.BamcoCentral?.ready())return;
    exporting=true;const active=$('exportResultsPDF');if(active){active.disabled=true;active.textContent='Preparing…'}
    try{
     await exportResults(records,selection,source,n=>{
      const current=$('exportResultsPDF');
      if(current)current.textContent='PDF '+n+'%';
     });
    }catch(error){console.error(error);alert('PDF export failed. '+error.message)}
    finally{
     exporting=false;
     const current=$('exportResultsPDF');
     if(current){current.disabled=false;current.textContent='Export PDF'}
    }
   };
  }})};rendered=true;
 }

 function bindBackToTop(){
  const button=document.querySelector('#backToTop');
  if(!button)return;
  const sync=()=>{button.hidden=window.scrollY<100};
  window.addEventListener('scroll',sync,{passive:true});
  window.addEventListener('pageshow',sync);
  button.onclick=()=>window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  sync();
 }
 bindBackToTop();
 function bind(){
  bindCompliancePages();

  const nav=$('dashboardPanel').querySelector('.chapter-nav');
  if(nav?.querySelectorAll){
   const tabs=[...nav.querySelectorAll('button')];
   tabs.forEach((button,index)=>{
    button.onclick=()=>{
     const next=Number(button.dataset.chapter);
     if(next===state.chapter)return;
     state.chapter=next;
     render();
     const active=$('chapterTab'+next);
     active.focus({preventScroll:true});
     const bar=active.parentElement;
     bar.scrollLeft=active.offsetLeft-(bar.clientWidth-active.offsetWidth)/2;
    };
    button.onkeydown=e=>{
     const target={ArrowRight:index+1,ArrowLeft:index-1,Home:0,End:tabs.length-1}[e.key];
     if(target===undefined)return;
     e.preventDefault();tabs[(target+tabs.length)%tabs.length].click();
    };
   });
  }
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
  $('resetDashboardFilters').onclick=()=>{state.chapter=1;state.vehicles.clear();state.pendingVehicles.clear();state.from='';state.to='';state.pendingFrom='';state.pendingTo='';Object.assign(state,{tradeX:'CO',tradeY:'NOx',changePollutant:'CO',histogramPollutant:'CO',imrPollutant:'CO',temperatureEnvironmentPollutant:'CO',humidityEnvironmentPollutant:'CO',pressureEnvironmentPollutant:'CO'});render()};
  const controls={tradeX:'tradeX',tradeY:'tradeY',yearBoxPollutant:'yearBoxPollutant',changePollutant:'changePollutant',histogramPollutant:'histogramPollutant',imrPollutant:'imrPollutant',matrixPollutant:'matrixPollutant',phasePollutant:'phasePollutant',trendPollutant:'trendPollutant',mileagePollutant:'mileagePollutant',temperaturePollutant:'temperaturePollutant',ecuPollutant:'ecuPollutant',forecastMethod:'forecast',mileageForecastMethod:'mileageForecast',temperatureForecastMethod:'temperatureForecast',gradeForecastMethod:'gradeForecast',massForecastMethod:'massForecast',...Object.fromEntries(['temperatureEnvironment','humidityEnvironment','pressureEnvironment'].flatMap(id=>[[id+'Pollutant',id+'Pollutant'],[id+'Phase',id+'Phase'],[id+'Forecast',id+'Forecast']]))};
  for(const [id,key] of Object.entries(controls)){if($(id))$(id).onchange=e=>{const top=window.scrollY;if(key==='tradeX'||key==='tradeY'){
    const other=key==='tradeX'?'tradeY':'tradeX';
    if(e.target.value===state[other])state[other]=state[key];
   }
   state[key]=e.target.value;render();requestAnimationFrame(()=>{$(id)?.focus({preventScroll:true});window.scrollTo(0,top)})}}
 }
 function draw(list){chartRenderer(state).draw(list)}
 const shortMethods={linear:'Linear',nonlinear:'Quadratic',logarithmic:'Logarithmic',exponential:'Exponential'};
 const scoreText=v=>Number.isFinite(v)?(v===0?'0':String(+v.toPrecision(4))):'—';
 function forecastFit(points,method){
  const comparison=EmissionRegression.compare(points);
  if(method==='best'){
   method=comparison.best[0];
   if(!method){
    const {r,p}=EmissionRegression.analyze(points,'linear');
    return {r,p,comparison,error:'No validated forecast'};
   }
  }
  const fit=EmissionRegression.analyze(points,method);
  fit.method=method;
  fit.comparison=comparison;
  return fit;
 }
 function bestLabel(c){
  if(!c.count)return 'At least 8 valid tests needed';
  if(!c.best.length)return 'Too few comparable models';
  return (c.best.length===1?'Lowest RMSE: ':'Lowest RMSE (tie): ')+c.best.map(k=>shortMethods[k]).join(' / ');
 }
 function accuracyRow({vehicle,comparison:c,error},multi,grade){
  if(!c)return '';
  const badges=c.count?Object.entries(shortMethods).map(([k,label])=>{
   const won=c.best.includes(k),reason=c.reasons[k];
   return '<div class="forecast-metric'+(won?' is-best':reason?' is-unavailable':'')+'"><span class="forecast-method">'+esc(label)+':</span><span class="forecast-value">'+(reason?esc(reason):scoreText(c.scores[k]))+'</span>'+(won?'<span class="forecast-winner-mark" aria-hidden="true">✓</span>':'')+'</div>';
  }).join(''):'';
  const prefix=multi?esc(vehicle)+' · ':'';
  return '<div class="forecast-accuracy"><div class="forecast-heading '+(c.best.length?'has-winner':'no-winner')+'">'+
   noteIcon(c.best.length?'best':'unavailable')+'<span>'+prefix+esc(bestLabel(c))+'</span></div>'+
   (c.count?'<div class="forecast-metrics" aria-label="'+(grade?'CO₂ (g/km) · ':'')+'Rolling RMSE · last '+c.count+' tests">'+badges+'</div>':'')+
   (error?'<div class="forecast-error">Selected model unavailable. '+esc(error)+'</div>':'')+'</div>';
 }
 function chartGestures(surface,rail,step,position,move){
  let drag=null,wheel=0;
  rail.oninput=()=>move(rail.valueAsNumber);
  surface.onpointerdown=e=>{
   if(rail.hidden||!e.isPrimary||e.button!==0)return;
   drag={x:e.clientX,start:position(),id:e.pointerId};
   surface.setPointerCapture(e.pointerId);
  };
  surface.onpointermove=e=>{
   if(drag?.id===e.pointerId)move(drag.start+(drag.x-e.clientX)/step);
  };
  surface.onlostpointercapture=surface.onpointerup=surface.onpointercancel=()=>{drag=null};
  surface.onwheel=rail.onwheel=e=>{
   const dx=e.shiftKey&&!e.deltaX?e.deltaY:e.deltaX;
   if(rail.hidden||!dx||e.ctrlKey||(!e.shiftKey&&Math.abs(dx)<Math.abs(e.deltaY)))return;
   e.preventDefault();
   wheel+=dx*(e.deltaMode?56:1);
   const steps=Math.trunc(wheel/step);
   wheel-=steps*step;
   if(steps)move(position()+steps);
  };
  return ()=>{
   rail.oninput=rail.onwheel=null;
   surface.onwheel=surface.onpointerdown=surface.onpointermove=surface.onlostpointercapture=surface.onpointerup=surface.onpointercancel=null;
  };
 }
 function bindChartScroll(box){
  const content=box.querySelector('canvas,table');
  if(!content)return;
  const rail=document.createElement('input');
  rail.type='range';rail.min=0;rail.step=1;rail.className='chart-scroll';
  rail.setAttribute('aria-controls',content.id);
  rail.setAttribute('aria-label','Scroll '+(box.closest('article')?.querySelector('h3')?.textContent||'chart'));
  box.after(rail);
  const sync=()=>{rail.value=box.scrollLeft};
  function resize(){
   const max=Math.max(0,box.scrollWidth-box.clientWidth);
   rail.hidden=max<=1;rail.max=max;
   box.classList.toggle('chart-pannable',!rail.hidden);
   sync();
  }
  const release=chartGestures(box,rail,1,()=>box.scrollLeft,x=>{box.scrollLeft=x;sync()});
  box.onscroll=sync;
  const observer=window.ResizeObserver?new ResizeObserver(resize):null;
  observer?.observe(box);observer?.observe(content);
  resize();
  charts.push({destroy(){observer?.disconnect();release();box.onscroll=null;box.classList.remove('chart-pannable');rail.remove()}});
 }
 function chartRenderer(state,frame=null){
 function emptyCanvas(id,message='Insufficient data to draw this chart.'){if(frame)return;const canvas=$(id);if(canvas)canvas.parentElement.innerHTML='<div class="dashboard-chart-empty">'+esc(message)+'</div>'}
 function rangeBand(min,max,label){return {id:'band'+min+max+label,afterDraw(chart){const y=chart.scales.y;if(!y)return;const top=y.getPixelForValue(max),bottom=y.getPixelForValue(min),area=chart.chartArea,ctx=chart.ctx;ctx.save();ctx.fillStyle='#5ca67d1d';ctx.fillRect(area.left,top,area.right-area.left,bottom-top);ctx.strokeStyle='#4d9a70';ctx.setLineDash([5,4]);for(const py of [top,bottom]){ctx.beginPath();ctx.moveTo(area.left,py);ctx.lineTo(area.right,py);ctx.stroke()}ctx.fillStyle='#347754';ctx.font=chartFontCSS();ctx.fillText(label,area.left+5,top+13);ctx.restore()}}}
 function limitLines(entries,unit){
  const lines=[];for(const entry of entries){if(entry.value==null||lines.some(x=>x.value===entry.value))continue;lines.push(entry)}
  return {id:'limitLines'+lines.map(x=>x.value).join('-'),afterDatasetsDraw(chart){const y=chart.scales.y,area=chart.chartArea;if(!y||!area)return;const ctx=chart.ctx;ctx.save();lines.forEach((line,index)=>{const py=y.getPixelForValue(line.value);if(py<area.top||py>area.bottom)return;const color=index?'#9a6672':'#c16f2a',label=(line.category?line.category+' ':'')+'Limit '+fmt(line.value,4)+' '+unit;ctx.strokeStyle=color;ctx.lineWidth=2;ctx.setLineDash([7,5]);ctx.beginPath();ctx.moveTo(area.left,py);ctx.lineTo(area.right,py);ctx.stroke();ctx.setLineDash([]);ctx.font=chartFontCSS();const width=ctx.measureText(label).width+10,x=Math.max(area.left+4,area.right-width-4),textY=Math.max(area.top+12,py-6);ctx.fillStyle='rgba(255,255,255,.9)';ctx.fillRect(x-4,textY-11,width,15);ctx.fillStyle=color;ctx.fillText(label,x,textY)});ctx.restore()}};
 }
 // Decorative halo only; its radius does not represent statistical uncertainty.
 function forecastHalos(){return {id:'forecastHalos',beforeDatasetsDraw(chart){
  const {ctx,chartArea:a,scales:{x,y}}=chart;if(!a||!x||!y)return;
  ctx.save();ctx.beginPath();ctx.rect(a.left,a.top,a.width,a.height);ctx.clip();
  chart.data.datasets.forEach((dataset,i)=>{if(!chart.isDatasetVisible(i))return;for(const point of dataset.data){if(!point?.forecastPoint)continue;const px=x.getPixelForValue(point.x),py=y.getPixelForValue(point.y),gradient=ctx.createRadialGradient(px,py,3,px,py,17);gradient.addColorStop(0,'rgba(214,40,40,.28)');gradient.addColorStop(1,'rgba(214,40,40,0)');ctx.fillStyle=gradient;ctx.beginPath();ctx.arc(px,py,17,0,Math.PI*2);ctx.fill();}});ctx.restore();
 }}}
 function make(id,type,labels,datasets,unit,extra={}){
  if(frame?.id&&frame.id!==id)return;
  if(frame&&id.startsWith("gradeChart")&&!datasets.some(d=>d.data.some(p=>p?.y!=null&&!p.forecastPoint)&&!d.label.endsWith(" · Forecast")))return;
  const valid=datasets.some(d=>Array.isArray(d.data)&&d.data.some(v=>v!=null&&(typeof v!=='object'||(v.x!=null&&v.y!=null))));if(!valid)return emptyCanvas(id);
  if(!window.Chart)return emptyCanvas(id,'Chart library failed to load; please refresh.');
  const scales=extra.scales||{x:{grid:{display:false}},y:{beginAtZero:extra.beginAtZero!==false,title:{display:true,text:unit},grid:{color:'#e7eeea'}}};
  if(type!=='scatter'&&!extra.showTicks){scales.x??={};scales.x.ticks={...scales.x.ticks,display:false}}
  const font={...CHART_FONT};for(const axis of Object.values(scales)){if(!axis||typeof axis!=='object')continue;axis.ticks={...axis.ticks,color:CHART_TEXT_COLOR,font:{...font}};axis.title={...(axis.title||{}),color:CHART_TEXT_COLOR,font:{...font}}}
  const config={type,data:{labels,datasets:datasets.map((d,i)=>({borderWidth:2,tension:.22,backgroundColor:d.backgroundColor||COLORS[i%COLORS.length],borderColor:d.borderColor||COLORS[i%COLORS.length],...d,pointRadius:d.regression?0:Array.isArray(d.pointRadius)?d.pointRadius.map(v=>v===0?0:POINT_RADIUS):d.pointRadius===0?0:POINT_RADIUS,pointHoverRadius:d.regression?0:POINT_RADIUS,pointHitRadius:d.regression?0:6,pointStyle:'circle'}))},options:{responsive:true,maintainAspectRatio:false,animation:false,devicePixelRatio:CHART_DPR(),events:extra.showTicks?['mousemove','mouseout','click','touchstart']:['click'],interaction:extra.showTicks?{mode:'index',axis:'x',intersect:false}:{mode:'nearest',intersect:true},plugins:{legend:{onClick:()=>{},display:extra.showLegend!==false,position:'bottom',labels:{usePointStyle:true,boxWidth:8,color:CHART_TEXT_COLOR,font}},tooltip:{enabled:false,filter:item=>!item.dataset.regression,backgroundColor:'#173b38',padding:11,cornerRadius:8,titleFont:font,bodyFont:font,callbacks:{
   title(items){const item=items[0];if(extra.cycleTooltip){const m=item?.dataset.meta?.[item.dataIndex];return [m?.id||item?.label,m?.date].filter(Boolean)}return item?.dataset.meta?.[item.dataIndex]?.id||item?.label||''},
   label(c){
    if(extra.cycleTooltip)return fmt(c.parsed.y,5);
    const meta=c.dataset.meta?.[c.dataIndex],lines=[c.dataset.label+': '+(id.startsWith('gradeChart')&&state.vehicles.size>1?[...EmissionGrades.grades,'Above G+'][c.parsed.y]:fmt(c.parsed.y,5))+(unit?' '+unit:'')];
    if(type==='scatter')lines.push(scales.x.title.text+': '+fmt(c.parsed.x,4));
    if(meta?.details)lines.push(...meta.details);
    if(meta?.date)lines.push('Date: '+meta.date);
    if(meta?.vehicle&&meta.vehicle!==c.dataset.label)lines.push('Vehicle: '+meta.vehicle);
    if(meta?.category)lines.push('Category: '+meta.category);
    if(meta?.limit!=null)lines.push('Limit: '+fmt(meta.limit,4)+' '+UNIT[meta.pollutant]);
    return lines;
   }
  }}},scales,...extra.options},plugins:[...(extra.plugins||[])]};
  if(frame){frame.config=config;return}
  config.options.events=[...new Set([...config.options.events,'mousemove','mouseout','click'])];
  config.options.onHover=(event,elements,chart)=>{chart.canvas.style.cursor=elements.some(e=>{const d=chart.data.datasets[e.datasetIndex];return !d.regression&&!!d.meta?.[e.index]})?'pointer':''};
  config.options.onClick=(event,elements,chart)=>{
   const hits=chart.getElementsAtEventForMode(event,'nearest',{intersect:true},false).filter(e=>{const d=chart.data.datasets[e.datasetIndex];return !d.regression&&!!d.meta?.[e.index]});
   if(!hits.length)return;
   const predictions=hits.filter(hit=>chart.data.datasets[hit.datasetIndex].data[hit.index]?.forecastPoint);
   if(predictions.length){
    const labels=predictions.map(hit=>{
     const d=chart.data.datasets[hit.datasetIndex],v=d.data[hit.index].y;
     const value=id.startsWith('gradeChart')&&state.vehicles.size>1?[...EmissionGrades.grades,'Above G+'][v]:String(+v.toPrecision(6))+(unit?' '+unit:'');
     return {forecast:true,label:value,tests:[]};
    });
    inspectHits('Next test',labels,chart.canvas);return;
   }
   const targets=hits.map(hit=>{
    const d=chart.data.datasets[hit.datasetIndex],m=d.meta[hit.index],raw=d.data[hit.index],v=typeof raw==='object'?raw.y:raw;
    const axisX=typeof raw==='object'&&raw.x!=null?(scales.x.title?.text||'X')+': '+fmt(raw.x,5):null;
    const axisY=(scales.y.title?.text||d.label)+': '+(id.startsWith('gradeChart')&&state.vehicles.size>1?[...EmissionGrades.grades,'Above G+'][v]:fmt(v,5));
    const label=[d.label,axisX,axisY,...(m.details||[])].filter(Boolean).join(' · ');
    return {label,tests:m.test?[m.test]:[]};
   });
   chart.tooltip?.setActiveElements([],{x:0,y:0});chart.update('none');
   inspectHits(chart.canvas.closest('article')?.querySelector('h3')?.textContent||'Chart details',targets,chart.canvas);
  };
  const chart=new Chart($(id),config);charts.push(chart);return chart;
 }
 function meta(r,p,phase='combined'){const test=insightTest(r,[p||'CO2']);if(phase!=='combined')test.readings=[{p:(p||'CO2')+' · '+(phase==='p1'?'Urban':'Extra Urban'),value:phaseValue(r,p||'CO2',phase),limit:null,unit:UNIT[p||'CO2']}];return {id:r.id,date:r.date,vehicle:r.model,category:r.category,pollutant:p,limit:p?limitValue(r,p):null,test}}
 function cycleWindow(labels,series){
  const rail=$('cycleScroll');
  let start=0,last=0,release;
  function move(chart,value){
   const next=Math.max(0,Math.min(last,Math.round(value)));
   if(next===start)return;
   start=next;
   chart.setActiveElements([]);
   chart.tooltip?.setActiveElements([],{x:0,y:0});
   chart.update('none');
  }
  return {id:'cycleWindow',
   beforeUpdate(chart){
    const count=Math.min(labels.length,Math.max(1,Math.floor((chart.width-76)/56)));
    last=labels.length-count;
    start=Math.min(start,last);
    if(!release)release=chartGestures(chart.canvas,rail,56,()=>start,x=>move(chart,x));
    chart.canvas.classList.toggle('chart-pannable',!!last);
    rail.hidden=!last;
    rail.max=last;
    rail.value=start;
    rail.setAttribute('aria-valuetext',(start+1)+'–'+(start+count)+' of '+labels.length);
    chart.data.labels=labels.slice(start,start+count);
    chart.data.datasets.forEach((d,i)=>{
     d.data=series[i].data.slice(start,start+count);
     d.meta=series[i].meta.slice(start,start+count);
    });
   },
   beforeDestroy({canvas}){release?.();canvas.classList.remove('chart-pannable')},
   tick(value){return start+Number(value)+1}
  };
 }
 function thinBars(id,list,p){
  const limits=list.map(r=>limitValue(r,p));
  const datasets=cycleSpecs.map(([key,title])=>({
   label:title,data:list.map(r=>phaseValue(r,p,key)),meta:list.map(r=>meta(r,p,key)),
   backgroundColor:PHASE_COLORS[key],borderColor:PHASE_COLORS[key],borderWidth:1,
   maxBarThickness:28,categoryPercentage:.60,barPercentage:.96
  }));
  const max=Math.max(0,...datasets.flatMap(d=>d.data.filter(v=>v!=null)),...limits.filter(v=>v!=null));
  const labels=list.map(r=>r.id);
  const viewport=frame?null:cycleWindow(labels,datasets);
  const x={grid:{display:false},ticks:{autoSkip:!!frame,maxRotation:0,callback:viewport?viewport.tick:value=>Number(value)+1}};
  return make(id,'bar',labels,datasets,UNIT[p],{
   showLegend:!!frame,showTicks:true,cycleTooltip:true,plugins:[...(viewport?[viewport]:[]),limitLines(list.map((r,i)=>({value:limits[i],category:r.category})),UNIT[p])],
   scales:{x,y:{beginAtZero:true,suggestedMax:max?max*1.18:undefined,title:{display:true,text:p+' ('+UNIT[p]+')'},grid:{color:'#e7eeea'}}},
   options:{layout:{padding:{top:12,bottom:8}}}
  });
 }
 function average(values){const a=values.filter(v=>v!=null);return a.length?a.reduce((s,v)=>s+v,0)/a.length:null}
 function chronological(list){return list.slice().sort((a,b)=>a.date.localeCompare(b.date,'en')||a.id.localeCompare(b.id,'en'))}
 function fitNote(id,notes){
  if(frame){if(!frame.id||id===frame.id)frame.notes=notes;return}
  if(!$(id)||!notes.length)return;const box=$(id).closest('.chart-box, .insight-frame');
  const note=document.createElement('div');
  note.className='chart-result-note';
  note.innerHTML=notes.map(item=>{const {kind,text}=item;return (
   '<div class="chart-result-card result-'+kind+'">'+resultPin()+'<div class="chart-result-verdict">'+noteIcon(kind)+
   '<span>'+esc(text)+'</span></div>'+accuracyRow(item,state.vehicles.size>1,id.startsWith('gradeChart'))+'</div>')}).join('');
  box.after(note);
 }
 function fitLabel(vehicle,fit){
  const prefix=state.vehicles.size>1?vehicle+' · ':'';
  const stats={vehicle,comparison:fit.comparison,error:fit.error,method:fit.method};
  if(!Number.isFinite(fit.r))return {...stats,kind:'unavailable',text:prefix+'Pearson correlation cannot be calculated from these data.'};
  const r=fit.r.toFixed(3);
  const kind=!Number.isFinite(fit.p)?'unavailable':fit.p<0.05?'significant':'nonsignificant';
  const verdict=kind==='unavailable'?'There are too few tests to assess significance':
   kind==='significant'?'The linear correlation is statistically significant':'The linear correlation is not statistically significant';
  return {...stats,kind,r,text:prefix+verdict+' (Pearson r = '+r+').'};
 }
 function forecastColor(vehicle){return state.vehicles.size>1?COLORS[[...state.vehicles].indexOf(vehicle)%COLORS.length]:FORECAST_COLOR}
 function fitDataset(label,points,fit,vehicle){return {label,data:points,borderColor:forecastColor(vehicle),backgroundColor:forecastColor(vehicle),borderWidth:1,showLine:true,borderDash:state.vehicles.size>1?[5,4]:[],tension:0,pointRadius:0,pointHitRadius:0,regression:true}}
 function predictionSeries(points,method,label,vehicle,xLabel,nextX,notes){
  const fit=forecastFit(points,method);notes.push(fitLabel(vehicle||label,fit));if(fit.error)return [];
  const curve=Array.from({length:41},(_,i)=>{const x=fit.min+(fit.max-fit.min)*i/40;return {x,y:fit.predict(x)}}),series=[fitDataset(label+' · '+window.EmissionRegression.labels[fit.method],curve,fit,vehicle)];
  const x=nextX??fit.max+Math.max((fit.max-fit.min)*.05,Math.abs(fit.max)*.01,.01),y=fit.predict(x);
  if(Number.isFinite(y)&&y>=0)series.push({label:label+' · Forecast',data:[{x:fit.max,y:fit.predict(fit.max)},{x,y,forecastPoint:true}],borderColor:forecastColor(vehicle),backgroundColor:forecastColor(vehicle),borderWidth:1,borderDash:[],showLine:true,tension:0,pointRadius:[0,5],meta:[{id:'Fitted estimate',vehicle},{id:'Forecast',vehicle,details:[window.EmissionRegression.labels[fit.method],xLabel+': '+fmt(x,5),'Estimate outside the observed range']}]});
  return series;
 }
 function drawMass(list){
  const notes=[],datasets=[...state.vehicles].flatMap((vehicle,i)=>{const records=chronological(list.filter(r=>r.model===vehicle)),points=records.map((r,j)=>({x:j+1,y:co2Mass(r)})),color=COLORS[i%COLORS.length];return [{label:vehicle,data:points,showLine:true,tension:0,borderColor:color,backgroundColor:color,pointRadius:4,meta:records.map(r=>meta(r,'CO2'))},...predictionSeries(points,state.massForecast,vehicle,vehicle,'Test sequence',records.length+1,notes)]});
  make('co2Mass','scatter',[],datasets,'g/km per kg',{scales:{x:{type:'linear',title:{display:true,text:'Test sequence within each vehicle'},ticks:{precision:0}},y:{beginAtZero:false,title:{display:true,text:'Combined CO₂ / Mass (g/km per kg)'}}}});fitNote('co2Mass',notes);
 }
 function drawTrend(list){
  const p=state.trendPollutant,notes=[],datasets=[];
  [...state.vehicles].forEach((vehicle,i)=>{
   const records=chronological(list.filter(r=>r.model===vehicle)),color=COLORS[i%COLORS.length],points=records.map((r,j)=>({x:j+1,y:phaseValue(r,p)})),fit=forecastFit(points,state.forecast);
   datasets.push({label:vehicle,data:points,backgroundColor:color,borderColor:color,showLine:true,tension:0,meta:records.map(r=>meta(r,p))});notes.push(fitLabel(vehicle,fit));
   if(!fit.error){const next=records.length+1,prediction=fit.predict(next),curveEnd=Number.isFinite(prediction)&&prediction>=0?next:fit.max,curve=Array.from({length:81},(_,j)=>{const x=fit.min+(curveEnd-fit.min)*j/80;return {x,y:fit.predict(x)}});datasets.push(fitDataset(vehicle+' · '+window.EmissionRegression.labels[fit.method],curve,fit,vehicle));
    if(Number.isFinite(prediction)&&prediction>=0){datasets.push({label:vehicle+' · Next test forecast',data:[{x:next,y:prediction,forecastPoint:true}],showLine:false,tension:0,borderDash:[],borderWidth:1,pointStyle:'circle',pointRadius:5,borderColor:forecastColor(vehicle),backgroundColor:forecastColor(vehicle),meta:[{id:'Next test forecast',vehicle,details:[window.EmissionRegression.labels[fit.method],'Estimate based on recorded tests']} ]});}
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
   if(bottom-top>18){ctx.globalAlpha=1;ctx.fillStyle=color;ctx.textAlign='right';ctx.font=chartFontCSS();ctx.fillText(i===8?'Above G+':window.EmissionGrades.grades[i],area.right-8,(top+bottom)/2+4);}
  }
  ctx.restore();
 }}}

 function compareGrades(list){
  const grades=[...EmissionGrades.grades,'Above G+'];
  for(const stage of [1,2]){
   const id='gradeChart0Stage'+stage,notes=[],datasets=[];
   [...state.vehicles].forEach((vehicle,i)=>{
    const rows=chronological(list.filter(r=>r.model===vehicle)),color=COLORS[i%COLORS.length];
    const fit=forecastFit(rows.map((r,j)=>({x:j+1,y:EmissionGrades.combined(r)})),state.gradeForecast);
    const data=[],info=[];
    let latest;
    rows.forEach((r,j)=>{
     const result=EmissionGrades.evaluate(r,stage);
     if(result.error)return;
     latest=result;
     data.push({x:j+1,y:grades.indexOf(result.grade)});
     info.push({...meta(r),details:[result.grade+' · '+result.co2+' g/km']});
    });
    if(!latest){notes.push({vehicle,kind:'unavailable',text:vehicle+' · No valid grades.'});return}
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
    const fit=forecastFit(records.map((r,i)=>({x:i+1,y:window.EmissionGrades.combined(r)})),state.gradeForecast);fitNote(id,[fitLabel(vehicle,fit)]);
    if(!fit.error&&entries.length){const latest=entries.at(-1),next=records.length+1,predicted=fit.predict(next);if(predicted>=0&&Number.isFinite(predicted)){const result={...latest.result,co2:predicted,grade:window.EmissionGrades.classify(predicted,latest.result.values)};datasets.push({label:'Stage '+stage+' · Forecast',data:[points.at(-1),{x:next,y:predicted,forecastPoint:true}],showLine:true,tension:0,borderColor:FORECAST_COLOR,backgroundColor:FORECAST_COLOR,borderWidth:1,borderDash:[],pointStyle:'circle',pointRadius:[0,5],meta:[{...meta(latest.r),details:details(latest.result)},{id:'Next test forecast',vehicle,details:[...details(result),'Assumes limits from '+latest.r.id]}]});}}
   const measured=entries.map(e=>e.result.co2),limits=entries.flatMap(e=>e.result.values),low=Math.min(...measured,...entries.map(e=>e.result.values[0])),high=Math.max(0,...measured,...limits,...datasets.flatMap(d=>d.data.map(p=>p.y))),padding=Math.max(10,(high-low)*.12);
   make(id,'scatter',[],datasets,'g/km',{plugins:[gradeBands(entries)],scales:{x:{type:'linear',grid:{display:false,drawTicks:false},border:{display:false},title:{display:true,text:'Test sequence'},ticks:{precision:0}},y:{min:Number.isFinite(low)?Math.max(0,Math.floor((low-padding)/10)*10):0,max:high+Math.max(2,(high-low)*.025),title:{display:true,text:'Combined CO₂ (g/km)'},grid:{display:false,drawTicks:false},border:{display:false},afterBuildTicks:axis=>{axis.ticks=[...new Set(limits)].sort((a,b)=>a-b).map(value=>({value}));},ticks:{autoSkip:false,callback:value=>Number(value).toFixed(2)}}}});

   }
  });
 }
 function draw(list){
  clearCharts();
  if(state.chapter===6)return bindAI(list);
  if(state.chapter===1)return;
  if(state.chapter===2){
   const pareto=exceedancePareto(list);
   showInsight('pareto',pareto);
   if(pareto)fitNote('insight-pareto',[{kind:'pareto',text:paretoSummary(pareto)}]);
   thinBars('groupedCycles',list,state.phasePollutant);
   return;
  }
  const dateSorted=chronological(list),vehicleNames=[...new Set(dateSorted.map(r=>r.model))];
  if(state.chapter===3){
   drawMass(dateSorted);drawGrades(list);
   const models=[...state.vehicles];
   for(const stage of shareStages(models.length>1))showInsight('shares',gradeShares(list,models,stage),stage);
   return;
  }
  if(state.chapter===5){drawTrend(list);return}
  if(state.vehicles.size>1)return;
  showInsight('matrix',correlations(list,state.matrixPollutant));
  showInsight('trade',tradeData(list,state.tradeX,state.tradeY));
  showInsight('yearBox',yearBoxData(list,state.yearBoxPollutant));
  showInsight('change',changeData(list,state.changePollutant));
  const histogram=histogramData(list,state.histogramPollutant);
  showInsight('histogram',histogram);
  if(histogram)fitNote('insight-histogram',[normalityNote(histogram)]);
  const control=imrData(list,state.imrPollutant);
  showInsight('imr',control,'I');showInsight('imr',control,'MR');
  scatterByVehicle('mileageRelation',dateSorted,state.mileagePollutant,r=>r.mileage,'Mileage (km)',state.mileageForecast);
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
  if(id==='temperatureEnvironment'&&state[id+'Phase']==='mean')return scatterByVehicle(id,list,state[id+'Pollutant']||'CO',r=>r.temperature,'Mean ambient temperature (°C)',state[id+'Forecast']);
  const key=state[id+'Phase']==='p2'?k2:k1,label=state[id+'Phase']==='p2'?'Extra Urban':'Urban',color=state[id+'Phase']==='p2'?'#4f82a5':'#206c56'; 
  const p=state[id+'Pollutant']||'CO',axis='Combined '+p+' ('+UNIT[p]+')';
  const records=chronological(list.filter(r=>phaseValue(r,p,'combined')!=null&&r[key]!=null)),points=records.map(r=>({x:phaseValue(r,p,'combined'),y:r[key]}));
  const values=points.map(p=>p.y),min=values.length?Math.min(...values):0,max=values.length?Math.max(...values):1,padding=Math.max(max-min,unit==='°C'?2:1)*.3;
  const ordered=records.map((r,i)=>({point:points[i],record:r})).sort((a,b)=>a.point.x-b.point.x);
  const notes=[],datasets=[{label,data:ordered.map(item=>item.point),meta:ordered.map(item=>meta(item.record,p)),borderColor:color,backgroundColor:color,pointRadius:4,showLine:false},...predictionSeries(points,state[id+'Forecast'],label,records[0]?.model,axis,undefined,notes)];
  make(id,'scatter',[],datasets,unit,{scales:{x:{type:'linear',title:{display:true,text:axis},grid:{display:false}},y:{beginAtZero:false,suggestedMin:min-padding,suggestedMax:max+padding,title:{display:true,text:unit},grid:{color:'#e7eeea'}}}});fitNote(id,notes);
 }

 return {draw,thinBars,drawMass,drawGrades,drawTrend,scatterByVehicle,environmentChart,chronological};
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
 window.addEventListener('bamco:central-ready',()=>refresh(true));window.addEventListener('bamco:emission-tests-updated',()=>refresh(true));window.addEventListener('bamco:central-locked',event=>{lastAI=null;promptDraft=defaultEngineeringPrompt;document.getElementById('insightDetailsDialog')?.remove();document.getElementById('reportOptionsDialog')?.close();if(!$('dashboardPanel').hidden&&!state.preview)$('dashboardPanel').innerHTML='<div class="dashboard-loading">'+esc(event.detail?.message||'Database connection is unavailable.')+'</div>'});
 setInterval(()=>{if(document.visibilityState==='visible'&&!$('dashboardPanel').hidden&&window.BamcoCentral?.ready())refresh()},60000);
 if(window.BamcoCentral?.ready())refresh(true);
}());


