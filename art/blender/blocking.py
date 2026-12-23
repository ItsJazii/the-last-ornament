rig.animation_data_clear()
sc.frame_end=120
for frame,raise_arm,swing in [(1,0,0),(18,0,0),(28,.47,0),(38,1,1),(47,1,-1),(55,1,1),(63,1,-.7),(72,1,.9),(81,.97,-.25),(92,.45,0),(105,0,0),(121,0,0)]:
    a=raise_arm
    turn('Arm.L',rot(0,67-52*a+4*swing,6-18*a))
    turn('Forearm.L',rot(0,8-99*a+9*swing,-22+15*a)@rot(-36*a))
    turn('Hand.L',rot(-32*a,6-10*a+4*swing,-16*swing))
    turn('Chest',rot(2*a,-6*a,-6*a))
    turn('Head',rot(-4-3*a,4-7*a,-12+13*a))
    turn('Ear.L',rot(0,-8*a))
    turn('Cap',rot(0,-5*a+2*swing))
    for pb in bones:
        pb.keyframe_insert('rotation_quaternion',frame=frame,group=pb.name)
sc.frame_set(1)
bpy.ops.pose.select_all(action='SELECT')
