import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { asset } from './assets'
import { group, mesh, v } from './geo'

const names = [
  'sofa',
  'cushion',
  'throw',
  'pillow',
  'ribbon',
  'star',
  'gift',
  'lever',
  'rail',
  'wheel',
  'car',
  'engine',
  'drum',
  'fir',
  'horse',
  'lantern',
  'bulb',
  'bauble',
  'deck',
  'socket',
  'fireplace',
  'clock',
  'lamp',
  'table',
  'logs',
  'room',
  'window',
  'door',
  'curtain',
  'bookcase',
  'rug',
  'pier',
  'signal',
  'floe',
  'bank',
  'spruce',
  'cabin',
] as const

type Name = (typeof names)[number]
type Finish = T.Material | ((x: number, y: number, z: number) => T.Material | null)
const shapes = new Map<Name, T.BufferGeometry>()

// Tripo exported one indexed primitive per object, in different units and orientations.
// Normalise each axis once. Part masks refer to the original, centred unit cube.
export async function loadProps() {
  const loader = new GLTFLoader()
  await Promise.all(
    names.map(async (name) => {
      const { scene } = await loader.loadAsync(asset('models/prop-' + name + '.glb'))
      const source = scene.getObjectByProperty('isMesh', true) as T.Mesh
      const shape = source.geometry.center()
      const size = shape.boundingBox!.getSize(v())
      shape.scale(1 / size.x, 1 / size.y, 1 / size.z)
      shapes.set(name, shape)
    }),
  )
}

export function shape(name: Name, width: number, height: number, depth: number) {
  return shapes.get(name)!.clone().scale(width, height, depth)
}

// Split along triangle boundaries so metal, cloth and glass keep their own
// roughness, normal maps and emissive response even after static batching.
export function prop(parent: T.Object3D, name: Name, finish: Finish, centre: T.Vector3, size: T.Vector3) {
  const root = group(parent, centre.x, centre.y, centre.z)
  root.name = name
  const geometry = shapes.get(name)!
  if (typeof finish !== 'function') {
    mesh(root, geometry, finish).scale.copy(size)
    return root
  }
  const index = geometry.index!
  const position = geometry.attributes.position
  const parts = new Map<T.Material, number[]>()
  const point = v(),
    sum = v()
  for (let i = 0; i < index.count; i += 3) {
    sum.setScalar(0)
    for (let j = i; j < i + 3; j++) sum.add(point.fromBufferAttribute(position, index.getX(j)))
    const material = finish(sum.x / 3, sum.y / 3, sum.z / 3)
    if (!material) continue
    if (!parts.has(material)) parts.set(material, [])
    parts.get(material)!.push(index.getX(i), index.getX(i + 1), index.getX(i + 2))
  }
  for (const [material, indices] of parts) {
    const section = geometry.clone()
    section.setIndex(indices)
    mesh(root, section, material).scale.copy(size)
  }
  return root
}
