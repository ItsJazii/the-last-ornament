import bpy,traceback
from pathlib import Path
from mathutils import Vector,Quaternion
from math import radians as rad
home=Path(__file__).resolve().parent
def view(distance,center,angle,yaw=0,overlays=False):
    for area in bpy.context.screen.areas:
        if area.type!='VIEW_3D':continue
        space=area.spaces.active
        space.overlay.show_overlays=overlays
        space.overlay.show_floor=False
        space.overlay.show_axis_x=False
        space.overlay.show_axis_y=False
        space.overlay.show_cursor=False
        space.overlay.show_extras=False
        space.overlay.show_relationship_lines=False
        s=space.shading
        s.light='STUDIO'
        s.studio_light='paint.sl'
        s.color_type='TEXTURE'
        s.background_type='WORLD'
        s.show_object_outline=False
        s.show_cavity=True
        s.cavity_type='WORLD'
        s.cavity_ridge_factor=.25
        s.cavity_valley_factor=.65
        space.region_3d.view_rotation=Quaternion((0,0,1),rad(yaw)) @ Quaternion((1,0,0),rad(90-angle))
        space.region_3d.view_location=Vector(center)
        space.region_3d.view_distance=distance
        space.region_3d.view_perspective='ORTHO'
        area.tag_redraw()
