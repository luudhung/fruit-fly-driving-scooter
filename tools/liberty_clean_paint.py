"""Recover coherent lane strokes; discard asphalt flecks and worn arrow debris."""
import numpy as np
from PIL import Image

def runs(values):
 edges=np.flatnonzero(np.diff(np.pad(np.asarray(values,dtype=np.int8),(1,1))));return list(zip(edges[::2],edges[1::2]))
def masks(image):
 p=np.asarray(image.convert('RGBA'),dtype=np.float32);r,g,b,a=[p[:,:,i]for i in range(4)];minimum=np.minimum(np.minimum(r,g),b);white=(minimum>max(108,float(np.median(minimum))+27))&(np.maximum(np.maximum(r,g),b)-minimum<40)&(a>128);yellow=(r>115)&(g>95)&(b<np.minimum(r,g)*.74)&(a>128);return white,yellow

def clean_lane_rectangles(image):
 white,yellow=masks(image);out=[]
 for mask,color in [(white,[.88,.89,.86]),(yellow,[.86,.70,.28])]:
  for axis in [0,1]:
   view=mask if axis==0 else mask.T;length,width=view.shape;coverage=view.mean(axis=0)
   for lo,hi in runs(coverage>.16):
    if not 1<=hi-lo<=max(3,width*.045):continue
    center=(lo+hi)/2;thickness=min(max(hi-lo,2),width*.022);across=(center-thickness/2)/width,(center+thickness/2)/width
    profile=view[:,lo:hi].mean(axis=1)>.3;segments=[]
    for start,end in runs(profile):
     if segments and start-segments[-1][1]<=8:segments[-1][1]=end
     else:segments.append([start,end])
    for start,end in segments:
     if end-start<max(8,length*.045):continue
     along=max(0,start-1)/length,min(length,end+1)/length
     rect=(across[0],along[0],across[1],along[1],color)if axis==0 else(along[0],across[0],along[1],across[1],color)
     out.append(rect)
 return out

def clean_crosswalk_rectangles(image,triangles,uv):
 white,_=masks(image);axis=0 if white.mean(axis=0).std()>white.mean(axis=1).std() else 1
 a,b,c=uv[:,0],uv[:,1],uv[:,2];v=triangles[:,1]-triangles[:,0];w=triangles[:,2]-triangles[:,0];du=b[:,0]-a[:,0];dv=b[:,1]-a[:,1];eu=c[:,0]-a[:,0];ev=c[:,1]-a[:,1];det=du*ev-dv*eu;valid=np.abs(det)>1e-8
 if not valid.any():return[]
 derivative=(v*ev[:,None]-w*dv[:,None])/np.where(valid,det,1)[:,None]if axis==0 else(w*du[:,None]-v*eu[:,None])/np.where(valid,det,1)[:,None]
 metres=float(np.median(np.linalg.norm(derivative[valid],axis=1)));count=max(1,min(48,round(metres/1.6)))
 # A wide crossing band has many white pixels across it. Isolated lane strokes
 # elsewhere in the source junction do not enlarge the crossing footprint.
 profile=white.mean(axis=1-axis);positions=np.flatnonzero(profile>.18);lo,hi=(float(positions.min()/len(profile)),float((positions.max()+1)/len(profile)))if len(positions)else(0.,1.)
 result=[]
 for i in range(count):
  left=(i+.18)/count;right=(i+.64)/count;result.append((left,lo,right,hi,[.91,.92,.90])if axis==0 else(lo,left,hi,right,[.91,.92,.90]))
 return result
