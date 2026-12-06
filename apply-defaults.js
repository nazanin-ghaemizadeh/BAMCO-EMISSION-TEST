/* Apply only reusable vehicle specifications/settings; measurements and identity are never defaults. */
(function(root){
 'use strict';
 const grades=typeof module==='object'?require('./emission-grades.js'):root.EmissionGrades;
 const reusable=new Set(['C14','vehicleType','vehicleVariant','vehicleVersion','C18','C21','C24','C25','C26','C27','C28','C29','C30','C31','C33','C35','C36','C37','C38','C50','C65','C66','C67','C82','C85','C89','C92','C110','C123','C124','C125','C126','C134','C135','gradeVan','gradeAutomatic','gradeAWD','gradeTable2Rule']);
 const key=v=>String(v||'').normalize('NFKC').replace(/[\s\u200c_-]+/g,' ').trim().toLowerCase();
 function prepare(record,preset,{actor,at=new Date().toISOString()}={}){
  if(!actor)throw Error('An authenticated user is required.');
  if(key(record.cells?.C15||record.model)!==key(preset.model))throw Error('Vehicle does not match the saved defaults.');
  const next=structuredClone(record);next.cells??={};
  for(const [k,v] of Object.entries(preset.cells||{}))if(reusable.has(k))next.cells[k]=v;
  for(const k of ['gradeVan','gradeAutomatic','gradeAWD']){const value=grades.feature({cells:preset.cells},k);if(value)next.cells[k]=value;}
  if(reusable.has('C110')&&Object.hasOwn(preset.cells,'C110'))next.cells.C90=Number(preset.cells.C110);
  const result=grades.update(next,{clearOnError:true});if(result.error)throw Error(result.error);
  const mass=grades.mass(next),co2=grades.combined(next);next.cells.C111=mass>0&&co2!=null?Math.round(co2/mass*1e6)/1e4:'';
  const changes=[...new Set([...Object.keys(record.cells||{}),...Object.keys(next.cells)])].filter(k=>JSON.stringify(record.cells?.[k])!==JSON.stringify(next.cells[k])).map(k=>({key:'cells.'+k,before:record.cells?.[k]??null,after:next.cells[k]??null,at,actor,action:'Apply saved vehicle defaults',presetId:preset.id,presetRevision:preset.revision}));
  if(changes.length){next.history=[...(record.history||[]),...changes];next.updatedAt=at;}
  return {record:next,changes,assessed:[1,2].every(stage=>!grades.evaluate(next,stage).error)};
 }
 const api={prepare,key};if(typeof module==='object')module.exports=api;root.EmissionApplyDefaults=api;
})(typeof globalThis==='undefined'?this:globalThis);
