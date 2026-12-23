"""Fit repeated Tripo props to a triangle budget with Blender 5."""
from pathlib import Path
import bpy
import shutil

limits = dict(bulb=380, bauble=1800, wheel=2800, spruce=8500, bank=4100,
              rail=3200, signal=4000, pier=6000, floe=3200, gift=4900,
              lamp=8800, car=19500, horse=8900, lantern=5900, drum=8100)
for incoming in Path('art/tripo').glob('*/model.glb'):
    name = incoming.parent.name
    if name in ('elf', 'cat'):
        continue
    dest = Path('public/assets/models/prop-'+name+'.glb')
    if name not in limits:
        shutil.copyfile(incoming,dest)
        continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(incoming.resolve()))
    obj = next(o for o in bpy.context.scene.objects if o.type=='MESH')
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=0.00001)
    bpy.ops.object.mode_set(mode='OBJECT')
    reduction = obj.modifiers.new('LOD','DECIMATE')
    reduction.ratio = min(1,limits[name]/len(obj.data.polygons))
    bpy.ops.object.modifier_apply(modifier=reduction.name)
    bpy.ops.export_scene.gltf(filepath=str(dest.resolve()), export_format='GLB',
        export_materials='NONE',export_animations=False)
