import type{LibertyCityServices}from'../../src/liberty-city-services.ts';
export function metroFixture():LibertyCityServices;
export function metroSourceNavigation(referenceRevision?:string):ReturnType<typeof import('../../worker/liberty-routing-tables.mjs').createLibertyTableNavigation>;
