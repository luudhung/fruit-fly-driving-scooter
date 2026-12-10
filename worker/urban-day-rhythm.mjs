const hash=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
export function urbanDayRhythm(fly,clock){
 const offset=(hash(fly.id)%75)/60,hour=Number(clock.hour||0)+Number(clock.minute||0)/60;
 const daytime=hour>=6.5+offset*.5&&hour<21.5+offset*.6;
 const needsRest=Boolean(fly.illness||fly.recoveringEnergy||Number(fly.energy??100)<32||Number(fly.health??100)<65||Number(fly.sleepDebt||0)>65);
 return{daytime,needsRest,active:daytime&&!needsRest};
}
/** Bias decisions, preserving illness, fatigue, essential work and each brain's
 * ordinary candidate scoring. No position or visible/indoor flag is fabricated. */
export function urbanChoiceBias(fly,clock,id,action){
 const rhythm=urbanDayRhythm(fly,clock),home=id===fly.homeId;
 if(rhythm.needsRest)return home&&/sleep|rest/.test(action)?35:0;
 if(rhythm.daytime){if(home&&/sleep|rest/.test(action))return-70;return /walk|socializ|shopping|visiting|exploring|exercis/.test(action)?24:0;}
 if(home&&/sleep/.test(action))return 55;
 return /walk|exercis|shopping/.test(action)?-22:0;
}
export function taxiLeisureEligible(person){
 return person.alive!==false&&!person.traveling&&!person.indoors&&!person.sleeping&&!person.illness&&!person.recoveringEnergy&&Number(person.ageYears??30)>=18&&Number(person.health??100)>=60&&Number(person.energy??100)>=30&&!person.onTrain&&!person.onPlane&&!person.onFireEngine&&!person.onAmbulance&&!person.playerTaxi&&!person.nationalServiceDuty&&!person.publicServiceRole&&!person.urbanTask&&!/working|teaching|managing|recover|rest|sleep|detain|shelter|care|duty/i.test(String(person.action||''));
}
