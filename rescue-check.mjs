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
  await page.waitForFunction(() => window.test, undefined, { timeout: 85000 })
  console.log(
    await page.evaluate(() => {
      const gl = test.renderer.getContext()
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    }),
  )
  for (const n of [2470, 2481, 2542, 2555, 2566, 2575, 2585, 2600, 2794, 2810, 3001, 3020, 3030, 3050]) {
    const state = await page.evaluate((n) => {
      test.frame(2450)
      for (let j = 2450; j < n; j++) {
        test.game.step({ forward: 0, right: 0, jump: false, use: false })
        test.pose()
      }
      test.redraw()
      const g = test.game
      return [n, g.untilPaw, g.reach, g.rescue, g.misses]
    }, n)
    console.log(state)
    await page.screenshot({ path: '../resc' + n + '.jpg', quality: 95 })
  }
} finally {
  await page.close()
  await browser.close()
}
