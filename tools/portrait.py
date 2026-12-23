"""Fit a rounded head, ears and facial blend shapes to Pip's portrait."""
from pathlib import Path
import bpy
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter

SOURCE = Path(__file__).with_name('portrait')


def grid(rows, columns):
    return [(i, i+1, i+1+columns, i+columns)
            for row in range(rows-1) for i in range(row*columns, (row+1)*columns-1)]


def part(name, xyz, texels, faces, material):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(xyz[:, [0, 2, 1]] * [1, -1, 1], [], faces)
    mesh.update()
    layer = mesh.uv_layers.new()
    indices = np.array([loop.vertex_index for loop in mesh.loops])
    uv = texels[indices]/[1536, 1024]
    uv[:, 1] = 1-uv[:, 1]
    layer.data.foreach_set('uv', uv.astype('f').ravel())
    mesh.polygons.foreach_set('use_smooth', np.ones(len(faces), bool))
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    mesh.materials.append(material)
    return obj


def expression_shapes(obj, xyz, u, v, front):
    obj.shape_key_add(name='Basis')

    def shape(name, x, y, z):
        delta = np.stack(np.broadcast_arrays(x, y, z), axis=1)*front[:, None]
        coords = (xyz + delta)[:, [0, 2, 1]] * [1, -1, 1]
        obj.shape_key_add(name=name).data.foreach_set('co', coords.astype('f').ravel())

    def region(x, y, w, h):
        return np.exp(-((u-x)/w)**2-((v-y)/h)**2)

    for side, centre in [('L', 587), ('R', 987)]:
        brow = region(centre, 375, 151, 74)
        shape('Brow.'+side, 0, 1.85*brow, -.6*brow)
    jaw = np.clip((v-794)/53, 0, 1) * region(785, 885, 212, 217)
    lip = region(785, 808, 126, 44)
    shape('Gasp', (u-785)*.025*lip, -2.25*jaw+.58*lip, -.64*lip+.4*jaw)
    corners = region(624, 772, 78, 57)+region(959, 750, 78, 57)
    cheek = region(563, 696, 117, 71)+region(1016, 683, 117, 71)
    shape('Smile', (785-u)*.009*corners, 1.83*corners+.67*cheek, -.9*cheek)


def face(material):
    # Holly's broad cheeks taper into a tiny chin. Wrap the silhouette
    # around the temples, keeping enough depth to turn into profile.
    rows, cols = 128, 121
    t, s = np.mgrid[0:1:complex(rows), -1:1:complex(cols)]
    v = 132 + 819*t
    half_width = PchipInterpolator(
        [132, 325, 490, 605, 680, 764, 821, 866, 900, 933, 948, 951],
        [275, 371, 396, 392, 374, 348, 303, 237, 154, 78, 38, 2])(v)
    angle = s*np.pi/2
    u = 783 + half_width * np.sin(angle)

    def bulge(x, y, width, height):
        return np.exp(-((u-x)/width)**2-((v-y)/height)**2)

    # The profile includes an orbital ridge, convex corneas, a snub nose,
    # the recessed smile and a separate pad under each cheek.
    profile = PchipInterpolator([132, 352, 555, 705, 825, 907, 951],
                                [12, 18.7, 19.2, 18.5, 16.8, 14.1, 10.2])(v)
    depth = 1 - profile*np.cos(angle)**.74
    for x in [576, 985]:
        depth += 1.65*bulge(x, 525, 143, 114)
        depth -= 3.78*bulge(x, 550, 92, 80)
        depth -= 1.25*bulge(x, 387, 133, 69)
        depth -= 2.16*bulge(x, 687, 127, 103)
    depth -= 1.4*bulge(785, 595, 66, 107) + 3.22*bulge(785, 684, 72, 47)
    depth -= .78*bulge(785, 789, 138, 60)
    depth += .8*bulge(622, 769, 45, 35) + .8*bulge(956, 755, 45, 35)
    depth = gaussian_filter(depth, 1)
    coords = np.stack([(783-u)*.051, (537-v)*.047, depth], axis=2)
    edge = np.clip((abs(s)-.68)/.32, 0, 1)**2
    sample = 783 + (u-783)*(1-.088*edge)
    uv = np.stack([sample, np.minimum(v, 946)], axis=2)
    faces = [tuple(reversed(f)) for f in grid(rows, cols)]
    # Additional rear rings close the jaw and meet the hair behind the ears.
    outline = [row*cols+cols-1 for row in range(rows)]
    outline += list(range(rows*cols-2, (rows-1)*cols-1, -1))
    outline += [row*cols for row in reversed(range(rows-1))]
    xyz = coords.reshape(-1, 3)
    texels = uv.reshape(-1, 2)
    rim = xyz[outline]
    skin = texels[outline]
    previous = outline
    for i in range(1, 14):
        angle = i*np.pi/26
        ring = rim.copy()
        ring[:, 0] *= np.cos(angle)
        ring[:, 1] += (-1-rim[:, 1])*(1-np.cos(angle))
        ring[:, 1] -= 3*np.clip((-rim[:,1]-12)/7,0,1)*np.sin(angle*2)
        ring[:, 2] += (18-rim[:, 2])*np.sin(angle)
        new = list(range(len(xyz), len(xyz)+len(rim)))
        faces.extend((a, c, d, b) for a,b,c,d in zip(previous, previous[1:], new, new[1:]))
        xyz = np.vstack([xyz, ring])
        side = np.where(skin[:,0]<783, -1, 1)
        temple = np.stack([783+side*216, 697+.14*(skin[:,1]-697)],axis=1)
        texels = np.vstack([texels, skin*(1-i/13)+temple*i/13])
        previous = new
    obj = part('Face', xyz, texels, faces, material)
    mask = np.arange(len(xyz)) < rows*cols
    expression_shapes(obj, xyz, *texels.T, mask)


def ears(material):
    # A raised helix surrounds the recessed concha. Keep a curled edge
    # behind the pointed tip so it has thickness from the chase camera.
    for sign in (-1, 1):
        rows, columns = 40, 33
        along, across = np.mgrid[0:1:complex(rows), 0:1:complex(columns)]
        high = np.interp(along, [0,.28,.65,.9,1], [477,434,391,361,336])
        low = np.interp(along, [0,.18,.39,.65,.91,1], [712,714,669,569,398,344])
        u = 416-401*along
        v = high + across*(low-high)
        x = 16 + 21.5*along
        y = (537-v)*.046 + 2.8*along
        cup = np.sin(np.pi*across)*(1-along**2)
        z = -4.4+9*along+3.4*cup-1.3*np.exp(-((across-.12)/.11)**2)*(1-along)
        uv = np.stack([u, v*.92+high*.046+low*.034],axis=2).reshape(-1,2)
        xyz = np.stack([sign*x,y,z],axis=2).reshape(-1,3)
        back = xyz.copy()
        back[:,2] = (1.1+4*along+2*cup).ravel()
        n = len(xyz)
        faces = grid(rows, columns)
        faces += [tuple(n+i for i in reversed(f)) for f in faces]
        rim = list(range(columns))+list(range(2*columns-1,n,columns))
        rim += list(range(n-2,n-columns-1,-1))+list(range(n-2*columns,0,-columns))+[0]
        faces += [(a,a+n,b+n,b) for a,b in zip(rim,rim[1:])]
        if sign > 0:
            faces = [tuple(reversed(f)) for f in faces]
        part('Ear.L' if sign>0 else 'Ear.R', np.vstack([xyz,back]), np.vstack([uv,uv]), faces, material)


def portrait():
    material = bpy.data.materials.new('Complexion')
    material.use_nodes = True
    tree = material.node_tree
    surface = tree.nodes.get('Principled BSDF')
    surface.inputs['Roughness'].default_value = .63
    image = tree.nodes.new('ShaderNodeTexImage')
    image.image = bpy.data.images.load(str((SOURCE/'holly.jpg').resolve()))
    tree.links.new(image.outputs['Color'], surface.inputs['Base Color'])
    face(material)
    ears(material)
