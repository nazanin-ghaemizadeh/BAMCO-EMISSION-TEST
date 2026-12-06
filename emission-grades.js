/* Product-stage boundaries use the unchanged BAMCO calculator engine; no intermediate rounding. */
(function(root){
 'use strict';
 const engine=typeof module==='object'?require('./co2-engine.js'):root.CO2;
 const numeric=v=>v!==''&&v!=null&&Number.isFinite(Number(v))?Number(v):null;
 const combined=record=>Object.prototype.hasOwnProperty.call(record.cells||{},'E103')?numeric(record.cells.E103):numeric(record.results?.CO2?.combined);
 const key=(stage,i)=>'gradeStage'+stage+'_'+i;
 function mass(record){const c=record.cells||{},current=numeric(c.C110),legacy=numeric(c.C90),co2=combined(record);return legacy>0&&(current==null||current<=0||(co2!=null&&Math.abs(current-co2)<.01))?legacy:current}
 function inputs(record){
  const c=record.cells||{},group=String(c.C21||record.category||'').trim().toUpperCase();
  if(!['M1','M2','N1','N2'].includes(group))throw Error('Select vehicle category M1, M2, N1 or N2.');
  const m=mass(record);if(!(m>0))throw Error('Enter Mass in Running Order (kg).');
  for(const [k,label] of [['gradeVan','van'],['gradeAutomatic','automatic transmission'],['gradeAWD','permanent AWD']])if(!['Yes','No'].includes(c[k]))throw Error('Select Yes or No for the '+label+' allowance.');
  if(group!=='M1'&&!['Single 5%','5% per case'].includes(c.gradeTable2Rule))throw Error('Select the M2 / N1 / N2 allowance rule.');
  return {group,mass:m,van:c.gradeVan==='Yes',automatic:c.gradeAutomatic==='Yes',awd:c.gradeAWD==='Yes',table2PerCase:c.gradeTable2Rule==='5% per case'};
 }
 function calculate(record){const p=inputs(record);return [1,2].map(stage=>engine.product({...p,stage,co2:0}))}
 function bounds(record,stage){
  const c=record.cells||{},values=engine.GRADES.map((_,i)=>numeric(c[key(stage,i)]));
  if(values.every(v=>v==null))return {error:'No Stage '+stage+' limits recorded.',empty:true};
  if(values.some((v,i)=>v==null||v<=0||(i>0&&v<=values[i-1])))return {error:'Stage '+stage+' requires eight positive, increasing upper limits (A–G+).'};
  return {values,bands:values.map((high,i)=>({name:engine.GRADES[i],color:engine.COLORS[i],low:i?values[i-1]:0,high}))};
 }
 function classify(value,values){const v=numeric(value);if(v==null||v<0)return '';const i=values.findIndex(high=>v<=high+1e-10);return i<0?'Above G+':engine.GRADES[i]}
 // Piecewise grade position keeps each record's own mass-dependent/manual limits exact.
 // Tick 1=A upper limit, ... tick 8=G+ upper limit; values above 8 exceed G+.
 function position(value,values){const v=numeric(value);if(v==null||v<0)return null;let i=values.findIndex(high=>v<=high);if(i<0)i=7;const low=i?values[i-1]:0;return i+(v-low)/(values[i]-low)}
 function evaluate(record,stage){const b=bounds(record,stage),co2=combined(record);if(b.error)return b;if(co2==null||co2<0)return {...b,error:'Combined CO₂ is missing or invalid.'};return {...b,co2,grade:classify(co2,b.values),position:position(co2,b.values)}}
 const api={key,combined,mass,inputs,calculate,bounds,classify,position,evaluate,grades:engine.GRADES,colors:engine.COLORS};
 if(typeof module==='object')module.exports=api;root.EmissionGrades=api;
})(typeof globalThis==='undefined'?this:globalThis);
