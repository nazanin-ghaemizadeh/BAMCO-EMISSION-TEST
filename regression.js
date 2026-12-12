/* Fits use centered/scaled x values and never combine records from different vehicles. */
(function(root){'use strict';
 const labels={linear:'Linear regression',nonlinear:'Quadratic regression',logarithmic:'Logarithmic regression',exponential:'Exponential regression'};
 // Two-sided Student t critical value, computed through the regularized beta CDF.
 function logGamma(z){const c=[676.5203681218851,-1259.1392167224028,771.32342877765313,-176.61502916214059,12.507343278686905,-.13857109526572012,9.984369578019572e-6,1.5056327351493116e-7];if(z<.5)return Math.log(Math.PI)-Math.log(Math.sin(Math.PI*z))-logGamma(1-z);z--;let a=.99999999999980993;for(let i=0;i<c.length;i++)a+=c[i]/(z+i+1);const t=z+7.5;return .5*Math.log(2*Math.PI)+(z+.5)*Math.log(t)-t+Math.log(a);}
 function betaFraction(a,b,x){const tiny=1e-300,eps=3e-14;let c=1,d=1-(a+b)*x/(a+1);if(Math.abs(d)<tiny)d=tiny;d=1/d;let h=d;for(let m=1;m<=200;m++){const m2=2*m;let aa=m*(b-m)*x/((a+m2-1)*(a+m2));d=1+aa*d;if(Math.abs(d)<tiny)d=tiny;c=1+aa/c;if(Math.abs(c)<tiny)c=tiny;d=1/d;h*=d*c;aa=-(a+m)*(a+b+m)*x/((a+m2)*(a+m2+1));d=1+aa*d;if(Math.abs(d)<tiny)d=tiny;c=1+aa/c;if(Math.abs(c)<tiny)c=tiny;d=1/d;const delta=d*c;h*=delta;if(Math.abs(delta-1)<eps)break;}return h;}
 function beta(x,a,b){if(x<=0)return 0;if(x>=1)return 1;const factor=Math.exp(logGamma(a+b)-logGamma(a)-logGamma(b)+a*Math.log(x)+b*Math.log1p(-x));return x<(a+1)/(a+b+2)?factor*betaFraction(a,b,x)/a:1-factor*betaFraction(b,a,1-x)/b;}
 const tCache=new Map();
 function t975(df){if(tCache.has(df))return tCache.get(df);let low=0,high=16;const cdf=t=>1-.5*beta(df/(df+t*t),df/2,.5);while(cdf(high)<.975)high*=2;for(let i=0;i<70;i++){const mid=(low+high)/2;if(cdf(mid)<.975)low=mid;else high=mid;}const value=(low+high)/2;tCache.set(df,value);return value;}
 function fit(input,method='linear'){
  let points=input.filter(p=>p.x!=null&&p.y!=null&&Number.isFinite(p.x)&&Number.isFinite(p.y));
  if(method==='logarithmic'||method==='exponential'){
   const logX=method==='logarithmic',n=points.length;
   if(points.some(p=>logX?p.x<=0:p.y<=0))return {error:logX?'Requires positive X values.':'Requires positive Y values.',n};
   const tx=x=>logX?Math.log(x):x,back=y=>logX?y:Math.exp(y);
   const inner=fit(points.map(p=>({x:tx(p.x),y:logX?p.y:Math.log(p.y)})),'linear');
   if(inner.error)return inner;
   const predict=x=>back(inner.predict(tx(x)));
   const mean=points.reduce((s,p)=>s+p.y,0)/n;
   const sse=points.reduce((s,p)=>s+(p.y-predict(p.x))**2,0);
   if(!Number.isFinite(sse))return {error:'Unstable fit.',n};
   const sst=points.reduce((s,p)=>s+(p.y-mean)**2,0);
   function predictionInterval(x){
    if(logX&&x<=0)return {error:'Requires positive X values.'};
    const band=inner.predictionInterval(tx(x));
    if(band.error)return band;
    const lower=back(band.lower),upper=back(band.upper);
    if(!Number.isFinite(lower)||!Number.isFinite(upper))return {error:'Unstable prediction interval.'};
    return {...band,lower,upper,estimate:predict(x)};
   }
   return {method,n,df:n-2,predict,predictionInterval,r2:sst>0?1-sse/sst:null,
    min:Math.min(...points.map(p=>p.x)),max:Math.max(...points.map(p=>p.x))};
  }
  const degree=method==='nonlinear'?2:1,required=degree+1;
  if(points.length<required)return {error:'Requires '+required+' valid points.',n:points.length};
  if(new Set(points.map(p=>p.x)).size<degree+1)return {error:'Requires '+(degree+1)+' distinct x values.',n:points.length};
  const center=points.reduce((s,p)=>s+p.x,0)/points.length,scale=Math.max(...points.map(p=>Math.abs(p.x-center)));
  const rows=points.map(p=>({x:(p.x-center)/scale,y:p.y})),size=degree+1;
  const matrix=Array.from({length:size},(_,i)=>[...Array.from({length:size},(_,j)=>rows.reduce((s,p)=>s+p.x**(i+j),0)),rows.reduce((s,p)=>s+p.y*p.x**i,0),...Array.from({length:size},(_,j)=>i===j?1:0)]);
  for(let col=0;col<size;col++){let pivot=col;for(let i=col+1;i<size;i++)if(Math.abs(matrix[i][col])>Math.abs(matrix[pivot][col]))pivot=i;
   if(Math.abs(matrix[pivot][col])<1e-10)return {error:'Data cannot support a stable fit.',n:points.length};
   [matrix[pivot],matrix[col]]=[matrix[col],matrix[pivot]];const divisor=matrix[col][col];for(let j=col;j<matrix[col].length;j++)matrix[col][j]/=divisor;
   for(let i=0;i<size;i++)if(i!==col){const factor=matrix[i][col];for(let j=col;j<matrix[col].length;j++)matrix[i][j]-=factor*matrix[col][j]}
  }
  const coefficients=matrix.map(row=>row[size]),predict=x=>coefficients.reduce((s,c,i)=>s+c*((x-center)/scale)**i,0);
  const mean=points.reduce((s,p)=>s+p.y,0)/points.length,sst=points.reduce((s,p)=>s+(p.y-mean)**2,0),sse=points.reduce((s,p)=>s+(p.y-predict(p.x))**2,0);
  const df=points.length-size,inverse=matrix.map(row=>row.slice(size+1));
  // Pointwise PI for one future observation: yhat ± t * sqrt(MSE * (1 + leverage)).
  function predictionInterval(x){
   if(df<=0)return {error:'95% prediction interval unavailable: requires at least '+(size+1)+' valid points.',df,n:points.length};
   const vector=Array.from({length:size},(_,i)=>((x-center)/scale)**i),leverage=vector.reduce((sum,v,i)=>sum+v*inverse[i].reduce((r,c,j)=>r+c*vector[j],0),0),estimate=predict(x),margin=t975(df)*Math.sqrt((sse/df)*(1+Math.max(0,leverage)));
   if(!Number.isFinite(margin)||!Number.isFinite(estimate))return {error:'95% prediction interval unavailable: unstable extrapolation.',df,n:points.length};
   return {level:.95,lower:estimate-margin,upper:estimate+margin,estimate,df,n:points.length};
  }
  return {n:points.length,df,predictionInterval,predict,r2:sst>1e-14?1-sse/sst:1,min:Math.min(...points.map(p=>p.x)),max:Math.max(...points.map(p=>p.x)),method};
 }
 // Two-sided Pearson t test, expressed using the regularized beta function.
 function analyze(input,method){
  let a=input.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y));
  const model=fit(a,method),n=a.length,out={...model,n};
  if(n<2||a.every(p=>p.x===a[0].x)||a.every(p=>p.y===a[0].y))return out;
  const mean=k=>a.reduce((s,p)=>s+p[k],0)/n;
  const x=mean('x'),y=mean('y');
  let xx=0,yy=0,xy=0;
  for(const p of a){xx+=(p.x-x)**2;yy+=(p.y-y)**2;xy+=(p.x-x)*(p.y-y)}
  out.r=Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy)));
  if(n>=3)out.p=beta(1-out.r**2,(n-2)/2,.5);
  // Overall F test of both slopes, df=(2,n-3).
  if(method==='nonlinear'&&model.df>0)out.modelP=beta(1-model.r2,model.df/2,1);
  return out;
 }
 // One-step expanding windows, in recorded order. Never discard an inconvenient validation point.
 function compare(input){
  const points=input.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)),n=points.length;
  const count=Math.max(3,Math.ceil(n/5)),scores={},reasons={};
  if(n<8)return {n,count:0,scores,reasons,best:[]};
  for(const key of Object.keys(labels)){
   const full=fit(points,key);
   if(full.error){reasons[key]=full.error;continue}
   let sum=0;
   for(let i=n-count;i<n;i++){
    const trained=fit(points.slice(0,i),key);
    if(trained.error){reasons[key]='Insufficient variation in training data.';break}
    const predicted=trained.predict(points[i].x);
    sum+=(predicted-points[i].y)**2;
    if(!Number.isFinite(sum)){reasons[key]='Unstable predictions.';break}
   }
   if(!reasons[key])scores[key]=Math.sqrt(sum/count);
  }
  const keys=Object.keys(scores),min=Math.min(...Object.values(scores));
  const tolerance=1e-10*Math.max(...points.map(p=>Math.abs(p.y)),min);
  const best=keys.length<2?[]:keys.filter(k=>scores[k]-min<=tolerance);
  return {n,count,scores,reasons,best};
 }
 const api={fit,labels,analyze,compare};if(typeof module==='object')module.exports=api;root.EmissionRegression=api;
})(typeof globalThis==='undefined'?this:globalThis);


