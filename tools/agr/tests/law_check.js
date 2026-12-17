// Every GS grade x step x locality, every WG/WL/WS grade x step x wage area, and every military grade against the edges that change a right,
// each with a different career, through the page's engine and through law.js (written from the law, no shared math). Goal: NO DIFFERENCES.
// Usage: node law_check.js site/apps/agr-calculator.html [show]   quick = QUICK=1 (1 in 40) · another mix = SEED=n · split = SH=0 NS=8
const fs=require('fs'),vm=require('vm'),{law}=require('./law.js');
const h=fs.readFileSync(process.argv[2],'utf8');const c={module:{exports:{}}};vm.createContext(c);vm.runInContext(h.match(/<script id="engine">([\s\S]*?)<\/script>/)[1],c);const E=c.module.exports;
const D=JSON.parse(h.match(/<script id="calcdata" type="application\/json">([\s\S]*?)<\/script>/)[1]);const Y=new Date().getFullYear();
const tot={},first={};let n=0;
const SH=+process.env.SH||0,NS=+process.env.NS||(process.env.QUICK?40:1);let seen=0;function cmp(i){ if((seen++)%NS!==SH) return; n++; let r,l; try{ r=E.retirement(D,i); l=law(D,i,Y); }catch(e){ tally('THROW',i,e.message,''); return; }
  const near=(a,b)=>Math.abs((a||0)-(b||0))<=Math.max(1,.0001*Math.abs(b||0));
  const chk=(k,a,b)=>{ if(!near(a,b)) tally(k,i,a,b); };
  chk('lastday',r.techRetAge,l.endAge); chk('fers',r.fersAnnual,l.fers); chk('supplement',r.fersSuppMonthly,l.supp); if(l.fers) chk('fersStart',r.fersStartAge,l.fersStart); chk('defFers',r.defFers,l.defFers); if(l.defFers) chk('defStart',r.defFersStartAge,l.defStart);
  chk('guard-'+(i.mode),r.techResAnnual,l.guard); if(l.guard&&i.mode==='dst') chk('guardStart',r.techResStartAge,l.guardStart);
  if(!i.cola){ chk('civHealth',r.civHealthLife,l.civHealth); if(i.mode==='dst') chk('agrHealth',r.agrHealthLife,l.agrHealth); }
  if(i.mode==='dst'){ chk('agr',r.agrPensionAnnual,l.agr); if(l.agr) chk('agrStart',r.agrActive?r.agrRetAge:r.agrPenStartAge,l.agrStart); } }
function tally(k,i,a,b){ tot[k]=(tot[k]||0)+1; (first[k]=first[k]||[]).length<3&&first[k].push([JSON.stringify(i),a,b].join(' | ')); }
module.exports={cmp,D,E,tot,first,count:()=>n,c};
if(require.main===module){ const t0=Date.now();
const mha=Object.keys(D.mhaLabels)[0], base={deps:'yes',filing:'married',fersCohort:'y2014plus',tspCiv:5,tspMil:5,hourlyOverride:0,cola:0,state:'LA',oha:null,mha,commAD:0,depMonths:0,locPct:17.06,wageArea:D.states.LA.fwsDefault,retsys:'legacy',mode:'dst'};
let seed=+process.env.SEED||11;const R=()=>(seed=(seed*16807)%2147483647)/2147483647,pick=a=>a[Math.floor(R()*a.length)],I=(a,b)=>a+Math.floor(R()*(b-a+1));
const grades=Object.keys(D.basicPay), locs=Object.values(D.localityPct), areas=Object.keys(D.fws), st=D.stateList.map(s=>s.code);
const ladTop=g=>{const L=/E$/.test(g)?['O-1E','O-2E','O-3E','O-4','O-5','O-6']:g[0]==='E'?['E-1','E-2','E-3','E-4','E-5','E-6','E-7','E-8','E-9']:g[0]==='W'?['W-1','W-2','W-3','W-4','W-5']:['O-1','O-2','O-3','O-4','O-5','O-6'];return pick(L.slice(L.indexOf(g)));};
const mil=()=>{const age=I(18,59),yos=Math.min(age-17,I(0,40))+(I(0,3)?0:pick([0,.1,.5,.9]))*(age>18?1:0),y=Math.min(yos,age-17),ad=I(0,3)===0?0:Math.round(Math.min(y,19.9)*R()*10)/10,g=pick(grades);
  const civ=Math.round(R()*Math.max(0,Math.min(42,age-16))*10)/10, comm=/^O/.test(g)?Math.round(ad*R()*10)/10:0;return {age,yos:y,priorAD:ad,commAD:comm,enlAD:ad-comm,grade:g,topGrade:ladTop(g),retsys:pick(['legacy','brs']),civYears:civ,milBuy:R()<.3?Math.round(Math.min(civ,ad)*R()*10)/10:0,filing:pick(['married','single']),deps:pick(['yes','no']),depMonths:I(0,2)?0:I(0,Math.floor(Math.min(226,ad*12))),cola:pick([0,0,.03]),mode:pick(['dst','dst','t5'])};};
// every GS grade x step x locality; every WG/WL/WS grade x step x wage area; each with a fresh, random military and civilian history
for(let g=1;g<=15;g++)for(let s=1;s<=10;s++)for(const p of locs)cmp({...base,...mil(),paysys:'GS',cgrade:g,cstep:s,locPct:p});
for(const a of areas)for(const sys of ['WG','WL','WS'])for(let g=1;g<=(sys==='WS'?19:15);g++)for(let s=1;s<=5;s++)cmp({...base,...mil(),paysys:sys,cgrade:g,cstep:s,wageArea:a});
// every military grade x years of service x the edges that change a right: 5/10/20/30 civilian years, 19/20/21 military years, ages to 59
if(!process.env.SKIP)for(const g of grades)for(const yos of [0,1.9,2,4,8,10,12,14,16,17,18,19,19.9,20,21,24,26,30])for(const age of [35,44,49,50,53,55,56,57,58,59]){if(yos>age-17)continue;for(const civ of [0,1,2.9,3,4.9,5,9,10,15,19.9,20,27,30])for(const ad of [0,1,9.9,10,17,18,19,19.9]){if(ad>yos||civ>age-16)continue;
  const m={...base,age,yos,priorAD:ad,commAD:/^O/.test(g)?Math.min(ad,10):0,grade:g,topGrade:ladTop(g),civYears:civ,paysys:pick(['GS','WG']),cgrade:I(5,13),cstep:I(1,5),retsys:pick(['legacy','brs'])};cmp(m);cmp({...m,mode:'t5'});}}
console.log(n,'members in',((Date.now()-t0)/1000).toFixed(0)+'s');for(const k in tot){console.log('DIFF',k,tot[k]);if(process.argv[3])for(const x of first[k])console.log('    ',x);}
if(!Object.keys(tot).length)console.log('NO DIFFERENCES');else process.exitCode=1;}
