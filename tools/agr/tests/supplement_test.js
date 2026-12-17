// The FERS supplement (5 U.S.C. 8421(b)) against OPM's own worked examples (CSRS and FERS Handbook, chapter 51, March 2022) and figures
// worked by hand; and whole months of service (5 U.S.C. 8411(a)(1), 10 U.S.C. 1405(b)). Usage: node supplement_test.js site/apps/agr-calculator.html
const fs=require('fs'), vm=require('vm');
const html=fs.readFileSync(process.argv[2],'utf8');
const D=JSON.parse(html.match(/<script id="calcdata" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const ctx={module:{exports:{}}}; vm.createContext(ctx); vm.runInContext(html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1],ctx);
const E=ctx.module.exports;
const base={grade:'E-6',topGrade:'E-6',yos:19,age:46,priorAD:12,state:'LA',oha:null,locPct:17.06,mha:Object.keys(D.mhaLabels).find(k=>D.mhaState[k]==='LA'),wageArea:D.states.LA.fwsDefault,paysys:'GS',cgrade:9,cstep:5,civYears:19,deps:'yes',filing:'married',retsys:'legacy',fersCohort:'y2014plus',tspCiv:5,tspMil:5,hourlyOverride:0,cola:0,mode:'dst'};
const ret=o=>E.retirement(D,{...base,...o});
let bad=0,n=0;
const is=(what,got,want,tol=0.005)=>{ n++; const ok=Math.abs(got-want)<=tol; if(!ok) bad++; console.log((ok?'ok   ':'WRONG ')+what+': '+got+(ok?'':' expected '+want)); };
const years=(total,kept)=>Array(kept).fill(total/kept).concat(Array(5).fill(0)); // OPM's total after the 5 lowest are marked out, and those 5

// OPM example 1 (Schmidt, 2020): 36 years, 31 used, total $3,665,781.30, bend points $960 and $5,785, 33 years of FERS: $1,742 a month.
is('OPM example 1', E.suppFrom(years(3665781.30,31),33,[960,5785]), 1742);
// OPM example 3 (2021): 34 years, 29 used, total $2,975,354.62, bend points $996 and $6,002, 26 years of FERS: $1,310 a month.
is('OPM example 3', E.suppFrom(years(2975354.62,29),26,[996,6002]), 1310);
// OPM example 2 (2015) is for someone born early enough for a smaller age reduction than 30%, which nobody this page takes has. Its benefit
// before that reduction: average $8,048, bend points $826 and $4,980: $2,532.80.
is('OPM example 2, before the age reduction', Math.floor(E.ssPIA(8048,[826,4980])*10)/10, 2532.80);

// By hand. GS-9 step 5, Rest of U.S., 46 with 19 years, out at 57 with 30. Years counted: the one they turn 22 to the one before, 35, less 5.
// 24 past years and the next 2 at step 5 (21 of them kept), 2 at step 6, 3 at 7, 3 at 8, 1 at 9:
// 21 x 69,954 + 2 x 72,012 + 3 x 74,070 + 3 x 76,128 + 78,186 = 2,141,838; / 360 = 5,949. 90% of 1,286 + 32% of 4,663 = 2,649.50; x 70% = 1,854; x 30/40 = 1,390.
is('GS-9/5, 57 with 30 years', ret({}).fersSuppMonthly, 1390);
// WG-10 step 5 in area 060 the whole time: 45.47 x 2,087 / 12 = 7,907; 1,157.40 + 2,068.16 + 15% of 158 = 3,249.20; x 70% = 2,274; x 30/40 = 1,705.
is('WG-10/5, 57 with 30 years', ret({paysys:'WG',cgrade:10,cstep:5,wageArea:'060'}).fersSuppMonthly, 1705);
// Drill pay never counts: a colonel and a private in the same civilian job get the same supplement.
is('rank makes no difference', ret({grade:'O-6',topGrade:'O-6',commAD:12}).fersSuppMonthly, ret({grade:'E-3',topGrade:'E-3'}).fersSuppMonthly);
// Years of service round to the nearest whole year: 30.5 counts as 31, 30.4 as 30. 1,854 x 31/40 = 1,436.
is('30.5 years counts as 31', ret({civYears:19.5}).fersSuppMonthly, 1436); is('30.4 years counts as 30', ret({civYears:19.4}).fersSuppMonthly, 1390);
// None without an immediate, unreduced pension: 57 with 29.9 years waits until 60 and gets no supplement.
is('57 with 29.9 years: none', ret({civYears:18.9}).fersSuppMonthly, 0);
// The raises view carries the yearly raises to the last day: 11 of them.
is('with 3% raises', ret({cola:0.03}).fersSuppMonthly, 1390*1.03**11);

// Whole months. 19.9 + 11 = 30.9 years is 370.8 months: 370 count.
{ const a=ret({civYears:19.9}); is('FERS: 30.9 years pays on 30 years 10 months', a.fersAnnual, 0.01*a.high3Civ*370/12); }
{ const a=ret({civYears:17.7}); is('FERS left behind: 17.7 years pays on 17 years 8 months', a.defFers, 0.01*D.gsBase['GS-9'][4]*1.1706*212/12); }
// AGR: 12 active years in 19; 7 x 365/350 of a year of drilling is taken as the page does; 63 points a drilling year / 360; the total cut to the month.
{ const t=E.agrTwenty(D,base); is('AGR: years of service are whole months', t.yrsCredit*12, Math.floor((20+t.drillCredit)*12+1e-6),1e-6); }
// Military years bought back (5 U.S.C. 8410, 8411(c)(2); OPM Handbook ch. 51). 19 civilian years, 4 of them bought back.
{ const a=ret({milBuy:4}), b=ret({}); // the AGR path reaches 20 active years, so the 4 leave FERS: 15 years are frozen. The pension for staying keeps them.
  is('bought back: the pension for staying is the same', a.fersAnnual, b.fersAnnual);
  is('bought back: FERS left behind loses them', a.defFers, 0.01*D.gsBase['GS-9'][4]*1.1706*15);
  is('bought back: the supplement counts 26 of 30 years', a.fersSuppMonthly, Math.floor(1854*26/40)); }
{ const a=ret({milBuy:4,priorAD:5,age:50,yos:19,civYears:19}); // cannot reach 20 active years by 60: a Guard pension lets FERS keep them
  is('bought back: kept beside a Guard pension', a.defFers, 0.01*D.gsBase['GS-9'][4]*1.1706*19); }
is('bought back: 6 years, 2 bought, is under the 5 civilian years', ret({civYears:6,milBuy:2}).defFers, 0);
// 60 with 20 years, but only 4.6 of them civilian: no pension, so no supplement either (found by law_check.js).
{ const a=ret({age:59,yos:18.9,priorAD:15.9,civYears:19.2,milBuy:15.6}); is('no pension, no supplement', a.fersSuppMonthly+a.fersAnnual, 0); }
// Health cost in retirement (10 U.S.C. 1086(d)): out at 54 as an AGR, 57 as a technician with a Guard pension. The TRICARE fee to 65, then Part B for two.
{ const a=ret({}), P=D.params, fee=P.tricareRetireeAnnual.A_fam, fehb=P.fehbAnnualEmployee.family;
  is('AGR: 11 years of fees, 20 of Part B for two', a.agrHealthLife, 11*fee+20*2*12*202.90);
  is('technician: 3 of FEHB, 5 of fees, 20 of Part B for two', a.civHealthLife, 3*fehb+5*fee+20*2*12*202.90);
  is('single: Part B for one', ret({filing:'single',deps:'no'}).agrHealthLife, 11*P.tricareRetireeAnnual.A_ind+20*12*202.90);
  is('Title 5, never 20 Guard years: FEHB to 85, no Part B', ret({mode:'t5'}).civHealthLife, 28*fehb); }
// Postponed pension (57 with 25 years): FEHB stops, and the 3 years to 60 are charged at the same price.
is('the years from 57 to 60 are charged', ret({civYears:14}).bridgeHealth, 3*D.params.fehbAnnualEmployee.family);
console.log('RESULT',n,'checks,',bad,'wrong'); process.exit(bad?1:0);
