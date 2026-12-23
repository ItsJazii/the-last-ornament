import { chromium } from 'playwright-core'
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || 'C:/devin/chrome/chrome-win64/chrome.exe',
  args: ['--enable-gpu', '--use-angle=d3d11', '--force-high-performance-gpu'],
})
const context = await browser.newContext()
const page = await context.newPage()
await page.setViewportSize({ width: 1920, height: 1080 })
page.on('pageerror', (e) => console.log(e.stack))
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') console.log(m.text().slice(0, 500))
})
try {
  await page.goto('http://localhost:5173')
  await page.waitForFunction(() => window.test, undefined, { timeout: 75000 })
  console.log(
    await page.evaluate(() => {
      const gl = test.renderer.getContext()
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    }),
  )
  for (const frame of process.argv.slice(2)) {
    const state = await page.evaluate((n) => {
      if (n === 'replay') {
        test.frame(3850)
        if (!test.game.curtain) throw Error('Missing midnight menu')
        test.reset()
        if (test.game.mode !== 'sofa' || test.game.notes || test.game.signals) throw Error('Replay failed')
      } else test.frame(+n)
      let { mode, index, notes, position, misses } = test.game
      return { mode, index, notes, position, misses, ...test.renderer.info.render }
    }, frame)
    console.log(frame, state.mode, state.index, state.calls, state.triangles)
    if (process.env.PERF) {
      console.log(
        await page.evaluate(async () => {
          const data = []
          for (let i = 0; i <= 130; i++) {
            await new Promise((r) => requestAnimationFrame(r))
            test.redraw()
            if (i >= 10) data.push(performance.now())
          }
          let diff = data
            .slice(1)
            .map((v, i) => v - data[i])
            .sort((a, b) => a - b)
          return [diff[60], diff[114], 120000 / (data[120] - data[0])]
        }),
      )
    }
    await page.screenshot({ path: '../shot' + frame + '.jpg', quality: 93 })
  }
} finally {
  await page.close()
  await browser.close()
}
