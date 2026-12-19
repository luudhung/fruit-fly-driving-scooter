/** Shared source-site hours. Equal endpoints mean closed, except explicit 0–24. */
export function libertySiteOpen(site,clock){
 const hours=site?.openHours||[0,24],hour=Number(clock?.hour)+Number(clock?.minute||0)/60;
 if(!Number.isFinite(hour)||hour<0||hour>=24||!Array.isArray(hours)||hours.length!==2||!hours.every(h=>Number.isFinite(h)&&h>=0&&h<=24))throw Error('Invalid source site hours');
 if(hours[0]===0&&hours[1]===24)return true;
 return((hour-hours[0]+24)%24)<((hours[1]-hours[0]+24)%24);
}
