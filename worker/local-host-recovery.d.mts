export function saveLocalRecoveryDraft(api:string,record:unknown,options?:{database?:IDBFactory;schedule?:typeof setTimeout;cancel?:typeof clearTimeout}):Promise<boolean>;
