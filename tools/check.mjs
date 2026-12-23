import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const chrome = process.env.CHROME_PATH || 'C:/devin/chrome/chrome-win64/chrome.exe'
const browser = await chromium.launch({
  executablePath: chrome,
  args: [
    '--enable-gpu',
    '--use-angle=d3d11',
    '--force-high-performance-gpu',
    '--autoplay-policy=no-user-gesture-required',
  ],
})
const errors = []
async function run(url, offline) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  page.on('requestfailed', (r) => errors.push(r.url().slice(0, 120)))
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text().slice(0, 400))
  })
  if (offline)
    page.on('request', (r) => {
      if (/^http/.test(r.url())) errors.push(r.url())
    })
  const start = Date.now()
  if (offline) await page.context().setOffline(true)
  await page.goto(url, { timeout: 95000 })
  await page.locator('.home .primary').click({ timeout: 95000 })
  await page.waitForFunction(() => document.querySelector('#hint')?.textContent.includes('Move'), null, {
    timeout: 95000,
  })
  console.log(url, 'ready including intro', Date.now() - start, 'ms')
  if (offline) {
    const assets = await page.evaluate(async () => {
      const keys = Object.keys(window.ornamentFiles)
      const audio = keys.filter((k) => k.startsWith('audio/'))
      const context = new AudioContext()
      for (const key of audio) {
        const response = await fetch(window.ornamentFiles[key])
        await context.decodeAudioData(await response.arrayBuffer())
      }
      await context.close()
      const gl = document.querySelector('canvas').getContext('webgl2')
      const renderer = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
      return {
        files: keys.length,
        models: keys.filter((k) => k.endsWith('.glb')).length,
        audio: audio.length,
        renderer,
      }
    })
    console.log('Offline', assets)
    assert.equal(assets.files, 104)
    assert.equal(assets.models, 39)
    assert.equal(assets.audio, 21)
  } else {
    // Verify the live first load before a manual pose resets the animation.
    // A negative first delta used to send the inlaid eyes off the head.
    const eyesOnFace = () =>
      page.evaluate(() => {
        const face = test.scene.getObjectByName('Pip head').getObjectByName('Face')
        const { x, y, z, w } = face.userData.eyes
        return (
          Math.abs(x) <= 15 &&
          Math.abs(y) <= 6 &&
          z >= 0 &&
          z <= 1 &&
          w >= 0 &&
          w <= 1 &&
          face.morphTargetInfluences.length === 4 &&
          face.morphTargetInfluences.every(Number.isFinite)
        )
      })
    assert.ok(await eyesOnFace(), 'Eyes missing after startup')
    // Check the rendered skeleton. Merging a boot into the shin used to
    // leave a detached ankle that passed simulation-only tests.
    const contacts = await page.evaluate(async () => {
      const { strideLength, idle } = await import('/src/game.ts')
      test.frame(0)
      const { scene, game } = test
      const joints = ['Ankle.L', 'Ankle.R'].map((name) => scene.getObjectByName(name))
      const doll = scene.getObjectByName('Pip')
      const soles = joints.map((ankle) => {
        const id = doll.skeleton.bones.indexOf(ankle)
        const { position, skinIndex, skinWeight } = doll.geometry.attributes
        let vertex = -1
        for (let i = 0; i < position.count; i++) {
          if (skinIndex.getX(i) !== id || skinWeight.getX(i) < 0.999) continue
          if (vertex < 0 || position.getY(i) < position.getY(vertex)) vertex = i
        }
        if (vertex < 0) throw Error('Missing weighted boot geometry')
        return vertex
      })
      const knob = scene.getObjectByName('Lever knob')
      const wrist = scene.getObjectByName('Wrist.R')
      let planted = 0,
        drift = 0,
        soleError = 0,
        gripError = 0,
        gripFrames = 0
      const last = [null, null]
      const { demoInput } = await import('/tools/route-input.ts')
      for (let i = 0; i < 2130; i++) {
        game.step(demoInput(game))
        const run = i >= 24 && i < 120
        if (!run && i >= 120 && i < 2017) continue
        test.pose()
        if (run)
          joints.forEach((ankle, j) => {
            if ((game.distanceRun / strideLength + j * 0.5) % 1 >= 0.26) {
              last[j] = null
              return
            }
            doll.parent.updateMatrixWorld(true)
            const sole = doll.localToWorld(doll.getVertexPosition(soles[j], ankle.position.clone()))
            soleError = Math.max(soleError, Math.abs(sole.y - game.position.y + 0.0016))
            if (last[j]) {
              planted++
              drift = Math.max(drift, sole.distanceTo(last[j]))
            }
            last[j] = sole
          })
        if (game.pulling && game.leverOn && game.time - game.pulledAt <= 0.24) {
          const palm = wrist.localToWorld(wrist.position.clone().set(0, -3, 0))
          const centre = knob.getWorldPosition(knob.position.clone())
          gripError = Math.max(gripError, Math.abs(centre.distanceTo(palm) - 0.013))
          gripFrames++
        }
      }
      // Brake on the right boot just before the first seam. The normal
      // run above never holds a stance long enough to catch a sliding stop.
      test.frame(0)
      let anchor
      let stopDrift = 0
      for (let i = 0; i < 75; i++) {
        test.game.step(i >= 10 && i < 45 ? { ...idle, forward: 1 } : idle)
        test.pose()
        if (i < 49) continue
        doll.parent.updateMatrixWorld(true)
        const sole = doll.localToWorld(doll.getVertexPosition(soles[1], wrist.position.clone()))
        anchor ??= sole
        stopDrift = Math.max(stopDrift, anchor.distanceTo(sole))
      }
      // Restart and steer twice. The stance ankle used to snap through
      // 26 degrees when the foot left the cushion on the second turn.
      let turnStep = 0
      let lastYaw
      for (let i = 75; i < 145; i++) {
        const right = i >= 101 && i < 128 ? 1 : 0
        test.game.step({ ...idle, forward: 1 - right, right })
        test.pose()
        const direction = joints[0].getWorldDirection(wrist.position.clone())
        const yaw = Math.atan2(direction.x, direction.z)
        if (i >= 128) {
          const change = yaw - lastYaw
          turnStep = Math.max(turnStep, Math.abs(Math.atan2(Math.sin(change), Math.cos(change))))
        }
        lastYaw = yaw
      }
      return { planted, drift, stopDrift, soleError, gripFrames, gripError, turnStep }
    })
    console.log('Contacts (metres)', contacts)
    assert.ok(contacts.planted >= 30 && contacts.drift < 0.0003 && contacts.soleError < 0.0003)
    assert.ok(contacts.stopDrift < 0.0003, 'Boot slid during braking')
    assert.ok(contacts.turnStep < 0.18, 'Boot snapped around at toe-off')
    assert.ok(contacts.gripFrames >= 14 && contacts.gripError < 0.003)
    // Measure the actual posed foreleg, including the moment it moves in
    // from beside the track. Checking only the final pose misses clipping.
    // Measure in carriage space so travel and banking don't mask a sudden
    // change in the arm solve as the spark passes the reaching hand.
    const pickups = await page.evaluate(async () => {
      const { trainSparks, idle } = await import('/src/game.ts')
      test.frame(0, 4)
      const { game, scene } = test
      const roof = scene.getObjectsByProperty('name', 'car')[1]
      const wrists = ['Wrist.L', 'Wrist.R'].map((name) => scene.getObjectByName(name))
      const previous = []
      let maxStep = 0
      for (let tick = 0; tick < 400 && game.travel < 1.8; tick++) {
        const next = trainSparks.find((s) => s.distance > game.travel && s.distance - game.travel < 0.42)
        const gap = next ? next.lane - game.lateral : 0
        game.step({ ...idle, right: Math.abs(gap) > 0.004 ? Math.sign(gap) : 0 })
        test.pose()
        wrists.forEach((joint, index) => {
          const point = roof.worldToLocal(joint.getWorldPosition(joint.position.clone()))
          if (previous[index] && game.travel > 0.2) {
            maxStep = Math.max(maxStep, previous[index].distanceTo(point))
          }
          previous[index] = point
        })
      }
      return { maxStep, coins: game.coins }
    })
    console.log('Roof pickups (metres)', pickups)
    assert.equal(pickups.coins, 7)
    assert.ok(pickups.maxStep < 0.012, 'Wrist snapped during a pickup')
    const pawContact = await page.evaluate(async () => {
      const { paw, trainSpeed } = await import('/src/game.ts')
      test.frame(2450)
      const cat = test.scene.getObjectByName('Scapula')
      const surfaces = cat.parent.children.filter((o) => o.isSkinnedMesh && !o.geometry.attributes.color)
      if (surfaces.length !== 2 || !surfaces.some((surface) => surface.name === 'Foreleg')) {
        throw Error('Expected the tabby coat and a separate skinned foreleg')
      }
      const point = cat.position.clone()
      const middleToe = cat.parent.getObjectByName('Toe 2')
      const firstSeam = []
      const roofOffsets = []
      let lowest = Infinity,
        contact = Infinity,
        clearance = Infinity
      for (const assisted of [false, true]) {
        const game = test.game
        game.misses = assisted ? 2 : 0
        // Follow the toes until they clear the roof on withdrawal too.
        for (let i = 0; i <= 188; i++) {
          const t = 1.8 - i / 60
          game.travel = paw - t * trainSpeed
          test.pose()
          cat.parent.updateWorldMatrix(true, true)
          // Compare the pad joint to a fixed point on the coach during
          // each grip. The wrist releases between the two contacts.
          if (!assisted && t < 0.64 && t > 0.51) {
            firstSeam.push(middleToe.getWorldPosition(point).z + game.travel)
          }
          if (!assisted && t < -0.23 && t > -0.36) {
            roofOffsets.push(middleToe.getWorldPosition(point).z + game.travel)
          }
          for (const surface of surfaces) {
            const count = surface.geometry.attributes.position.count
            for (let j = 0; j < count; j++) {
              surface.getVertexPosition(j, point)
              if (Math.abs(point.x) > 0.081) continue
              lowest = Math.min(lowest, point.y)
              if (t > 0.5 || t < -0.2) continue
              if (assisted) clearance = Math.min(clearance, point.y)
              else contact = Math.min(contact, point.y)
            }
          }
        }
      }
      const slip = Math.max(...roofOffsets) - Math.min(...roofOffsets)
      const firstSlip = Math.max(...firstSeam) - Math.min(...firstSeam)
      return { lowest, contact, clearance, firstSlip, firstSamples: firstSeam.length, slip, samples: roofOffsets.length }
    })
    console.log('Paw (metres)', pawContact)
    assert.ok(pawContact.lowest >= 0.139 && pawContact.contact <= 0.142)
    assert.ok(pawContact.clearance > 0.27 && Number.isFinite(pawContact.clearance))
    assert.ok(pawContact.firstSamples >= 7 && pawContact.firstSlip < 0.003, 'Toe slipped off the first roof seam')
    assert.ok(pawContact.samples >= 7 && pawContact.slip < 0.003, 'Toe slipped off the last roof seam')
    const depressions = await page.evaluate(async () => {
      const { demoInput } = await import('/tools/route-input.ts')
      const membranes = []
      test.scene.traverse((obj) => {
        if (obj.geometry?.parameters?.outerRadius === 0.088) membranes.push(obj)
      })
      test.frame(2710)
      const g = test.game
      // Wait for the carriage to finish braking before sampling the drums.
      for (let tick = 0; tick < 90 && g.mode === 'train'; tick++) g.step(demoInput(g))
      const depth = []
      for (let i = 0; i < 650 && g.mode === 'climb'; i++) {
        g.step(demoInput(g))
        if (g.pad.kind !== 'drum' || !g.grounded || g.squash < 0.139) continue
        const surface = membranes[g.pad.note].geometry.attributes.position
        test.pose()
        if (Math.abs(surface.getY(0)) > 1e-6) throw Error('Drum started compressed')
        for (let tick = 0; tick < 4; tick++) g.step(demoInput(g))
        test.pose()
        depth.push(-surface.getY(0))
      }
      return depth
    })
    console.log('Drum travel (metres)', depressions)
    assert.equal(depressions.length, 8)
    assert.ok(depressions.every((d) => d > 0.0034 && d < 0.0036))
    const audio = await page.evaluate(async () => {
      await test.sound.unlock()
      const s = test.sound
      const g = test.game
      g.events.length = 0
      const meter = s.ctx.createAnalyser()
      s.buses[0].connect(meter)
      s.update(g)
      await new Promise((resolve) => setTimeout(resolve, 750))
      const data = new Float32Array(meter.fftSize)
      meter.getFloatTimeDomainData(data)
      const peak = Math.max(...data)
      g.events.push('whistle', 'paw', 'bell', 'note3', 'socket', 'midnight')
      s.update(g)
      const active = s.sources.size
      s.reset()
      s.reset()
      return { peak, active, count: s.buffers.size, sources: s.sources.size, loops: s.loops.size }
    })
    console.log('Audio', audio)
    assert.equal(audio.count, 21)
    assert.ok(audio.peak > 0 && audio.active > 5)
    assert.equal(audio.sources, 5)
    assert.equal(audio.loops, 5)
    const ending = await page.evaluate(async () => {
      const { socket } = await import('/src/game.ts')
      const { demoInput } = await import('/tools/route-input.ts')
      test.frame(3185)
      const star = test.scene.getObjectByName('Brass star')
      const mount = test.scene.getObjectByName('StarMount')
      const world = (obj) => obj.getWorldPosition(obj.position.clone())
      const mounted = world(star).distanceTo(world(mount))
      for (let i = 0; i < 800 && !test.game.curtain; i++) {
        test.game.step(demoInput(test.game))
        test.pose()
      }
      const placed = world(star).distanceTo(socket)
      const curtain = test.game.curtain
      test.reset()
      return {
        mounted,
        placed,
        curtain,
        replay: test.game.mode,
        remounted: world(star).distanceTo(world(mount)),
        signals: test.game.signals,
        notes: test.game.notes,
      }
    })
    console.log('Star and reset', ending)
    assert.ok(await eyesOnFace(), 'Eyes missing after replay')
    assert.ok(ending.mounted < 1e-6 && ending.placed < 1e-6 && ending.remounted < 1e-6)
    assert.ok(ending.curtain && ending.replay === 'sofa' && !ending.signals && !ending.notes)
    for (const n of [12, 325, 620, 1180, 2490, 2840, 3185, 3535]) {
      const results = await page.evaluate(async (n) => {
        const { demoInput } = await import('/tools/route-input.ts')
        test.frame(n)
        test.game.events.length = 0
        const stamps = []
        const calls = []
        const tris = []
        for (let i = 0; i <= 105; i++) {
          await new Promise((resolve) => requestAnimationFrame(resolve))
          test.game.step(demoInput(test.game))
          test.sound.update(test.game)
          test.redraw()
          if (i < 15) continue
          stamps.push(performance.now())
          calls.push(test.renderer.info.render.calls)
          tris.push(test.renderer.info.render.triangles)
        }
        const times = stamps
          .slice(1)
          .map((v, i) => v - stamps[i])
          .sort((a, b) => a - b)
        return {
          end: [test.game.mode, test.game.index],
          fps: 90000 / (stamps[90] - stamps[0]),
          median: times[45],
          p95: times[85],
          calls: Math.max(...calls),
          triangles: Math.max(...tris),
        }
      }, n)
      console.log('from tick', n, results)
    }
  }
  await page.close()
}
try {
  await run(new URL('../dist/The Last Ornament.html', import.meta.url).href, true)
  await run('http://localhost:5173', false)
} finally {
  console.log('Errors', errors)
  await browser.close()
}
assert.deepEqual(errors, [])
