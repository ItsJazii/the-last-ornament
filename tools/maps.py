from PIL import Image, ImageDraw, ImageFilter, ImageOps
import numpy as np
from scipy.ndimage import gaussian_filter
from pathlib import Path
import random, math
out=Path(__file__).resolve().parents[1]/'public/assets/textures'
source=Path(__file__).resolve().parents[1]/'art/tabby'
cat=Image.open(source/'cat.png').convert('RGB')
cat.crop((100,70,700,670)).save(out/'muzzle.jpg',quality=98)
cat.crop((937,139,1390,481)).save(out/'tabby.jpg',quality=96)
cat.crop((447,610,725,744)).rotate(18).crop((48,39,228,97)).save(out/'paw.jpg',quality=97)
rng=np.random.default_rng(42)
random.seed(11)
def noise(h,w):
 return rng.standard_normal((h,w))
def fbm(h,w):
 a=noise(h,w)
 for b in [2,5,16,36]:
  layer=gaussian_filter(noise(h,w),b,mode='wrap')
  a+=layer/layer.std()*.5
 return a
def save(a,name):
 Image.fromarray(np.clip(a,0,255).astype(np.uint8)).save(out/(name+'.jpg'),quality=94)
n=1024
a=fbm(n,n)
scuffs=Image.new('L',(n,n))
dr=ImageDraw.Draw(scuffs)
for i in range(2900):
 x,y=random.randrange(n),random.randrange(n)
 dr.line((x,y,x+random.expovariate(.05),y+random.gauss(0,3)),random.randint(10,200),random.choice([1,1,1,2]))
scr=np.asarray(scuffs.filter(ImageFilter.GaussianBlur(.45)))*np.maximum(0,a*.3+.56)
save(160+a*13-scr,'wear')
save(np.stack([164+a*11+scr*.55,39+a*6+scr*.86,23+a*6+scr*.6],2),'lacquer')
save(188+noise(n,n)*29+a*12,'felt')
y,x=np.indices((n,n))
save(171+noise(n,n)*20+32*np.sin(x*math.pi/4)*np.sin(y*math.pi/4)+a*8,'linen')
save(160+noise(n,n)*11+np.sin((y+a*1.3)/2)*12+gaussian_filter(noise(n,n),(2,38))*380+a*6,'wood')
tile=Image.new('RGB',(1024,1024),'#401917')
dr=ImageDraw.Draw(tile)
for i in range(128):
 for j in range(128):
  x=i*8
  y=j*8
  u=abs(i%64-32)
  v=abs(j%64-32)
  edge=max(u,v)
  c='#992622'
  if edge>27:c=['#914332','#dfb680','#4e1a12','#683523','#946036'][edge-28]
  elif 19<u+v<24:c=['#471f1a','#b37f4b','#e2bb89','#572c25'][u+v-20]
  elif u+v<17 and (min(u,v)<2 or abs(u-v)<2 or abs(max(u,v)-min(u,v)-8)<1 and min(u,v)<4):c='#e0bd87'
  elif edge>20 and (abs(u-v)<3 or min(u,v)>20):c='#304437'
  dr.ellipse((x-1,y-2,x+8,y+8),c)
save(np.array(tile)*(1+noise(n,n)[:,:,None]*.09+a[:,:,None]*.08),'rug')
# A cutout for distant boughs. Each painted needle attaches to a shoot.
im=Image.new('RGBA',(1024,512),(22,38,17,0))
dr=ImageDraw.Draw(im)
def shoot(x,y,a,L,k):
 dx,dy=math.cos(a),math.sin(a)
 def point(l,b=0):return (x+l*dx-b*dy,y+l*dy+b*dx)
 dr.line([point(0),point(L)],(72,47,26),5*k)
 if k>1:
  for i in range(1,14):
   side=1 if i%2 else -1
   shoot(*point(i*L/15),a+side*random.uniform(.42,.79),random.uniform(180,300)*(1.1-i*.041),1)
 for i in range(int(L*.47)):
  side=1 if i%2 else -1
  d=i/.47
  b=side*random.uniform(24,70)
  end=point(d+random.uniform(34,65),b)
  c=random.randint(65,135)+int(d/L*21)
  dr.line([point(d),end],(int(c*.48),c,int(c*.39)),random.randint(4,8))
  dr.line([point(d),end],(int(c*.71),int(c*1.27),int(c*.65)),1)
shoot(5,256,0,948,2)
im.save(out/'sprig.png')
# Moonlit exterior, on a separate distant surface beyond the window.
w,h=3072,1280
sky=Image.new('RGB',(w,h))
dr=ImageDraw.Draw(sky)
for y in range(h):
 t=y/h
 dr.line((0,y,w,y),(int(6+56*t),int(15+95*t),int(51+137*t)))
for i in range(3500):
 x=random.randrange(w)
 y=random.randrange(h)
 dr.ellipse((x,y,x+2,y+2),'#afcaf0')
for layer in range(4):
 base=850+125*layer
 for i in range(90):
  x=random.randrange(w)
  height=random.randrange(75,630)
  c=(11+9*(3-layer),21+12*(3-layer),42+19*(3-layer))
  for j in range(18):
   y=base-height*(1-j/20)
   r=height*(j+4)*.008
   dr.polygon([(x,y-height*.12),(x-r,y+height*.086),(x+r,y+height*.086)],fill=c)
   for side in [-1,1]:
    for k in range(6):
     tx=x+side*r*(k+1)/6
     ty=y+height*(.02*k-.056)+random.uniform(-6,6)
     dr.line((tx,ty,tx+side*height*.035,ty+height*.024),fill=(86,127,184),width=int(height*.016))
 if layer==2:
  for i in range(20):
   x=random.randrange(w)
   y=random.randrange(858,1096)
   dr.rectangle((x,y,x+83,y+74),'#192641')
   dr.polygon([(x-10,y),(x+40,y-45),(x+93,y)],'#accdf8')
   for u in range(3):dr.rectangle((x+10+u*24,y+17,x+21+u*24,y+31),'#ffc369')
sky.filter(ImageFilter.GaussianBlur(1.65)).save(out/'forest.jpg',quality=93)
# Fine ribbed wool with interlocking loops
im=Image.new('L',(1024,1024),49)
dr=ImageDraw.Draw(im)
for j in range(-1,34):
 for i in range(-1,34):
  for s in [-1,1]:
   for k in range(5):
    dr.line([(i*32+16+s*(6+5*math.sin(t*.11))+k*1.6,j*32+t) for t in range(36)],fill=124+k*22,width=4)
save(np.array(im)+noise(1024,1024)*17,'knit')
