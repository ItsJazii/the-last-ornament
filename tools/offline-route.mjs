import { chromium } from 'playwright-core'
import { Attempt, Campaign, storageKey } from '../src/campaign.ts'
import { trainSparks } from '../src/game.ts'
import { demoInput } from './route-input.ts'
import assert from 'node:assert/strict'
const assisted = process.argv[2] === 'assist'
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || 'C:/devin/chrome/chrome-win64/chrome.exe',
  args: ['--enable-gpu', '--use-angle=d3d11', '--autoplay-policy=no-user-gesture-required'],
})
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, offline: true })
  const errors = []
  page.on('request', (r) => {
    if (/^http/.test(r.url())) errors.push('network')
  })
  page.on('requestfailed', (r) => errors.push(r.url().slice(0, 100)))
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) errors.push(m.text().slice(0, 200))
  })
  await page.addInitScript(() => {
    // Drive the unmodified download at one simulation tick per frame.
    // Keep wall time available to the renderer during initialisation.
    const callbacks = []
    let frame = 0
    const now = performance.now.bind(performance)
    let last = now()
    performance.now = () => (last = now())
    window.requestAnimationFrame = (fn) => callbacks.push(fn)
    window.ready = () => callbacks.length
    let origin
    const signals = []
    let signal = ''
    window.drive = (inputs) => {
      if (origin === undefined) origin = last
      const hint = document.querySelector('#hint')
      for (const input of inputs) {
        // The portable game shuffles its own sequence. Read each flash from the hint.
        const prompt = hint.textContent
        const note = prompt.match(/Remember the lanterns.*([AWD])$/)
        if (note && !signal) signals.push(note[1])
        signal = note?.[1] ?? ''
        const keys = []
        if (input.chime !== undefined) {
          const key = signals.shift()
          if (!key) throw Error('missing lantern at ' + frame + ' ' + prompt)
          keys.push('Key' + key)
        }
        if (input.forward) keys.push('KeyW')
        if (input.right) keys.push(input.right < 0 ? 'KeyA' : 'KeyD')
        if (input.jump) keys.push('Space')
        if (input.use) keys.push('KeyE')
        for (const code of keys) dispatchEvent(new KeyboardEvent('keydown', { code }))
        const timestamp = origin + (++frame * 1000) / 60 + 0.5
        for (const fn of callbacks.splice(0)) fn(timestamp)
        for (const code of keys) dispatchEvent(new KeyboardEvent('keyup', { code }))
      }
      return { hint: hint.textContent, panel: document.querySelector('#panel').innerText }
    }
  })
  await page.goto(new URL('../dist/The Last Ornament.html', import.meta.url).href, { timeout: 100000 })
  await page.waitForFunction(
    () =>
      window.ready() &&
      window.onkeydown &&
      !!document.querySelector('.home .primary'),
    null,
    { polling: 150, timeout: 100000 },
  )
  const click = (selector) => page.evaluate(s => document.querySelector(s).click(),selector)
  const drive = (inputs) => page.evaluate(a => window.drive(a),inputs)
  const read = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)),storageKey)
  const escape = () => page.evaluate(() => dispatchEvent(new KeyboardEvent('keydown',{code:'Escape'})))
  const campaign = new Campaign()
  await click('.home nav button:nth-child(3)')
  assert.ok(await page.locator('.menu button:last-child').isDisabled())
  await click('.menu button:nth-child(3)')
  assert.equal((await read()).hints, false)
  await click('.menu button:nth-child(3)')
  await escape()
  await click('.home nav button:nth-child(2)')
  assert.equal(await page.locator('.levels nav button:disabled').count(),4)
  await escape()
  for (const mode of assisted ? ['story'] : ['story','expert']) {
    campaign.difficulty = mode
    if (mode === 'expert') {
      await click('.actions button:nth-child(2)')
      assert.equal((await read()).difficulty, 'expert')
      await click('.actions .primary')
    } else await click('.home .primary')
    for (let level=0;level<5;level++) {
      const run = new Attempt(level,campaign)
      const g = run.start(campaign)
      if (level === 0) {
        await escape()
        assert.match((await drive([{}])).panel,/Resume/)
        await escape()
      }
      if (run.yard) {
        const yard = run.yard
        for (let round=0;round<3;round++) {
          yard.round = round
          const size = Math.sqrt(yard.path.at(-1)+1)
          const offsets = [-size,1,size,-1]
          const names = ['north','east','south','west']
          assert.equal(await page.locator('.tracks button').count(),size*size)
          assert.ok(await page.locator('.dispatch').isDisabled())
          await page.keyboard.press('ArrowRight')
          assert.ok(await page.locator('.tracks button:nth-child(2):focus').count())
          await page.keyboard.press('ArrowLeft')
          assert.ok(await page.locator('.tracks button:first-child:focus').count())
          await page.keyboard.press('Enter')
          assert.ok(await page.locator('.tracks button:first-child.lit').count())
          for (const [i,cell] of yard.path.entries()) {
            const from = i ? offsets.indexOf(yard.path[i-1]-cell) : 3
            const to = i === yard.path.length-1 ? 1 : offsets.indexOf(yard.path[i+1]-cell)
            const tile = '.tracks button:nth-child('+(cell+1)+')'
            for (let attempt=0;attempt<3;attempt++) {
              const label = await page.getAttribute(tile,'aria-label')
              if (label.includes(names[from]) && label.includes(names[to])) break
              await click(tile)
              await drive(Array(15).fill({}))
            }
          }
          assert.ok(await page.locator('.dispatch').isEnabled())
          assert.ok(await page.locator('.dispatch:focus').count())
          await page.keyboard.press('Enter')
          await drive([{}])
        }
      } else {
        let actions = []
        for (let tick=0;tick<3600 && !run.complete;tick++) {
          const input = demoInput(g)
          if (g.mode === 'train') {
            const token = trainSparks.find(s=>s.distance>g.travel && s.distance-g.travel<0.46)
            if (token && Math.abs(token.lane-g.lateral)>0.004) input.right = Math.sign(token.lane-g.lateral)
            if (assisted) input.jump = false
          }
          actions.push(input)
          g.events.length = 0
          g.step(input)
          run.tick(g,input.use,0)
          if (actions.length >= 100 || run.complete) {
            await drive(actions)
            actions = []
          }
        }
        assert.ok(run.complete)
        if (level === 3) assert.equal(g.misses,assisted ? 2 : 0)
      }
      await drive([{},{}])
      const data = await read()
      console.log(mode, level, data?.[mode].stars, data?.[mode].best[level])
      assert.equal(data?.[mode].stars[level],7)
      campaign[mode] = data[mode]
      if (level < 4) await click('.actions .primary')
    }
    const options = await page.locator('.actions button').allTextContents()
    assert.deepEqual(options,['Levels','Stay','Replay'])
    if (mode === 'story' && !assisted) {
      await page.reload({timeout:100000})
      await page.waitForFunction(()=>window.ready() && !!document.querySelector('.home .primary'),null,{polling:200,timeout:100000})
      assert.ok((await read()).story.stars.every(x=>x===7))
      await click('.home nav button:nth-child(2)')
      assert.equal(await page.locator('.levels nav button:disabled').count(),0)
    }
  }
  await click(assisted ? '.actions button:nth-child(2)' : '.actions .primary')
  const result = await drive(Array(240).fill({}))
  if (!assisted) assert.match(result.hint,/Move/)
  assert.ok(await page.evaluate(()=>document.querySelector('#panel').hidden))
  console.log(assisted ? 'Stay' : 'Replay',errors)
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
}
