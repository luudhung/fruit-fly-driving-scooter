/** Free-plan limits are account-wide and reset at UTC midnight. */
export function nextFreeQuotaResetAt(now=Date.now()){
 return Math.floor(now/86400000)*86400000+86400000;
}
export function isFreeDurationQuotaError(error){
 return /Exceeded allowed duration in Durable Objects free tier/i.test(String(error?.message||error));
}
