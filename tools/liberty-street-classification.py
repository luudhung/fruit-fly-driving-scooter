"""Street-floor roles from source object/material evidence, never just height.
Structural tops on a road-named object are not asphalt. Ambiguous bridge deck
materials stay reviewable rather than granting a whole bridge a flat floor.
"""
import re
INFRASTRUCTURE=re.compile(r'road|street|asphalt|tarmac|freeway|freewy|highway|hiway|overpass|underpass|flyover|bridge|brdg|brdge|brg_|alley|tunnel|tunl|tunnl|pave|sidewalk|footpath|walkway|footbridge|promenade|boardwalk|embank',re.I)
STRUCTURE=re.compile(r'rail|track|sleeper|girder|strut|fence|cable|wire|pipe|lamp|light|sign|bill|barrier|bannister|handrail|roof|ceiling|canop|wall|pillar|support|ivy|graff|decal|overlay|olay|glue|glow|water|glass|window|door|veget|foliage|grass|dirt(?!y)|mud|rocks|metalbeam|freewayleg|legbase',re.I)
ROAD=re.compile(r'road|asphalt|tarmac|freew|frew[ay]|highw|hiway|parking|manhole|(?:^|_|[0-9])tarm(?:[0-9_]|$)|ped.?cross|cross.?walk|crossing|junc(?:smooth|concrete)|(?:^|_)rd(?:\d|_)|roadcross',re.I)
WALK=re.compile(r'pave|sidewalk|pavement|footpath|curb|kerb|promenade|boardwalk|concretepath|cobblepath|stonepath|plaza|courtyard|pathtile|walkway|footway|pedestrian|pedbridge|bridgefloor|bridgewood|bridgetile|metwalk',re.I)
DECK=re.compile(r'concret|(?:^|_)conc(?:\d|_)|deck|^tf_bridge$',re.I)
BRIDGE=re.compile(r'bridge|brdg|brdge|brg_|overpass|underpass|flyover|tunnel|tunl|tunnl',re.I)
def street_role(name,material):
 if STRUCTURE.search(material):return None
 if re.search(r'roof|ceiling|railtrack|ltrain|sign|billboard|support|piles',name,re.I):return None
 # Source resurfacing bases and rough junctions have real street triangles.
 # Their material names do not contain the usual road/tarmac keywords; dropping
 # them leaves the visible rectangular cuts in ts_roads03x and other streets.
 if INFRASTRUCTURE.search(name) and re.fullmatch(r'dc_re_surface_base_01|(?:dc_)?juncs?rough\d+',material,re.I):return 'road'
 if re.fullmatch(r'brg(?:centsecixr|secixr|stne(?:estend|wstend[a-c]))_+mh12\.model\.\d+',name,re.I) and re.fullmatch(r'tf_HarlemBridge1|dc_juncconcrete02',material,re.I):return 'road'
 if re.fullmatch(r'ww_roadsmsh2\.model\.\d+',name,re.I) and material.lower()=='wii_smashrd':return 'road'
 if re.search(r'blendedentrance|cellar_access',material,re.I):return 'walk'
 if WALK.search(material) or re.search(r'(?:^|_)\w*path(?:\d|_|$)',material,re.I):return 'walk'
 if ROAD.search(material):return 'road'
 if INFRASTRUCTURE.search(name) and re.search(r'(?:^|_)cross(?:\d|_|$)',material,re.I):return 'road'
 if BRIDGE.search(name) and (DECK.search(material) or re.search(r'wood.*(?:board|plank)|oldwoodboard',material,re.I)):return 'walk'
 if re.search(r'(?:walk|footpath|footbridge|footway|pedestrian|pedbridge|(?:^|_)path|path(?:\d|_)|plaza|courtyard|promenade|boardwalk|stair|step)',name+' '+material,re.I):return 'walk'
 if re.search(r'road|street|highway|freeway|freewy|asphalt|tarmac|rdcrn',name,re.I) and re.search(r'concret|(?:^|_)conc(?:\d|_)|cobble|^tf_bridge$',material,re.I):return 'road'
 return None
