from pathlib import Path
import numpy as np, cv2, struct,json
f=open('art/tabby/catbase.glb','rb')
f.seek(12)
d=json.loads(f.read(struct.unpack('<II',f.read(8))[0]))
data=f.read()[8:]
def buf(i):
 b=d['bufferViews'][i]
 return data[b['byteOffset']:b['byteOffset']+b['byteLength']]
arm,xyz,norm,uv,faces=[np.frombuffer(buf(i),'I' if i==4 else 'f').reshape(-1,n).copy() for i,n in enumerate([1,3,3,2,3])]
arm=arm[:,0]
tex=cv2.imdecode(np.frombuffer(buf(6),'B'),1)
x,y,z=(xyz*1000).T
def render(name,points,mask,scale=2,ox=0,oy=0,w=1000,h=720):
 u,v,depth=points
 px=np.column_stack((u*scale+ox,oy-v*scale)).astype('i')
 valid=faces[mask[faces].all(axis=1)]
 colors=tex[tuple(np.minimum((uv[valid].mean(axis=1)*tex.shape[0]).astype('i')[:,::-1].T,tex.shape[0]-1))]
 canvas=np.zeros((h,w,3),'uint8')
 for i in depth[valid].mean(axis=1).argsort():
  cv2.fillConvexPoly(canvas,px[valid[i]],tuple(map(int,colors[i])))
 for i in range(0,w,25*scale):
  cv2.line(canvas,(i,0),(i,h),(65,80,60))
  cv2.putText(canvas,str(int((i-ox)/scale)),(i,18),0,.43,(255,255,255))
 for j in range(0,h,25*scale):
  cv2.line(canvas,(0,j),(w,j),(65,80,60))
  cv2.putText(canvas,str(int((oy-j)/scale)),(1,j),0,.43,(255,255,255))
 cv2.imwrite(name+'.png',canvas)
if __name__=='__main__':
 print(tex.shape)
 render('xy',(x,y,z),arm<.075,3,-150,975,1200,975)
 render('zy',(-z,y,-x),arm<.075,2,250,650,1100,650)
 render('xz',(x,-z,y),arm<.075,2,0,850,1100,1100)
 render('pawxy',(x,y,z),arm>.075,5,250,1100,800,600) if False else render('pawxy',(x,y,z),arm>.075,5,250,1200,900,650)
