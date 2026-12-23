"""Weave a full rug with an uninterrupted selvedge, border and wool rosettes."""
from pathlib import Path
import cv2
import numpy as np
from PIL import Image, ImageDraw
from math import sin, cos, pi

w, h = 2432, 2880
canvas = Image.new('RGB', (w,h), '#84232b')
draw = ImageDraw.Draw(canvas)
gold, straw, navy, red, pine, clay = '#bc8249','#c29c76','#252535','#892331','#254139','#9e4738'


def medallion(x,y,size,arms,main,trim):
    for i in range(arms):
        a = 2*pi*i/arms
        def p(u,v=0):
            return (x + (u*cos(a)-v*sin(a))*size, y + (u*sin(a)+v*cos(a))*size)
        draw.polygon([p(.19),p(.49,.15),p(.93),p(.49,-.15)],trim)
        draw.polygon([p(.31),p(.5,.085),p(.79),p(.5,-.085)],main)
        draw.line([p(.45),p(1)],main,max(2,int(size*.055)))
        for side in [-1,1]:
            draw.line([p(.58),p(.79,.19*side)],main,max(2,int(size*.067)))
            draw.polygon([p(.66,side*.14),p(.68,side*.32),p(.81,side*.27)],trim)
    for r,c in [(.32,main),(.2,trim),(.11,main)]:
        d=r*size
        draw.ellipse([x-d,y-d,x+d,y+d],c)


for row in range(19):
    y = 234+134*row
    for col in range(16):
        x = 211+134*col
        odd=(col+row)%2
        if odd:
            d=102
            draw.line([(x-d,y),(x,y-d),(x+d,y),(x,y+d),(x-d,y)],navy,6)
            for i in range(4):
                a=pi/2*i
                for u in range(-3,4):
                    a1=a+pi/4
                    centre=(x+cos(a1)*72-u*13*sin(a1),y+sin(a1)*72+u*13*cos(a1))
                    draw.ellipse((centre[0]-2,centre[1]-2,centre[0]+2,centre[1]+2),gold)
            medallion(x,y,68,8,straw if (col-row)%4==1 else gold,clay)
        else:
            medallion(x,y,42,4,navy,clay)
            for k in range(4):
                a=k*pi/2+pi/4
                medallion(x+43*cos(a),y+43*sin(a),16,4,gold,pine)

for inset,width,color in [(0,172,navy),(5,6,gold),(16,8,red),(32,106,pine),
                         (35,95,navy),(42,85,red),(54,58,navy),(143,7,straw),
                         (153,6,red),(169,4,gold)]:
    draw.rectangle((inset,inset,w-inset,h-inset),outline=color,width=width)
for i in range(28):
    for y in [84,h-84]:
        medallion(84+(w-168)*i/27,y,38,6,straw if i%2 else gold,red)
for i in range(1,33):
    for x in [84,w-84]:
        medallion(x,84+(h-168)*i/33,38,6,straw if i%2 else gold,red)

# The slight misalignment of neighbouring knots breaks up the printed edge.
rng = np.random.default_rng(311)
grid=np.indices((h,w),dtype='f')
def noise(k):
    return cv2.resize(rng.standard_normal((h//k,w//k),dtype='f'), (w,h),interpolation=cv2.INTER_CUBIC)
def warp(axis):
    return axis + noise(2)*1.05 + noise(36)*.87 + noise(123)*1.4
pixels=cv2.remap(np.asarray(canvas),warp(grid[1]),warp(grid[0]),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT_101)
pile=1+.05*noise(44)+.04*noise(9)+.096*noise(2)+.066*noise(1)
pile+=.062*np.cos(grid[0]*2.77)+.06*np.cos(grid[1]*2.21)
result=np.clip((pixels*.81+np.array([21,7,6]))*pile[:,:,None],0,255).astype('uint8')
Image.fromarray(result).save(Path('public/assets/textures/rug.jpg'),quality=91)
