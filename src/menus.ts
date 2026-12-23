import { asset } from './assets'
import { Campaign, Attempt, clock, levels, objectives } from './campaign'
import { junction } from './junction'
import type { Sound } from './audio'
import type { Game } from './game'

const panel = document.querySelector<HTMLElement>('#panel')!
const pauseButton = document.querySelector<HTMLButtonElement>('.pausegame')!
const hud = document.querySelector<HTMLElement>('#hud')!
const hint = document.querySelector<HTMLElement>('#hint')!
const loading = document.querySelector<HTMLElement>('#loading')!
const brand = loading.querySelector('.brand')!.cloneNode(true) as HTMLElement
const musicKeys = ['A','S','D','F','G']
brand.querySelector('p')!.remove()
document.documentElement.style.setProperty('--cover', 'url("' + asset('art/cover.jpg') + '")')
document.documentElement.style.setProperty('--vellum', 'url("' + asset('textures/vellum.jpg') + '")')
document.documentElement.style.setProperty('--chapters', 'url("' + asset('art/chapters.jpg') + '")')
for (const [name, file] of [['Story','serif'], ['Title','display']]) {
  const font = new FontFace(name, 'url("' + asset('art/' + file + '.ttf') + '")')
  document.fonts.add(font)
  void font.load()
}

function button(parent: Element, title: string, action: () => void, style = '') {
  const b = document.createElement('button')
  b.className = style
  b.textContent = title
  b.onclick = action
  parent.append(b)
  return b
}
function stars(mask: number) {
  return [1,2,4].map(bit => mask & bit ? '<i class="star won">★</i>' : '<i class="star">☆</i>').join('')
}
function illustration(index: number) {
  return '<div class="illustration" style="background-position:' + (index%2)*100 + '% ' + Math.floor(index/2)*50 + '%"></div>'
}
function goals(level: number, mask: number, expert: boolean) {
  return '<ul class="goals">' + objectives(level, expert).map((goal,i) =>
    '<li>' + (mask & (1 << i) ? '<i class="star won">★</i>' : '<i class="star">☆</i>') + goal + '</li>'
  ).join('') + '</ul>'
}
export class Menus {
  campaign = new Campaign()
  active?: Attempt
  private ready = false
  private pending?: () => void
  playing = false
  fireside = false
  view = 0
  tone = -1
  pulse = 0
  escape?: () => void
  sound: Sound
  launch: (game: Game) => void
  apply: () => void
  constructor(sound: Sound, launch: (game: Game) => void, apply: () => void) {
    this.sound = sound
    this.launch = launch
    this.apply = apply
    pauseButton.onclick = () => this.pause()
  }
  // Only entry into a 3D view depends on the scene. Keep settings, the
  // journal and controls available while shaders compile in the background.
  private loading(enter: () => void) {
    if (this.ready) return false
    if (this.pending) return true
    void this.sound.unlock()
    this.pending = enter
    panel.inert = true
    loading.hidden = false
    const back = this.escape
    this.escape = () => {
      this.pending = undefined
      panel.inert = false
      loading.hidden = true
      this.escape = back
    }
    return true
  }
  sceneReady() {
    this.ready = true
    panel.inert = false
    loading.hidden = true
    const enter = this.pending
    this.pending = undefined
    enter?.()
  }
  private open(style = '') {
    this.playing = false
    this.escape = undefined
    hud.hidden = hint.hidden = pauseButton.hidden = true
    panel.className = style
    panel.replaceChildren()
    panel.hidden = false
  }
  private sheet(title: string, label: string, large = false) {
    this.open()
    const sheet = document.createElement('div')
    sheet.className = large ? 'sheet' : 'sheet small'
    sheet.innerHTML = '<header><h2>' + title + '</h2><small>' + label + '</small></header>'
    panel.append(sheet)
    return sheet
  }
  get progress() {
    const c = this.campaign
    return c.difficulty + '　★ ' + c.total + ' / 15' + (c.saved ? '' : ' · Session only')
  }
  home() {
    this.active = undefined
    loading.hidden = true
    this.open('home')
    this.sound.reset()
    const motes = document.createElement('div')
    motes.className = 'fireflies'
    for (let i = 0; i < 54; i++) {
      const dot = document.createElement('i')
      dot.style.cssText = 'left:' + Math.random()*100 + '%;width:' + (1+Math.random()*3) +
        'px;aspect-ratio:1;animation-duration:' + (8+Math.random()*13) + 's;animation-delay:-' + Math.random()*21 + 's'
      motes.append(dot)
    }
    const title = brand.cloneNode(true) as HTMLElement
    const nav = document.createElement('nav')
    const n = this.campaign.unlocked
    button(nav, n === 0 ? (this.campaign.difficulty === 'story' ? 'Begin story' : 'Begin Expert') : n === levels.length ? 'Play again' : 'Continue',
      () => this.start(n % levels.length), 'primary')
    button(nav, 'Level select', () => this.select())
    button(nav, 'Settings', () => this.settings(() => this.home()))
    button(nav, 'How to play', () => this.controls())
    button(nav, 'By the fire', () => this.rest(), 'rest')
    title.append(nav)
    const mode = document.createElement('small')
    mode.className = 'mode'
    mode.textContent = this.campaign.difficulty === 'expert' ? this.progress : this.campaign.saved ? '' : 'Session only'
    panel.append(motes, title, mode)
  }
  private rest() {
    if (this.loading(() => this.rest())) return
    this.open('fireside')
    this.fireside = true
    this.view = this.pulse = 0
    this.tone = -1
    void this.sound.unlock()
    const views = document.createElement('nav')
    const music = document.createElement('div')
    music.className = 'music'
    music.innerHTML = '<small>Holly’s music box</small>'
    for (const [i, label] of ['Hearth', 'Tree', 'Cocoa'].entries()) {
      const b = button(views, label, () => {
        this.view = i
        for (const choice of views.children) choice.setAttribute('aria-pressed', String(choice === b))
      })
      b.setAttribute('aria-pressed', String(i === 0))
    }
    for (const [i, key] of musicKeys.entries()) {
      const b = button(music, key, () => {
        this.sound.musicBox(i)
        this.tone = i
        this.pulse = 1
        b.animate([{background:'#ffdc8b', color:'#3c1908'}, {}], {duration:680})
      })
      b.setAttribute('aria-label', 'Play ' + ['G','A','B','D','E'][i] + ' with ' + key)
    }
    panel.append(views, music)
    this.escape = () => {
      this.fireside = false
      if (this.active) this.pause()
      else this.home()
    }
    button(panel, 'Esc · Back', this.escape, 'leave')
  }
  playKey(code: string) {
    const i = musicKeys.findIndex(key => code === 'Key' + key)
    if (i >= 0) panel.querySelectorAll<HTMLButtonElement>('.music button')[i].click()
  }
  private controls() {
    const sheet = this.sheet('How to play', 'Keyboard')
    sheet.innerHTML += '<p class="story">A star tumbled down on Christmas Eve. Help Holly carry it home. Take your time in Story. Land near the little lights on the ice and drums to gather them. Each chapter opens the next.</p>'
    for (const [label, keys] of [['Move','W A S D'],['Jump','Space'],['Balance & steer','A / D'],['Interact','E'],['Echo lanterns','A W D'],['Turn track','Click or arrows + Enter'],['Pause & goals','Esc']]) {
      sheet.innerHTML += '<div class="row">' + label + '<b>' + keys + '</b></div>'
    }
    this.escape = () => this.home()
    button(sheet,'Back',this.escape)
  }
  private difficulty(parent: Element, back: () => void) {
    const c = this.campaign
    const expert = c.difficulty === 'expert'
    const toggle = button(parent, expert ? 'Switch to Story' : 'Switch to Expert', () => {
      c.difficulty = expert ? 'story' : 'expert'
      c.save()
      back()
    })
    toggle.disabled = !c.story.stars.every(Boolean)
    if (toggle.disabled) toggle.textContent = 'Finish Story to unlock Expert'
  }
  private settings(back: () => void) {
    const c = this.campaign
    const sheet = this.sheet('Settings', c.difficulty)
    const menu = document.createElement('nav')
    menu.className = 'menu'
    for (const key of ['sound','high','hints'] as const) {
      const update = () => {
        const label = {sound:'Sound', high:'Graphics', hints:'Control hints'}[key]
        const value = key === 'high' ? (c.high ? 'High' : 'Low') : (c[key] ? 'On' : 'Off')
        b.innerHTML = label + '<small>' + value + '</small>'
      }
      const b = button(menu, '', () => {
        c[key] = !c[key]
        c.save()
        this.apply()
        update()
      })
      update()
    }
    sheet.append(menu)
    if (!this.active) this.difficulty(menu, () => this.settings(back))
    button(sheet,'Back',back)
    this.escape = back
  }
  select(index = Math.min(this.campaign.unlocked, levels.length - 1)) {
    this.active = undefined
    const c = this.campaign
    const sheet = this.sheet('Level select',this.progress,true)
    sheet.innerHTML += '<div class="levels"><nav></nav><div class="scene"></div></div>'
    const nav = sheet.querySelector('nav')!
    const scene = sheet.querySelector<HTMLElement>('.scene')!
    const level = levels[index]
    const {stars:marks, best} = c.records
    levels.forEach(({title},i) => {
      const b = button(nav,title,() => this.select(i))
      b.disabled = i > c.unlocked
      b.innerHTML += '<span>' + (b.disabled ? 'Locked' : stars(marks[i])) + '</span>'
      if (index === i) b.setAttribute('aria-current','true')
    })
    const note = document.createElement('p')
    note.textContent = c.difficulty === 'story' ? 'Complete all five levels to open Expert mode.' :
      'Longer lantern songs, tighter turns and jumps, larger junctions and no help from the cat.'
    if (c.difficulty === 'expert' || !c.story.stars.every(Boolean)) nav.append(note)
    const expert = c.difficulty === 'expert'
    if (expert) {
      const preview = new Image()
      preview.src = asset('art/' + level.image + '.jpg')
      preview.alt = ''
      scene.append(preview)
    } else scene.innerHTML = illustration(index)
    scene.insertAdjacentHTML('beforeend','<small>Chapter ' + (index+1) + (expert && best[index] ? ' · Best ' + clock(best[index]) : '') +
      '</small><p>' + level.story + '</p>' + goals(index,marks[index],expert))
    const actions = document.createElement('div')
    actions.className = 'actions'
    this.escape = () => this.home()
    button(actions,'Back',this.escape)
    if (c.story.stars.every(Boolean)) this.difficulty(actions,() => this.select())
    button(actions,'Play level',() => this.start(index),'primary')
    sheet.append(actions)
  }
  private start(index: number) {
    if (index > this.campaign.unlocked) return
    if (this.loading(() => this.start(index))) return
    const run = new Attempt(index,this.campaign)
    this.active = run
    this.launch(run.start(this.campaign))
    this.resume()
  }
  resume() {
    void this.sound.unlock()
    const run = this.active
    if (run?.yard && !run.complete) this.board(run)
    else {
      panel.hidden = true
      panel.replaceChildren()
      hint.hidden = false
      hud.hidden = !run || run.complete
      this.escape = () => this.pause()
    }
    this.playing = true

    pauseButton.hidden = !run
  }
  pause() {
    const run = this.active
    if (!run) return
    const sheet = this.sheet('Paused',run.expert ? clock(run.elapsed) : 'Christmas Eve')
    void this.sound.ctx?.suspend()
    sheet.innerHTML += '<h3>' + levels[run.level].title + '</h3>' + goals(run.level,run.earned,run.expert)
    const menu = document.createElement('nav')
    menu.className = 'menu'
    sheet.append(menu)
    this.escape = () => this.resume()
    button(menu,'Resume',this.escape)
    button(menu,'By the fire',() => this.rest())
    button(menu,'Restart level',() => this.start(run.level))
    button(menu,'Settings',() => this.settings(() => this.pause()))
    button(menu,'Level select',() => this.select(run.level))
    button(menu,'Main menu',() => this.home())
  }
  private board(run: Attempt) {
    const yard = run.yard!
    this.open('yard')
    this.escape = () => this.pause()
    panel.innerHTML = '<div class="puzzle"><div><small>Junction ' + (yard.round+1) + ' / 3</small>' +
      '<h2>The Switchyard</h2><p>Connect the glowing inlet to the bottom right outlet.</p>' +
      '<p>Click a tile to turn it clockwise, or use the arrow keys and Enter.</p>' +
      '<div class="stats"><span class="turns"></span><span class="time"></span></div>' +
      '<button class="dispatch primary">' + (yard.round === 2 ? 'Send train' : 'Next junction') +
      '</button></div><div class="tracks"></div></div>'
    junction(yard,panel,connected => {
      if (connected) this.sound.note(7)
      else this.sound.play('S04',0.35)
    })
    panel.querySelector<HTMLButtonElement>('.dispatch')!.onclick = () => {
      yard.advance()
      if (!yard.done) this.resume()
    }
  }
  update(g: Game) {
    const run = this.active
    if (!run || run.complete) return
    if (run.yard) {
      const timer = panel.querySelector('.time')!
      const label = run.expert ? clock(run.elapsed) + ' / 1:30' : '★ ' + (run.yard.lit + run.yard.powered.length) + ' lit'
      if (timer.textContent !== label) timer.textContent = label
      return
    }
    hud.hidden = g.intro > 0 || !!g.final
    pauseButton.hidden = !!g.final
    const chapter = levels[run.level]
    const objective = run.expert ? [
      'Reach the lever · ' + run.sparks + '/4 sparks',
      'Light the piers · ' + g.signals + '/3',
      '',
      'Ride to the tree · ' + run.sparks + '/3 sparks',
      'Climb the tree · ' + g.notes + '/8 drums',
    ][run.level] : '★ ' + run.sparks + ' ' + (run.sparks === 1 ? chapter.treasure.slice(0,-1) : chapter.treasure)
    const delivery = g.mail === 'carrying' ? ' · Letter for the station' : g.mail === 'delivered' ? ' · Letter delivered' : ''
    const heading = chapter.title + (run.expert ? ' · ' + clock(run.elapsed) : delivery)
    if (hud.dataset.label !== heading + objective) {
      hud.dataset.label = heading + objective
      hud.innerHTML = '<small>' + heading + '</small>' + objective
    }
  }
  finish(run: Attempt) {
    const i = run.level
    const last = i === levels.length-1
    const unlockedExpert = last && !this.campaign.story.stars[i]
    this.campaign.finish(run)
    const sheet = this.sheet(last ? 'Midnight' : run.expert ? 'Level clear' : levels[i].title,
      run.expert ? this.progress : 'Chapter ' + (i+1))
    if (run.expert) {
      sheet.innerHTML += '<h3>' + levels[i].title + '</h3><div class="summary">' + stars(run.earned) +
        '</div>' + goals(i,run.earned,true) + '<div class="stats"><span>Time ' + clock(run.elapsed) +
        '</span><span>Best ' + clock(this.campaign.records.best[i]) + '</span></div>'
    } else {
      sheet.classList.add('postcard')
      const ending = run.delivered
        ? '“Dear Holly, Pip’s letter made it! Save him a seat by the fire. Love, Mum.”'
        : levels[i].ending
      sheet.innerHTML += illustration(i) + '<p class="ending">' + ending +
        '</p><div class="summary">' + stars(this.campaign.records.stars[i]) + '</div>'
    }
    if (unlockedExpert) sheet.innerHTML += '<p>Expert mode unlocked</p>'
    if (!last) sheet.innerHTML += '<p>Up next · ' + levels[i+1].title + '</p>'
    const actions = document.createElement('div')
    actions.className = 'actions'
    sheet.append(actions)
    this.escape = () => this.select(i)
    button(actions,'Levels',this.escape)
    if (last) {
      button(actions,'Stay',() => this.resume())
      button(actions,'Replay',() => this.start(0),'primary')
    } else {
      button(actions,'Retry',() => this.start(i))
      button(actions,'Next level',() => this.start(i+1),'primary')
      this.sound.note(3)
      this.sound.note(7,0.18)
    }
  }
}
