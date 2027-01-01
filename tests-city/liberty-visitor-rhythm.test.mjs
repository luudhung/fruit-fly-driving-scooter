import test from'node:test';import assert from'node:assert/strict';import{libertyVisitorRhythm}from'../worker/liberty-visitor-rhythm.mjs';
test('visitor dining and shopping follow daily hours, fulfillment receipts and the reserved return fare',()=>{
 const person={id:'VIS-000001',kind:'visitor',hunger:30,money:500,returnFareReserve:200,nativeGeography:{}};
 assert.equal(libertyVisitorRhythm(person,8*3600).mealDue,true);assert.equal(libertyVisitorRhythm(person,8*3600).shoppingDue,false);assert.equal(libertyVisitorRhythm(person,11*3600).shoppingDue,true);assert.equal(libertyVisitorRhythm(person,23*3600).mealDue,false);assert.equal(libertyVisitorRhythm(person,23*3600).shoppingDue,false);
 person.nativeGeography.lastMealAt=8*3600;assert.equal(libertyVisitorRhythm(person,8.5*3600).mealDue,false);assert.equal(libertyVisitorRhythm(person,13*3600).mealDue,true);person.hunger=10;assert.equal(libertyVisitorRhythm(person,13*3600).mealDue,false);
 person.nativeGeography.lastShoppingAt=11*3600;assert.equal(libertyVisitorRhythm(person,15*3600).shoppingDue,false);assert.equal(libertyVisitorRhythm(person,86400+11*3600).shoppingDue,true);person.money=220;assert.equal(libertyVisitorRhythm(person,86400+11*3600).shoppingDue,false);assert.deepEqual(libertyVisitorRhythm({...person,kind:'resident'},13*3600),{mealDue:false,shoppingDue:false});
});
