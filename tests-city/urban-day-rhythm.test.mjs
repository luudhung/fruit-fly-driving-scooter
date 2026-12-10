import test from 'node:test';import assert from 'node:assert/strict';import{urbanDayRhythm,urbanChoiceBias,taxiLeisureEligible}from'../worker/urban-day-rhythm.mjs';
const healthy={id:'R1',alive:true,homeId:'HOME',energy:90,health:90,sleepDebt:5,ageYears:35,action:'taking a walk'};
test('healthy residents prefer public daytime activities and return home at night',()=>{
 assert.equal(urbanDayRhythm(healthy,{hour:12}).active,true);assert.ok(urbanChoiceBias(healthy,{hour:12},'HOME','resting at home')<0);assert.ok(urbanChoiceBias(healthy,{hour:12},'park','taking a walk')>0);assert.ok(urbanChoiceBias(healthy,{hour:23},'HOME','sleeping')>0);
});
test('daytime activity never overrides illness, exhaustion or recovery',()=>{
 for(const extra of [{illness:'flu'},{energy:15},{health:40},{recoveringEnergy:true},{sleepDebt:80}]){const p={...healthy,...extra};assert.equal(urbanDayRhythm(p,{hour:12}).active,false);assert.ok(urbanChoiceBias(p,{hour:12},'HOME','resting at home')>0);}
});
test('generated taxi outings use free healthy adults and respect work and emergency duties',()=>{
 assert.equal(taxiLeisureEligible(healthy),true);for(const extra of [{indoors:true},{traveling:true},{onTrain:true},{illness:'flu'},{sleeping:true},{ageYears:12},{energy:10},{action:'working as doctor'},{publicServiceRole:'police'}])assert.equal(taxiLeisureEligible({...healthy,...extra}),false);
});
