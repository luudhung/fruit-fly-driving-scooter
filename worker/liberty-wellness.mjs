/** One administrator-requested recovery pulse. Ordinary needs and illness resume
 * afterwards; never resurrect, replace a brain, teleport or create money. */
export const LIBERTY_WELLNESS_PULSE='2026-12-10-active-neighbourhoods';
export function applyLibertyWellnessPulse(state){
 if(state?.libertyWellness?.id===LIBERTY_WELLNESS_PULSE)return 0;
 let count=0;for(const person of state?.flies||[]){if(!person.alive||person.departed)continue;
  Object.assign(person,{health:100,energy:100,hunger:0,thirst:0,sleepDebt:0,illness:null,recoveringEnergy:false,sleeping:false,stress:0,happiness:95,loneliness:10});
  if(/sleep|rest|recover|seeking care|going to .*hospital/i.test(person.action||'')){person.actionUntil=0;person.pendingAction=null;if(!person.traveling)person.action='ready for the day';}
  count++;
 }
 state.libertyWellness={id:LIBERTY_WELLNESS_PULSE,at:Number(state.simulationAgeSeconds||0),residents:count};return count;
}
