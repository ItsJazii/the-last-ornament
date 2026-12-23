"""Bake turned linden, painted cheeks and dyed wool in the elf's UV space."""
from pathlib import Path
import cv2
import numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image

out=Path('public/assets/textures')
rng=np.random.default_rng(39)
v,u=np.indices((768,768),dtype='f')
x=(u/768-.5)*54
y=(.5-v/768)*52


def noise(row, col):
    a=gaussian_filter(rng.standard_normal(x.shape,dtype='f'),(row,col),mode='wrap')
    return a/a.std()


def bake(name, value):
    Image.fromarray(np.uint8(np.clip(value,0,255))).save(out/(name+'.jpg'),quality=95)


def soften(a):
    return a.clip(0,1)[:,:,None]


# The grain runs through the painted cheeks and across the carved nose.
offset=u+7*np.cos(v*.009+u*.012)+1.6*noise(33,39)
stripes=cv2.remap(noise(64,.85),offset,v,cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
grain=4.4*stripes+noise(48,5)*4.1+2.5*noise(3,.5)+3.7*noise(.3,.3)
grain-=np.maximum(0, stripes-1.1)*9
shade=np.array([227,167,101])+grain[:,:,None]
bake('linden',shade)
d=np.hypot((np.abs(x)-11.1)*.88,y+4.91)
paint=soften((3.69-d+.13*noise(2,3))*1.42)*.58
bake('portrait',shade*(1-paint)+(np.array([175,65,40])+grain[:,:,None])*paint)
# Layers of stray fibre and soft clumps break the smooth lathe highlights.
fibre=noise(1.4,.44)*16+noise(.45,1.7)*14+noise(.34,.33)*14
wool=179+fibre+noise(4,4)*11+noise(21,20)*7
bake('broadcloth',wool)
