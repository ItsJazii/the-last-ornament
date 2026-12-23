from catgeo import *
from scipy.sparse import coo_matrix
from scipy.interpolate import RBFInterpolator, PchipInterpolator
from scipy.spatial import cKDTree
def smooth(t):
 t=np.clip(t,0,1)
 return t*t*(3-2*t)
def adj(n,f):
 a,b=np.vstack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]).T
 S=coo_matrix((np.ones(len(a)),(a,b)),shape=(n,n)).tocsr()
 S=S+S.T
 return S.multiply(1/np.maximum(1,S.sum(axis=1))).tocsr()
def normals(p,f):
 a,b,c=p[f].transpose(1,0,2)
 n=np.cross(b-a,c-a)
 vn=np.zeros_like(p)
 for i in range(3):np.add.at(vn,f[:,i],n)
 return vn/np.maximum(1e-10,np.linalg.norm(vn,axis=1,keepdims=True))
def facePaint():
 # Front projection landmarks in the orthographic inspection render and the portrait.
 control=np.array([[600,660,499,565],[580,645,481,541],[560,626,461,532],[649,612,529,515],[602,702,501,589],
 [516,550,402,456],[469,545,369,452],[395,535,310,442],[675,524,521,421],[742,487,563,394],[776,459,588,370],
 [519,680,433,558],[686,663,555,527],[317,611,214,493],[827,558,639,442],[252,525,165,456],
 [260,388,173,363],[904,386,662,326],[198,147,124,180],[340,186,224,207],[308,361,218,325],
 [659,225,457,210],[825,63,562,112],[882,42,594,96],[894,235,596,224],[683,341,493,303],
 [456,289,331,251],[480,385,360,331],[563,744,472,622],[705,715,569,568],[408,699,341,574],
 [480,611,388,519],[594,551,462,472],[586,457,441,398],[614,270,438,248]])
 rbf=RBFInterpolator(control[:,:2],control[:,2:],smoothing=25)
 a,b=rbf(np.c_[x*3-150,975-y*3]).T
 photo=cv2.imread('art/tabby/catfaceref.png')
 # Erase the white whiskers outside the pads. Living ones are attached to the rig.
 fill=cv2.morphologyEx(photo,cv2.MORPH_OPEN,np.ones((6,2),'uint8'))
 q,p=np.indices(photo.shape[:2])
 m=(q>430)&(q<609)&((p<380)|(p>590))&((photo[:,:,0].astype(float)-fill[:,:,0])>33)
 photo=cv2.inpaint(photo,m.astype('uint8'),2,cv2.INPAINT_TELEA)
 photo=cv2.addWeighted(photo,1.48,cv2.GaussianBlur(photo,(0,0),1.65),-.48,0)
 blend=smooth((z+206)/68)*smooth((x-125)/36)*smooth((375-x)/42)*smooth((y-64)/26)
 blend*=smooth((a-155)/39)*smooth((671-a)/36)*smooth((628-b)/38)
 blend*=np.where(y>192,smooth((z+211)/41),1)
 blend*=smooth((y-210)/25)*.38+1-smooth((y-210)/25)*.59
 blend*=smooth((y-256)/24)*(-.7)+1
 blend[arm>.075]=0
 # Barycentric raster into existing UV islands
 tri=faces[(blend[faces].max(axis=1)>.001)]
 t=uv[tri]*4096-.5
 lo=np.floor(t.min(axis=1)).astype(int)
 sizes=np.ceil(t.max(axis=1)).astype(int)-lo+1
 area=sizes.prod(axis=1)
 ii=np.repeat(np.arange(len(t)),area)
 sub=np.arange(len(ii))-np.repeat(area.cumsum()-area,area)
 I,J=(lo[ii]+np.column_stack((sub%sizes[ii,0],sub//sizes[ii,0]))).T
 M=t[:,1:]-t[:,:1]
 M=np.linalg.pinv(M)
 w=np.einsum('ij,ijk->ik',np.c_[I,J]-t[ii,0],M[ii])
 w=np.c_[1-w.sum(axis=1),w]
 valid=(w.min(axis=1)>-.001)&(I<4096)&(J<4096)&(I>=0)&(J>=0)
 loc=np.c_[a,b,blend]
 vals=np.einsum('ni,nij->nj',w[valid],loc[tri[ii[valid]]])
 sampled=cv2.remap(photo,vals[:,:2].astype('f').reshape(-1,1024,2) if False else np.pad(vals[:,:2].astype('f'),((0,(-len(vals))%1024),(0,0))).reshape(-1,1024,2),None,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE).reshape(-1,3)[:len(vals)]
 i,j=I[valid],J[valid]
 used=np.zeros((4096,4096),'uint8')
 used[j,i]=1
 tex[j,i]=np.clip(tex[j,i]*(1-vals[:,2:])+sampled*vals[:,2:]*[1.08,1.055,1.01],0,255)
 yy,xx=np.where(cv2.dilate(used,np.ones((5,5),'uint8'))-used)
 ind=cKDTree(np.c_[j,i]).query(np.c_[yy,xx])[1]
 tex[yy,xx]=tex[j[ind],i[ind]]
def body():
 keep=(arm<=.075)&(x>105)
 # Isolate the jaw from the fused foreleg and retain the far tucked paw.
 keep&=~((z>-221)&(x<373)&((y<69)|((z>-79)&(y<109)&(x>285))|((x>315)&(y<91))))
 keep&=~((x<402)&(x>337)&(z>-85)&(y<106))
 keep&=~((x<363)&(y<68)&(z>-330))
 f=faces[keep[faces].all(axis=1)]
 ids,f=np.unique(f,return_inverse=True)
 pts,inv=np.unique(np.round(xyz[ids]*1000,3),axis=0,return_inverse=True)
 F=inv[f]
 T=adj(len(pts),F)
 X,Y,Z=pts.T
 rate=np.where((X<392)&(Z>-233),.72,.36)
 rate*=1-.88*np.exp(-((X-250)/23)**2-((Y-112)/22)**2)
 rate*=1-.69*smooth((Y-206)/42)
 for _ in range(9):
  pts+=(T@pts-pts)*rate[:,None]
 # Ease the chin underneath the cheeks, shorten the silhouette and soften the ears.
 jaw=smooth((96-Y)/27)*smooth((Z+211)/45)*smooth((X-120)/55)*smooth((381-X)/52)
 Z-=jaw*9
 X+=(246-X)*jaw*.122
 Y-=jaw*10
 # Remove collapsed whisker slivers and pull loose folds back into the chest.
 side=smooth((X-337)/50)*smooth((443-X)/43)*smooth((137-Y)/40)*smooth((Z+135)/76)
 Z-=side*42
 ear=smooth((Y-200)/94)*smooth((397-X)/35)
 Y-=ear*11
 X+=ear*np.sign(X-240)*3
 N=normals(pts,F)
 for _ in range(2):N=.62*N+.38*(T@N)
 N/=np.maximum(1e-9,np.linalg.norm(N,axis=1,keepdims=True))
 # Close the lower cheek by curling the boundary under the chin.
 P=pts[inv].copy()
 normal=N[inv]
 edge=np.vstack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]])
 _,which,n=np.unique(np.sort(inv[edge],axis=1),axis=0,return_index=True,return_counts=True)
 boundary=edge[which[n==1]]
 keep=(P[:,0]<352)&(P[:,1]<112)&(P[:,2]>-250)
 boundary=boundary[keep[boundary].all(axis=1)]
 indices,edges=np.unique(boundary,return_inverse=True)
 texels=uv[ids]
 old=boundary
 for t in np.linspace(.1,1,10):
  h=P[indices].copy()
  h[:,0]+=(249-h[:,0])*.77*t
  h[:,1]+=(65-h[:,1])*t-13*np.sin(t*np.pi)
  h[:,2]+=(-181-h[:,2])*t
  nextEdge=edges+len(P)
  f=np.vstack([f,np.c_[old[:,1],old[:,0],nextEdge[:,0]],np.c_[old[:,1],nextEdge[:,0],nextEdge[:,1]]])
  P=np.vstack([P,h])
  normal=np.vstack([normal,normal[indices]*(1-t)+np.array([0,-1,0])*t])
  texels=np.vstack([texels,texels[indices]])
  old=nextEdge
 return [np.zeros(len(P)),P/1000,normal,texels,f]
def limb():
 # Keep the sculpted toes and extend their boundary to the scapula.
 sel=(x<48)&(arm>.8)
 f=faces[sel[faces].all(axis=1)]
 P,inv=np.unique(np.round(xyz*1000,3),axis=0,return_inverse=True)
 ids,F=np.unique(inv[f],return_inverse=True)
 P=P[ids]
 edge=np.vstack([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]])
 _,which,n=np.unique(np.sort(edge,axis=1),axis=0,return_index=True,return_counts=True)
 boundary=edge[which[n==1]]
 nxt=dict(boundary)
 loop=[boundary[0,0]]
 while nxt[loop[-1]]!=loop[0]:
  loop.append(nxt[loop[-1]])
 assert len(loop)==len(boundary)
 ring=P[loop]
 N=len(ring)
 angle=np.unwrap(np.arctan2((ring[:,2]+4)/39,(ring[:,1]-161)/21))
 phase=np.sign(angle[-1]-angle[0])*np.arange(N)*2*np.pi/N
 phase+=np.mean(angle-phase)
 profile=np.array([[41,162,-3,21,38],[64,163,0,22,34],[96,159,4,28,38],[138,142,15,33,40],[184,118,18,34,41],[232,96,8,39,44],[278,82,-12,45,48],[314,78,-31,52,55],[351,91,-87,66,69],[397,109,-157,87,81],[439,141,-176,81,69],[480,145,-205,6,6]])
 curve=PchipInterpolator(profile[:,0],profile[:,1:])
 last=np.array(loop)
 for j,h in enumerate(np.linspace(49,480,82)):
  k=smooth((h-40)/59)
  a=angle*(1-k)+phase*k
  cy,cz,ry,rz=curve(h)
  roll=smooth((h-207)/205)*.81
  dep=rz*np.sin(a)
  section=np.c_[h+dep*np.sin(roll),cy+ry*np.cos(a),cz+dep*np.cos(roll)]
  rows=np.arange(N)+len(P)
  P=np.vstack([P,section])
  F=np.vstack([F,np.c_[np.roll(last,-1),last,rows],np.c_[np.roll(last,-1),rows,np.roll(rows,-1)]])
  last=rows
 T=adj(len(P),F)
 for j in range(14):
  rate=smooth((P[:,0]-3)/22)*(1-smooth((P[:,0]-49)/52))*.66
  P+=(T@P-P)*rate[:,None]
 X,Y,Z=P.T
 Y[:len(ids)]=np.maximum(140.75,Y[:len(ids)])
 Y[:]=np.maximum(Y,140.74-135*smooth((X-79)/168))
 N=normals(P,F)
 A=np.maximum(.00001,1-smooth((X-110)/270))
 U=(X+53)/550+.009*np.sin(Z/39+X/43)+.006*np.sin(Y/21+X/33)
 cy,cz,ry,rz=curve(np.clip(X,41,480)).T
 V=.5+.42*(Z-cz)/rz+.05*(Y-cy)/ry
 # Carry markings around each cross-section of the curved shoulder.
 t=np.repeat(np.linspace(49,480,82),len(loop))
 phaseGrid=np.tile(phase,82)
 k=smooth((t-92)/125)
 uvLong=(t+53)/550+.017*np.sin(phaseGrid+t/71)+.033*np.sin(t/35+1.45)*np.cos(phaseGrid)
 U[-len(k):]=(1-k)*U[-len(k):]+k*uvLong
 V[-len(k):]=(1-k)*V[-len(k):]+k*(.5+.43*np.sin(phaseGrid-.1))
 V=np.clip(V,.015,.985)
 return [A,P/1000,N,np.c_[U,V],F]
def save(body,leg):
 parts=[buf(i) for i in range(8)]
 parts[6]=cv2.imencode('.jpg',tex,[cv2.IMWRITE_JPEG_QUALITY,96])[1].tobytes()
 for m,geo in enumerate([body,leg]):
  for i,a in enumerate(geo):
   view=i if not m else i+8
   if m:
    d['bufferViews'].append(dict(d['bufferViews'][i]))
    d['accessors'].append(dict(d['accessors'][i],bufferView=view))
    parts.append(None)
   parts[view]=a.astype('<I' if i==4 else '<f').tobytes()
   ac=d['accessors'][i+5*m]
   ac['count']=int(a.size if i==4 else len(a))
   if i==1:
    ac['min']=a.astype('f').min(axis=0).tolist()
    ac['max']=a.astype('f').max(axis=0).tolist()
 d['meshes'].append(dict(name='Foreleg',primitives=[dict(attributes={'_ARM':5,'POSITION':6,'NORMAL':7,'TEXCOORD_0':8},indices=9,material=0)]))
 d['nodes'].append(dict(mesh=1,name='Foreleg'))
 d['scenes'][0]['nodes'].append(1)
 out=bytearray()
 for p,b in zip(parts,d['bufferViews']):
  b['byteLength']=len(p)
  b['byteOffset']=len(out)
  out+=p+bytes(-len(p)%4)
 d['buffers'][0]['byteLength']=len(out)
 header=json.dumps(d,separators=(',',':')).encode()
 header+=b' '*(-len(header)%4)
 Path('public/assets/models/cat.glb').write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(header)+len(out),len(header),b'JSON')+header+struct.pack('<I4s',len(out),b'BIN\0')+out)
if __name__=='__main__':
 if Path('art/tabby/painted.png').exists():
  tex[:]=cv2.imread('art/tabby/painted.png')
 else:
  facePaint()
  cv2.imwrite('art/tabby/painted.png',tex)
 save(body(),limb())
