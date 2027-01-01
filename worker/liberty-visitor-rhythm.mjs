/** Daily intentions compete in the ordinary brain decision. Only a physical
 * purchase records fulfillment; choosing a restaurant never counts as eating. */
export function libertyVisitorRhythm(person,now){
 if(person.kind!=='visitor'||!Number.isFinite(now))return{mealDue:false,shoppingDue:false};
 const day=Math.floor(now/86400),hour=((now%86400)+86400)%86400/3600;
 const offset=[...person.id].reduce((n,c)=>(n+c.charCodeAt(0))%61,0)/120;
 const lastMeal=Number(person.nativeGeography?.lastMealAt),lastShopping=Number(person.nativeGeography?.lastShoppingAt);
 const meals=[7+offset,12+offset,18+offset].filter(start=>hour>=start&&hour<start+3);
 const mealDue=meals.length>0&&person.hunger>15&&(!Number.isFinite(lastMeal)||lastMeal<(day*24+meals.at(-1))*3600)&&(!Number.isFinite(lastMeal)||now-lastMeal>=3*3600);
 const shoppingDue=hour>=10+offset&&hour<19&&(!Number.isFinite(lastShopping)||Math.floor(lastShopping/86400)<day)&&Number(person.money||0)>=Number(person.returnFareReserve||0)+35;
 return{mealDue,shoppingDue};
}
