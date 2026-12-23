import bpy, math, json
from pathlib import Path
from mathutils import Vector as V, Quaternion as Q, Matrix, Euler
from math import radians as r, sin,cos,pi,sqrt
base=Path(__file__).resolve().parent

src=bpy.context.scene
lib={o['Tripo source'].split('/')[0]:o for o in src.objects if 'Tripo source' in o}
assert len(lib)==39
for key,deg in dict(fireplace=170,bookcase=177,window=174,clock=178,door=180,room=166,curtain=180,gift=180,engine=9,rail=-14,cabin=171).items():
    lib[key].rotation_euler.z=r(deg)
src.camera.rotation_euler.x=r(80)
src.camera.location=src.camera.rotation_euler.to_matrix()@V((0,0,18))
sc=bpy.data.scenes.new('01   Holly   •   A winter hello')
bpy.context.window.scene=sc
def collection(name,scene):
    c=bpy.data.collections.new(name)
    scene.collection.children.link(c)
    return c
def move(o,c):
    for link in list(o.users_collection):link.objects.unlink(o)
    c.objects.link(o)
def style(sc):
    sc.render.engine='BLENDER_WORKBENCH'
    sc.render.resolution_x=1920
    sc.render.resolution_y=1080
    sc.render.fps=30
    sc.view_settings.view_transform='Standard'
    sc.world=bpy.data.worlds.new('Slate')
    sc.world.color=(.029,.048,.064)
    s=sc.display.shading
    s.light='STUDIO'
    s.studio_light='paint.sl'
    s.color_type='TEXTURE'
    s.show_object_outline=False
    s.show_cavity=True
    s.cavity_type='WORLD'
    s.cavity_ridge_factor=.25
    s.cavity_valley_factor=.65
    s.show_specular_highlight=True
def camera(sc,target,width,angle):
    cam=bpy.data.objects.new('Camera • '+sc.name,bpy.data.cameras.new(sc.name))
    sc.collection.objects.link(cam)
    cam.data.type='ORTHO'
    cam.data.ortho_scale=width
    cam.rotation_euler=(r(90-angle),0,0)
    cam.location=V(target)+cam.rotation_euler.to_matrix()@V((0,0,width*1.7))
    sc.camera=cam
    return cam

style(sc)
sc.render.resolution_x=1440
sc.render.resolution_y=1440
sc.render.fps=30
sc.frame_start=1
sc.frame_end=180
sc.sync_mode='FRAME_DROP'
sc.render.filepath='//Holly/'
hero=collection('Holly   •   Performance',sc)
stage=collection('Turntable',sc)
body=lib['elf'].copy()
hero.objects.link(body)
body.data=body.data.copy()
body.data.transform(Matrix.Translation((0,0,.5)) @ Matrix.Rotation(r(-15),4,'Z'))
body.location=(0,0,0)
body.name='Holly   •   Character'
body.data.name='Holly   •   Skinned mesh'
body.data.update()
def smooth(lo,hi,x):
    t=min(1,max(0,(x-lo)/(hi-lo)))
    return t*t*(3-2*t)
def bell(x,a,b,c):
    return smooth(a,b,x)*(1-smooth(b,c,x))
body.shape_key_add(name='Basis')
blink=body.shape_key_add(name='Blink')
smile=body.shape_key_add(name='Cheek lift')
for v in body.data.vertices:
    x,y,z=v.co
    if y>-.087:continue
    xc=.056 if x>0 else -.039
    w=(1-smooth(.012,.033,abs(x-xc)))*(1-smooth(.022,.05,abs(z-.735)))*smooth(.105,.146,-y)
    if w:
        target=.733-10*(x-xc)**2
        blink.data[v.index].co.z+=w*(target-z)*.945
        blink.data[v.index].co.y+=w*.004
    grin=bell(abs(x),.009,.042,.085)*bell(z,.641,.686,.737)*smooth(.109,.146,-y)
    smile.data[v.index].co.z+=.007*grin
    smile.data[v.index].co.y-=.003*grin
rig=bpy.data.objects.new('Holly   •   Rig',bpy.data.armatures.new('Holly'))
hero.objects.link(rig)
bpy.context.view_layer.objects.active=rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
def bone(name,head,tail,parent=None):
    bone=rig.data.edit_bones.new(name)
    bone.head=head
    bone.tail=tail
    if parent:bone.parent=rig.data.edit_bones[parent]
    return bone
hip=V((0,-.01,.409))
bone('Root',(0,0,.005),(0,.14,.005)).use_deform=False
bone('Hips',hip,(0,-.012,.48),'Root')
bone('Chest',(0,-.012,.47),(0,-.014,.61),'Hips')
bone('Head',(0,-.007,.633),(0,0,.86),'Chest')
bone('Cap',(-.122,.034,.91),(-.245,.03,.881),'Head')
bone('Cap tip',(-.245,.03,.881),(-.308,.021,.797),'Cap')
bone('Bell',(-.308,.021,.797),(-.316,.016,.744),'Cap tip')
for s,side in [(1,'.L'),(-1,'.R')]:
    bone('Ear'+side,(s*.138,0,.71),(s*.223,0,.758),'Head')
    bone('Arm'+side,(s*.113,-.012,.571),(s*.224,-.014,.57),'Chest')
    bone('Forearm'+side,(s*.224,-.014,.57),(s*.311,-.014,.573),'Arm'+side)
    bone('Hand'+side,(s*.311,-.014,.573),(s*.375,-.014,.573),'Forearm'+side)
    bone('Fingers'+side,(s*.375,-.014,.573),(s*.416,-.014,.573),'Hand'+side)
    bone('Thigh'+side,(s*.064,-.016,.404),(s*.079,-.021,.264),'Hips')
    bone('Shin'+side,(s*.079,-.021,.264),(s*.104,.012,.086),'Thigh'+side)
    bone('Boot'+side,(s*.104,.012,.086),(s*.104,-.113,.048),'Shin'+side)
bpy.ops.object.mode_set(mode='OBJECT')
rig.data.display_type='OCTAHEDRAL'
rig.show_in_front=True
for group,stems,palette in [('Body','Root Hips Chest Head','THEME04'),('Details','Ear Cap Bell','THEME09'),('Arms','Arm Forearm Hand Fingers','THEME03'),('Legs','Thigh Shin Boot','THEME05')]:
    col=rig.data.collections.new(group)
    for b in rig.data.bones:
        if b.name.split('.')[0].split()[0] in stems.split():
            col.assign(b)
            b.color.palette=palette
groups={b.name:body.vertex_groups.new(name=b.name) for b in rig.data.bones}
for v in body.data.vertices:
    x,y,z=v.co
    side='.L' if x>=0 else '.R'
    a=abs(x)
    if z>.644:
        ear=smooth(.136,.208,a)*(1-smooth(.764,.80,z))*(1-smooth(.215,.25,a))
        hat=smooth(.135,.246,-x)*smooth(.764,.851,z) if x>-.245 else 1.
        tip=smooth(.206,.286,-x)
        clapper=(1-smooth(.771,.805,z))*smooth(.258,.292,-x)
        weights={'Head':(1-hat)*(1-ear),'Ear'+side:(1-hat)*ear,'Cap':hat*(1-tip),'Cap tip':hat*tip*(1-clapper),'Bell':hat*tip*clapper}
    elif z>.475:
        arm=smooth(.083,.145,a)*smooth(.511,.542,z)*(1-smooth(.598,.618,z))*smooth(-.101,-.052,y)
        if a>.148 and z>.51: arm=1
        elbow=smooth(.188,.255,a)
        wrist=smooth(.291,.332,a)
        finger=smooth(.357,.393,a)
        head=smooth(.595,.644,z)
        weights={'Head':head*(1-arm),'Chest':(1-head)*(1-arm),'Arm'+side:arm*(1-elbow),'Forearm'+side:arm*(elbow-wrist),'Hand'+side:arm*(wrist-finger),'Fingers'+side:arm*finger}
    else:
        leg=1-smooth(.343,.403,z)
        knee=1-smooth(.23,.297,z)
        ankle=1-smooth(.069,.138,z)
        torso=smooth(.392,.475,z)
        weights={'Chest':torso,'Hips':1-leg-torso,'Thigh'+side:leg-knee,'Shin'+side:knee-ankle,'Boot'+side:ankle}
    for name,w in weights.items():
        if w>0:groups[name].add([v.index],w,'REPLACE')
skin=body.modifiers.new('Holly • Skin','ARMATURE')
skin.object=rig
skin.use_deform_preserve_volume=True
body.parent=rig
camera(sc,(0,0,.53),1.38,6)
exec(open(base/'present.py',encoding='utf8').read())
view(1.38,(0,0,.5),6,-8,True)
bpy.context.view_layer.update()
bpy.ops.object.mode_set(mode='POSE')
bpy.ops.pose.select_all(action='DESELECT')
rig.data.bones.active=rig.data.bones['Chest']
bpy.ops.wm.save_as_mainfile(filepath=str(base/'Holly rig.blend'),compress=True)
