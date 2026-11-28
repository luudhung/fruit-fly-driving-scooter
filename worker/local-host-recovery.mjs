// A replaced owner must never overwrite the authoritative city's newer state.
// Retain only its latest unsaved document locally for explicit recovery instead.
const DATABASE='fulllife-local-recovery-v1',STORE='latest',TIMEOUT_MS=5000;
export async function saveLocalRecoveryDraft(api,record,{database=globalThis.indexedDB,schedule=setTimeout,cancel=clearTimeout}={}){
 if(!database)return false;
 return new Promise(resolve=>{
  let connection,finished=false;
  const complete=saved=>{if(finished)return;finished=true;cancel(timer);connection?.close();resolve(saved);};
  const timer=schedule(()=>complete(false),TIMEOUT_MS);
  let request;
  try{request=database.open(DATABASE,1);}catch{complete(false);return;}
  request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(STORE))request.result.createObjectStore(STORE);};
  request.onerror=()=>complete(false);request.onblocked=()=>complete(false);
  request.onsuccess=()=>{
   connection=request.result;if(finished){connection.close();return;}
   try{
    const transaction=connection.transaction(STORE,'readwrite');
    transaction.oncomplete=()=>complete(true);transaction.onerror=transaction.onabort=()=>complete(false);
    // One entry per city API, overwritten atomically. Never accumulate a second
    // historical brain archive or remove the previous draft on a failed write.
    transaction.objectStore(STORE).put(record,String(api).replace(/\/$/,''));
   }catch{complete(false);}
  };
 });
}
