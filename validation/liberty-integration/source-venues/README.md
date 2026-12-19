# Named source addresses and resident routines

This is a staged continuation, not production activation. The public game, its
private resident save and lease were not accessed or changed. Native global
lifecycle, coordinated host/clock migration, cars/curb transfer and online visitors
still require integration. Do not remove the existing global activation guards.

Public facts were rechecked from https://gtadb.io/gta-4/landmarks (all 28 pages,
1,659 records) and https://gtatoday.com/maps/gta-4 (164 name/category pins). The
snapshot contains factual names/categories/game coordinates, not articles,
images, application code or real-world addresses. GTA Today image UV pins are
not source world coordinates. Opening hours, capacities and household allocation
are simulation choices. 1,407 references have no usable published function;
they are not silently classified as canonical shops/homes.

The read-only original-scene extractor inspected 4,245 placed objects and kept
1,643 wall/roof envelope candidates, including Bushwick apartment bodies omitted
by the previous name-based vegetation exclusion. These are source objects, not
an independently surveyed number of individual houses. Material/normal evidence
excludes bridge cables, lights, gutters and curbs from body classification. Four
named anchors retain the existing game/source translation. Equal competing
building matches stay unresolved; historical/closed venues are not made active.

27 named places have a unique source-body association and a previously certified
exterior walking frontage: 24 address/purpose records. Multiple web labels at one
frontage/purpose share one record/capacity. All 720 previous catalogue IDs and
coordinates are preserved; six new proposed purpose records are added. Proposed
housing/tenancy elsewhere in the old catalogue still needs source review.

An actual engine walking audit reached 22 addresses (25 names); two newly proposed
addresses could not be reached from the current residents. Their public facts
remain in the catalogue but residentVisitEligible=false prevents admission:
LC:neproj_e2_mh12.model.001:housing and LC:qw_lic10.model.001:leisure.
walking-review.json retains that failed attempt. The final native-day report
repeats all 22 admitted visits with source route hashes, source body IDs, real
canonical startJourney/moveFly arrival checks and no identity/money replacement.
This is endpoint plus actual route evidence, not swept-body proof for every edge.

The complete staged registry has 568 admitted sites including 19 metro stops,
235 viable housing groups and 21,355 simulation-design beds. All 1,050 fresh
synthetic residents retain their complete brain and legal/financial identity at
handover. Ten residents across all five boroughs then complete a 24-game-hour
routine sample (57,600 resident steps, 14 metro boardings, eight transfers).
Finite money error is zero. This is not a whole-population/global lifecycle day
or an iPad performance measurement. 42 focused tests and typecheck pass.

Reproduce (Node 24, repository dependencies installed):

    node tools/collect-liberty-place-references.mjs work/venue-reference work/venue-reference/facts.json --fetch
    python3 tools/export-liberty-building-evidence.py <readonly-scene.blend> validation/liberty-integration/source-catalog/building-groups.json work/body-evidence --bounds-cache <source-bounds.json> --all-building-candidates --facades
    node tools/derive-liberty-building-bodies.mjs work/body-evidence
    node tools/link-liberty-source-frontages.mjs work/body-evidence public/maps/liberty-city/manifest.json work/body-links.json
    node tools/build-liberty-source-venues.mjs validation/liberty-integration/source-catalog/public-place-facts.json work/body-evidence/bodies.json work/body-links.json public/maps/liberty-city/manifest.json <original-720-location-catalogue.json> work/source-venues --journey-audit=validation/liberty-integration/source-venues/walking-review.json
    node tools/check-liberty-native-residents.mjs --metro --day --facilities --named-venues

The 296 MiB offline facade triangle cache is reproducible and deliberately not
published or loaded by the game. Original source scene, rendered geometry,
code street floors, navigation, existing entrances and production stay unchanged.
