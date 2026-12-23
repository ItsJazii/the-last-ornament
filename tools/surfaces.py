"""Local material studies. Lengths refer to the real scale of one tile."""
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[1] / 'public/assets/textures'
rng = np.random.default_rng(54329)
n = 1024
y, x = np.indices((n,n), dtype='f')
def noise(scale, sy=None):
    # Wrap the interpolation at the border, including its derivatives.
    h,w = n // (sy or scale), n // scale
    field = rng.standard_normal((h,w), dtype='f')
    return cv2.remap(field, x*w/n, y*h/n, cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP)

def save(name, rgb):
    Image.fromarray(np.uint8(np.clip(rgb,0,255))).save(root/(name+'.jpg'), quality=96, subsampling=0)
def normal(name, z):
    a,b = [np.roll(z,-1,i)-np.roll(z,1,i) for i in [1,0]]
    d = np.stack((-a,-b,np.ones_like(z)),axis=-1)
    save(name+'-n',127.5+127*d/np.linalg.norm(d,axis=-1,keepdims=True))

# Brushed mohair. Broad swathes where the nap has been rubbed the other way.
a = noise(128) + .5*noise(38) + .24*noise(12)
fibre = noise(1,5)
nap = noise(2) + noise(1)*.94 + .74*fibre
rib = np.sin(np.pi*(x+.11*a)/2)*np.cos(np.pi*(y+.1*noise(9))/2)
velour = 171 + 17*a + 21*nap + 11*rib + 12*noise(7)
save('mohair', velour)
normal('mohair', .103*nap + .058*rib + .12*noise(5) + .46*noise(28))

# Dyed tartan with a broken twill at the intersection of warp and weft.
def sett(t):
    u = abs(t%512-256)
    return np.select([u<6,u<26,u<36,u<89,u<94,u<101,u<107,u<151,u<159,u<219,u<231],[4,1,0,2,3,2,3,0,1,0,3],default=1)
palette = np.array([[139,35,30],[65,16,18],[23,49,45],[212,155,82],[208,182,143]])
u,v = x+noise(32)+noise(3), y+noise(48)+noise(2)
warp,weft = palette[sett(u)],palette[sett(v)]
thread = (np.floor(u/4)+np.floor(v/4))%4<2
shade = 1+.13*noise(1)+.08*noise(2,10)+.085*noise(12,2)+.09*noise(7)
save('tartan', (np.where(thread[:,:,None],warp,weft)*.7+.15*(warp+weft)+12)*shade[:,:,None])
normal('tartan', .13*noise(1)+.11*noise(3)+.16*thread)

# Hairline scuffs, chips and oxidised brass exposed through red enamel.
scratch = np.zeros_like(x)
for i in range(1170):
    u,v = rng.integers(n,size=2)
    length = rng.exponential(32)
    a = rng.normal(0,.19) if i%3 else rng.uniform(-np.pi,np.pi)
    cv2.line(scratch,(u,v),(int(u+length*np.cos(a)),int(v+length*np.sin(a))),float(rng.random()),1 if i%17 else 2)
peel = .5*noise(17)+.8*noise(4)+.45*noise(1)+.3*noise(47)
chips = np.clip((peel-2.31)*3,0,1)
wear = np.maximum(scratch,chips)
value = noise(1)*7+noise(7)*6+noise(42)*6+noise(9,125)*4+noise(140)*5
enamel = np.array([137,27,23])+value[:,:,None]
save('oxblood',enamel+(np.array([214,159,95])-enamel)*wear[:,:,None])
save('patina',np.array([192,133,65])+value[:,:,None]*1.8+np.array([-55,-20,7])*np.clip(peel[:,:,None]-1,0,1)+scratch[:,:,None]*61)
normal('oxblood',-.43*wear+.057*noise(3)+.025*noise(1)+.37*noise(26))
save('polish',140+.76*value+noise(6)*15+peel*12+wear*66)

# Stretched calfskin, darker where it meets the metal hoop.
r = np.hypot(x/n-.5,y/n-.5)*2
edge = np.clip((r-.78)/.22,0,1)**2
vellum = 1+.047*noise(134)+.061*noise(53)+.036*noise(13)+.065*noise(3)+.075*noise(1)-.45*edge
save('vellum',np.array([216,179,135])*vellum[:,:,None])
