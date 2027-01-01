/** Compatibility for existing private employment/accounts whose physical old
 * venues are absent from Liberty City. These are purpose aliases, not new
 * buildings, borders, airports, or decorative workers. The source catalogue and
 * its verified access still decide whether an actual replacement is available.
 * Preserve old contract IDs so a map handover cannot erase wages or ownership. */
export const LIBERTY_CONTRACT_SITE_PURPOSES=Object.freeze({
 'hotel':'hotel',
 'airport':'transport',
 'power':'industrial',
 'recycling':'industrial',
 'marina-bay':'hotel',
 'riverside-hotel':'hotel',
 'military-base':'government',
 'island-resort':'hotel',
 'island-airport':'transport',
 'heliport':'transport',
 'spaceworks-assembly':'industrial',
 'spaceworks-control':'work',
});
