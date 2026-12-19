"""Recognize broad, repeated zebra paint rather than narrow dashed lane lines."""
import numpy as np
from liberty_clean_paint import masks,runs

def crossing_bands(image,metres_u,metres_v):
 white,_=masks(image);out=[]
 for axis,along_scale,across_scale in [(0,metres_u,metres_v),(1,metres_v,metres_u)]:
  # view rows are across the crossing, columns follow the repeated zebra bars.
  view=white if axis==0 else white.T
  if not np.isfinite(along_scale+across_scale) or min(along_scale,across_scale)<=0:continue
  bands=runs(view.mean(axis=1)>.18)
  merged=[]
  for lo,hi in bands:
   if merged and lo-merged[-1][1]<=3:merged[-1][1]=hi
   else:merged.append([int(lo),int(hi)])
  for lo,hi in merged:
   width=(hi-lo)/view.shape[0]*across_scale
   if not 1.2<=width<=8:continue
   profile=view[lo:hi].mean(axis=0)>.28
   stripes=[(int(a),int(b)) for a,b in runs(profile) if b-a>=2]
   if not 4<=len(stripes)<=64:continue
   lengths=np.array([b-a for a,b in stripes],dtype=float);centers=np.array([(a+b)/2 for a,b in stripes]);periods=np.diff(centers);period=float(np.median(periods));stripe_width=float(np.median(lengths))/view.shape[1]*along_scale;spacing=period/view.shape[1]*along_scale
   if not .15<=stripe_width<=1.5 or not .4<=spacing<=3 or not .15<=np.median(lengths)/period<=.85:continue
   if np.max(np.abs(periods-period))>period*.4:continue
   left=max(0,stripes[0][0]-.25*period)/view.shape[1];right=min(view.shape[1],stripes[-1][1]+.25*period)/view.shape[1]
   out.append({'axis':axis,'lo':float(lo/view.shape[0]),'hi':float(hi/view.shape[0]),'alongLo':float(left),'alongHi':float(right),'method':'source-repeated-zebra-bars','stripeCount':len(stripes),'bandWidthMetres':width,'stripeWidthMetres':stripe_width,'periodMetres':spacing})
 return out
