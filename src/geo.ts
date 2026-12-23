import { asset } from './assets'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
export const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export const mat = (color: T.ColorRepresentation, roughness = 0.76, metalness = 0) =>
  new T.MeshStandardMaterial({ color, roughness, metalness })
export const lit = (color: T.ColorRepresentation) => new T.MeshBasicMaterial({ color, toneMapped: false })
export const brass = mat(0xd99c4d, 0.29, 0.84),
  iron = mat(0x282526, 0.38, 0.64),
  wood = mat(0x673627),
  red = mat(0x981e16, 0.38)
export const pane = mat(0xffb433),
  skin = mat(0xefcd94),
  cord = mat(0xceac70),
  tin = mat(0xa42a1d, 0.32, 0.26)
export function put<A extends T.Object3D>(parent: T.Object3D, o: A, x = 0, y = 0, z = 0) {
  parent.add(o)
  o.position.set(x, y, z)
  return o
}
export const group = (parent: T.Object3D, x = 0, y = 0, z = 0) => put(parent, new T.Group(), x, y, z)
export function mesh(parent: T.Object3D, g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) {
  const obj = put(parent, new T.Mesh(g, m), x, y, z)
  obj.castShadow = obj.receiveShadow = true
  return obj
}
export function box(
  p: T.Object3D,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0,
) {
  return mesh(p, r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d), m, x, y, z)
}
const spheres = new Map<number, T.SphereGeometry>()
export function ball(
  p: T.Object3D,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h = w,
  d = w,
  n = 16,
) {
  if (!spheres.has(n)) spheres.set(n, new T.SphereGeometry(1, n, Math.max(6, (n * 2) / 3)))
  const o = mesh(p, spheres.get(n)!, m, x, y, z)
  o.scale.set(w, h, d)
  return o
}
export function cyl(
  p: T.Object3D,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  r2 = r,
  n = 24,
) {
  return mesh(p, new T.CylinderGeometry(r, r2, h, n), m, x, y, z)
}
export function tube(
  p: T.Object3D,
  m: T.Material,
  points: T.Vector3[],
  radius: number,
  segments = 12,
  sides = 6,
) {
  const path = new T.CatmullRomCurve3(points)
  path.arcLengthDivisions = Math.min(200, Math.max(32, 4 * segments, 8 * points.length))
  return mesh(p, new T.TubeGeometry(path, segments, radius, sides), m)
}
export function batch(root: T.Group) {
  root.updateWorldMatrix(true, true)
  const local = root.matrixWorld.clone().invert()
  const sets = new Map<T.Material, T.BufferGeometry[]>()
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    // Keep shared vertices in the static batches, especially the hundreds
    // of repeated ornaments. Every geometry in a merge needs an index.
    // clone() on a procedural subclass constructs a second default mesh
    // (including its paths and normals) before replacing every buffer.
    const g = new T.BufferGeometry().copy(o.geometry)
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
    const attributes = ['position', 'normal', 'uv']
    if (o.material.vertexColors) attributes.push('color')
    for (const key of Object.keys(g.attributes)) if (!attributes.includes(key)) g.deleteAttribute(key)
    if (!g.attributes.uv)
      g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
    const transform = new T.Matrix4().multiplyMatrices(local, o.matrixWorld)
    g.applyMatrix4(transform)
    if (transform.determinant() < 0) {
      const index = g.index!
      for (let j = 0; j < index.count; j += 3) {
        const first = index.getX(j)
        index.setX(j, index.getX(j + 1))
        index.setX(j + 1, first)
      }
    }
    if (!sets.has(o.material)) sets.set(o.material, [])
    sets.get(o.material)!.push(g)
  })
  root.clear()
  for (const [m, gs] of sets) mesh(root, mergeGeometries(gs), m)
  return root
}
// Materials have independent UV transforms but share decoded image data.
const maps = new Map<string, T.Texture>()
const loader = new T.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY' })
export function texture(name: string, x = 1, y = x) {
  if (!maps.has(name)) {
    const path = 'textures/' + name + (name.includes('.') ? '' : '.jpg')
    // Decode off the main thread while geometry is being built. Texture
    // clones share the source, including clones made before decoding ends.
    const source = new T.Texture()
    loader.load(asset(path), (bitmap) => {
      source.image = bitmap
      source.needsUpdate = true
    })
    maps.set(name, source)
  }
  const t = maps.get(name)!.clone()
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.set(x, y)
  t.anisotropy = 4
  t.colorSpace = T.SRGBColorSpace
  return t
}
export function cloth(color: number, kind = 'felt', u = 1, w = u) {
  const m = mat(color, 0.88)
  m.map = texture(kind, u, w)
  m.bumpMap = m.map
  m.bumpScale = kind === 'knit' ? 0.00092 : 0.00043
  return m
}
export function radial() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const f = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  f.addColorStop(0, '#fff')
  f.addColorStop(0.17, '#ffffffba')
  f.addColorStop(0.46, '#ffffff47')
  f.addColorStop(1, '#ffffff00')
  ctx.fillStyle = f
  ctx.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(canvas)
}
const soft = radial()
export function shade(p: T.Object3D, x: number, y: number, z: number, w: number, d: number, opacity = 0.77) {
  const m = new T.MeshBasicMaterial({
    color: 0x170609,
    map: soft,
    transparent: true,
    opacity,
    depthWrite: false,
  })
  const shadow = put(p, new T.Mesh(new T.PlaneGeometry(w, d), m), x, y, z)
  shadow.rotation.x = -Math.PI / 2
  return shadow
}
export function glow(
  p: T.Object3D,
  x: number,
  y: number,
  z: number,
  size: number,
  color = 0xff932f,
  opacity = 0.55,
) {
  const material = new T.SpriteMaterial({
    color,
    map: soft,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
  })
  const sprite = put(p, new T.Sprite(material), x, y, z)
  sprite.scale.setScalar(size)
  return sprite
}
export function scanned(name: string, color = 0xffffff, x = 1, y = x, rough = 0.74, depth = 0.6) {
  const m = mat(color, rough)
  m.map = texture(name, x, y)
  m.normalMap = texture(name + '-n', x, y)
  m.normalMap.colorSpace = T.NoColorSpace
  m.normalScale.setScalar(depth)
  return m
}
