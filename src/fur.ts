import * as T from 'three'
import { mesh, v } from './geo'

type Flow = (point: T.Vector3) => T.Vector3
// Sample by area, since the sculpt has denser topology around the lips and toes.
export function groom(
  parent: T.Object3D,
  surface: T.BufferGeometry,
  material: T.MeshStandardMaterial,
  count: number,
  length: number,
  flow: Flow,
) {
  const { position, normal, uv, _arm } = surface.attributes
  const index = surface.index!
  const cdf = new Float32Array(index.count / 3)
  const a = v(),
    b = v(),
    c = v()
  let area = 0
  for (let i = 0; i < cdf.length; i++) {
    a.fromBufferAttribute(position, index.getX(3 * i))
    b.fromBufferAttribute(position, index.getX(3 * i + 1))
    c.fromBufferAttribute(position, index.getX(3 * i + 2))
    area += b.sub(a).cross(c.sub(a)).length()
    cdf[i] = area
  }
  const vertices = new Float32Array(count * 9)
  const normals = new Int16Array(count * 9)
  const arms = new Float32Array(count * 3)
  const coords = new Float32Array(count * 6)
  const colors = new Uint8Array(count * 9)
  let seed = 1337
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  let face = 0
  const n = v(),
    point = v(),
    side = v(),
    tip = v(),
    jitter = v()
  let written = 0
  for (let i = 0; i < count; i++) {
    const sample = (area * (i + random())) / count
    while (face < cdf.length - 1 && cdf[face] < sample) face++
    const p = index.getX(face * 3),
      q = index.getX(face * 3 + 1),
      r = index.getX(face * 3 + 2)
    const l = 1 - Math.sqrt(random()),
      m = random() * (1 - l),
      h = 1 - l - m
    function interpolate(attr: T.BufferAttribute | T.InterleavedBufferAttribute, dst: T.Vector3) {
      return dst
        .copy(a.fromBufferAttribute(attr, p))
        .multiplyScalar(l)
        .addScaledVector(b.fromBufferAttribute(attr, q), m)
        .addScaledVector(c.fromBufferAttribute(attr, r), h)
    }
    interpolate(position, point)
    interpolate(normal, n).normalize()
    const dir = flow(point)
    const size = dir.length()
    if (size < 0.01) continue
    const arm = _arm.getX(p) * l + _arm.getX(q) * m + _arm.getX(r) * h
    const guard = random() > 0.948
    const reach = length * (guard ? 1.67 : 0.48 + 0.61 * random()) * Math.min(1, size)
    // Fine overlapping locks, with longer guard hairs over the down.
    const lock = Math.sin(450 * point.y + 176 * point.z + 2 * Math.cos(70 * point.x))
    dir.y += 0.12 * lock
    dir.z += 0.084 * Math.cos(610 * point.z + 225 * point.x)
    dir.projectOnPlane(n).normalize()
    side
      .crossVectors(n, dir)
      .normalize()
      .multiplyScalar(guard ? 0.000068 : 0.000123)
    jitter.set(random() - 0.5, random() - 0.5, random() - 0.5)
    dir.addScaledVector(jitter, 0.24).addScaledVector(n, guard ? 0.52 : 0.18 + random() * 0.21)
    tip.copy(point).addScaledVector(dir, reach)
    // Brush the underside flat where the toes meet the roof. The flattened
    // pile follows the same wrist and toe weights as the strands above it.
    if (arm > 0.9 && point.x < 0.08 && tip.y < 0.1406) {
      tip.y = Math.min(point.y, 0.1406)
    }
    const u = uv.getX(p) * l + uv.getX(q) * m + uv.getX(r) * h
    const w = uv.getY(p) * l + uv.getY(q) * m + uv.getY(r) * h
    const color = 0.755 + 0.39 * random() + 0.058 * lock
    a.copy(point)
      .sub(side)
      .toArray(vertices, written * 9)
    b.copy(point)
      .add(side)
      .toArray(vertices, written * 9 + 3)
    tip.toArray(vertices, written * 9 + 6)
    n.multiplyScalar(32767)
    for (let j = 0; j < 3; j++) {
      const k = written * 3 + j
      arms[k] = arm
      coords[2 * k] = u
      coords[2 * k + 1] = w
      n.toArray(normals, 3 * k)
      const shade = color * (j === 2 ? (guard ? 1.62 : 1.28) : 0.95)
      colors.fill(Math.round(shade * 100), k * 3, k * 3 + 3)
    }
    written++
  }
  const hair = new T.BufferGeometry()
  hair.userData.groomed = true
  hair.setAttribute('position', new T.BufferAttribute(vertices.subarray(0, written * 9), 3))
  hair.setAttribute('normal', new T.BufferAttribute(normals.subarray(0, written * 9), 3, true))
  hair.setAttribute('color', new T.BufferAttribute(colors.subarray(0, written * 9), 3, true))
  hair.setAttribute('uv', new T.BufferAttribute(coords.subarray(0, written * 6), 2))
  hair.setAttribute('_arm', new T.BufferAttribute(arms.subarray(0, written * 3), 1))
  const silk = material.clone()
  silk.color.multiplyScalar(2.55)
  silk.normalMap = null
  silk.roughnessMap = null
  silk.metalnessMap = null
  silk.vertexColors = true
  silk.side = T.DoubleSide
  silk.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal *= faceDirection;',
      )
      .replace(
        '#include <opaque_fragment>',
        `float grazing = pow(1.-abs(dot(normal, normalize(vViewPosition))), 3.);
       outgoingLight += diffuseColor.rgb*vec3(.56,.43,.26)*grazing;
       #include <opaque_fragment>`,
      )
  }
  const fibres = mesh(parent, hair, silk)
  fibres.castShadow = false
  return fibres
}

export function bone(parent: T.Object3D, name: string, x = 0, y = 0, z = 0) {
  const joint = new T.Bone()
  joint.position.set(x, y, z)
  joint.name = name
  parent.add(joint)
  return joint
}

// Each chain is in bind pose. Select its two adjacent joints for each vertex.
export function skin(
  parent: T.Group,
  parts: T.Mesh[],
  bones: T.Bone[],
  weights: (x: number, y: number, z: number, arm: number) => [number, number, number, number?, number?],
) {
  parent.updateWorldMatrix(true, true)
  const skeleton = new T.Skeleton(bones)
  for (const part of parts) {
    const geo = part.geometry
    const attr = geo.attributes.position
    // A triangle is one whole fibre. Sample the follicle once so its tip
    // cannot jump to a different joint across a crease or the arm seam.
    const fibre = geo.userData.groomed === true
    const stride = fibre ? 3 : 1
    const indices = fibre && bones.length <= 256 ? new Uint8Array(attr.count * 4) : new Uint16Array(attr.count * 4)
    const influence = fibre ? new Uint16Array(attr.count * 4) : new Float32Array(attr.count * 4)
    for (let i = 0; i < attr.count; i += stride) {
      const [u, w, t, adjacent = 0, share = 0] = weights(
        attr.getX(i),
        attr.getY(i),
        attr.getZ(i),
        geo.attributes._arm?.getX(i) ?? 0,
      )
      const blend = fibre ? Math.round(65535 * t) : t
      const next = fibre ? Math.round(blend * share) : blend * share
      for (let j = i; j < i + stride; j++) {
        indices[j * 4] = u
        indices[j * 4 + 1] = w
        indices[j * 4 + 2] = adjacent
        influence[j * 4] = (fibre ? 65535 : 1) - blend
        influence[j * 4 + 1] = fibre ? blend - next : t * (1 - share)
        influence[j * 4 + 2] = next
      }
    }
    geo.setAttribute('skinIndex', new T.BufferAttribute(indices, 4))
    geo.setAttribute('skinWeight', new T.BufferAttribute(influence, 4, fibre))
    if (fibre) geo.deleteAttribute('_arm')
    const rigged = new T.SkinnedMesh(geo, part.material)
    // Bound all joint translations, including the full reach of the foreleg.
    // Avoid re-skinning every hair on the CPU to calculate a bounding sphere.
    geo.computeBoundingSphere()
    rigged.boundingSphere = geo.boundingSphere!.clone()
    // Large bodies need room for the paw lift. Smaller parts such as
    // the scarf and inner foreleg can swing well outside their rest pose.
    if (part.name === 'Ginger') rigged.boundingSphere.radius += 0.18
    else rigged.boundingSphere.radius *= 3
    rigged.castShadow = !geo.attributes.color
    rigged.name = part.name
    rigged.receiveShadow = true
    parent.remove(part)
    parent.add(rigged)
    rigged.bind(skeleton, parent.matrixWorld)
  }
}
