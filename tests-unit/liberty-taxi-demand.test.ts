import test from 'node:test';import assert from 'node:assert/strict';import{libertyTaxiOpportunities}from'../src/liberty-taxi-demand.ts';
test('taxi demand includes a real idle adult with a long payable outing and excludes sick or working people',()=>{
 const person={id:'A',alive:true,money:100,ageYears:30,health:90,energy:80,traveling:false,currentLocationId:'HOME',action:'socializing'},people=[person,{...person,id:'SICK',illness:'flu'},{...person,id:'WORK',action:'working as teacher'}],before=JSON.stringify(people);
 const options={people,origin:{x:0,y:2,z:0},pose:()=>({x:20,y:2,z:0,visible:true}),entrance:(id:string)=>({id,x:1000,y:2,z:0}),facilities:[{id:'park',type:'social'}],rotation:0};
 const offers=libertyTaxiOpportunities(options);assert.equal(offers.length,1);assert.equal(offers[0].person.id,'A');assert.equal(offers[0].offer,true);assert.equal(JSON.stringify(people),before);
});
