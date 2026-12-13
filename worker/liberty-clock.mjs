// User-selected native city clock. Existing legacy worlds retain their prior
// clock until the coordinated native-world migration is explicitly activated.
export const LIBERTY_GAME_SECONDS_PER_REAL_SECOND=15;

// Biology was calibrated over 120 game seconds in the former city. Slowing
// the wall clock must not make a resident hungry/exhausted eight times a day.
const PHYSIOLOGY_REFERENCE_GAME_SECONDS=120;
export function libertyPhysiologySteps(gameSeconds){
 if(!Number.isFinite(gameSeconds)||gameSeconds<0)throw Error('Invalid physiology duration');
 return gameSeconds/PHYSIOLOGY_REFERENCE_GAME_SECONDS;
}
export function libertyElapsedProbability(probability,gameSeconds){
 if(!Number.isFinite(probability)||probability<0||probability>1)throw Error('Invalid physiology probability');
 const steps=libertyPhysiologySteps(gameSeconds);
 return steps===0?0:probability===1?1:-Math.expm1(Math.log1p(-probability)*steps);
}
