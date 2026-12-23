"""Stamp three rolls of wrapping paper, including subtle wrinkles and ink gaps."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
import cv2

out = Path('public/assets/textures')
rng = np.random.default_rng(514)
y,x = np.indices((1024,1024),dtype='f')

def save(name,im):
    def noise(n):
        return cv2.resize(rng.standard_normal((n,n),dtype='f'),(1024,1024),interpolation=cv2.INTER_CUBIC)
    crinkles = noise(8)+.3*noise(37)
    shading = noise(1024)*8 + noise(84)*4 + noise(13)*5 + np.exp(-22*crinkles**2)*noise(12)*7
    image = cv2.remap(np.array(im),x+crinkles,y+noise(21),cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
    Image.fromarray(np.uint8(np.clip(image+shading[:,:,None],0,255))).save(out/(name+'.jpg'),quality=94)

gold='#d3a365'
paper=Image.new('RGB',(1024,1024),'#163c36')
draw=ImageDraw.Draw(paper)
for i in range(-1,9):
    for j in range(-1,9):
        u=i*128+(j%2)*64
        v=j*128
        draw.polygon([(u,v-19),(u+4,v-4),(u+12,v),(u+4,v+4),(u,v+19),(u-4,v+4),(u-12,v),(u-4,v-4)],gold)
        draw.ellipse((u+57,v-5,u+67,v+5),'#b88b52')
save('evergreen',paper)

paper = Image.new('RGB',(1024,1024),'#88211f')
draw=ImageDraw.Draw(paper)
for i in range(-1,6):
    for j in range(-1,6):
        u=i*256+(j%2)*128
        v=j*128
        for a in np.arange(6)*np.pi/3:
            def point(t,offset=0):
                return (u+np.cos(a)*t-np.sin(a)*offset,v+np.sin(a)*t+np.cos(a)*offset)
            draw.line([point(0),point(55)],gold,4)
            for d in (19,32,41):
                for sign in [-1,1]:
                    draw.line([point(d),point(d+10,sign*9)],gold,3)
            draw.polygon([point(52),point(57,4),point(64),point(57,-4)],gold)
        draw.ellipse((u+123,v-5,u+133,v+5),gold)
save('berry',paper)

paper = Image.new('RGB',(1024,1024),'#b98853')
draw=ImageDraw.Draw(paper)
for i in range(-8,9):
    t=i*128
    for offset,width in [(0,9),(13,2),(-13,2)]:
        draw.line([(t+offset,0),(t+1024+offset,1024)],'#915833',width)
save('kraft',paper)
