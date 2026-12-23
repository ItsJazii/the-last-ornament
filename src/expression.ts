import * as T from 'three'
import { ball, group, mat, mesh, tube, batch, v } from './geo'
import { clamp, smooth } from './game'

// Each lock has a soft core, a layer of fine filaments and longer flyaways.
// Give the temples and fringe separate pivots, anchored under the cap.
function hair(head: T.Bone) {
  const base = mat(0x37170b, 0.81)
  ball(head, base, 0, 3, 5, 20.6, 16.6, 17.8, 32)
  ball(head, base, 0, -3, 9, 17.8, 14.2, 13.1, 32)
  let seed = 8472
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  // Longitudinal bands catch light along the curl. Use one mipmapped
  // strand texture so highlights soften with distance from the camera.
  const velvet = mat(0xb16a3a, 0.76)
  const strands = document.createElement('canvas')
  strands.width = 128
  strands.height = 256
  const paint = strands.getContext('2d')!
  for (let i = 0; i < 256; i++) {
    const shade = 68 + (Math.sin(i * 0.34) + 1) * 23 + ((i * 7919) % 107)
    paint.fillStyle = 'rgb(' + shade + ',' + shade * 0.86 + ',' + shade * 0.72 + ')'
    paint.fillRect(0, i, 128, 1)
  }
  velvet.map = new T.CanvasTexture(strands)
  velvet.map.colorSpace = T.SRGBColorSpace
  velvet.map.anisotropy = 4
  const silk = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.79, side: T.DoubleSide })
  const locks = [group(head, 0, 15, -13), group(head, 14, 9, 2), group(head, -14, 9, 2)]
  const color = new T.Color()
  const point = v()
  for (const pivot of locks) {
    const roots = group(pivot)
    const positions: number[] = [],
      normals: number[] = [],
      colors: number[] = [],
      indices: number[] = []
    for (let i = 0; i < 61; i++) {
      const angle = 2.4 * i
      const front = Math.cos(angle)
      const region = front > 0.74 ? 0 : Math.sin(angle) > 0 ? 1 : 2
      if (locks[region] !== pivot) continue
      const back = smooth((0.09 - front) / 0.84)
      const temple = smooth((front + 0.22) / 1.13)
      const length = 22 - 13 * temple + 3 * random()
      const phase = 6.28 * random()
      const wave = 6.3 + 2.1 * random()
      const curl = 1.44 + random() * 1.3
      const ear = smooth((0.45 - Math.abs(front)) / 0.34)
      const end = -13 + 23.7 * temple - 2.8 * back + 2.3 * random() + 14 * ear
      const sweep = front > 0.65 ? -0.23 : 0.13 * Math.sin(angle)
      function curlPoint(t: number, offset: number, depth: number, drift: number) {
        const twist = t * wave + phase + drift * t
        const y = end + length * (1 - t) + 2.1 * Math.sin(twist) + drift * t * 3.4
        const radius = 20.85 + depth + curl * Math.cos(twist) - 0.013 * (y + 5 * back) ** 2
        const a = angle + sweep * t + 0.163 * Math.sin(twist) + offset * 0.049
        point.set(Math.sin(a) * radius, y, -1.1 + back * 3.6 - Math.cos(a) * radius).sub(pivot.position)
        return a
      }
      const path = Array.from({ length: 18 }, (_, j) => {
        curlPoint(j / 17, 0, 0.68, 0)
        return point.clone()
      })
      const body = tube(roots, velvet, path, 0.89, 22, 7)
      const attr = body.geometry.attributes.position
      for (let j = 13; j <= 22; j++) {
        const centre = (body.geometry as T.TubeGeometry).parameters.path.getPointAt(j / 22)
        for (let edge = 0; edge < 8; edge++) {
          const idx = j * 8 + edge
          point.fromBufferAttribute(attr, idx).lerp(centre, 0.999 * smooth((j - 13) / 9))
          attr.setXYZ(idx, point.x, point.y, point.z)
        }
      }
      // Build one indexed mesh per pivot. Ribbons use a radial normal for
      // a soft hairline even when individual strands are subpixel.
      for (let strand = 0; strand < 25; strand++) {
        const core = strand < 6
        const spread = core ? 1.28 : 1.87
        const offset = (random() - 0.5) * spread * 2
        const depth = core ? random() : 1.36 + random() * 1.03
        const width = core ? 0.69 : 0.03 + 0.068 * random()
        const drift = (random() - 0.5) * 0.73
        const count = 17
        const start = positions.length / 3
        const tint = core ? 0x54230e : random() < 0.23 ? 0xb76224 : 0x7c3516
        const brightness = 0.42 + 0.9 * random()
        for (let k = 0; k <= count; k++) {
          const t = k / count
          const twist = t * wave + phase + drift * t
          const a = curlPoint(t, offset, depth, drift)
          const taper = width * (1 - 0.984 * smooth((t - 0.54) / 0.46))
          color.setHex(tint).multiplyScalar(brightness * (0.38 + 0.74 * smooth(t * 2)))
          for (const side of [-1, 1]) {
            positions.push(
              point.x + side * taper * Math.cos(a),
              point.y + side * taper * 0.35 * Math.sin(twist),
              point.z + side * taper * Math.sin(a),
            )
            normals.push(0.8 * Math.sin(a), 0.6, -0.8 * Math.cos(a))
            colors.push(color.r, color.g, color.b)
          }
          const j = start + 2 * k
          if (k) indices.push(j - 2, j - 1, j, j, j - 1, j + 1)
        }
      }
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geometry.setIndex(indices)
    geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
    batch(roots)
    mesh(pivot, geometry, silk)
  }
  return locks
}

// Sample the iris in portrait space, keeping the corners of the eyes fixed.
// The upper lid travels further than the lower one when Pip blinks.
const complexion = `
vec2 size = vec2(1536.,1024.);
vec2 p = vMapUv * size;
bool left = p.x < 783.;
vec2 centre = left ? vec2(591.,553.) : vec2(978.,547.);
vec2 q = p-centre;
float x = (p.x - (left ? 576. : 990.)) / 101.;
float arch = sqrt(max(0., 1.-x*x));
float edge = 35. + (left ? 29. : -29.)*x;
float upper = edge - 106.*arch;
float lower = edge + 44.*arch;
float top = upper + 112.*eyes.z*arch;
float bottom = lower - 40.*eyes.z*arch;
vec3 skin = texture2D(map, vMapUv).rgb;
if(abs(x)<1. && q.y > upper-18. && q.y < lower+14.){
  vec2 delta = (q - eyes.xy*1.48)*.92;
  vec3 iris = texture2D(map,(centre+delta)/size).rgb;
  vec3 white = vec3(.91,.80,.67) * (.91-.45*abs(x)-.28*abs(q.y/82.));
  float shade = smoothstep(0.,47.,q.y-top);
  // A narrow wet rim follows the lower lid as it rises.
  float rim = exp(-.28*pow(abs(bottom-q.y-4.),2.)) * arch;
  vec3 cornea = mix(iris*1.32,white,smoothstep(60.,64.,length(delta)));
  cornea *= .39+.64*shade;
  cornea += vec3(.26,.19,.13)*rim;
  float openEye = (1.-smoothstep(.96,1.,eyes.z))*smoothstep(-1.,3.,min(q.y-top,bottom-q.y));
  float lid = smoothstep(upper-18.,upper-6.,q.y)*(1.-smoothstep(lower,lower+14.,q.y));
  vec3 lidTone = texture2D(map,vec2(p.x,centre.y-108.+.17*q.y)/size).rgb;
  lidTone *= (.87+.15*arch)-.92*exp(-.018*(q.y-top)*(q.y-top));
  lidTone *= 1.-.28*exp(-.042*(q.y-top+13.)*(q.y-top+13.));
  skin = mix(skin,mix(lidTone,cornea,openEye),lid);
}
float lip = (p.x-785.)/168.;
float lipY = p.y-808.+49.*lip*lip+10.*lip;
float seam = abs(lipY);
float gap = eyes.w * 29. * max(0.,1.-lip*lip);
float tongue = smoothstep(0.,18.,p.y-810.)*(1.-smoothstep(.18,.61,abs(lip)));
float enamel = (1.-smoothstep(-3.,1.,lipY)) * (1.-smoothstep(.47,.78,abs(lip)));
vec3 mouth = vec3(.042,.005,.003)+tongue*vec3(.28,.037,.03);
mouth = mix(mouth,vec3(.79,.64,.49),enamel*smoothstep(0.,6.,gap+lipY));
skin = mix(skin,mouth,smoothstep(0.,3.,gap-seam));
diffuseColor.rgb *= skin;
`

export function expression(head: T.Bone, portrait: T.Group) {
  const face = portrait.getObjectByName('Face') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  const ears = ['EarL', 'EarR'].map((name, i) => {
    const ear = portrait.getObjectByName(name) as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
    // Rotate about the ear root, including the folded back surface.
    ear.position.x = i === 0 ? 17 : -17
    ear.geometry.translate(-ear.position.x, 0, 0)
    ear.castShadow = true
    ear.material.emissive.set(0x32100a)
    head.add(ear)
    return ear
  })
  // Soften the turn under the chin and keep the freckles on the cheeks.
  const { position, uv } = face.geometry.attributes
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i)
    const y = position.getY(i)
    const rear = smooth((z + 7) / 14)
    const jaw = smooth((-y - 7) / 12)
    position.setY(i, y + 4.6 * rear * jaw)
    const temple = smooth((Math.abs(position.getX(i)) - 12) / 6)
    uv.setY(i, T.MathUtils.lerp(uv.getY(i), 0.78, rear * temple * 0.65))
  }
  face.geometry.computeVertexNormals()
  face.material = face.material.clone()
  face.material.map!.anisotropy = 8
  face.castShadow = true
  face.receiveShadow = true
  const eyes = new T.Vector4()
  face.userData.eyes = eyes
  face.material.onBeforeCompile = (shader) => {
    shader.uniforms.eyes = { value: eyes }
    shader.fragmentShader =
      'uniform vec4 eyes;\n' + shader.fragmentShader.replace('#include <map_fragment>', complexion)
  }
  head.add(face)
  const locks = hair(head)
  const shapes = face.morphTargetInfluences!
  const index = face.morphTargetDictionary!
  return (
    dt: number,
    look: number,
    up: number,
    blink: number,
    focus: number,
    wonder: number,
    curiosity: number,
    smile: number,
    sway: number,
    bounce: number,
  ) => {
    const gaze = clamp(look, -1, 1) * 15
    eyes.x = dt === 0 ? 0 : T.MathUtils.damp(eyes.x, gaze, 36, dt)
    eyes.y = -clamp(up, -0.5, 0.5) * 12
    eyes.z = clamp(1.15 * blink + 0.17 * focus - 0.09 * wonder)
    eyes.w = Math.max(smooth(wonder), 0.34 * smile * (1 - 0.58 * eyes.z), 0.11 * focus)
    for (let i = 0; i < locks.length; i++) {
      const part = locks[i]
      const side = i === 1 ? 1 : -1
      part.rotation.x = 0.1 * bounce + side * 0.063 * sway
      part.rotation.z = 0.103 * sway + (i ? side * 0.08 : -0.043) * bounce
    }
    shapes[index['Brow.L']] = 0.87 * wonder + 0.78 * curiosity - 0.51 * focus - 0.28 * blink
    shapes[index['Brow.R']] = 0.82 * wonder - 0.24 * curiosity - 0.55 * focus - 0.25 * blink
    shapes[index.Gasp] = eyes.w
    shapes[index.Smile] = (0.76 - 0.32 * eyes.z) * smile + 0.33 * curiosity - 0.93 * focus - 0.86 * wonder
    ears[0].rotation.y = 0.11 * sway - 0.18 * curiosity
    ears[1].rotation.y = -0.13 * sway + 0.11 * focus
    const perk = 0.09 * bounce + 0.17 * wonder - 0.13 * focus - 0.06 * blink
    ears[0].rotation.z = -0.38 + 0.11 * curiosity + perk
    ears[1].rotation.z = 0.38 + 0.06 * curiosity - perk
  }
}
