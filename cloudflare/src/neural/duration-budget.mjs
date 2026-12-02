// Coordinator time includes the time awaiting its one active shard. A one-hour
// ceiling therefore reserves roughly two DO-hours/day, leaving room for the city.
export const NEURAL_DURATION_BUDGET_KEY='neuralDurationBudget:v1';
export const NEURAL_DURATION_QUANTUM_MS=45_000;
const DAY_MS=86_400_000,FREE_DAILY_CEILING_MS=3_600_000;
export function neuralDailyWallLimit(configured){
 const value=Number(configured);
 return Number.isFinite(value)&&value>0?Math.max(NEURAL_DURATION_QUANTUM_MS,Math.min(FREE_DAILY_CEILING_MS,Math.floor(value))):FREE_DAILY_CEILING_MS;
}
export function neuralDurationBudget(record,now,limit=FREE_DAILY_CEILING_MS){
 const dayStartMs=Math.floor(now/DAY_MS)*DAY_MS;
 if(record?.version!==1||record.dayStartMs!==dayStartMs)return {version:1,dayStartMs,usedMs:0,reservation:null};
 const usedMs=Number.isFinite(record.usedMs)&&record.usedMs>=0?record.usedMs:limit;
 return {...record,usedMs};
}
export function nextNeuralBudgetAt(record,now,limit=FREE_DAILY_CEILING_MS,jitterMs=1500){
 const budget=neuralDurationBudget(record,now,limit);
 return budget.usedMs+NEURAL_DURATION_QUANTUM_MS<=limit?now:budget.dayStartMs+DAY_MS+Math.max(1,Math.min(60_000,jitterMs));
}
export function reserveNeuralDuration(record,now,id,limit=FREE_DAILY_CEILING_MS){
 const budget=neuralDurationBudget(record,now,limit);
 if(nextNeuralBudgetAt(budget,now,limit)>now)return null;
 const reservation={id,dayStartMs:budget.dayStartMs,startedAtMs:now,reservedMs:NEURAL_DURATION_QUANTUM_MS};
 return {...budget,usedMs:budget.usedMs+reservation.reservedMs,reservation};
}
export function settleNeuralDuration(record,reservation,now){
 if(!record||record.version!==1||record.dayStartMs!==reservation.dayStartMs||record.reservation?.id!==reservation.id)return record;
 // Unfinished reservations stay charged across eviction/crashes. Only a proven
 // completed quantum can exchange its reservation for measured elapsed time.
 const elapsedMs=Math.max(1,Number(now)-reservation.startedAtMs),dayStartMs=Math.floor(now/DAY_MS)*DAY_MS;
 if(dayStartMs>reservation.dayStartMs)return {version:1,dayStartMs,usedMs:Math.max(1,now-dayStartMs),reservation:null};
 return {...record,usedMs:Math.max(0,record.usedMs-reservation.reservedMs)+elapsedMs,reservation:null};
}
