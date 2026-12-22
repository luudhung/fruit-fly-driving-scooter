# Source checkpoint physical preflight, 22 December

Staged continuation of source homes/venues and resident schedules. Public map,
private population, lease protocol and full native engine activation stay unchanged.

A read-only checkpoint preflight now checks the pinned map/clock, household unit
and capacity, home coordinates and door, workplace assignment, current position,
source walk progress, physical metro pose and exact fare/boarding/alighting event
ledger. Invalid saves reject before adoption; validation does not migrate, replan,
freeze saved objects or replay charges. Whole brains, contracts and balances stay
in the decoded checkpoint. Native engine restore/global tick guards remain intact.
This validates against the current approved navigation, not every route's swept
body clearance, all global services or the complete financial/save schema.

45 focused tests and typecheck pass. The population fixture decodes and validates
all1050 synthetic residents:786 walks,140 metro itineraries,124 idle. It visits all
22 admitted source-named addresses as before. Corruption cases cover wrong map,
homes, grade, source target, walk mode/index, employer, repeated brain identity,
missing/extra metro event receipt, layout signature and physical train position.
Successful validation leaves the decoded state unchanged; cold walking resumes to
the same source door, and metro journal replay pays once and arrives after alighting.

An isolated local workerd run additionally persists1050 residents in its real
base/delta journal, stops the process, starts a fresh process on the same local
storage, reconstructs the geography, and applies the preflight to the cold save.
788 walks,140 metro itineraries and122 idle residents pass; all position, whole
brain and financial signatures match. The delta remains6885119 decoded bytes,
under the unchanged12MiB bound. These are synthetic local results, not production
worker memory or physical iPad speed measurements. No production API was called.

Reproduce:

    node --test tests-city/liberty-resident-geography.test.mjs tests-city/liberty-native-metro.test.mjs tests-city/liberty-resident-routine.test.mjs tests-city/liberty-resident-engine.test.mjs tests-city/liberty-facility-registry.test.mjs tests-city/liberty-site-hours.test.mjs tests-city/liberty-metro-itinerary.test.mjs
    node tools/check-liberty-native-residents.mjs --metro --population-step --named-venues
    node tools/prepare-liberty-native-local-qa.mjs

For the local-only workerd fixture, start wrangler dev with the generated config,
--local and a new synthetic --persist-to directory; run
check-liberty-native-local-qa.mjs at http://127.0.0.1:18792, stop/restart the process
with the same directory, then run that checker with --cold. Its localhost guards
and QA_LOCAL_ONLY binding are required. Never deploy that QA worker.

Next: complete the isolated native engine/service restore and full global day,
then coordinated host capability/ownership handover and car/curb integration.
Do not bypass guards or merge this staged branch merely to publish a frontend.
