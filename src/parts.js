import { gearText } from './ascii.js'

const TURN = 40 // seconds for one turn of a drawn gear on its axle
const TUMBLE = 24 // seconds for it to roll once, top edge first, into the screen
const LEADING = 0.78 // rows sit this close, as in the style sheet
const PACE = 1000 / 20 // letters redrawn faster than this only flicker

/** Marks the project being read in each pinned bar, and lets the gear drawings be started and stopped. */
export function startParts(root) {
  const bars = [...root.querySelectorAll('.bar')].map((bar) => ({
    bar,
    button: bar.querySelector('.here'),
    links: [...bar.querySelectorAll('a')].map((link) => ({ link, section: root.querySelector(link.getAttribute('href')) })),
  }))
  const mark = () => {
    for (const { bar, button, links } of bars) {
      bar.classList.toggle('pinned', bar.getBoundingClientRect().top <= 0)
      const here = links.findLast(({ section }) => section.getBoundingClientRect().top < innerHeight * 0.4) ?? links[0]
      if (button.textContent !== here.link.textContent) button.textContent = here.link.textContent
      for (const { link } of links) {
        if (link === here.link) link.setAttribute('aria-current', 'true')
        else link.removeAttribute('aria-current')
      }
    }
  }
  addEventListener('scroll', mark, { passive: true })
  addEventListener('resize', mark)
  mark()

  root.querySelectorAll('.pick').forEach(dropDown)
  root.querySelectorAll('.spin').forEach(spin)
}

/** On narrower screens the bar shows only the current project; pointing at it, tapping it or pressing Enter lists them all. */
function dropDown(pick) {
  const button = pick.querySelector('.here')
  let closing = 0
  const show = (open) => {
    clearTimeout(closing)
    button.setAttribute('aria-expanded', String(open))
  }
  const isOpen = () => button.getAttribute('aria-expanded') === 'true'
  pick.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') show(true) })
  pick.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse') closing = setTimeout(show, 200, false) // forgives a slip off the edge
  })
  button.addEventListener('click', (event) => show(event.pointerType === 'mouse' || !isOpen())) // a mouse has already opened it
  pick.querySelector('.menu').addEventListener('click', (event) => { if (event.target.closest('a')) show(false) })
  pick.addEventListener('focusout', (event) => { if (event.relatedTarget && !pick.contains(event.relatedTarget)) show(false) })
  document.addEventListener('pointerdown', (event) => { if (!pick.contains(event.target)) show(false) })
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !isOpen()) return
    if (pick.contains(document.activeElement)) button.focus()
    show(false)
  })
}

/** Keeps a gear made of text turning while it is on screen, until it is pressed. */
function spin(button) {
  const page = button.firstElementChild, partly = button.classList.contains('partly')
  let cols = 0, rows = 0, time = 0, last = 0, seen = false, request = 0
  const draw = () => { page.textContent = gearText(cols, rows, time / TURN * 2 * Math.PI, time / TUMBLE * 2 * Math.PI, partly).join('\n') }
  const frame = (now) => {
    request = requestAnimationFrame(frame)
    if (now - last < PACE) return
    time += Math.min(now - last, 200) / 1000
    last = now
    draw()
  }
  const update = () => {
    cancelAnimationFrame(request)
    if (seen && button.getAttribute('aria-pressed') === 'true') request = requestAnimationFrame(frame)
  }
  button.addEventListener('click', () => {
    button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'))
    update()
  })
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting
    update()
  }).observe(button)
  const pen = document.createElement('canvas').getContext('2d')
  new ResizeObserver(() => {
    const width = button.clientWidth, mark = Math.max(6.5, Math.min(10, width / 62))
    pen.font = `100px ${getComputedStyle(page).fontFamily}`
    cols = Math.floor(width / (pen.measureText('0').width / 100 * mark))
    rows = Math.floor(width / (mark * LEADING))
    page.style.setProperty('--mark', `${mark}px`)
    draw()
  }).observe(button)
}
