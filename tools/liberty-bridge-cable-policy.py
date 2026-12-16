"""Placed structural cable assemblies; never generic city utility wiring."""
import re
BRIDGE_CABLE_OBJECT = re.compile(r'^(?:bbrijcablit1_ks_0[1-4]|bkn_mhb_(?:cablebas|eastcables)|bkn_mhc_midcables|mhb_cable0(?:2a?|3|4)_bkn|ws_cc_cables02_mh7)\.model\.001$', re.I)
def is_bridge_cable_object(name):
 return bool(BRIDGE_CABLE_OBJECT.fullmatch(name))
