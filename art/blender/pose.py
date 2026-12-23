import bpy
from mathutils import Quaternion as Q, Vector as V, Euler
from math import radians as r,sin,cos,pi,sqrt
from pathlib import Path
base=Path(__file__).resolve().parent
sc=bpy.context.scene
rig=next(o for o in sc.objects if o.type=='ARMATURE')
body=next(o for o in sc.objects if o.type=='MESH')
keys=body.data.shape_keys
blink=keys.key_blocks['Blink']
smile=keys.key_blocks['Cheek lift']
blink.value=0
smile.value=.3
def rot(x=0,y=0,z=0):
    return Euler(tuple(map(r,(x,y,z)))).to_quaternion()
bones=rig.pose.bones
def turn(name,q):
    pb=bones[name]
    rest=pb.bone.matrix_local.to_quaternion()
    pb.rotation_mode='QUATERNION'
    pb.rotation_quaternion=rest.inverted() @ q @ rest
for s,side in [(1,'.L'),(-1,'.R')]:
    turn('Arm'+side,rot(0,s*67,6*s))
    turn('Forearm'+side,rot(0,s*8,-s*22))
    turn('Hand'+side,rot(0,s*6,s*6))
turn('Head',rot(-4,4,-12))
turn('Cap',rot(0,-5))
sc.frame_set(1)
