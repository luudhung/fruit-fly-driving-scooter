/** Temporary prepaid hotel rooms never become resident-owned housing. */
export function libertySourceUnitKey(person,purpose='housing'){
 return purpose==='hotel'?'visitor:'+person.id:person.householdId||'resident:'+person.id;
}
