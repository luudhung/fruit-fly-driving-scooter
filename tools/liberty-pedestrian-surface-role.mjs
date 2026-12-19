/** Original object names often contain “road” even on their concrete kerbs.
 * Explicit human floor materials can restore those sidewalks. Metal rail tops,
 * motorway shoulders, grass, asphalt and unnamed source art grant no permission.
 * Width/physical support/body clearance still have to be proved separately. */
export function libertyPedestrianSurfaceRole(t){
 if(t.kind==='walk')return'authored-walk';if(t.kind!=='road')return null;
 const name=String(t.material||'');
 if(/asphalt|tarmac|tarm|(?:^|_)road|rd\d|highway|hiway|freew|motorway|shoulder|barrier|rail|metal|fence|girder|strut|support|wall|roof|ceiling|under|overlay|olay|decal|glue|grass|dirt|mud|rock|water|glass|window|sign|bill|arrow/i.test(name))return null;
 return/curb|kerb|concret|(?:^|_)conc(?:\d|_|$)|cement|pathtile|playparktile|(?:^|_)\w*path|blendedentrance|pedestrian|sidewalk|pavement/i.test(name)?'source-human-floor':null;
}
