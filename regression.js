/* Fits use centered/scaled x values and never combine records from different vehicles. */
(function(root){'use strict';
 const labels={linear:'Linear regression',nonlinear:'Nonlinear regression (quadratic)',last3:'Last 3 points (linear)'};
 function fit(input,method='linear'){
  let points=input.filter(p=>p.x!=null&&p.y!=null&&Number.isFinite(p.x)&&Number.isFinite(p.y));
  if(method==='last3')points=points.slice(-3);
  const degree=method==='nonlinear'?2:1,required=method==='last3'?3:degree+1;
  if(points.length<required)return {error:'Requires '+required+' valid points.',n:points.length};
  if(new Set(points.map(p=>p.x)).size<degree+1)return {error:'Requires '+(degree+1)+' distinct x values.',n:points.length};
  const center=points.reduce((s,p)=>s+p.x,0)/points.length,scale=Math.max(...points.map(p=>Math.abs(p.x-center)));
  const rows=points.map(p=>({x:(p.x-center)/scale,y:p.y})),size=degree+1;
  const matrix=Array.from({length:size},(_,i)=>Array.from({length:size+1},(_,j)=>rows.reduce((s,p)=>s+(j===size?p.y*p.x**i:p.x**(i+j)),0)));
  for(let col=0;col<size;col++){let pivot=col;for(let i=col+1;i<size;i++)if(Math.abs(matrix[i][col])>Math.abs(matrix[pivot][col]))pivot=i;
   if(Math.abs(matrix[pivot][col])<1e-10)return {error:'Data cannot support a stable fit.',n:points.length};
   [matrix[pivot],matrix[col]]=[matrix[col],matrix[pivot]];const divisor=matrix[col][col];for(let j=col;j<=size;j++)matrix[col][j]/=divisor;
   for(let i=0;i<size;i++)if(i!==col){const factor=matrix[i][col];for(let j=col;j<=size;j++)matrix[i][j]-=factor*matrix[col][j]}
  }
  const coefficients=matrix.map(row=>row[size]),predict=x=>coefficients.reduce((s,c,i)=>s+c*((x-center)/scale)**i,0);
  const mean=points.reduce((s,p)=>s+p.y,0)/points.length,sst=points.reduce((s,p)=>s+(p.y-mean)**2,0),sse=points.reduce((s,p)=>s+(p.y-predict(p.x))**2,0);
  return {n:points.length,predict,r2:sst>1e-14?1-sse/sst:1,min:Math.min(...points.map(p=>p.x)),max:Math.max(...points.map(p=>p.x)),method};
 }
 const api={fit,labels};if(typeof module==='object')module.exports=api;root.EmissionRegression=api;
})(typeof globalThis==='undefined'?this:globalThis);
