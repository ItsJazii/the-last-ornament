from pathlib import Path
import cv2
import numpy as np
from PIL import Image,ImageOps,ImageEnhance
folder=Path('art/materials')
out=Path('public/assets/textures')
def pbr(name,alias,lum=None):
 im=Image.open(folder/'brown_leather_albedo_1k.jpg' if name=='brown_leather' else folder/(name+'_diff_1k.jpg'))
 if lum:
  a=np.array(im.convert('L')).astype(float)
  im=Image.fromarray(np.uint8(np.clip(lum+(a-a.mean())*1.65,0,255)))
 im.save(out/(alias+'.jpg'),quality=90)
 Image.open(folder/(name+'_nor_gl_1k.jpg')).save(out/(alias+'-n.jpg'),quality=92)
for args in [('old_wood_floor','floor'),('coated_pine','oak'),('red_bricks_04','brick'),('velour_velvet','velour',190),('wool_boucle','plaid'),('poly_wool_herringbone','twill',189),('knitted_fleece','fleece',190),('brown_leather','hide',191)]:
 pbr(*args)
night=cv2.imread(str(folder/'snowy_forest_path_01_4k.hdr'),-1)[:,:,::-1]
view=np.concatenate([night[284:1136,2530:],night[284:1136,:380]],axis=1)
l=view.mean(2)
a=(l/(l+np.median(l)*1.8))**.86
rgb=a[:,:,None]*np.array([80,160,254])+np.array([3,11,22])
Image.fromarray(np.uint8(np.clip(rgb,0,255))).save(out/'winter.jpg',quality=94)
cat=Image.open('art/tabby/cat.png')
cat.crop((105,143,309,356)).save(out/'ear.jpg',quality=94)
cat.crop((404,702,515,782)).save(out/'toe.jpg',quality=95)
cat.crop((228,156,596,569)).save(out/'brow.jpg',quality=96)
