/** The Liberty client receives only current-city systems; saved input is untouched. */
export function libertyObserverSnapshot(snapshot){
 const result={...snapshot,cityProfile:'liberty'};
 for(const key of ['northF1','worldCup','international','mainlandStats','nationalDefense','nationalServices','spaceProgram'])delete result[key];
 return result;
}
