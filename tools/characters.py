"""Prepare the two H3.5 portrait exports with Blender 5, numpy and scipy."""
from pathlib import Path
import bpy
import bmesh
import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.ndimage import distance_transform_edt
from mathutils import Matrix

def smooth(t):
    t = np.clip(t, 0, 1)
    return t*t*(3-2*t)

def fit_cat(mesh, vertices):
    x, y, z = vertices.T
    y = .005 + .75*(y + .20748141)
    # Heat diffusion across welded UV seams separates the sleeping cheek
    # and whiskers from the adjacent arm before rotating it onto the roof.
    unique, ids = np.unique(vertices.round(6), axis=0, return_inverse=True)
    edges = ids[np.array([edge.vertices[:] for edge in mesh.edges])]
    adjacency = coo_matrix((np.ones(len(edges)), edges.T), shape=(len(unique),)*2)
    adjacency = adjacency + adjacency.T
    avg = diags(1 / np.maximum(1, adjacency.sum(axis=1).A1)) @ adjacency
    ux, uy, uz = unique.T
    h = .005 + .75*(uy + .20748141)
    limb = (ux > .151) & (uz > .163) & (h < .076)
    fixed = (ux < .087) | ((ux < .148) & (uz > .118)) | (uz < -.048) | (h > .166) | ((ux > .26) & (uz < .037))
    arm = limb.astype(float)
    for _ in range(400):
        arm = avg @ arm
        arm[fixed] = 0
        arm[limb] = 1
    arm = smooth(arm)[ids]
    # Separate the narrow fused contact patch from the graded shoulder.
    seam = (z > .192) & (x > .07) & (y < .09)
    arm[seam] = (arm[seam] >= .5).astype(float)
    mask = mesh.attributes.new('_arm', 'FLOAT', 'POINT')
    mask.data.foreach_set('value', arm.astype('f'))
    # Tripo joined thick ivory tubes to the cheek. Relax only the pale
    # projections into their roots and grow independent fine whiskers in game.
    img = next(i for i in bpy.data.images if i.name.startswith('Color'))
    pixels = np.empty(img.size[0]*img.size[1]*4, dtype='f')
    img.pixels.foreach_get(pixels)
    uv = np.array([loop.uv[:] for loop in mesh.uv_layers.active.data])
    rgb = pixels.reshape(img.size[1],img.size[0],4)[tuple((uv[:,::-1]*(img.size[0]-1)).astype(int).T)][:,:3]
    red, green, blue = rgb.T
    region = (ux > -.11) & (uz > .049) & (h > .051) & (h < .247) & ((h > .153) | (abs(uz-.286)>.042) | (h<.101))
    white = np.zeros(len(unique))
    np.maximum.at(white, ids[[loop.vertex_index for loop in mesh.loops]], (blue > .21) & (blue > red*.69))
    white *= region
    for _ in range(3):
        white = np.maximum(white, np.minimum(1, 4*(avg @ white)))
    print('Whisker samples', np.sum(white))
    # Keep the shaft stubs below the cheek surface.
    for _ in range(950):
        unique += white[:,None]*(avg @ unique-unique)*.86
    cheek = smooth((.19-uz)/.058)*smooth((h-.091)/.021)*smooth((.186-h)/.029)
    unique[:,0] -= white*(.009+.021*cheek)
    unique[:,2] += white*.029*cheek
    x, y, z = unique[ids].T
    y = .005 + .75*(y + .20748141)
    body = np.stack([.465-.75*z,y,.75*x-.143],axis=1)
    paw = np.stack([.350-.75*(.917*z+.4*x), y+.13575, .75*(.917*x-.4*z)-.034],axis=1)
    # Preserve shoulder volume at the elbow, taper into the wrist,
    # and leave the roof contact patch level under the toes.
    paw[:,1] -= .051*smooth((paw[:,0]-.079)/.155) + .013*smooth((paw[:,0]-.022)/.075)*smooth((paw[:,1]-.143)/.044)
    paw[:,2] += .036*smooth((paw[:,0]-.055)/.192)
    fitted = body + (paw-body)*arm[:,None]
    # Pull the strip left by the fused underside back against the breast.
    chest = (1-smooth(arm/.3))*smooth((fitted[:,2]+.089)/.047)*smooth((.117-fitted[:,1])/.043)*smooth((.373-fitted[:,0])/.067)
    fitted[:,2] -= chest*.074
    # The inside of the wrist rests on the roof as it bears weight.
    edge = smooth((.13-fitted[:,0])/.046)
    fitted[:,1] += edge*np.maximum(.14065-fitted[:,1],0)
    # The resting leg and chest shared triangles. Cut the stretched web
    # along the underside where those surfaces now move independently.
    edit = bmesh.new()
    edit.from_mesh(mesh)
    edit.verts.index_update()
    gap = []
    for edge in edit.edges:
        i,j = (vertex.index for vertex in edge.verts)
        if abs(arm[i]-arm[j]) > .65 or np.linalg.norm(fitted[i]-fitted[j]) > .082:
            gap.append(edge)
    bmesh.ops.delete(edit,geom=gap,context='EDGES_FACES')
    # Relax the contact fold on each side of the cut independently.
    # Keep UV seam duplicates together and diffuse their bone weights too.
    connected = np.array([[v.index for v in e.verts] for e in edit.edges])
    links = coo_matrix((np.ones(len(connected)), ids[connected].T), shape=adjacency.shape)
    links = links + links.T
    degree = links.sum(axis=1).A1
    neighbours = diags(1 / np.maximum(1, degree)) @ links
    surface = np.zeros((len(unique),4))
    surface[ids,:3] = fitted
    surface[ids,3] = arm
    x,y,z,w = surface.copy().T
    fold = smooth((x-.105)/.072)*smooth((.411-x)/.09)*smooth((.207-y)/.065)
    fold *= smooth((z+.123)/.074)*smooth((.115-z)/.06)
    fold *= np.maximum(smooth(w/.1),smooth((.102-y)/.045))
    fold[degree == 0] = 0
    for _ in range(24):
        surface += .54*fold[:,None]*(neighbours @ surface - surface)
    fitted = surface[ids,:3]
    edit.to_mesh(mesh)
    edit.free()
    mesh.attributes['_arm'].data.foreach_set('value',surface[ids,3].astype('f'))
    return fitted

def finger_folds(x,y,z):
    # Follow the four knuckles around the outside of a loosely closed hand.
    lines = sum(np.exp(-((z-edge+.05*(65-y))/.19)**2) for edge in [-4.46,-2.01,.37])
    thumb = np.exp(-((z+6.29+.13*(y-63))/.32)**2)
    return (lines*smooth((abs(x)-43)/2.6) + thumb*smooth((abs(x)-40.5)/1.8))*smooth((72-y)/4)

def paint_elf(mesh, points):
    """Continue the trouser and sleeve fabrics and finish the gloves across UV seams."""
    uv = np.array([loop.uv[:] for loop in mesh.uv_layers.active.data])
    loops = np.array([loop.vertex_index for loop in mesh.loops])
    triangles = np.array([tri.loops[:] for tri in mesh.loop_triangles])
    x, y, z = points.T
    elbow = (abs(abs(x)-26.5) < 6) & (abs(y-65)<9)
    paint = (abs(y-25) < 7) | elbow | ((abs(x)>38) & (y<70))
    triangles = triangles[paint[loops[triangles]].any(axis=1)]
    size = 4096
    coords = uv*size-.5
    mask = np.zeros((size,size), bool)
    surface = np.zeros((size,size,3), 'f')
    for indices in triangles:
        corners = coords[indices]
        first, second, third = corners
        matrix = np.stack([second-first,third-first])
        if abs(np.linalg.det(matrix)) < .001:
            continue
        u,v = np.maximum(0,np.ceil(corners.min(axis=0))).astype(int)
        right,top = np.minimum(size,np.ceil(corners.max(axis=0))).astype(int)
        rows,cols = np.mgrid[v:top,u:right].reshape(2,-1)
        a,b = ((np.stack([cols,rows],axis=1) - first) @ np.linalg.inv(matrix)).T
        weights = np.stack([1-a-b,a,b],axis=1)
        inside = weights.min(axis=1) >= -.00001
        ij = rows[inside],cols[inside]
        surface[ij] = weights[inside] @ points[loops[indices]]
        mask[ij] = True
    # Extend the new finish into the mipmap gutters.
    distance, nearest = distance_transform_edt(~mask,return_indices=True)
    rows,cols = np.where(distance < 5)
    x,y,z = surface[tuple(nearest[:,rows,cols])].T
    knee = smooth((6-abs(y-25))/3)
    sleeve = smooth((5-abs(abs(x)-26.5))/2)*smooth((8-abs(y-65))/2)
    glove = smooth((abs(x)-38.6)/1.65)*smooth((70-y)/1.7)
    pores = np.random.default_rng(529).normal(0,3,len(x))
    leather = (pores*2 + (65-y)*1.8 + 8*np.cos(z*.94))[:,None]+[113,58,28]
    cord = (pores + 6*np.cos(18*x+.53*y)+3*np.sin(y*4))[:,None]+[88,53,32]
    felt = (pores*2.1 + 7*np.cos(x*4+.49*z))[:,None]+[139,30,19]
    coverage = (glove+knee+sleeve)[:,None]
    for img in bpy.data.images:
        if img.size[0] != size or not img.name.startswith(('Color','Normal','ORM')):
            continue
        pixels = np.empty(size*size*4,'f')
        img.pixels.foreach_get(pixels)
        values = pixels.reshape(size,size,4)
        if img.name.startswith('Color'):
            rgb = (leather*glove[:,None]+cord*knee[:,None]+felt*sleeve[:,None])/255
            rgb *= (1-.61*finger_folds(x,y,z))[:,None]
        else:
            fill = [.5,.5,1] if img.name.startswith('Normal') else [1,.79,0]
            rgb = coverage*fill
        values[rows,cols,:3] = values[rows,cols,:3]*(1-coverage)+rgb
        img.pixels.foreach_set(pixels)
        img.pack()

def fit_elf(mesh, vertices):
    depth, vertical, lateral = vertices.T
    distance = abs(lateral)
    y = np.interp(vertical, [-.5,-.385,-.24,-.12,.07,.153,.5], [0,11,25,43,65,74,116])
    leg = smooth((-.09-vertical)/.065)
    x = lateral*118 - np.sign(lateral)*leg*(distance*22)
    z = (.015-depth)*113 - 3*leg
    # Conform to the planted foot solve and the lever reach in millimetres.
    sleeve = smooth((distance-.095)/.036)*smooth((.16-vertical)/.039)*smooth((vertical+.01)/.033)
    x = x*(1-sleeve)+np.sign(x)*np.interp(distance,[.095,.12,.18,.30,.421],[11,14,27,39,48])*sleeve
    y += (.07-vertical)*6*sleeve
    z -= 1.7*sleeve
    bend = smooth((5-abs(abs(x)-26.5))/3)*sleeve
    dy,dz = y-65,z+1.2
    elbow = (4.58+.23*np.cos(x*3+.43*dy))/np.maximum(.1,np.hypot(dy,dz))
    y += dy*(elbow-1)*bend
    z += dz*(elbow-1)*bend
    # Round the rigid hinge recesses under the trousers. Straighten the
    # leg centres to put the rear edge of each knee behind the flex axis.
    knee = smooth((6-abs(y-25))/3.8)
    centre = 7.05+.085*(25-y)
    dx,dz = abs(x)-centre,z+2.35
    radius = np.maximum(.1,np.hypot(dx,dz))
    seam = 5.36+.22*np.sin(3.1*y+dz*.32)
    x += np.sign(x)*dx*(seam/radius-1)*knee
    z += dz*(seam/radius-1)*knee
    z += 2.4*smooth((y-9)/13)*smooth((45-y)/8)
    x += np.sign(x)*1.3*smooth((y-14)/10)*smooth((43-y)/6)
    # A relaxed hand curls towards the palm. The thumb has its own
    # silhouette and sits opposite the fingers on the brass handle.
    fingers = smooth((abs(x)-41)/7)*smooth((z+9)/4)
    thumb = smooth((abs(x)-39.8)/2)*smooth((-z-5.8)/5)
    y -= 3.5*fingers + 2.25*thumb
    z += 2.55*thumb
    x -= np.sign(x)*(fingers*1.22+.95*thumb)
    folds = finger_folds(x,y,z)
    x -= np.sign(x)*fingers*(.069*(z+2.35)**2+.38*folds)
    y += fingers*(y-62.7)*(.31-.18*folds)
    z += .13*fingers*(-2.35-z)
    paint_elf(mesh, np.stack([x,y,z],axis=1))
    # Keep the wool cap, bell and scarf. The fitted head replaces the
    # entire doll head between them. Rim coordinates follow the tilted brim.
    brim = 86.8-.346*z
    keep_cap = ((y > brim) & ((abs(x)<22) | (y>89))) | (x>29)
    head = (y>73.4) & ~keep_cap
    cap = keep_cap & (y>73.4)
    y[cap] += 5.5 - .085*z[cap]
    y -= 1.8*smooth((y-67)/5)*(y<74)
    # Bring the collar in towards the neck and taper the boot toes.
    collar = smooth((y-65)/6)*(y<74)*smooth((19-abs(x))/4)
    x *= 1-.20*collar
    z *= 1-.18*collar
    calf = smooth((44-y)/6)
    x -= np.sign(x)*(abs(x)-8.6)*.085*calf
    z *= 1-.095*calf
    # The leather toe curves up while the heel and ball stay planted.
    y += 3.25*smooth((-z-12)/7)*smooth((15-y)/5)
    sleeve = smooth((abs(x)-17)/5)*(y<71)
    x -= np.sign(x)*(abs(x)-40)*.16*smooth((abs(x)-40)/2)*(y<70)
    z += (-1.2-z)*.11*sleeve
    y += (65-y)*.08*sleeve
    waist = smooth((y-38)/9)*smooth((63-y)/9)
    x *= 1-.045*waist
    z *= 1-.055*waist
    shoulder = smooth((y-53)/9)*smooth((70-y)/4)*smooth((23-abs(x))/7)
    x += np.sign(x)*1.78*smooth(abs(x)/11)*shoulder
    y -= 1.12*smooth((abs(x)-8)/10)*shoulder
    edit = bmesh.new()
    edit.from_mesh(mesh)
    edit.verts.ensure_lookup_table()
    for v, co in zip(edit.verts, np.stack([x,y,z],axis=1)):
        v.co = co
    bmesh.ops.delete(edit, geom=[edit.verts[i] for i in np.flatnonzero(head)], context='VERTS')
    points = np.array([v.co[:] for v in edit.verts])
    edit.to_mesh(mesh)
    edit.free()
    x,y,z = points.T
    for side in [-1,1]:
        boot = (x*side>0) & (y<10)
        y[boot] -= y[boot].min()
    return np.stack([x,y,z],axis=1)

def prepare(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    source = Path('art/tripo') / name / 'model.glb'
    bpy.ops.import_scene.gltf(filepath=str(source.resolve()))
    obj = next(o for o in bpy.context.scene.objects if o.type=='MESH')
    mesh = obj.data
    coords = np.array([obj.matrix_world @ v.co for v in mesh.vertices])[:,[0,2,1]] * [1,1,-1]
    fitted = fit_cat(mesh,coords) if name=='cat' else fit_elf(mesh,coords)
    obj.parent = None
    obj.matrix_world = Matrix.Identity(4)
    mesh.vertices.foreach_set('co', (fitted[:,[0,2,1]]*[1,-1,1]).astype('f').ravel())
    if mesh.has_custom_normals:
        bpy.context.view_layer.objects.active = obj
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    mesh.update()
    obj.name = mesh.name = 'Ginger' if name=='cat' else 'Pip'
    for img in bpy.data.images:
        if not img.name.startswith('Color'):
            img.scale(2048,2048)
            img.pack()
    if name == 'elf':
        if __package__:
            from .portrait import portrait
        else:
            from portrait import portrait
        portrait()
    # The tabby needs a separate sculpted Foreleg and face paint after fitting.
    # Keep this intermediate outside the runtime assets.
    out = Path('art/tabby/catbase.glb') if name == 'cat' else Path('public/assets/models/elf.glb')
    bpy.ops.export_scene.gltf(filepath=str(out.resolve()),export_format='GLB',export_attributes=True,
        export_image_format='JPEG',export_jpeg_quality=93,export_animations=False)

if __name__ == '__main__':
    for name in ['elf','cat']:
        prepare(name)
