// The divider between V1 and V2. Positions are the share of the width V1 gets.
const MIN = 0.28, MAX = 0.72, MIDDLE = 0.5
const HOLD = 0.045 // how far past the middle the pointer must pull before the divider lets go
const CATCH_UP = 0.1 // and where it is back under the pointer
const STEP = 0.04

const clamp = (at) => Math.min(Math.max(at, MIN), MAX)

/** The divider stops at the middle until it is pulled through, then catches up with the pointer. */
export function resist(at) {
  const off = at - MIDDLE, pull = Math.abs(off)
  if (pull <= HOLD) return MIDDLE
  if (pull >= CATCH_UP) return clamp(at)
  return MIDDLE + Math.sign(off) * CATCH_UP * (pull - HOLD) / (CATCH_UP - HOLD)
}

/** Where the divider comes to rest: close to the middle means the middle. */
export const settle = (at) => (Math.abs(at - MIDDLE) < 0.025 ? MIDDLE : clamp(at))

/** Splits text into letters that can drop away, last one first. Screen readers keep the whole text. */
function loosen(el) {
  const text = el.textContent, letters = []
  const shown = Object.assign(document.createElement('span'), { ariaHidden: 'true' })
  for (const word of text.split(/( )/)) {
    if (word === ' ') {
      shown.append(' ')
      continue
    }
    const whole = Object.assign(document.createElement('span'), { className: 'word' })
    for (const letter of word) letters.push(whole.appendChild(Object.assign(document.createElement('span'), { className: 'letter', textContent: letter })))
    shown.append(whole)
  }
  letters.forEach((letter, i) => {
    letter.style.setProperty('--wait', (1 - i / letters.length).toFixed(3))
    letter.style.setProperty('--tip', `${((i * 47) % 100) - 50}deg`)
  })
  el.replaceChildren(Object.assign(document.createElement('span'), { className: 'spoken', textContent: text }), shown)
}

export function startSplit(row) {
  row.querySelectorAll('.loose').forEach(loosen)
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const figures = row.querySelectorAll('figure')
  const bar = row.querySelector('[role=separator]')
  let at = MIDDLE, grip = 0, gliding = 0

  const move = (to) => {
    at = to
    row.style.setProperty('--left', `${at}fr`)
    row.style.setProperty('--right', `${1 - at}fr`)
    row.style.setProperty('--grow', 1 + 0.2 * Math.abs(at - MIDDLE) / (MAX - MIDDLE))
    // the shrinking side loses its text well before the space runs out
    figures.forEach((figure, i) => {
      const squeeze = i ? at - MIDDLE : MIDDLE - at
      figure.style.setProperty('--gone', Math.min(Math.max(squeeze / 0.12, 0), 1))
    })
    bar.setAttribute('aria-valuenow', Math.round(at * 100))
    bar.setAttribute('aria-valuetext', at === MIDDLE ? 'Same size' : `${at > MIDDLE ? 'V1' : 'V2'} larger`)
  }
  const glide = (to) => {
    cancelAnimationFrame(gliding)
    if (calm.matches) return move(to)
    const from = at, start = performance.now(), ms = 120 + 900 * Math.abs(to - from)
    const frame = (now) => {
      const t = Math.min(Math.max((now - start) / ms, 0), 1)
      move(t < 1 ? from + (to - from) * (1 - (1 - t) ** 3) : to)
      if (t < 1) gliding = requestAnimationFrame(frame)
    }
    gliding = requestAnimationFrame(frame)
  }
  const pointed = (e) => {
    const { left, width } = row.getBoundingClientRect()
    return (e.clientX - left) / width
  }

  bar.addEventListener('pointerdown', (e) => {
    if (e.button) return
    cancelAnimationFrame(gliding)
    bar.setPointerCapture(e.pointerId)
    grip = pointed(e) - at // hold it where it was grabbed
  })
  bar.addEventListener('pointermove', (e) => {
    if (bar.hasPointerCapture(e.pointerId)) move(resist(pointed(e) - grip))
  })
  bar.addEventListener('lostpointercapture', () => glide(settle(at)))
  bar.addEventListener('dblclick', () => glide(MIDDLE))
  bar.addEventListener('keydown', (e) => {
    const to = { ArrowLeft: at - STEP, ArrowRight: at + STEP, Home: MIN, End: MAX, Enter: MIDDLE }[e.key]
    if (to === undefined) return
    e.preventDefault()
    glide(settle(to))
  })
}
