import {loadLibertyNativeRuntime,nativeManifestURL} from '../../worker/liberty-native-loader.mjs';
import {validateLibertyNativeWorld} from '../../worker/liberty-native-lifecycle.mjs';
import {validateLibertyHandoverCheckpoint,libertyHandoverLeaseClock} from '../../worker/liberty-handover-checkpoint.mjs';
import {beginLibertyResidentHandover,validateLibertyResidentHandover} from '../../worker/liberty-resident-handover.mjs';
import {validateLibertyNativeVisitorTransition} from '../../worker/liberty-native-visitors.mjs';
import {libertyObserverSnapshot} from '../../worker/liberty-observer.mjs';
import {nextFreeQuotaResetAt,isFreeDurationQuotaError} from './free-quota.mjs';
import {validateCheckpointObserver,checkpointObserverForStream} from '../../worker/local-observer.mjs';
import {readJsonStream,jsonValueStream} from '../../worker/json-stream.mjs';
import {MAP_VERSION} from '../../worker/city-map.mjs';
import {projectLocalDocument,unaliasLocalDocument,viewLocalDelta,commitLocalDelta,localDocumentState} from '../../worker/local-host-delta.mjs';
import {loadLocalHostJournal,clearLocalHostJournal,saveLocalHostBase,appendLocalHostDelta,localHostExportStream} from './local-host-journal.mjs';
import {LOCAL_HOST_TTL_MS,localHostSnapshot,mergeLocalHostCheckpoint,localHostClaimStream,localHostCheckpointStream} from '../../worker/local-host-state.mjs';
export {FlyWireBrainShard,FlyWireNeuralCoordinator} from "./neural/objects.mjs";
import { DurableObject } from "cloudflare:workers";
import {loadSnapshotHeader, loadSnapshot, saveSnapshot, saveSnapshotMapped, exportSnapshot, exportSnapshotMapped} from "./civilization-snapshot.mjs";
import {handleConflictControl} from '../../worker/conflict-control.mjs';
import {
  freshState,
  restoreState,setResidentGeography,setCityProfile,
  getRawState,
  getState,
  tick,
  mortalityReport,
  snapshotLooksUsable,
  setNeuralSyncEnabled,
  getSimulationConfig,
  getNeuralAgents,applyNeuralOutputs,getNeuralStatus,markNeuralCycleFailed,neuralActors,countries,
} from "../../worker/civilization-engine.mjs";

const DEFAULT_WORLD_ID = "WORLD-A";
const DEFAULT_ALARM_INTERVAL_MS = 15_000;
const DEFAULT_IDLE_MAX_STEPS = 90;
const ACTIVE_PERSIST_INTERVAL_MS = 60_000;
const MAX_RECOVERY_SECONDS = 15;

setNeuralSyncEnabled(false);
setCityProfile('liberty');

function corsHeaders(extra = {}) {
  return {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type,authorization",
    "cache-control": "no-store",
    ...extra,
  };
}

function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: corsHeaders({
      "content-type": "application/json; charset=utf-8",
      ...extraHeaders,
    }),
  });
}

function streamedJson(body) {
  return new Response(jsonValueStream(body), {headers:corsHeaders({'content-type':'application/json; charset=utf-8'})});
}

function nativeWorldData(state){return Boolean(state?.libertyGeography||state?.libertyLifecycle||state?.cityVisitors?.nativeLifecycle||state?.flies?.some(f=>f.nativeGeography)||state?.cityVisitors?.visitors?.some(f=>f.nativeGeography));}
function nativeRuntimeRequired(state){return nativeWorldData(state)||state?.libertyHandover?.status==='draining';}
function nativeVisitorRuntimeRequired(state){return Boolean(state?.cityVisitors?.nativeLifecycle||state?.libertyLifecycle?.visitorVersion||state?.libertyHandover?.status==='draining'&&state.libertyHandover.visitorVersion===1);}
function nativeAirportRuntimeRequired(state){return Boolean(state?.cityVisitors?.nativeAirport||state?.libertyLifecycle?.airportVersion||state?.libertyHandover?.status==='draining'&&state.libertyHandover.visitorVersion===1);}
function nativeAirportVersionFor(state){return state?.cityVisitors?.nativeAirport?.arrivalVersion===1||state?.libertyLifecycle?.airportArrivalVersion||state?.libertyHandover?.visitorVersion===1?2:1;}
function nativeVisitorHandoverRuntimeRequired(state){return state?.libertyHandover?.visitorVersion===1&&(state.libertyHandover.status==='draining'||state.libertyHandover.status==='deferred'&&state.cityVisitors?.visitors?.some(v=>v.handoverArchivePending));}

export class CivilizationWorld extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
    this.env = env;
    this.lastWallClockMs = Date.now();
    this.lastPersistMs = 0;
    this.storageStats = null;
    this.nextAlarmAtMs = null;
    this.queue = Promise.resolve();
    this.checkpointQueue = Promise.resolve();
    this.lastHeartbeatPersistMs = 0;
    this.deferInitialAlarm=false;
    this.localHost=null;this.localEpoch=0;this.localDocument=null;this.localObserver=null;this.localJournalMeta=null;this.archiveDormant=false;this.engineHydrated=false;
    this.baseKnownIds=new Set();this.baseAliveIds=new Set();
    // Incident-only read access to the last accepted journal, without loading
    // the simulation. Never reset/import or replace a checkpoint to recover it.
    if(env.CIV_RECOVERY_READONLY==='1'){this.ready=Promise.resolve();return;}

    this.ready = this.ctx.blockConcurrencyWhile(async () => {
      const bootAt=Date.now(),bootStage=(stage,extra={})=>console.log(JSON.stringify({event:'city_boot',stage,elapsedMs:Date.now()-bootAt,...extra}));
      bootStage('reading durable snapshot');
      const storedKnown=new Set(),storedAlive=new Set();
      const mapResident=f=>{storedKnown.add(f.id);if(f.alive){storedAlive.add(f.id);return f;}return null;};
      const hasJournal=Boolean(await this.ctx.storage.get('local-save:meta'));
      let saved=hasJournal?await loadSnapshotHeader(this.ctx.storage,{identityOnly:true}):await loadSnapshot(this.ctx.storage,{mapResident,livingOnly:true});
      bootStage('snapshot decoded',{living:saved?.state?.flies?.length||0,compressedBytes:saved?.stats?.compressedBytes||0});
      this.archiveDormant=true;
      if(saved&&!hasJournal&&!snapshotLooksUsable(saved.state))throw Error('Invalid saved civilization state');
      let base;
      if(saved){
        base=saved.state;this.storageStats=saved.stats;this.lastWallClockMs=saved.lastWallClockMs;this.lastPersistMs=saved.savedAtMs;
      }else{
        freshState();base=getRawState();this.lastWallClockMs=Date.now();
        this.storageStats=await saveSnapshot(this.ctx.storage,base,this.lastWallClockMs);this.lastPersistMs=Date.now();
      }
      this.baseKnownIds=storedKnown.size?storedKnown:new Set(base.flies.map(f=>f.id));
      this.baseAliveIds=storedAlive.size?storedAlive:new Set(base.flies.filter(f=>f.alive).map(f=>f.id));
      // Reconstruct against the persisted schema BEFORE the engine migrates maps.
      // A new map release must preserve every already-acknowledged browser save.
      bootStage('reading save journal');
      this.localHost=await this.ctx.storage.get('localHostLease')||null;
      const journal=await loadLocalHostJournal(this.ctx.storage,base,saved?.savedAtMs||0,(stage,extra)=>bootStage('journal '+stage,extra),{includeObserver:Boolean(this.localHost?.protocol===3&&this.localHost.clientMapVersion===MAP_VERSION&&this.localHost.expiresAt>Date.now())});
      if(hasJournal&&(!journal||journal.stale)){
        saved=await loadSnapshot(this.ctx.storage,{mapResident,livingOnly:true});if(!saved||!snapshotLooksUsable(saved.state))throw Error('Invalid fallback civilization snapshot');
        base=saved.state;this.storageStats=saved.stats;this.lastWallClockMs=saved.lastWallClockMs;this.lastPersistMs=saved.savedAtMs;
        this.baseKnownIds=storedKnown;this.baseAliveIds=storedAlive;
      }
      bootStage('journal decoded',{journalSequence:journal?.meta?.sequence||0});
      // Decoding an established world's journal already consumes most of one
      // Free-tier event CPU budget. Never combine that cold boot with a tick or
      // a full gzip checkpoint in the same alarm invocation.
      this.deferInitialAlarm=Boolean(journal&&!journal.stale);
      if(journal&&!journal.stale&&journal.state.historyCleanupVersion===1&&this.storageStats?.historyCleanupVersion!==1&&Number(this.storageStats?.compressedBytes)>8000000&&!(this.localHost?.expiresAt>Date.now())){
        // Compact the large historical archive BEFORE engine initialization
        // allocates routing indexes and live neural/service working sets.
        bootStage('compacting expired archive');
        this.storageStats=await saveSnapshotMapped(this.ctx.storage,journal.document,journal.lastWallClockMs);
        journal.meta=await saveLocalHostBase(this.ctx.storage,journal.document,null,{lastWallClockMs:journal.lastWallClockMs,epoch:journal.meta.epoch,sequence:journal.meta.sequence});
        this.localHost=null;
        bootStage('expired archive compacted',{compressedBytes:this.storageStats.compressedBytes});
      }
      this.localEpoch=Math.max(Number(this.localHost?.epoch||0),Number(journal?.meta?.epoch||0));
      const ownerWorld=journal?.document?.world||base,compatibleOwner=(!nativeRuntimeRequired(ownerWorld)||this.localHost?.nativeResidentVersion===1)&&(!nativeVisitorRuntimeRequired(ownerWorld)||this.localHost?.nativeVisitorVersion===1)&&(!nativeAirportRuntimeRequired(ownerWorld)||this.localHost?.nativeAirportVersion>=nativeAirportVersionFor(ownerWorld))&&(!nativeVisitorHandoverRuntimeRequired(ownerWorld)||this.localHost?.nativeHandoverVersion===1)&&this.localHost?.protocol===3&&this.localHost.clientMapVersion===MAP_VERSION&&Number(journal?.meta?.mapVersion??base.mapVersion)===MAP_VERSION;
      if(journal&&!journal.stale){
        this.localJournalMeta=journal.meta;this.lastWallClockMs=journal.lastWallClockMs;
        if(Number(journal.meta.mapVersion)===MAP_VERSION){
          // A compatible journal already contains the accepted city. Keep it
          // readable and transferable without allocating the simulation engine
          // beside the large decode in the same cold event. Expired owners are
          // hydrated by a later, separate alarm work unit.
          this.localDocument=journal.document;this.localObserver=journal.observer;
        }else await this.restoreEngine(journal.state);
      }else{
        await this.restoreEngine(base);
        if(journal?.stale)await clearLocalHostJournal(this.ctx.storage);
      }
      if(this.localHost&&!compatibleOwner){
        // A map migration has already adopted the saved document into the new
        // engine. The old browser no longer has a compatible delta base, so it
        // must be fenced immediately rather than renewing during leave grace.
        this.localHost.leaving=true;this.localHost.expiresAt=Math.min(this.localHost.expiresAt,Date.now());
        await this.ctx.storage.put('localHostLease',this.localHost);
      }
      await this.ensureAlarm();
      bootStage('ready',{living:(this.localDocument?Object.values(this.localDocument.actors):getRawState()?.flies||[]).filter(f=>f.alive).length});
    });
    if(env.NEURAL_ENABLED==='1'&&env.NEURAL_COORDINATOR){
      ctx.waitUntil(this.ready.then(()=>env.NEURAL_COORDINATOR.getByName(env.CIV_WORLD_ID||DEFAULT_WORLD_ID).ensureRunning()).catch(error=>console.error(JSON.stringify({event:'neural_start_failed',error:String(error)}))));
    }
  }

  withLock(fn) {
    const run = this.queue.then(fn, fn);
    this.queue = run.catch(() => {});
    return run;
  }

  alarmIntervalMs() {
    const configured = Number(this.env.CIV_ALARM_INTERVAL_MS || DEFAULT_ALARM_INTERVAL_MS);
    return Math.max(5_000, Math.min(60_000, configured));
  }

  idleMaxSteps() {
    const configured = Number(this.env.CIV_IDLE_MAX_STEPS || DEFAULT_IDLE_MAX_STEPS);
    return Math.max(10, Math.min(600, Math.floor(configured)));
  }

  async ensureAlarm() {
    const current = await this.ctx.storage.getAlarm();
    const now = Date.now();
    const interval = this.alarmIntervalMs();
    if (current == null || current < now - 2 * interval || current > now + interval + 1000) {
      const next = now + interval;
      await this.ctx.storage.setAlarm(next);
      this.nextAlarmAtMs=next;return next;
    }
    this.nextAlarmAtMs=current;return current;
  }

  async ensureNativeRuntime(state){
    const id=state.libertyLifecycle?.sourceId||state.cityVisitors?.nativeLifecycle?.sourceId||state.libertyHandover?.sourceId;
    if(!this.nativeSource||this.nativeSource.runtime.sourceId!==id){
      const base=this.env.CIV_NATIVE_SOURCE_ROOT||'https://fruit-fly-driving-scooter.vercel.app/liberty-residents/';
      this.nativeSource=await loadLibertyNativeRuntime(nativeManifestURL(base,state),{expectedId:id});
    }
    return this.nativeSource.runtime;
  }

  async restoreEngine(state){
    const previous=this.engineSourceRuntime||null,next=nativeRuntimeRequired(state)?await this.ensureNativeRuntime(state):null;
    if(next||previous)setResidentGeography(next);
    try{restoreState(state);this.engineSourceRuntime=next;this.engineHydrated=true;}
    catch(error){if(next||previous)setResidentGeography(previous);throw error;}
  }

  currentState(){return this.localDocument?localDocumentState(this.localDocument):getRawState();}

  neuralStatus(){
    if(!this.localDocument)return getNeuralStatus();
    const world=this.localDocument.world,bridge=world.neuralBridge||{};
    const actors=[...Object.values(this.localDocument.actors),...(world.cityVisitors?.visitors||[])].filter(f=>f.alive&&!f.departed);
    const freshFor=Math.max(120000,Number(bridge.intervalMs||1000)*3);
    const connected=actors.filter(f=>f.brain?.fullConnectome?.connected&&f.brain.fullConnectome.fullConnectome&&Date.now()-Number(f.brain.fullConnectome.lastSyncAt||0)<=freshFor);
    const steps=connected.map(f=>Number(f.brain.fullConnectome.neuralStepsTotal||0));
    return {...bridge,connected:connected.length>0,registeredBrains:connected.length,livingBrains:actors.length,
      residentBrains:actors.filter(f=>f.kind!=='visitor').length,visitorBrains:actors.filter(f=>f.kind==='visitor').length,
      registeredResidentBrains:connected.filter(f=>f.kind!=='visitor').length,registeredVisitorBrains:connected.filter(f=>f.kind==='visitor').length,
      allBrainsReady:actors.length>0&&connected.length===actors.length,minNeuralSteps:steps.length?Math.min(...steps):0,maxNeuralSteps:steps.length?Math.max(...steps):0,
      mode:connected.length===actors.length&&actors.length?'FULL_CONNECTOME':connected.length?'WARMING_FULL_CONNECTOME':'AWAITING_FULL_CONNECTOME',
      biologicalTimeScale:'Each neural step is 1 biological millisecond. CPU-budgeted batches do not run at biological real time.'};
  }

  mortalityView(){
    if(!this.localDocument)return mortalityReport();
    if(this.localObserver?.mortality)return this.localObserver.mortality;
    const dead=Object.values(this.localDocument.actors).filter(f=>!f.alive&&!f.migratedOut),byCause={},riskAtDeath={dehydrated:0,hungry:0,severeStress:0,lowHealth:0};
    for(const f of dead){const cause=f.causeOfDeath||'unrecorded';byCause[cause]=(byCause[cause]||0)+1;if(f.thirst>85)riskAtDeath.dehydrated++;if(f.hunger>85)riskAtDeath.hungry++;if(f.stress>92)riskAtDeath.severeStress++;if(f.health<25)riskAtDeath.lowHealth++;}
    return {recordedDeaths:dead.length,byCause,riskAtDeath,note:'Risk indicators may overlap; they are not proven causes of historical deaths.'};
  }

  async materializeLocalDocument(){
    if(this.localDocument){
      const document=this.journalDocument(this.localDocument),locations=this.engineHydrated?getRawState()?.locations:undefined;
      // Historical brains are already durable in the framed base. Neither
      // owner expiry nor background cognition needs to load them back into RAM.
      this.localObserver=null;
      await this.restoreEngine({...localDocumentState(document),locations});
      this.localDocument=null;this.localObserver=null;
    }
    // Release acknowledges the journal first. Replay accepted commands only
    // after this later archive hydration, retaining receipts across a crash.
    for(const command of this.localJournalMeta?.pendingCommands||[])countries.requestConflict(command);
  }

  journalDocument(document){
    // Preserve deaths since the last full base without copying historical brains.
    const source=this.engineHydrated?getRawState()?.flies:Object.values(this.localDocument?.actors||{});
    const recentDead=(source||[]).filter(f=>!f.alive&&(this.baseAliveIds.has(f.id)||!this.baseKnownIds.has(f.id)));
    return {world:document.world,actors:{...Object.fromEntries(recentDead.map(f=>[f.id,f])),...document.actors}};
  }

  async advanceTo(nowMs, reason = "request") {
    await this.ready;
    if(this.localHost&&this.localHost.expiresAt>nowMs)return {elapsedRealSeconds:0,steps:0,localHost:true};
    await this.materializeLocalDocument();
    if(this.localHost){
      for(const command of this.localHost.commands||[])countries.requestConflict(command);
      this.localHost=null;
      await this.ctx.storage.delete('localHostLease');
    }
    const elapsedRealSeconds = Math.max(0, (nowMs - this.lastWallClockMs) / 1000);
    if (elapsedRealSeconds < (reason==='local_claim'&&this.localJournalMeta?0.001:0.75)) return { elapsedRealSeconds, steps: 0 };

    const raw = getRawState();
    if (!snapshotLooksUsable(raw)) throw new Error("Invalid civilization state before tick");

    // A long outage resumes from the checkpoint. Compressing days into one
    // alarm would jump over daily events and age residents before they can act.
    const sampledSeconds = Math.min(elapsedRealSeconds, Math.max(MAX_RECOVERY_SECONDS, this.alarmIntervalMs() / 1000 * 2));
    const skippedRealSeconds = elapsedRealSeconds - sampledSeconds;
    // One complete social step advances the elapsed clock. Repeating the full
    // population pass 4–6 times caused the free DO's alarm CPU watchdog to reset
    // this world before its progress could be saved.
    const decisionBudget = 1;
    const maxSteps = decisionBudget;
    const steps = Math.min(
      maxSteps,
      Math.max(1, Math.floor(sampledSeconds)),
    );
    const timeScale = Number(getRawState()?.timeScale || getSimulationConfig().gameSecondsPerRealSecond || 120);
    const totalGameSeconds = sampledSeconds * timeScale;
    const gameSecondsPerStep = Math.max(1, totalGameSeconds / steps);

    const ageBefore=Number(getRawState().simulationAgeSeconds||0);
    for (let index = 0; index < steps; index += 1) {
      await tick({ gameSeconds: gameSecondsPerStep, syncBrain: false,serialized:true,perceptionBudget:128 });
      // Each tick is atomic. Yield between completed ticks so observer events
      // can run; awaiting an already-resolved tick only drains microtasks.
      if (index + 1 < steps) {
        if (typeof scheduler !== 'undefined' && typeof scheduler.wait === 'function') await scheduler.wait(0);
        else await new Promise(resolve => setTimeout(resolve, 0));
      }
    }

    this.lastWallClockMs = nowMs;
    getRawState().updatedAt = new Date(nowMs).toISOString();
    if (skippedRealSeconds > 0) console.warn(JSON.stringify({event: "city_clock_resumed", skippedRealSeconds}));
    return this.lastAdvance = {
      elapsedRealSeconds, skippedRealSeconds, steps, gameSecondsPerStep,
      advancedGameSeconds: Number(getRawState().simulationAgeSeconds || 0) - ageBefore,
    };
  }

  async persistIfDue(force = false) {
    if(this.localHost&&this.localHost.expiresAt>Date.now())return this.storageStats;
    const now = Date.now();
    if (!force && now - this.lastPersistMs < ACTIVE_PERSIST_INTERVAL_MS) return this.storageStats;
    await this.materializeLocalDocument();
    const document=this.journalDocument(projectLocalDocument(localHostSnapshot(getRawState())));
    this.localJournalMeta=await saveLocalHostBase(this.ctx.storage,document,null,{
      lastWallClockMs:this.lastWallClockMs,epoch:this.localEpoch,
      sequence:this.localJournalMeta?.sequence||0,
    });
    this.lastPersistMs = now;
    return this.storageStats;
  }

  async compactHistoryIfDue(){
    if(this.localHost&&this.localHost.expiresAt>Date.now())return false;
    await this.materializeLocalDocument();
    const state=getRawState(),dead=state.flies.filter(f=>!f.alive);
    const historyCleanupDue=state.historyCleanupVersion===1&&Number(this.storageStats?.compressedBytes)>0&&this.storageStats?.historyCleanupVersion!==1;
    if(dead.length<32&&!historyCleanupDue)return false;
    const document=this.journalDocument(projectLocalDocument(state));
    // This is a separate alarm work unit: stream the old archive, replace only
    // current identities, then evict completed deaths without dropping history.
    this.storageStats=await saveSnapshotMapped(this.ctx.storage,document,this.lastWallClockMs);
    // Retain a small living base across archive compaction and the next cold
    // start; deleting it forced every later boot through all historical brains.
    const liveDocument=projectLocalDocument({...state,flies:state.flies.filter(f=>f.alive)});
    this.localJournalMeta=await saveLocalHostBase(this.ctx.storage,liveDocument,null,{lastWallClockMs:this.lastWallClockMs,epoch:this.localEpoch,sequence:this.localJournalMeta?.sequence||0});
    for(const id of Object.keys(document.actors))this.baseKnownIds.add(id);
    const living=state.flies.filter(f=>f.alive);
    this.baseAliveIds=new Set(living.map(f=>f.id));
    await this.restoreEngine({...state,flies:living});this.lastPersistMs=Date.now();
    return true;
  }

  async alarm() {
    if(this.env.CIV_RECOVERY_READONLY==='1')return;
    return this.withLock(async () => {
      await this.ready;
      let preparationOnly=false;
      try {
        if(this.deferInitialAlarm){this.deferInitialAlarm=false;preparationOnly=true;return;}
        if(this.localHost&&this.localHost.expiresAt>Date.now())return;
        if(this.localDocument&&!this.engineHydrated){await this.materializeLocalDocument();preparationOnly=true;return;}
        if(await this.compactHistoryIfDue()){preparationOnly=true;return;}
        // Loading/restoring, a city decision pass and a full gzip save used to
        // consume one alarm's 30-second CPU budget together. Finish an overdue
        // durable save in its own work unit before advancing another city step.
        if(Date.now()-this.lastPersistMs>=ACTIVE_PERSIST_INTERVAL_MS){
          await this.persistIfDue(true);preparationOnly=true;return;
        }
        await this.advanceTo(Date.now(), "alarm");
      } catch (error) {
        console.error(JSON.stringify({event: "city_alarm_failed", error: String(error)}));
      } finally {
        // A slow bulk step must not leave its next alarm already overdue. Give
        // observers/checkpoints room between batches instead of a hot retry loop.
        // Complete split startup/save work promptly, before an idle isolate is
        // evicted and repeats its initial deferral without ever taking a step.
        this.nextAlarmAtMs=Date.now()+(preparationOnly?1000:this.alarmIntervalMs());
        await this.ctx.storage.setAlarm(this.nextAlarmAtMs);
      }
    });
  }

  async watchdog() {
    if(this.env.CIV_RECOVERY_READONLY==='1')return;
    return this.withLock(async () => {
      await this.ready;
      await this.ensureAlarm();
    });
  }

  hostingStatus(){
    const lease=this.localHost,active=Boolean(lease&&lease.expiresAt>Date.now());
    return {active,mode:active?'browser':'background',sequence:lease?.sequence||this.localJournalMeta?.sequence||0,savedAt:this.localJournalMeta?.savedAtMs||null,expiresAt:lease?.expiresAt||null,lastCheckpointError:this.lastCheckpointError||null};
  }

  async localHostingStatus(){
    await this.ready;
    return this.hostingStatus();
  }

  async getNeuralInputs(){
    await this.ready;
    return this.withLock(async()=>{if(this.localHost&&this.localHost.expiresAt>Date.now()||!this.engineHydrated)return {worldId:this.env.CIV_WORLD_ID||DEFAULT_WORLD_ID,agents:[]};await this.materializeLocalDocument();return {worldId:this.env.CIV_WORLD_ID||DEFAULT_WORLD_ID,agents:getNeuralAgents({refreshPerception:true})};});
  }
  async applyNeuralBatch(batch){
    await this.ready;
    // Brain shards persist their own neural checkpoints. City progress follows
    // the normal snapshot cadence instead of recompressing the city per batch.
    return this.withLock(async()=>{if(this.localHost&&this.localHost.expiresAt>Date.now())return {applied:0,localHost:true};await this.materializeLocalDocument();const status=applyNeuralOutputs(batch.outputs,batch);await this.persistIfDue(false);return status;});
  }
  async neuralCycleFailed(details){
    await this.ready;
    return this.withLock(async()=>{if(this.engineHydrated&&(!this.localHost||this.localHost.expiresAt<=Date.now())){await this.materializeLocalDocument();markNeuralCycleFailed(details);}return this.neuralStatus();});
  }

  readObservation(url) {
    const nextAlarmAtMs=this.nextAlarmAtMs;
    const advance={...(this.lastAdvance||{}),snapshotAgeSeconds:Math.max(0,(Date.now()-this.lastWallClockMs)/1000)};
    if(url.pathname==='/api/civilization/neural'){
      const status=this.neuralStatus(),freshFor=Math.max(120000,Number(status.intervalMs||1000)*3);
      return json({...status,brains:(this.localDocument?[...Object.values(this.localDocument.actors),...(this.localDocument.world.cityVisitors?.visitors||[])].filter(f=>f.alive&&!f.departed):neuralActors()).map(f=>{
        const fc=f.brain?.fullConnectome;
        return {id:f.id,kind:f.kind||'resident',brainId:f.brain?.id,connected:Boolean(fc?.connected&&fc.fullConnectome&&Date.now()-Number(fc.lastSyncAt||0)<=freshFor),neurons:fc?.neurons||0,edges:fc?.edges||0,steps:fc?.neuralStepsTotal||0,spikesThisBatch:fc?.spikesThisBatch||0,lastSyncAt:fc?.lastSyncAt||0};
      })});
    }
    if(url.pathname==='/health'){
      const state=this.localDocument?localDocumentState(this.localDocument):getRawState();
      if(url.searchParams.get('view')==='brief'){
        return json({ok:snapshotLooksUsable(state),worldId:this.env.CIV_WORLD_ID||DEFAULT_WORLD_ID,
          simulationAgeSeconds:Number(state?.simulationAgeSeconds||0),snapshotAgeSeconds:advance.snapshotAgeSeconds,hosting:this.hostingStatus()});
      }
      return json({ok:snapshotLooksUsable(state),service:'fruit-fly-civilization-cloudflare',runtime:'cloudflare-durable-object',worldId:this.env.CIV_WORLD_ID||DEFAULT_WORLD_ID,simulationStatus:state?'SYNTHETIC_CIVILIZATION_LIVE':'STARTING',population:state?.flies?.filter(f=>f.alive).length||0,simulationAgeSeconds:Number(state?.simulationAgeSeconds||0),persistence:'DURABLE_OBJECT_SQLITE',alarmIntervalMs:this.alarmIntervalMs(),nextAlarmAtMs,sampledCatchup:advance,hosting:this.hostingStatus(),storage:this.storageStats,neural:this.neuralStatus()});
    }
    const observer=url.searchParams.get('view')==='observer';
    if(this.localDocument&&this.localObserver){
      const payload={...this.localObserver,runtime:{platform:'cloudflare-durable-object',persistence:'sqlite-delta-journal',alarmIntervalMs:this.alarmIntervalMs(),nextAlarmAtMs,sampledCatchup:advance}};
      return streamedJson(checkpointObserverForStream(url.searchParams.get('profile')==='liberty'?libertyObserverSnapshot(payload):payload));
    }
    // A legacy/corrupt owner may lack its public projection until the next
    // checkpoint. Never hydrate/normalize its private accepted delta base just
    // to answer a read, nor expose the raw private brain document as a fallback.
    if(this.localDocument)return json({error:'local_observer_pending',worldId:this.localDocument.world.worldId,simulationAgeSeconds:this.localDocument.world.simulationAgeSeconds,hosting:this.hostingStatus()},503);
    const payload=getState({observer,compactObserver:observer&&url.searchParams.get('transport')==='compact',selectedId:url.searchParams.get('selected')});
    payload.runtime={platform:'cloudflare-durable-object',persistence:'sqlite-gzip-chunks',alarmIntervalMs:this.alarmIntervalMs(),nextAlarmAtMs,sampledCatchup:advance};
    return streamedJson(url.searchParams.get('profile')==='liberty'?libertyObserverSnapshot(payload):payload);
  }

  async localSession(request,url,serialized=false){
    await this.ready;
    if(url.pathname.endsWith('/checkpoint')&&!serialized){
      // Keep one large decode and durable write in flight per world. Small
      // heartbeats still run while its compressed upload is arriving.
      const run=this.checkpointQueue.then(()=>this.localSession(request,url,true));
      this.checkpointQueue=run.catch(()=>{});return run;
    }
    const path=url.pathname,checkpoint=path.endsWith('/checkpoint');
    if(checkpoint&&request.headers.get('content-type')!=='application/x-city-delta+gzip')return json({error:'local_protocol_update_required'},409);
    let body;
    try{
      // The upload queue bounds large decodes; stream into the object graph
      // without retaining a second full UTF-16 JSON string alongside it.
      const stream=checkpoint?request.body.pipeThrough(new DecompressionStream('gzip')):request.body;
      let bytes=0;const limit=checkpoint?12*1024*1024:4096;
      const bounded=stream.pipeThrough(new TransformStream({transform(chunk,controller){bytes+=chunk.byteLength;if(bytes>limit)throw Error('local request too large');controller.enqueue(chunk);}}));
      body=await readJsonStream(bounded,{nativeRecords:checkpoint,nativeObjects:checkpoint,internStrings:checkpoint});
      if(checkpoint&&body.observer)body.observer=validateCheckpointObserver(body.observer);
    }catch(error){
      if(checkpoint){this.lastCheckpointError={at:Date.now(),error:String(error)};console.warn(JSON.stringify({event:'local_checkpoint_decode_rejected',...this.lastCheckpointError}));}
      return json({error:'invalid_local_request'},400);
    }
    return this.withLock(async()=>{
      const now=Date.now(),claim=path.endsWith('/claim'),lease=this.localHost;
      if(claim){
        if(body.clientProtocol!==3||body.clientMapVersion!==MAP_VERSION)return json({granted:false,updateRequired:true,mapVersion:MAP_VERSION});
        if(nativeRuntimeRequired(this.currentState())&&body.nativeResidentVersion!==1)return json({granted:false,updateRequired:true,mapVersion:MAP_VERSION,nativeResidentVersion:1});
        if(nativeVisitorRuntimeRequired(this.currentState())&&body.nativeVisitorVersion!==1)return json({granted:false,updateRequired:true,mapVersion:MAP_VERSION,nativeVisitorVersion:1});
        if(nativeAirportRuntimeRequired(this.currentState())&&!(body.nativeAirportVersion>=nativeAirportVersionFor(this.currentState())))return json({granted:false,updateRequired:true,mapVersion:MAP_VERSION,nativeAirportVersion:nativeAirportVersionFor(this.currentState())});
        if(nativeVisitorHandoverRuntimeRequired(this.currentState())&&body.nativeHandoverVersion!==1)return json({granted:false,updateRequired:true,mapVersion:MAP_VERSION,nativeHandoverVersion:1});
        const resuming=Boolean(lease&&body.resume?.token===lease.token&&body.resume?.epoch===lease.epoch);
        if(lease&&lease.expiresAt>now&&!resuming)return json({granted:false,expiresAt:lease.expiresAt,sequence:lease.sequence});
        // The same tab proves ownership with its private resume credential,
        // including reloads where the leave beacon was lost. Other devices
        // cannot replace an active owner, even if they retry rapidly.
        if(resuming)this.localHost={...lease,expiresAt:now};
        // Handoff must not run a whole server-side city decision pass. A slow
        // background queue otherwise prevents the browser from taking over the
        // very work it is meant to execute. Adopt the latest durable step and
        // commands, then let the new owner perform the same bounded catch-up.
        // A compatible reload can rotate credentials directly over the accepted
        // document. Pending commands use the ordinary adoption path, preserving
        // their durable exactly-once receipts before issuing a new empty queue.
        const reuse=Boolean(this.localDocument&&this.localDocument.world.mapVersion===MAP_VERSION&&!(lease?.commands?.length)&&!(this.localJournalMeta?.pendingCommands?.length));
        let raw,initialObserver,document;
        if(reuse){
          raw=localDocumentState(this.localDocument);initialObserver=this.localObserver;
          document=projectLocalDocument(localHostSnapshot(raw));
        }else{
          await this.materializeLocalDocument();
          if(this.localHost){
            for(const command of this.localHost.commands||[])countries.requestConflict(command);
            this.localHost=null;await this.ctx.storage.delete('localHostLease');
          }
          raw=getRawState();
          // Build the observer before agreeing the base: normalizers may mutate.
          initialObserver=getState({observer:true,compactObserver:true});
          const recentDead=raw.flies.filter(f=>!f.alive&&(this.baseAliveIds.has(f.id)||!this.baseKnownIds.has(f.id)));
          const livingAndRecent=raw.flies.filter(f=>f.alive||recentDead.includes(f));
          // The constructor already builds service indexes for the living world.
          // Rebuild only when historical actors were actually evicted, rather
          // than retaining two generations of working sets during every claim.
          if(livingAndRecent.length!==raw.flies.length){raw.flies=livingAndRecent;await this.restoreEngine(raw);raw=getRawState();}
          document=unaliasLocalDocument(projectLocalDocument(localHostSnapshot(raw)));
        }
        this.archiveDormant=true;
        const catchupSeconds=Math.min(MAX_RECOVERY_SECONDS,Math.max(0,(now-this.lastWallClockMs)/1000));
        const next={protocol:3,...(nativeRuntimeRequired(raw)?{nativeResidentVersion:1}:{}),...(nativeVisitorRuntimeRequired(raw)?{nativeVisitorVersion:1}:{}),...(nativeAirportRuntimeRequired(raw)?{nativeAirportVersion:nativeAirportVersionFor(raw)}:{}),...(nativeVisitorHandoverRuntimeRequired(raw)?{nativeHandoverVersion:1}:{}),mapVersion:raw.mapVersion,clientMapVersion:body.clientMapVersion,token:crypto.randomUUID(),epoch:++this.localEpoch,sequence:0,startedAt:now-catchupSeconds*1000,catchupGameSeconds:catchupSeconds*Math.max(1,Number(raw.timeScale||120)),baseAge:Number(raw.simulationAgeSeconds),expiresAt:now+LOCAL_HOST_TTL_MS,commands:[]};
        const previousLocal=reuse?{document:this.localDocument,observer:this.localObserver,host:lease}:null;
        const journalDocument=this.journalDocument(document);
        this.localDocument=document;this.localObserver=initialObserver;
        try{
          this.localJournalMeta=await saveLocalHostBase(this.ctx.storage,journalDocument,next,{lastWallClockMs:this.lastWallClockMs,observer:initialObserver});
        }catch(error){
          this.localDocument=previousLocal?.document||null;this.localObserver=previousLocal?.observer||null;this.localHost=previousLocal?.host||null;
          throw error;
        }
        this.localDocument=document;this.localHost=next;this.localObserver=initialObserver;
        return new Response(localHostClaimStream(localDocumentState(document),next).pipeThrough(new CompressionStream('gzip')),{encodeBody:'manual',headers:corsHeaders({'content-type':'application/json','content-encoding':'gzip','access-control-expose-headers':'x-city-host-token,x-city-host-epoch','x-city-host-token':next.token,'x-city-host-epoch':String(next.epoch)})});
      }
      if(!lease||lease.expiresAt<=now||body.token!==lease.token||body.epoch!==lease.epoch)return json({error:'local_session_replaced'},409);
      if(!this.localDocument||lease.clientMapVersion!==MAP_VERSION){
        // Contact cannot keep an owner alive after its agreed base was adopted
        // or became unavailable. Preserve the durable world and let this tab
        // claim a fresh base; a 422 would retry the same unusable packet forever.
        const fenced={...lease,leaving:true,expiresAt:now};
        // Retain queued command receipts until advanceTo adopts them, just as
        // on normal lease expiry; clearing the lease here would discard them.
        await this.ctx.storage.put('localHostLease',fenced);this.localHost=fenced;
        return json({error:'local_save_base_changed'},409);
      }
      if(path.endsWith('/heartbeat')){
        // Contact alone cannot pause the durable world forever when an older
        // browser is alive but every progress upload fails. Permit two full
        // lease windows for an in-flight save; only a durable receipt resets it.
        const progressAt=Math.max(Number(lease.startedAt||0),Number(this.localJournalMeta?.savedAtMs||0));
        const stalled=!lease.leaving&&progressAt>0&&now-progressAt>LOCAL_HOST_TTL_MS*2;
        const renewed={...lease,...(stalled?{leaving:true}:{}),expiresAt:stalled?now:lease.leaving?lease.expiresAt:now+LOCAL_HOST_TTL_MS};
        // Every successful checkpoint already commits this same lease. Avoid
        // spending another SQL row every five seconds just to duplicate it.
        if(stalled||lease.leaving||now-progressAt>=30000&&now-this.lastHeartbeatPersistMs>=30000){
          await this.ctx.storage.put('localHostLease',renewed);this.lastHeartbeatPersistMs=now;
        }
        this.localHost=renewed;
        if(stalled){this.lastCheckpointError={at:now,error:'browser_checkpoint_stalled'};return json({error:'local_checkpoint_stalled'},409);}
        return json({ok:true,expiresAt:renewed.expiresAt,sequence:renewed.sequence,commands:renewed.commands||[]});
      }
      if(path.endsWith('/leave')){
        const leaving={...lease,leaving:true,expiresAt:Math.min(lease.expiresAt,now+15000)};
        await this.ctx.storage.put('localHostLease',leaving);this.localHost=leaving;
        return json({ok:true});
      }
      if(checkpoint){
        if(!Number.isSafeInteger(body.sequence)||body.sequence<1||!Number.isSafeInteger(body.baseSequence))return json({error:'invalid_local_sequence'},400);
        if(body.sequence<=lease.sequence)return json({ok:true,duplicate:true,sequence:lease.sequence,commands:lease.commands||[]});
        if(body.baseSequence!==lease.sequence||body.sequence!==lease.sequence+1)return json({error:'local_save_base_changed'},409);
        try{
          const nextDocument=viewLocalDelta(this.localDocument,body.patch);
          const previousNative=nativeWorldData(this.localDocument.world),nextNative=nativeWorldData(nextDocument.world);
          const draining=this.localDocument.world.libertyHandover?.status==='draining',deferring=draining&&!nextNative&&nextDocument.world.libertyHandover?.status==='deferred';
          if(nativeVisitorRuntimeRequired(this.localDocument.world)!==nativeVisitorRuntimeRequired(nextDocument.world)&&!deferring)throw Error('native_visitor_activation_requires_server_handover');
          if(nativeVisitorRuntimeRequired(nextDocument.world)&&lease.nativeVisitorVersion!==1)throw Error('native_visitor_checkpoint_capability_mismatch');
          if(nativeAirportRuntimeRequired(this.localDocument.world)!==nativeAirportRuntimeRequired(nextDocument.world)&&!deferring||nativeAirportRuntimeRequired(nextDocument.world)&&nativeAirportVersionFor(this.localDocument.world)!==nativeAirportVersionFor(nextDocument.world))throw Error('native_airport_activation_requires_server_handover');
          if(nativeAirportRuntimeRequired(nextDocument.world)&&!(lease.nativeAirportVersion>=nativeAirportVersionFor(nextDocument.world)))throw Error('native_airport_checkpoint_capability_mismatch');
          if(previousNative!==nextNative&&!draining)throw Error('native_activation_requires_server_handover');
          const runtime=nativeRuntimeRequired(this.localDocument.world)?await this.ensureNativeRuntime(this.localDocument.world):null;
          const previousState=localDocumentState(this.localDocument),nextState=localDocumentState(nextDocument);
          if(this.localDocument.world.cityVisitors?.nativeLifecycle)validateLibertyNativeVisitorTransition(previousState,nextState,runtime);
          validateLibertyHandoverCheckpoint(previousState,nextState,{nativeResidentVersion:lease.nativeResidentVersion,nativeHandoverVersion:lease.nativeHandoverVersion,runtime});
          if(nextNative){
            if(lease.nativeResidentVersion!==1||nextDocument.world.libertyLifecycle?.sourceId!==(this.localDocument.world.libertyLifecycle?.sourceId||this.localDocument.world.libertyHandover?.sourceId))throw Error('native_checkpoint_capability_mismatch');
            validateLibertyNativeWorld(nextState,runtime);
          }
          // Validation reads canonical documents without mutating their agreed base.
          mergeLocalHostCheckpoint(previousState,nextState,lease,now);
          const acknowledged=new Set(Array.isArray(body.acknowledgedCommands)?body.acknowledgedCommands:[]);
          const clockLease=libertyHandoverLeaseClock(previousState,nextState,lease);
          const updated={...clockLease,sequence:body.sequence,commands:(lease.commands||[]).filter(c=>!acknowledged.has(c.requestId)),expiresAt:lease.leaving?lease.expiresAt:now+LOCAL_HOST_TTL_MS};
          const observer=body.observer||this.localObserver;
          const document=this.journalDocument(nextDocument);
          // This small atomic journal write is the acknowledgement boundary.
          // Full historical archives are never encoded in a five-second save.
          // The receipt time is later than the captured simulation step. Anchor
          // catch-up to the server-issued lease clock, never to the upload's
          // completion time or the client's wall clock.
          const stateAtMs=Math.min(now,clockLease.startedAt+Math.max(0,Number(nextDocument.world.simulationAgeSeconds)-clockLease.baseAge)/Math.max(1,Number(nextDocument.world.timeScale||120))*1000);
          const journalBody={...body,stateAtMs,...(body.release?{releaseCommands:updated.commands}:{})};
          const meta=await appendLocalHostDelta(this.ctx.storage,document,journalBody,body.release?null:updated,observer);
          this.localDocument=commitLocalDelta(this.localDocument,body.patch);this.localObserver=observer;this.localJournalMeta=meta;
          this.lastWallClockMs=meta.lastWallClockMs;this.lastCheckpointError=null;
          this.localHost=body.release?null:updated;
          // A release is already durable and fenced. Do not hydrate the large
          // archive while this request still pins its patch/observer buffers;
          // the next alarm, claim or neural RPC materializes after they are freed.
          return json({ok:true,sequence:body.sequence,savedAt:meta.savedAtMs,commands:updated.commands});
        }catch(error){
          this.lastCheckpointError={at:now,error:String(error)};
          console.warn(JSON.stringify({event:'local_checkpoint_rejected',...this.lastCheckpointError}));
          return json({error:String(error)},422);
        }
      }
      return json({error:'unknown_local_operation'},404);
    });
  }

  async fetch(request) {
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:corsHeaders()});
    const url=new URL(request.url);
    if(this.env.CIV_RECOVERY_READONLY==='1'){
      if(request.method!=='GET'||url.pathname!=='/api/civilization/export')return json({error:'recovering_saved_world'},503);
      const meta=await this.ctx.storage.get('local-save:meta');if(!meta)return json({error:'no_saved_journal'},404);
      const part=url.searchParams.get('part');if(part==='meta')return json(meta);
      const keys=part==='overlay'?meta.overlayKeys:part?.startsWith('delta-')?[meta.entries[Number(part.slice(6))]?.key].filter(Boolean):[];
      if(!keys.length)return json({error:'unknown_saved_part'},404);
      const storage=this.ctx.storage;let index=0;
      return new Response(new ReadableStream({async pull(controller){if(index===keys.length){controller.close();return;}const value=await storage.get(keys[index++]);controller.enqueue(new Uint8Array(value));}}),{headers:corsHeaders({'content-type':'application/gzip'})});
    }
    if(request.method==='POST'&&url.pathname==='/api/civilization/native-handover')return this.withLock(async()=>{
      await this.ready;
      const token=String(this.env.CIV_ADMIN_TOKEN||'');
      if(!token||request.headers.get('authorization')!==`Bearer ${token}`)return json({error:'unauthorized'},401);
      if(this.env.CIV_NATIVE_HANDOVER_ENABLED!=='1')return json({error:'native_handover_not_enabled'},409);
      if(this.localHost&&this.localHost.expiresAt>Date.now())return json({error:'local_host_active'},409);
      const body=await request.json().catch(()=>null);
      if(!/^[a-f0-9]{64}$/.test(body?.sourceId||'')||body.maxGameSeconds!==undefined&&(!Number.isFinite(body.maxGameSeconds)||body.maxGameSeconds<15||body.maxGameSeconds>86400)||body.includeVisitors!==undefined&&typeof body.includeVisitors!=='boolean')return json({error:'invalid_handover_request'},400);
      await this.materializeLocalDocument();
      const previous=getRawState();
      if(nativeWorldData(previous))return json({error:'native_lifecycle_already_active'},409);
      try{
        const runtime=await this.ensureNativeRuntime({libertyHandover:{status:'draining',sourceId:body.sourceId}}),candidate=structuredClone(previous);
        beginLibertyResidentHandover(candidate,runtime,{maxGameSeconds:body.maxGameSeconds,includeVisitors:body.includeVisitors});
        validateLibertyResidentHandover(candidate,runtime);
        // Publish the request before installing its adapter. Failed storage
        // leaves the original engine and paid obligations untouched; a cold
        // restart can resume the durable request after this commit boundary.
        const document=this.journalDocument(projectLocalDocument(localHostSnapshot(candidate)));
        const meta=await saveLocalHostBase(this.ctx.storage,document,null,{lastWallClockMs:this.lastWallClockMs,epoch:this.localEpoch,sequence:this.localJournalMeta?.sequence||0});
        await this.restoreEngine(candidate);
        this.localJournalMeta=meta;this.lastPersistMs=Date.now();
        return json({ok:true,sourceId:runtime.sourceId,status:candidate.libertyHandover.status,waiting:candidate.libertyHandover.waiting.length,deadline:candidate.libertyHandover.deadline});
      }catch(error){return json({error:String(error.message)},422);}
    });
    if(request.method==='POST'&&url.pathname.startsWith('/api/civilization/local/'))return this.localSession(request,url);
    if(request.method==='GET'&&['/health','/api/civilization/state','/api/civilization/neural'].includes(url.pathname)){
      await this.ready;
      // A read is synchronous against the last complete JS step. It must not
      // queue behind gzip/storage, force a save, advance time, or issue SQLite I/O.
      return this.readObservation(url);
    }
    return this.withLock(async () => {
      await this.ready;

      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: corsHeaders() });
      }

      const url = new URL(request.url);
      // Observing checkpoints does not force additional city decision work.
      // Observers read the world; the background alarm owns its cadence, independent of viewers.
      const observing=request.method==="GET";
      const advance=observing?{...(this.lastAdvance||{}),snapshotAgeSeconds:Math.max(0,(Date.now()-this.lastWallClockMs)/1000)}:await this.advanceTo(Date.now(),"request");
      const nextAlarmAtMs = await this.ensureAlarm();

      if(url.pathname==='/api/civilization/conflict'&&request.method==='POST'){
        const lease=this.localHost&&this.localHost.expiresAt>Date.now()?this.localHost:null;
        const result=await handleConflictControl(request,{
          requestConflict:command=>{
            if(!lease)return countries.requestConflict(command);
            lease.commands||=[];
            if(!lease.commands.some(c=>c.requestId===command.requestId)){
              if(lease.commands.length>=32)return {accepted:false,reason:'conflict queue is full'};
              lease.commands.push(command);
            }
            return {accepted:true,requestId:command.requestId,status:'queued'};
          },
          persist:()=>lease?this.ctx.storage.put('localHostLease',lease):this.persistIfDue(true),
        });
        return json(result.body,result.status);
      }

      if (url.pathname === "/api/civilization/mortality") {
        const report = this.mortalityView();
        return json({
          worldId: this.env.CIV_WORLD_ID || DEFAULT_WORLD_ID,
          source: "durable civilization snapshot",
          recordedDeaths: report.recordedDeaths,
          causes: Object.entries(report.byCause || {})
            .map(([cause, count]) => ({ cause, count }))
            .sort((a, b) => b.count - a.count),
          riskAtDeath: report.riskAtDeath,
          note: report.note,
        });
      }

      if (url.pathname === "/api/civilization/events") {
        const state = this.currentState();
        const body = [
          `event: connected\ndata: ${JSON.stringify({ worldId: this.env.CIV_WORLD_ID || DEFAULT_WORLD_ID })}\n`,
          `event: recent-events\ndata: ${JSON.stringify({ events: state?.events?.slice(-40) || [] })}\n`,
        ].join("\n");
        return new Response(body, {
          status: 200,
          headers: corsHeaders({
            "content-type": "text/event-stream; charset=utf-8",
          }),
        });
      }

      if (url.pathname === "/api/civilization/export") {
        if(url.searchParams.get('view')==='live'){
          const source=this.localDocument?localDocumentState(this.localDocument):getRawState();
          const current=localHostSnapshot(source);
          const stream=localHostCheckpointStream(current,{exportedAt:new Date().toISOString(),worldId:this.env.CIV_WORLD_ID||DEFAULT_WORLD_ID});
          // Both the engine and journal-owned document can be updated in place
          // after a durable commit. Finish bounded encoding while
          // holding its mutation lock; retain only compressed bytes afterwards.
          const packed=await new Response(stream.pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
          return new Response(packed,{encodeBody:'manual',headers:corsHeaders({'content-type':'application/json; charset=utf-8','content-encoding':'gzip'})});
        }
        if(this.localDocument||this.archiveDormant){
          // Re-read the durable accepted document so an asynchronous export is
          // isolated from later handoff/engine ticks and never drops archives.
          const journal=await loadLocalHostJournal(this.ctx.storage,this.currentState());
          const document=journal&&!journal.stale?journal.document:this.journalDocument(projectLocalDocument(localHostSnapshot(this.currentState())));
          return new Response(await exportSnapshotMapped(this.ctx.storage,this.env.CIV_WORLD_ID||DEFAULT_WORLD_ID,document),{headers:corsHeaders({'content-type':'application/json; charset=utf-8'})});
        }
        await this.persistIfDue(true);
        const body = await exportSnapshot(this.ctx.storage, this.env.CIV_WORLD_ID || DEFAULT_WORLD_ID);
        return new Response(body, {
          headers: corsHeaders({"content-type": "application/json; charset=utf-8"}),
        });
      }

      if (url.pathname === "/api/civilization/import" && request.method === "POST") {
        const adminToken = String(this.env.CIV_ADMIN_TOKEN || "");
        const auth = request.headers.get("authorization") || "";
        if (!adminToken || auth !== `Bearer ${adminToken}`) {
          return json({ error: "unauthorized" }, 401);
        }
        const body = await request.json();
        if (!snapshotLooksUsable(body?.state)) {
          return json({ error: "invalid_snapshot" }, 400);
        }
        await this.restoreEngine(body.state);
        this.lastWallClockMs = Date.now();
        await this.persistIfDue(true);
        return json({
          ok: true,
          importedSimulationAgeSeconds: Number(getRawState().simulationAgeSeconds || 0),
          population: getRawState().flies.filter((fly) => fly.alive).length,
        });
      }

      return json({
        error: "not_found",
        endpoints: [
          "/health",
          "/api/civilization/state",
          "/api/civilization/mortality",
          "/api/civilization/events",
          "/api/civilization/export",
        ],
      }, 404);
    });
  }
}

// Avoid hammering an account-wide hard limit. This is an in-isolate circuit
// breaker only; every client also receives an explicit deadline for its retries.
let freeQuotaUntil=0;
function freeQuotaResponse(){
  return json({error:'cloudflare_free_duration_exhausted',retryAt:freeQuotaUntil},503,{
    'retry-after':String(Math.max(1,Math.ceil((freeQuotaUntil-Date.now())/1000))),
    'x-city-retry-at':String(freeQuotaUntil),
    'access-control-expose-headers':'retry-after,x-city-retry-at',
  });
}
export default {
  scheduled(_event, env, ctx) {
    if(Date.now()<freeQuotaUntil)return;
    ctx.waitUntil(env.CIVILIZATION.getByName(env.CIV_WORLD_ID || DEFAULT_WORLD_ID).watchdog().catch(error=>{
      if(!isFreeDurationQuotaError(error))throw error;
      freeQuotaUntil=nextFreeQuotaResetAt(Date.now());
      console.warn(JSON.stringify({event:'city_free_duration_exhausted',retryAt:freeQuotaUntil}));
    }));
  },
  async fetch(request, env) {
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:corsHeaders()});
    if(Date.now()<freeQuotaUntil)return freeQuotaResponse();
    const worldId = env.CIV_WORLD_ID || DEFAULT_WORLD_ID;
    const id = env.CIVILIZATION.idFromName(worldId);
    try{return await env.CIVILIZATION.get(id).fetch(request);}
    catch(error){
      if(!isFreeDurationQuotaError(error))throw error;
      freeQuotaUntil=nextFreeQuotaResetAt(Date.now());
      console.warn(JSON.stringify({event:'city_free_duration_exhausted',retryAt:freeQuotaUntil}));
      return freeQuotaResponse();
    }
  },
};
