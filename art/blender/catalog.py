import bpy,math
from pathlib import Path
from mathutils import Vector, Matrix, Quaternion
from math import radians as rad
base=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.name='02   Tripo Originals   •   39 models'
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
    cam.rotation_euler=(rad(90-angle),0,0)
    cam.location=Vector(target)+cam.rotation_euler.to_matrix()@Vector((0,0,width*1.7))
    sc.camera=cam
    return cam
style(scene)
rows=[
 ('01    Cast & toys','elf cat horse drum gift ribbon star bauble'),
 ('02    Train & signals','engine car wheel rail lever signal lantern bulb'),
 ('03    Fireside','sofa pillow cushion throw fireplace logs clock lamp'),
 ('04    Christmas room','bookcase table window curtain door rug room socket'),
 ('05    Winter','fir spruce cabin bank floe pier deck')]
angles=dict(elf=-75,cat=-56,sofa=-75,car=-75,rail=32,engine=-30,horse=-74,fireplace=-74,window=-84,door=-82,room=-72,bookcase=-77,curtain=-84,rug=-80,pillow=-75,cushion=-78,star=-77,throw=-65,wheel=-72,lever=-74,gift=-10,clock=-72,ribbon=10,cabin=12,lantern=15)
models={}
for row,(group,keys) in enumerate(rows):
    c=collection(group,scene)
    items=keys.split()
    for col,key in enumerate(items):
        bpy.ops.import_scene.gltf(filepath=str(base.parent/'tripo'/key/'model.glb'))
        obj=bpy.context.active_object
        move(obj,c)
        obj['Tripo source']=key+'/model.glb'
        obj['Tripo node']=obj.name
        obj.name={'cat':'Ginger','elf':'Holly'}.get(key,key.title())+'   •   Tripo'
        obj.data.name='Tripo • '+key
        obj.data.transform(Matrix.Rotation(rad(angles.get(key,0)),4,'Z'))
        obj.rotation_mode='XYZ'
        obj.location=((col-(len(items)-1)/2)*1.24,0,(2-row)*1.25)
        models[key]=obj
        mat=obj.active_material
        mat.name='Tripo • '+key
        mat.diffuse_color=(.68,.65,.60,1)
        for node in mat.node_tree.nodes:
            if node.type=='TEX_IMAGE' and node.image.colorspace_settings.name=='sRGB':
                mat.node_tree.nodes.active=node
bpy.ops.object.select_all(action='DESELECT')
assert len(models)==39
camera(scene,(0,0,0),11.4,6)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(base/'catalog.blend'),compress=True)
