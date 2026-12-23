"""Bake surface swatches from the provided fur details, plus a woven pile normal map."""
from PIL import Image, ImageEnhance, ImageFilter
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter
out=Path('public/assets/textures')
ref=Path('art/tabby')
paw=Image.open(ref/'paw.png').convert('RGB')
for name,rect in [('toe',(412,501,567,680)),('paw',(683,347,936,594))]:
    swatch=paw.crop(rect)
    swatch=ImageEnhance.Brightness(swatch).enhance(1.44)
    swatch=ImageEnhance.Color(swatch).enhance(.68)
    swatch=swatch.filter(ImageFilter.UnsharpMask(radius=1,percent=120))
    swatch.save(out/(name+'.jpg'),quality=99)
cat=Image.open(ref/'cat.png').convert('RGB')
face=cat.crop((100,70,700,670))
face.filter(ImageFilter.UnsharpMask(radius=1.5,percent=90)).save(out/'muzzle.jpg',quality=99)
rng=np.random.default_rng(173)
n=1024
y,x=np.indices((n,n))/8
pile=np.zeros((n,n))
for offset in (0,.5):
    u=x+offset
    v=y+offset
    i=u.astype(int)%128
    j=v.astype(int)%128
    def jitter():
        return rng.normal(0,.095,(128,128))[i,j]
    a=(u%1-.5+jitter())
    b=(v%1-.5+jitter())
    tuft=np.exp(-9*(a*a*.92+b*b*1.28))*(.88+jitter())
    pile=np.maximum(pile,tuft)
pile=gaussian_filter(pile+rng.normal(0,.1,pile.shape),.55)
dy,dx=np.gradient(pile)
normal=np.stack([-dx,-dy,np.full_like(x,.18)],axis=2)
normal/=np.linalg.norm(normal,axis=2,keepdims=True)
Image.fromarray(np.uint8(127+127*normal)).save(out/'pile-n.jpg',quality=96)
Image.fromarray(np.uint8(np.clip(92+176*pile,0,255))).save(out/'pile.jpg',quality=96)
