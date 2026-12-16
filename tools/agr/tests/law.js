// A second calculator, written from the law, month by month. It shares NO math with the page: only the pay tables. Pension rules:
// FERS 5 U.S.C. 8401(3), 8410-8415, 8421; steps 5 CFR 531.405 (GS) and 532.417 (wage grade); Guard 10 U.S.C. 12731-12739, 1407(d);
// AGR 10 U.S.C. 7311/7314/9311/9314, 1405, 1407(c), 1409. Returns yearly pensions in today's dollars (cola 0) or with yearly raises.
const GS_WAIT=[12,12,12,24,24,24,36,36,36], WG_WAIT=[6,18,24,24];
const GS_CAP=197200; // Executive Schedule level IV, 2026
function mraMonths(by){ if(by<1948) return 55*12; if(by<1953) return 55*12+2*(by-1947); if(by<1965) return 56*12; if(by<1970) return 56*12+2*(by-1964); return 57*12; }
function stepAt(sys,step,m){ const w=sys==='GS'?GS_WAIT:WG_WAIT; let s=step; while(s<=w.length&&m>=w[s-1]){ m-=w[s-1]; s++; } return s; }
function civRate(D,i,m){ const s=stepAt(i.paysys,i.cstep,m);
  const tbl=k=>{ if(i.paysys==='GS') return Math.min(GS_CAP, D.gsBase['GS-'+i.cgrade][k-1]*(1+i.locPct/100));
    const a=D.fws[i.wageArea]; if(!a) return (i.hourlyOverride/(1+0.04*(i.cstep-1)))*(1+0.04*(k-1))*2087; return a[i.paysys][i.cgrade][k-1]*2087; };
  return i.hourlyOverride>0&&(i.paysys==='GS'||D.fws[i.wageArea]) ? tbl(s)*(i.hourlyOverride*2087/tbl(i.cstep)) : tbl(s); }
const LAD={E:['E-1','E-2','E-3','E-4','E-5','E-6','E-7','E-8','E-9'],W:['W-1','W-2','W-3','W-4','W-5'],O:['O-1','O-2','O-3','O-4','O-5','O-6'],X:['O-1E','O-2E','O-3E','O-4','O-5','O-6']};
const MARK={'E-2':.5,'E-3':1,'E-4':2,'E-5':6,'E-6':11,'E-7':17,'E-8':21,'E-9':24,'O-2':2,'O-3':4,'O-2E':2,'O-3E':4,'O-4':10,'O-5':16,'O-6':22}; // the page's stated promotion marks
function rankPlan(i){ const L=/E$/.test(i.grade)?LAD.X:LAD[i.grade[0]], a=L.indexOf(i.grade), b=Math.max(a,L.indexOf(i.topGrade||i.grade)); const plan=[[0,i.grade]]; let last=i.yos;
  for(let k=a+1;k<=b;k++){ last=Math.max(MARK[L[k]]||0, last+(k===a+1?2:L[k][0]==='W'?5:3)); plan.push([last-i.yos,L[k]]); } return plan; }
function basic(D,g,yos){ const r=D.basicPay[g]; let v=r['<2']; for(const c of Object.keys(r).filter(x=>x!=='<2').map(Number).sort((x,y)=>x-y)) if(yos+1e-9>=c&&r[c]!=null) v=r[c];
  if(v==null) for(const c of Object.keys(r).filter(x=>x!=='<2').map(Number).sort((x,y)=>x-y)) if(r[c]!=null){ v=r[c]; break; } return v; }
function avg36(f,endM,cola){ let s=0; for(let k=1;k<=36;k++){ const m=Math.max(0,endM-k+.5); s+=f(m)*Math.pow(1+cola,Math.floor(m/12)); } return s/36; }
function law(D,i,yearNow){ const cola=i.cola||0, out={}; const age=i.age*12, t5=i.mode==='t5', officer=/^O/.test(i.grade);
  // AGR path
  const need=Math.max(0,20-i.priorAD, officer?10-(i.commAD||0):0)*12, to60=720-age, agrMonths=Math.min(need,to60), earned=need<=to60+1e-6;
  const lastDay=Math.max(mraMonths(yearNow-i.age), Math.min(720,age+agrMonths)), W=Math.max(0,lastDay-age);
  // FERS
  const civY=i.civYears+W/12, endAge=(age+W)/12; out.civY=civY; out.endAge=endAge; out.hi3=avg36(m=>civRate(D,i,m),W,cola);
  const vested=civY>=5-1e-9, mult=(t5&&endAge>=62&&civY>=20)?.011:.01;
  out.fers=vested?mult*out.hi3*civY:0;
  out.immediate=vested&&((civY>=30-1e-9&&endAge>=mraMonths(yearNow-i.age)/12-1e-9)||(endAge>=60&&civY>=20-1e-9)||(endAge>=62));
  out.fersStart=!vested?null:out.immediate?endAge:Math.max(endAge,civY>=20-1e-9?60:62);
  out.defFers=i.civYears>=5?.01*civRate(D,i,0)*i.civYears:0;
  out.defStart=i.civYears>=30?Math.max(i.age,mraMonths(yearNow-i.age)/12):Math.max(i.age,i.civYears>=20?60:62);
  // Guard points already earned: 365 a year of active duty, 78 a drilling year, annual training not counted twice (the page's stated method)
  const ad=Math.max(0,Math.min(i.priorAD,(i.priorAD-15/365*i.yos)/(1-15/365))), past=78*(i.yos-ad)+365*ad;
  const early=Math.min(120,Math.floor((i.depMonths||0)/3)*3), ret=720-early, mm=i.retsys==='brs'?.02:.025, plan=rankPlan(i);
  const gradeYr=y=>{ let g=plan[0][1]; for(const [t,x] of plan) if(y+1e-9>=t) g=x; return g; };
  const guard=(servedM,pts)=>{ if(i.yos+servedM/12<20-1e-9) return {pay:0,start:null}; const start=Math.max(ret,age+servedM);
    return {pay:pts/360*mm*12*avg36(m=>basic(D,gradeYr(Math.min(m,servedM)/12),i.yos+m/12),start-age,cola),start:start/12}; };
  const g=t5?guard(0,past):guard(W,past+78*W/12); out.guard=g.pay; out.guardStart=g.start; out.guard20=i.yos+(t5?0:W/12)>=20-1e-9;
  if(earned){ const yrs=Math.max(20,i.priorAD+need/12)+63*(i.yos-ad)/360; out.agr=mm*yrs*12*avg36(m=>basic(D,gradeYr(m/12),i.yos+m/12),need,cola); out.agrStart=(age+need)/12; }
  else { const a=guard(agrMonths,past+365*agrMonths/12); out.agr=a.pay; out.agrStart=a.start; }
  out.earned=earned; out.W=W/12; return out; }
module.exports={law,civRate,basic,stepAt,rankPlan};
