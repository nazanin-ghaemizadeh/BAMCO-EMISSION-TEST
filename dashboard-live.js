(function(){
 'use strict';
 const GAS=['CO','THC','NMHC','NOx'];
 const ALL=[...GAS,'CO2','PM','PN','CH4'];
 const UNIT={CO:'g/km',THC:'g/km',NMHC:'g/km',NOx:'g/km',CO2:'g/km',PM:'g/km',PN:'#/km',CH4:'g/km'};
 const ROW={CO:99,THC:100,NMHC:101,NOx:102,CO2:103,PM:104,PN:105,CH4:106};
 const LIMIT_CELL={CO:'C123',THC:'C124',NMHC:'C125',NOx:'C126',PM:'C134',PN:'C135'};
 const CATEGORY_LIMITS={M1:{CO:1,THC:.1,NMHC:.068,NOx:.06},N1:{CO:2.27,THC:.16,NMHC:.108,NOx:.082}};
 const COLORS=['#206c56','#4f82a5','#d28743','#936db0','#c45d70','#329b94','#8c7b31','#60758a'];
 const PHASE_COLORS={p1:'#24866a',p2:'#397fb5',combined:'#d27a2c'};
 const state={rows:[],vehicles:new Set(),from:'',to:'',phasePollutant:'CO',trendPollutant:'CO',mileagePollutant:'CO',temperaturePollutant:'CO',ecuPollutant:'ALL',forecast:'regression',loaded:false,preview:false};
 const charts=[];
 const $=id=>document.getElementById(id);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const n=v=>v!==''&&v!=null&&Number.isFinite(Number(v))?Number(v):null;
 const fmt=(v,d=3)=>v==null?'Unknown':Number(v).toLocaleString('en-US',{maximumFractionDigits:d});
 const cell=(r,k)=>r.cells?.[k];
 const value=(r,...keys)=>{for(const k of keys){const v=k.startsWith('C')?cell(r,k):r[k];if(v!==undefined&&v!==null&&v!=='')return v}return ''};
 function phaseValue(r,p,phase='combined'){const direct=n(r.results?.[p]?.[phase]);if(direct!=null)return direct;const col=phase==='p1'?'C':phase==='p2'?'D':'E';return n(cell(r,col+ROW[p]))}
 function category(r){const raw=String(value(r,'vehicleClass','category','C21')).toUpperCase().replace(/\s/g,'');return raw.startsWith('M1')?'M1':raw.startsWith('N1')?'N1':''}
 function limitValue(r,p){const configured=CATEGORY_LIMITS[category(r)]?.[p];return configured??n(r.limits?.[p]??r['limit'+p]??(LIMIT_CELL[p]?cell(r,LIMIT_CELL[p]):null))}
 function meanPair(a,b){const values=[a,b].filter(x=>x!=null);return values.length?values.reduce((s,x)=>s+x,0)/values.length:null}
 function co2Mass(r){return r.co2!=null&&r.mass>0?r.co2/r.mass:null}
 function normalize(r){
  const t1=n(cell(r,'C57')),t2=n(cell(r,'C58')),h1=n(cell(r,'C59')),h2=n(cell(r,'C60')),p1=n(cell(r,'C61')),p2=n(cell(r,'C62'));
  return {...r,id:String(value(r,'id','C5')||'—'),date:String(value(r,'date','C6')),model:String(value(r,'model','C15')||'Unknown vehicle'),ecu:String(value(r,'ecu','calibration','C41')||'Unknown'),mileage:n(value(r,'mileage','C19')),co2:phaseValue(r,'CO2','combined')??n(r.co2Weighted),mass:n(value(r,'massInRunningOrder','referenceMass','C90')),category:category(r),temp1:t1,temp2:t2,temperature:meanPair(t1,t2),humidity1:h1,humidity2:h2,humidity:meanPair(h1,h2),pressure1:p1,pressure2:p2,pressure:meanPair(p1,p2),driverViolation:n(cell(r,'C114')),driverErrors:n(cell(r,'C115')),driverErrorsWithin:n(cell(r,'C116'))};
 }
 function filtered(){return state.rows.filter(r=>(!state.vehicles.size||state.vehicles.has(r.model))&&(!state.from||r.date>=state.from)&&(!state.to||r.date<=state.to))}
 function models(){return [...new Set(state.rows.map(r=>r.model).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'en'))}
 function clearCharts(){while(charts.length)charts.pop().destroy()}
 function pollutantSelect(id,current,all=false){return '<label class="chart-control">Pollutant<select id="'+id+'">'+(all?'<option value="ALL" '+(current==='ALL'?'selected':'')+'>All regulated gases</option>':'')+ALL.map(p=>'<option value="'+p+'" '+(p===current?'selected':'')+'>'+p+'</option>').join('')+'</select></label>'}
 function card(no,title,subtitle,id,controls='',wide=false){return '<article class="dashboard-card '+(wide?'wide':'')+'"><div class="dashboard-card-head"><div><h3>'+title+'</h3></div><div class="dashboard-card-actions">'+controls+'</div></div><div class="chart-box"><canvas id="'+id+'"></canvas></div></article>'}
 function vehiclePicker(){const available=models(),label=state.vehicles.size?state.vehicles.size+' selected':'All vehicles';return '<div class="dashboard-vehicle-control"><span class="dashboard-vehicle-label" id="dashboardVehicleLabel">Vehicle</span><details class="dashboard-multi-select"><summary aria-labelledby="dashboardVehicleLabel dashboardVehicleValue"><strong id="dashboardVehicleValue">'+label+'</strong></summary><div class="vehicle-options">'+available.map(v=>'<label><input type="checkbox" data-vehicle="'+esc(v)+'" '+(state.vehicles.has(v)?'checked':'')+'>'+esc(v)+'</label>').join('')+'</div></details></div>'}
 function heatmapHTML(list){
  const selected=[...state.vehicles];
  const single=selected.length===1;
  const matching=single?list.filter(r=>r.model===selected[0]):[];
  const categories=[...new Set(matching.map(r=>r.category||'Unknown'))];
  const categoryLabel=categories.length===1?categories[0]:categories.join(', ');
  return '<article class="dashboard-card wide"><div class="dashboard-card-head"><div><h3>Distance to Emission Limit</h3>'+(single?'<p><strong>Vehicle: '+esc(selected[0])+' · Category: '+esc(categoryLabel||'Unknown')+'</strong></p>':'')+'</div></div>'+(single?'<div class="dashboard-heatmap"><table>':'<p class="dashboard-empty">Select exactly one vehicle from the Vehicle dropdown above, then click Apply to see its emission-limit results.</p>')+(single?'<thead><tr><th>Test ID</th>'+GAS.map(p=>'<th>'+p+'</th>').join('')+'</tr></thead><tbody>'+matching.map(r=>'<tr><th>'+esc(r.id)+'</th>'+GAS.map(p=>{const raw=phaseValue(r,p,'combined'),lim=limitValue(r,p);if(raw==null||lim==null)return '<td class="unknown">Unknown</td>';const margin=lim-raw,ratio=100*margin/lim,cls=margin<0?'over':ratio<=20?'near':'ok';return '<td class="'+cls+'" title="Result: '+esc(fmt(raw,4))+' g/km | Limit: '+esc(fmt(lim,4))+' g/km"><strong>'+(margin>=0?'+':'')+esc(fmt(margin,4))+' g/km</strong><small>'+(ratio>=0?'+':'')+esc(fmt(ratio,1))+'%</small></td>'}).join('')+'</tr>').join('')+'</tbody></table></div>':'')+'</article>';
 }
 function sectionsHTML(list){
  return '<section class="dashboard-section"><h2 class="dashboard-section-title">Emission Results and Legal Limits</h2><div class="dashboard-grid">'+
   '<article class="dashboard-card wide"><div class="dashboard-card-head"><div><h3>Phase-by-Phase Emission Results</h3></div><div class="dashboard-card-actions">'+pollutantSelect('phasePollutant',state.phasePollutant)+'</div></div><div class="dashboard-unit-grid"><div class="dashboard-unit-chart"><strong>Phase 1</strong><div class="chart-box"><canvas id="phase1Chart"></canvas></div></div><div class="dashboard-unit-chart"><strong>Phase 2</strong><div class="chart-box"><canvas id="phase2Chart"></canvas></div></div><div class="dashboard-unit-chart"><strong>Combined</strong><div class="chart-box"><canvas id="combinedChart"></canvas></div></div></div></article>'+
   card(3,'Combined CO₂ / Mass in Running Order','Each vehicle has a separate colour and dashed comparison line.','co2Mass','',true)+heatmapHTML(list)+'</div></section>'+
  '<section class="dashboard-section"><h2 class="dashboard-section-title">Prediction and Engineering Relationships</h2><div class="dashboard-grid">'+
   card(5,'Time Trend and Next-Test Forecast','Choose linear regression or the mean of the last three tests.','timeTrend',pollutantSelect('trendPollutant',state.trendPollutant)+'<label class="chart-control">Forecast<select id="forecastMethod"><option value="regression" '+(state.forecast==='regression'?'selected':'')+'>Linear regression</option><option value="last3" '+(state.forecast==='last3'?'selected':'')+'>Last 3 tests average</option></select></label>',true)+
   card(11,'Mileage vs Pollutant','Scatter view; every point is an individual test.','mileageRelation',pollutantSelect('mileagePollutant',state.mileagePollutant))+
   card(12,'Temperature vs Pollutant','Mean Phase 1/2 ambient temperature versus the selected pollutant.','temperatureRelation',pollutantSelect('temperaturePollutant',state.temperaturePollutant))+
   '</div></section>'+
  '<section class="dashboard-section"><h2 class="dashboard-section-title">Test Environment</h2><div class="environment-charts-grid">'+
   '<article class="dashboard-card"><div class="dashboard-card-head"><div><h3>Temperature</h3></div></div><div class="chart-box"><canvas id="temperatureEnvironment"></canvas></div></article>'+
   '<article class="dashboard-card"><div class="dashboard-card-head"><div><h3>Absolute Humidity</h3></div></div><div class="chart-box"><canvas id="humidityEnvironment"></canvas></div></article>'+
   '<article class="dashboard-card"><div class="dashboard-card-head"><div><h3>Barometric Pressure</h3></div></div><div class="chart-box"><canvas id="pressureEnvironment"></canvas></div></article></div></section>';
 }
 function render(){
  const root=$('dashboardPanel');if(!root)return;clearCharts();const list=filtered();
  const over=list.filter(r=>GAS.some(p=>{const v=phaseValue(r,p,'combined'),l=limitValue(r,p);return v!=null&&l!=null&&v>l})).length;
  const envValid=list.filter(r=>r.temp1>=20&&r.temp1<=30&&r.temp2>=20&&r.temp2<=30&&r.humidity1>5.5&&r.humidity1<=12.2&&r.humidity2>5.5&&r.humidity2<=12.2).length;
  root.innerHTML=(state.preview?'<div class="dashboard-demo-notice">Preview mode uses the bundled sample record. Open this module from BAMCO Task Management for live central data.</div>':'')+
   '<section class="dashboard-filter-bar"><div class="dashboard-filter-grid">'+vehiclePicker()+'<label>From Solar Date<input id="dfFrom" inputmode="numeric" placeholder="1405/01/01" value="'+esc(state.from)+'"></label><label>To Solar Date<input id="dfTo" inputmode="numeric" placeholder="1405/12/29" value="'+esc(state.to)+'"></label><div class="dashboard-filter-actions"><button class="btn primary" id="applyDashboardFilters">Apply</button><button class="btn" id="resetDashboardFilters">Reset</button></div></div></section>'+
   '<div class="dashboard-kpis">'+[['Filtered Tests',list.length],['Vehicles',new Set(list.map(r=>r.model)).size],['Tests Above a Limit',over],['Environment Valid',envValid],['Categories',new Set(list.map(r=>r.category).filter(Boolean)).size]].map((x,i)=>'<div class="dashboard-kpi '+(i===2&&over?'alert':'')+'"><span>'+x[0]+'</span><strong>'+x[1]+'</strong></div>').join('')+'</div>'+
   (list.length?sectionsHTML(list):'<div class="dashboard-empty">No tests match the selected vehicle and Solar Hijri date range.</div>');
  bind();if(list.length)requestAnimationFrame(()=>draw(list));rendered=true;
 }
 function bind(){
  $('applyDashboardFilters').onclick=()=>{state.vehicles=new Set([...document.querySelectorAll('[data-vehicle]:checked')].map(x=>x.dataset.vehicle));state.from=$('dfFrom').value.trim();state.to=$('dfTo').value.trim();render()};
  $('resetDashboardFilters').onclick=()=>{state.vehicles.clear();state.from='';state.to='';render()};
  const controls={phasePollutant:'phasePollutant',trendPollutant:'trendPollutant',mileagePollutant:'mileagePollutant',temperaturePollutant:'temperaturePollutant',ecuPollutant:'ecuPollutant',forecastMethod:'forecast'};
  for(const [id,key] of Object.entries(controls)){if($(id))$(id).onchange=e=>{state[key]=e.target.value;render()}}
 }
 function emptyCanvas(id,message='Insufficient data to draw this chart.'){const canvas=$(id);if(canvas)canvas.parentElement.innerHTML='<div class="dashboard-chart-empty">'+esc(message)+'</div>'}
 function rangeBand(min,max,label){return {id:'band'+min+max+label,afterDraw(chart){const y=chart.scales.y;if(!y)return;const top=y.getPixelForValue(max),bottom=y.getPixelForValue(min),area=chart.chartArea,ctx=chart.ctx;ctx.save();ctx.fillStyle='#5ca67d1d';ctx.fillRect(area.left,top,area.right-area.left,bottom-top);ctx.strokeStyle='#4d9a70';ctx.setLineDash([5,4]);for(const py of [top,bottom]){ctx.beginPath();ctx.moveTo(area.left,py);ctx.lineTo(area.right,py);ctx.stroke()}ctx.fillStyle='#347754';ctx.font='11px "Times New Roman"';ctx.fillText(label,area.left+5,top+13);ctx.restore()}}}
 function limitLines(entries,unit){
  const lines=[];for(const entry of entries){if(entry.value==null||lines.some(x=>x.value===entry.value))continue;lines.push(entry)}
  return {id:'limitLines'+lines.map(x=>x.value).join('-'),afterDatasetsDraw(chart){const y=chart.scales.y,area=chart.chartArea;if(!y||!area)return;const ctx=chart.ctx;ctx.save();lines.forEach((line,index)=>{const py=y.getPixelForValue(line.value);if(py<area.top||py>area.bottom)return;const color=index?'#9a6672':'#c16f2a',label=(line.category?line.category+' ':'')+'Limit '+fmt(line.value,4)+' '+unit;ctx.strokeStyle=color;ctx.lineWidth=2;ctx.setLineDash([7,5]);ctx.beginPath();ctx.moveTo(area.left,py);ctx.lineTo(area.right,py);ctx.stroke();ctx.setLineDash([]);ctx.font='11px "Times New Roman"';const width=ctx.measureText(label).width+10,x=Math.max(area.left+4,area.right-width-4),textY=Math.max(area.top+12,py-6);ctx.fillStyle='rgba(255,255,255,.9)';ctx.fillRect(x-4,textY-11,width,15);ctx.fillStyle=color;ctx.fillText(label,x,textY)});ctx.restore()}};
 }
 function barValueLabels(){return {id:'barValueLabels',afterDatasetsDraw(chart){const dataset=chart.data.datasets[0],meta=chart.getDatasetMeta(0),ctx=chart.ctx;if(!dataset||meta.hidden)return;ctx.save();ctx.font='bold 11px "Times New Roman"';ctx.fillStyle='#244c3e';ctx.textAlign='center';ctx.textBaseline='bottom';meta.data.forEach((bar,index)=>{const value=n(dataset.data[index]);if(value==null)return;const point=bar.tooltipPosition(),y=Math.max(chart.chartArea.top+14,point.y-6);ctx.fillText(fmt(value,4),point.x,y)});ctx.restore()}}}
 function make(id,type,labels,datasets,unit,extra={}){
  const valid=datasets.some(d=>Array.isArray(d.data)&&d.data.some(v=>v!=null&&(typeof v!=='object'||(v.x!=null&&v.y!=null))));if(!valid)return emptyCanvas(id);
  if(!window.Chart)return emptyCanvas(id,'Chart library failed to load; please refresh.');
  const scales=extra.scales||{x:{grid:{display:false}},y:{beginAtZero:extra.beginAtZero!==false,title:{display:true,text:unit},grid:{color:'#e7eeea'}}};
  if(type!=='scatter'){scales.x??={};scales.x.ticks={...scales.x.ticks,minRotation:90,maxRotation:90,autoSkip:false}}
  const font={family:'Times New Roman',size:12};for(const axis of Object.values(scales)){if(!axis||typeof axis!=='object')continue;axis.ticks={...axis.ticks,font:{...font,...axis.ticks?.font}};axis.title={...(axis.title||{}),font}}
  const chart=new Chart($(id),{type,data:{labels,datasets:datasets.map((d,i)=>({borderWidth:2,tension:.22,pointRadius:type==='scatter'?4:3,backgroundColor:d.backgroundColor||COLORS[i%COLORS.length],borderColor:d.borderColor||COLORS[i%COLORS.length],...d}))},options:{responsive:true,maintainAspectRatio:false,animation:false,devicePixelRatio:Math.min(window.devicePixelRatio||1,1.5),interaction:{mode:type==='scatter'?'nearest':'index',intersect:false},plugins:{legend:{display:extra.showLegend!==false,position:'bottom',labels:{usePointStyle:true,boxWidth:8,font}},tooltip:{enabled:extra.showTooltip!==false,backgroundColor:'#173b38',padding:11,cornerRadius:8,titleFont:font,bodyFont:font,callbacks:{label:c=>{const y=typeof c.parsed==='object'?c.parsed.y:c.parsed,meta=c.dataset.meta?.[c.dataIndex],lines=[c.dataset.label+': '+fmt(y,5)+(unit?' '+unit:'')];if(meta?.id)lines.push('Test ID: '+meta.id);if(meta?.vehicle)lines.push('Vehicle: '+meta.vehicle);if(meta?.category)lines.push('Category: '+meta.category);if(meta?.limit!=null)lines.push('Limit: '+fmt(meta.limit,4)+' g/km');return lines}}}},scales,...extra.options},plugins:extra.plugins||[]});charts.push(chart);return chart;
 }
 function meta(r,p){return {id:r.id,vehicle:r.model,category:r.category,limit:limitValue(r,p)}}
 function thinBars(id,list,p,phase,label){
  const values=list.map(r=>phaseValue(r,p,phase)),limits=list.map(r=>limitValue(r,p)),max=Math.max(0,...values.filter(v=>v!=null),...limits.filter(v=>v!=null));
  return make(id,'bar',list.map(r=>r.id),[{label,data:values,backgroundColor:PHASE_COLORS[phase],borderColor:PHASE_COLORS[phase],borderWidth:1,maxBarThickness:12,categoryPercentage:.58,barPercentage:.7,meta:list.map(r=>meta(r,p))}],UNIT[p],{showLegend:false,showTooltip:false,plugins:[limitLines(list.map((r,i)=>({value:limits[i],category:r.category})),UNIT[p]),barValueLabels()],scales:{x:{grid:{display:false},ticks:{font:{size:list.length>12?8:10}}},y:{beginAtZero:true,suggestedMax:max?max*1.18:undefined,title:{display:true,text:UNIT[p]},grid:{color:'#e7eeea'}}},options:{layout:{padding:{top:12,bottom:8}},hover:{mode:null}}})
 }
 function average(values){const a=values.filter(v=>v!=null);return a.length?a.reduce((s,v)=>s+v,0)/a.length:null}
 function forecast(values,method){const a=values.filter(x=>x.value!=null);if(!a.length)return null;if(method==='last3')return average(a.slice(-3).map(x=>x.value));if(a.length<2)return a[0].value;const xs=a.map((_,i)=>i),ys=a.map(x=>x.value),xm=average(xs),ym=average(ys),den=xs.reduce((s,x)=>s+(x-xm)**2,0),slope=den?xs.reduce((s,x,i)=>s+(x-xm)*(ys[i]-ym),0)/den:0;return ym+slope*a.length}
 function draw(list){
  clearCharts();
  thinBars('phase1Chart',list,state.phasePollutant,'p1','Phase 1');thinBars('phase2Chart',list,state.phasePollutant,'p2','Phase 2');thinBars('combinedChart',list,state.phasePollutant,'combined','Combined');
  const dateSorted=list.slice().sort((a,b)=>a.date.localeCompare(b.date,'en')),vehicleNames=[...new Set(dateSorted.map(r=>r.model))];
  make('co2Mass','line',dateSorted.map(r=>(r.date||'No date')+' · '+r.id),vehicleNames.map((vehicle,i)=>({label:vehicle,data:dateSorted.map(r=>r.model===vehicle?co2Mass(r):null),borderColor:COLORS[i%COLORS.length],backgroundColor:COLORS[i%COLORS.length],borderDash:[7,5],spanGaps:true,pointRadius:5,meta:dateSorted.map(r=>meta(r,'CO2'))})),'g/km per kg',{beginAtZero:false,scales:{x:{offset:true,grid:{display:false}},y:{beginAtZero:false,title:{display:true,text:'g/km per kg'},grid:{color:'#e7eeea'}}}});
  const p=state.trendPollutant,actual=dateSorted.map(r=>({value:phaseValue(r,p,'combined'),record:r})),prediction=forecast(actual,state.forecast),labels=dateSorted.map(r=>(r.date||'No date')+' · '+r.id),actualValues=actual.map(x=>x.value),forecastData=Array(actualValues.length+1).fill(null);if(prediction!=null){forecastData[actualValues.length-1]=actualValues[actualValues.length-1];forecastData[actualValues.length]=prediction;labels.push('Next test · forecast')}
  make('timeTrend','line',labels,[{label:p+' actual',data:[...actualValues,null],meta:[...dateSorted.map(r=>meta(r,p)),{}]},{label:(state.forecast==='regression'?'Regression':'Last 3 mean')+' forecast',data:forecastData,borderColor:'#c87932',backgroundColor:'#c87932',borderDash:[7,5],pointRadius:5},{label:'Category limit',data:[...dateSorted.map(r=>limitValue(r,p)),dateSorted.length?limitValue(dateSorted.at(-1),p):null],borderColor:'#9f4d52',backgroundColor:'#9f4d52',borderDash:[3,4],pointRadius:0,spanGaps:true}],UNIT[p],{scales:{x:{offset:true,grid:{display:false}},y:{beginAtZero:true,title:{display:true,text:UNIT[p]},grid:{color:'#e7eeea'}}}});
  scatterByVehicle('mileageRelation',list,state.mileagePollutant,r=>r.mileage,'Mileage (km)');scatterByVehicle('temperatureRelation',list,state.temperaturePollutant,r=>r.temperature,'Mean ambient temperature (°C)');
  environmentChart('temperatureEnvironment',list,'temp1','temp2','°C',[20,30],'R83: 20–30 °C');environmentChart('humidityEnvironment',list,'humidity1','humidity2','g/kg dry air',[5.5,12.2],'R83: 5.5 < H ≤ 12.2');environmentChart('pressureEnvironment',list,'pressure1','pressure2','kPa',null,'Pressure recorded');
 }
 const scatterTestLabels={
  id:'scatterTestLabels',
  afterDatasetsDraw(chart){
   const {ctx,chartArea}=chart;
   ctx.save();
   ctx.font='11px "Times New Roman"';
   ctx.textBaseline='middle';
   chart.data.datasets.forEach((dataset,index)=>{
    if(!chart.isDatasetVisible(index))return;
    ctx.fillStyle=dataset.borderColor;
    chart.getDatasetMeta(index).data.forEach((point,i)=>{
     const label=dataset.meta[i].id;
     if(point.skip||!label)return;
     const length=ctx.measureText(label).width;
     const x=point.x+9<=chartArea.right?point.x+9:point.x-9;
     const y=Math.max(chartArea.top,Math.min(point.y-length-5,chartArea.bottom-length));
     ctx.save();
     ctx.translate(x,y);
     ctx.rotate(Math.PI/2);
     ctx.fillText(label,0,0);
     ctx.restore();
    });
   });
   ctx.restore();
  }
 };
 function scatterByVehicle(id,list,p,xValue,xLabel){const vehicles=[...new Set(list.map(r=>r.model))];make(id,'scatter',[],vehicles.map((vehicle,i)=>{const points=list.filter(r=>r.model===vehicle&&xValue(r)!=null&&phaseValue(r,p,'combined')!=null);return {label:vehicle,data:points.map(r=>({x:xValue(r),y:phaseValue(r,p,'combined')})),backgroundColor:COLORS[i%COLORS.length],borderColor:COLORS[i%COLORS.length],meta:points.map(r=>meta(r,p))}}),UNIT[p],{plugins:[scatterTestLabels],scales:{x:{type:'linear',title:{display:true,text:xLabel}},y:{beginAtZero:true,title:{display:true,text:p+' ('+UNIT[p]+')'}}}})}
 function environmentChart(id,list,k1,k2,unit,band,label){
  const first=list.map(r=>r[k1]),second=list.map(r=>r[k2]);
  const values=[...first,...second].filter(v=>v!=null&&Number.isFinite(Number(v))).map(Number);
  const min=values.length?Math.min(...values):0,max=values.length?Math.max(...values):1;
  const spread=Math.max(max-min,unit==='°C'?2:unit==='kPa'?5:1);
  const padding=spread*.6;
  make(id,'line',list.map(r=>r.id),[
    {label:'Phase 1',data:first,borderColor:'#206c56',backgroundColor:'#206c56',pointRadius:4,tension:0.35},
    {label:'Phase 2',data:second,borderColor:'#4f82a5',backgroundColor:'#4f82a5',pointRadius:4,tension:0.35}
  ],unit,{scales:{
    x:{offset:true,grid:{display:false}},
    y:{beginAtZero:false,suggestedMin:min-padding,suggestedMax:max+padding,title:{display:true,text:unit},grid:{color:'#e7eeea'}}
  },plugins:[]});
}
 let refreshPromise=null,lastFetch=0,lastSignature='',rendered=false;
 async function refresh(force=false){
  const root=$('dashboardPanel');if(!root||!window.BamcoCentral?.ready())return;if(refreshPromise)return refreshPromise;if(!force&&state.loaded&&Date.now()-lastFetch<30000)return;
  refreshPromise=(async()=>{try{const records=await window.BamcoCentral.all('emission_tests'),signature=JSON.stringify(records.map(x=>[x.id,x.revision]));lastFetch=Date.now();if(signature!==lastSignature||!state.loaded||state.preview){state.rows=records.map(x=>normalize(x.data||x));state.loaded=true;state.preview=false;lastSignature=signature;rendered=false;if(!$('dashboardPanel').hidden)render()}}catch(error){if(!state.loaded&&!$('dashboardPanel').hidden)root.innerHTML='<div class="dashboard-loading">Failed to load dashboard data: '+esc(error.message)+'</div>'}finally{refreshPromise=null}})();return refreshPromise;
 }
 function rootWaiting(){const root=$('dashboardPanel');if(!root||state.loaded)return;root.innerHTML='<div class="dashboard-loading" role="status"><strong>Dashboard is waiting for an authorized database session.</strong><p>Open Emission Test from BAMCO Task Management to load live records.</p><div class="waiting-actions"><a class="btn primary" href="https://nazanin-ghaemizadeh.github.io/BAMCO-TASK-MANAGEMENT/" target="_blank" rel="noopener noreferrer">Open Task Management</a><button class="btn" id="previewDashboard" type="button">Preview with sample record</button></div></div>';if($('previewDashboard'))$('previewDashboard').onclick=()=>{state.rows=[normalize(structuredClone(window.BAMCO_R83_SAMPLE))];state.loaded=true;state.preview=true;render()}}
 function activate(name){const dashboard=name==='dashboard';$('dashboardPanel').hidden=!dashboard;$('registerPanel').hidden=dashboard;$('pageNotice').hidden=dashboard;$('createTest').hidden=dashboard;$('dashboardTab').classList.toggle('is-active',dashboard);$('registerTab').classList.toggle('is-active',!dashboard);$('dashboardTab').toggleAttribute('aria-current',dashboard);$('registerTab').toggleAttribute('aria-current',!dashboard);if(dashboard){if(state.loaded){if(!rendered)render();refresh()}else if(window.BamcoCentral?.ready())refresh(true);else rootWaiting()}}
 $('dashboardTab').onclick=()=>activate('dashboard');$('registerTab').onclick=()=>activate('register');
 window.addEventListener('bamco:central-ready',()=>refresh(true));window.addEventListener('bamco:emission-tests-updated',()=>refresh(true));window.addEventListener('bamco:central-locked',event=>{if(!$('dashboardPanel').hidden&&!state.preview)$('dashboardPanel').innerHTML='<div class="dashboard-loading">'+esc(event.detail?.message||'Database connection is unavailable.')+'</div>'});
 setInterval(()=>{if(document.visibilityState==='visible'&&!$('dashboardPanel').hidden&&window.BamcoCentral?.ready())refresh()},60000);
 if(window.BamcoCentral?.ready())refresh(true);
}());
