import test from'node:test';import assert from'node:assert/strict';import{libertySiteOpen}from'../worker/liberty-site-hours.mjs';
test('source hours include opening, exclude closing and handle overnight midnight',()=>{
 const at=(h,m=0)=>({hour:h,minute:m});for(const [hours,yes,no]of[[[7,23],[at(7),at(22,59)],[at(6,59),at(23)]],[[18,2],[at(18),at(0),at(1,59)],[at(2),at(17)]],[[0,24],[at(0),at(23,59)],[]],[[8,8],[],[at(8),at(0)]]]){for(const c of yes)assert.equal(libertySiteOpen({openHours:hours},c),true);for(const c of no)assert.equal(libertySiteOpen({openHours:hours},c),false);}
 assert.throws(()=>libertySiteOpen({openHours:[-1,30]},at(3)));assert.throws(()=>libertySiteOpen({openHours:[0,24]},at(24)));
});
