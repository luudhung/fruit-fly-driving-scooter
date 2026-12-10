#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <cstring>
#include <vector>
struct P2{double x,y;};struct P3{double x,y,z;};
extern "C" size_t liberty_project_paint(const float* triangles,const float* coords,size_t count,const double* rectangles,size_t rectangle_count,float** result){
 std::vector<float> output;
 for(size_t face=0;face<count;face++){
  const float* t=triangles+face*9;const float* uv=coords+face*6;double minx=std::min({uv[0],uv[2],uv[4]}),maxx=std::max({uv[0],uv[2],uv[4]}),miny=std::min({uv[1],uv[3],uv[5]}),maxy=std::max({uv[1],uv[3],uv[5]});
  if(std::max(maxx-minx,maxy-miny)>64)continue;double det=(uv[2]-uv[0])*(double(uv[5])-uv[1])-(uv[3]-uv[1])*(double(uv[4])-uv[0]);if(std::abs(det)<1e-10)continue;
  for(int ox=int(std::floor(minx));ox<=int(std::floor(maxx));ox++)for(int oy=int(std::floor(miny));oy<=int(std::floor(maxy));oy++)for(size_t ri=0;ri<rectangle_count;ri++){
   const double* r=rectangles+ri*7;double limits[4]={r[0]+ox,r[2]+ox,r[1]+oy,r[3]+oy};if(maxx<limits[0]||minx>limits[1]||maxy<limits[2]||miny>limits[3])continue;
   P2 a[12]={{uv[0],uv[1]},{uv[2],uv[3]},{uv[4],uv[5]}},b[12];int n=3;
   for(int edge=0;edge<4&&n;edge++){
    int axis=edge/2,k=0;double limit=limits[edge];bool greater=edge%2==0;
    for(int i=0;i<n;i++){P2 left=a[i],right=a[(i+1)%n];double la=axis?left.y:left.x,ra=axis?right.y:right.x;bool inside_left=greater?la>=limit-1e-9:la<=limit+1e-9,inside_right=greater?ra>=limit-1e-9:ra<=limit+1e-9;
     if(inside_left)b[k++]=left;if(inside_left!=inside_right){double f=(limit-la)/(ra-la);b[k++]={left.x+f*(right.x-left.x),left.y+f*(right.y-left.y)};}}
    n=k;std::copy(b,b+n,a);
   }
   if(n<3)continue;P3 points[12];
   for(int i=0;i<n;i++){double u=((a[i].x-uv[0])*(uv[5]-uv[1])-(a[i].y-uv[1])*(uv[4]-uv[0]))/det,v=((uv[2]-uv[0])*(a[i].y-uv[1])-(uv[3]-uv[1])*(a[i].x-uv[0]))/det;points[i]={t[0]+u*(t[3]-t[0])+v*(t[6]-t[0]),t[1]+u*(t[4]-t[1])+v*(t[7]-t[1]),t[2]+u*(t[5]-t[2])+v*(t[8]-t[2])};}
   for(int i=1;i<n-1;i++){P3 tri[3]={points[0],points[i],points[i+1]};double normal=(tri[1].z-tri[0].z)*(tri[2].x-tri[0].x)-(tri[1].x-tri[0].x)*(tri[2].z-tri[0].z);if(std::abs(normal)<.0003)continue;if(normal<0)std::swap(tri[1],tri[2]);for(P3 p:tri){output.push_back(float(std::nearbyint(p.x*200)/200));output.push_back(float(std::nearbyint((p.y+.035)*200)/200));output.push_back(float(std::nearbyint(p.z*200)/200));for(int c=4;c<7;c++)output.push_back(float(r[c]));}}
  }
 }
 *result=static_cast<float*>(std::malloc(output.size()*sizeof(float)));if(!output.empty())std::memcpy(*result,output.data(),output.size()*sizeof(float));return output.size()/6;
}
extern "C" void liberty_free_paint(float* data){std::free(data);}
