import{validateLibertyResidentHandover,libertyResidentCommitments}from'./liberty-resident-handover.mjs';
const native=w=>Boolean(w?.libertyGeography||w?.libertyLifecycle||w?.flies?.some(f=>f.nativeGeography));
/** Device checkpoints may finish only a server-issued drain. They cannot
 * request a source revision, discard an active map, or change its clock. */
export function validateLibertyHandoverCheckpoint(previous,next,{nativeResidentVersion,runtime}={}){
 const was=native(previous),is=native(next),before=previous.libertyHandover,after=next.libertyHandover,draining=before?.status==='draining';
 if(!draining){
  if(was!==is)throw Error('native_activation_requires_server_handover');
  if(JSON.stringify(before)!==JSON.stringify(after))throw Error('native_handover_requires_server_request');
  if(next.timeScale!==previous.timeScale)throw Error('native_clock_requires_server_handover');
  return false;
 }
 if(nativeResidentVersion!==1||!runtime||!after||after.version!==1||before.sourceId!==after.sourceId||before.revision!==after.revision||before.requestedAt!==after.requestedAt||before.deadline!==after.deadline)throw Error('native_handover_capability_mismatch');
 validateLibertyResidentHandover(previous,runtime);
 if(is){
  const cap=next.libertyLifecycle;
  if(was||after.status!=='activated'||cap?.sourceId!==before.sourceId||cap.revision!==before.revision||cap.activatedAt<previous.simulationAgeSeconds||cap.activatedAt>next.simulationAgeSeconds||after.finishedAt!==cap.activatedAt||next.timeScale!==runtime.timeScale||after.waiting?.length||Object.keys(after.held||{}).length)throw Error('invalid_native_handover_completion');
  if((next.cityVisitors?.visitors||[]).some(f=>f.alive&&!f.departed)||next.flies.some(f=>f.alive&&libertyResidentCommitments(f,next.simulationAgeSeconds).some(key=>!['traveling','onTrain'].includes(key))))throw Error('native_handover_still_has_service_obligations');
  return true;
 }
 if(next.timeScale!==previous.timeScale)throw Error('native_clock_requires_server_handover');
 if(after.status==='draining')validateLibertyResidentHandover(next,runtime);
 else if(after.status!=='deferred'||!Number.isFinite(after.finishedAt)||after.finishedAt<before.requestedAt||after.finishedAt>next.simulationAgeSeconds||Object.keys(after.held||{}).length)throw Error('invalid_native_handover_deferral');
 return false;
}
/** A checkpoint can span two simulation rates. Re-anchor the server lease at
 * the saved activation instant so subsequent uploads do not gain extra time. */
export function libertyHandoverLeaseClock(previous,next,lease){
 if(native(previous)||!native(next))return lease;
 const at=next.libertyLifecycle.activatedAt,oldScale=previous.timeScale;
 return{...lease,baseAge:at,startedAt:lease.startedAt+(at-lease.baseAge)/oldScale*1000};
}
