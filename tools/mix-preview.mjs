import { chromium } from 'playwright-core'
import { writeFile } from 'node:fs/promises'
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || 'C:/devin/chrome/chrome-win64/chrome.exe',
  args: ['--autoplay-policy=no-user-gesture-required'],
})
try {
  const page = await browser.newPage()
  await page.goto('http://localhost:5173/src/game.ts')
  const samples = await page.evaluate(async () => {
    const { Sound } = await import('/src/audio.ts')
    const { Game, dt } = await import('/src/game.ts')
    const { demoInput } = await import('/tools/route-input.ts')
    const sound = new Sound()
    await sound.unlock()
    const ctx = sound.ctx
    const monitor = ctx.createMediaStreamDestination()
    sound.buses.forEach((bus) => bus.connect(monitor))
    const recorder = new MediaRecorder(monitor.stream, { mimeType: 'audio/webm' })
    const done = new Promise((resolve) => (recorder.ondataavailable = (e) => resolve(e.data)))
    recorder.start()
    const g = new Game()
    const start = ctx.currentTime
    while (g.time < 65) {
      while (g.time <= ctx.currentTime - start) {
        g.step(demoInput(g))
        sound.update(g)
      }
      await new Promise((r) => setTimeout(r, dt * 1000))
    }
    if (!g.curtain) throw Error('The test route missed the ending')
    recorder.stop()
    const file = await done
    return await new Promise((resolve) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result.split(',')[1])
      reader.readAsDataURL(file)
    })
  })
  await writeFile('../mix.webm', Buffer.from(samples, 'base64'))
} finally {
  await browser.close()
}
