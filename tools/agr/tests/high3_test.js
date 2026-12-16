// Pensions are figured on the highest 3 years of pay, never the last day's (FERS: 5 U.S.C. 8401(3); military: 10 U.S.C. 1407; Guard
// window: DoD FMR Vol. 7B, Ch. 3, 2.5.1.2). Every expected figure below is worked by hand: the table rates times the months each was
// paid, written out, without the engine's own average. Usage: node high3_test.js site/apps/agr-calculator.html
const fs=require('fs'), vm=require('vm');
const html=fs.readFileSync(process.argv[2],'utf8');
const D=JSON.parse(html.match(/<script id="calcdata" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const ctx={module:{exports:{}}}; vm.createContext(ctx); vm.runInContext(html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1],ctx);
const E=ctx.module.exports;
const mha=Object.keys(D.mhaLabels).find(k=>D.mhaState[k]==='LA');
const base={grade:'E-6',yos:12,age:35,priorAD:0,state:'LA',oha:null,locPct:17.06,mha,wageArea:D.states.LA.fwsDefault,paysys:'GS',cgrade:9,cstep:5,civYears:12,deps:'yes',filing:'married',retsys:'legacy',fersCohort:'y2014plus',tspCiv:5,tspMil:5,hourlyOverride:0,cola:0,mode:'dst'};
const ret=o=>{ const i={...base,...o}; if(o.priorAD==null) i.priorAD=i.yos; return E.retirement(D,i); };
let bad=0,n=0;
const is=(what,got,want)=>{ n++; const ok=Math.abs(got-want)<0.01; if(!ok) bad++; console.log((ok?'ok   ':'WRONG ')+what+': '+got.toFixed(2)+(ok?'':' expected '+want.toFixed(2))); };
const yes=(what,ok)=>{ n++; if(!ok) bad++; console.log((ok?'ok   ':'WRONG ')+what); };
const gs=(g,s)=>D.gsBase['GS-'+g][s-1]*1.1706, mp=(g,c)=>D.basicPay[g][c];

// FERS. Everyone here works to 57, the Minimum Retirement Age. All their military time is active duty, so the AGR path ends before 57 and
// does not move the technician's last day (the "same last day" rule runs both sides later when the AGR path ends after 57).
// 1. Age 45, GS-9 step 5, 12 years to go: step 6 after 2 years, 7 after 4, 8 after 7, 9 after 10. Last 3 years: 1 at step 8, 2 at step 9.
is('GS-9/5, 12 years to go', ret({age:45,yos:20,civYears:15}).fersAnnual, 0.01*27*(12*gs(9,8)+24*gs(9,9))/36);
// 2. Age 50, GS-11 step 7, 7 years to go: 8 after 3, 9 after 6. Last 3 years: 2 at step 8, 1 at step 9.
is('GS-11/7, 7 years to go', ret({age:50,yos:22,civYears:20,cgrade:11,cstep:7}).fersAnnual, 0.01*27*(24*gs(11,8)+12*gs(11,9))/36);
// 3. Age 54, WG-10 step 3, 3 years to go: step 4 after 104 weeks, and step 5 takes 104 more. 24 months at step 3, 12 at step 4, 2,087 hours a year.
{ const w=D.fws[base.wageArea].WG['10']; is('WG-10/3, 3 years to go', ret({age:54,yos:25,civYears:20,paysys:'WG',cgrade:10,cstep:3}).fersAnnual, 0.01*23*2087*(24*w[2]+12*w[3])/36); }
// 4. Top step the whole time: nothing to average, the answer is the top-step pay.
is('GS-9/10, level pay', ret({age:45,yos:20,civYears:15,cstep:10}).fersAnnual, 0.01*27*gs(9,10));
// 5. Same as 1 with 3% raises: the last 3 years carry 9, 10 and 11 raises.
is('GS-9/5 with 3% raises', ret({age:45,yos:20,civYears:15,cola:0.03}).fersAnnual, 0.01*27*(12*gs(9,8)*1.03**9+12*gs(9,9)*1.03**10+12*gs(9,9)*1.03**11)/36);
// 6. One year to go: 12 months ahead plus 24 before today, all at today's step 5.
is('GS-9/5, 1 year to go', ret({age:56,yos:25,civYears:20}).fersAnnual, 0.01*21*gs(9,5));

// AGR, 20 years of active service. All active time so far, no drilling years, so the multiplier is 20 x 2.5% or 20 x 2%.
const agr=o=>E.agrTwenty(D,{...base,...o});
// The 15 annual-training days inside the active-duty box leave no drilling years when active time equals years of service.
// 7. E-7 at 15 years: the last 36 months run from 17 to 20 years. 12 months at "over 16", 24 at "over 18". The "over 20" rate is never paid.
is('E-7 AGR to 20, Legacy', agr({grade:'E-7',age:38,yos:15,priorAD:15}).pension, 0.50*12*(12*mp('E-7','16')+24*mp('E-7','18'))/36);
is('E-7 AGR to 20, BRS',    agr({grade:'E-7',age:38,yos:15,priorAD:15,retsys:'brs'}).pension, 0.40*12*(12*mp('E-7','16')+24*mp('E-7','18'))/36);
// 8. E-6 at 15 expecting E-7 at 17: promoted exactly 36 months before the end, so E-7 the whole window. E-6 who makes E-7 at 18 (16 + 2):
//    12 months at E-6 "over 16", 24 at E-7 "over 18".
is('E-6 to E-7, promoted at 17', agr({grade:'E-6',topGrade:'E-7',age:38,yos:15,priorAD:15}).pension, 0.50*12*(12*mp('E-7','16')+24*mp('E-7','18'))/36);
is('E-6 to E-7, promoted at 18', agr({grade:'E-6',topGrade:'E-7',age:38,yos:16,priorAD:16}).pension, 0.50*12*(12*mp('E-6','16')+24*mp('E-7','18'))/36);
// 9. With 3% raises, the first year's checks: raises 2, 3 and 4 are in the window (15 + 2 to 15 + 5).
is('E-7 AGR with 3% raises', ret({grade:'E-7',age:38,yos:15,priorAD:15,civYears:0,cola:0.03}).agrPensionAnnual, 0.50*12*(12*mp('E-7','16')*1.03**2+12*mp('E-7','18')*1.03**3+12*mp('E-7','18')*1.03**4)/36);

// Guard pension: the 36 months right before the checks start, years of service still counting.
// 10. E-7, age 45, 12 years of service, works to 57 (24 years), paid at 60 (27 years). Window 24 to 27: 24 months at "over 24", 12 at "over 26".
//     Points: 365 for each of the 12 active years behind, 78 for each of the 12 drilling years ahead.
is('Guard E-7, paid at 60', ret({grade:'E-7',age:45,yos:12,civYears:15}).techResAnnual, ((365*12+78*12)/360)*0.025*12*(24*mp('E-7','24')+12*mp('E-7','26'))/36);
// 11. Same member with 36 deployed months after 2008: pay starts 3 years sooner, at 57. Window 21 to 24: 12 at "over 20", 24 at "over 22".
is('Guard E-7, paid at 57', ret({grade:'E-7',age:45,yos:12,civYears:15,depMonths:36}).techResAnnual, ((365*12+78*12)/360)*0.025*12*(12*mp('E-7','20')+24*mp('E-7','22'))/36);
// 12. Case 10 with 3% raises: the raises of years 12, 13 and 14, though the member stopped working after year 12.
is('Guard E-7, paid at 60, 3% raises', ret({grade:'E-7',age:45,yos:12,civYears:15,cola:0.03}).techResAnnual, ((365*12+78*12)/360)*0.025*12*(12*mp('E-7','24')*1.03**12+12*mp('E-7','24')*1.03**13+12*mp('E-7','26')*1.03**14)/36);

// The law says the HIGHEST 3 years. The engine takes the last 3, which is the same thing only if pay never goes down. Check every ladder.
let drops=0;
for(const g of Object.keys(D.basicPay)) for(const top of Object.keys(D.basicPay)) for(const yos of [0,3,8,14,20]){
  const i={...base,grade:g,topGrade:top,yos}; let last=0;
  for(let m=0;m<420;m++){ const v=E.milRateAt(D,i,(m+0.5)/12); if(v<last-0.001){ drops++; if(drops<6) console.log('  pay drops',g,top,yos,(m/12).toFixed(1)); } last=v; } }
for(const g of [5,7,9,11,12,13]) for(let s=1;s<=10;s++){ let last=0; for(let m=0;m<420;m++){ const v=E.civRateAt(D,{...base,cgrade:g,cstep:s},(m+0.5)/12); if(v<last-0.001) drops++; last=v; } }
yes('pay never goes down, so the last 36 months are the highest 36', drops===0);
console.log('RESULT',n,'checks,',bad,'wrong'); process.exit(bad?1:0);
