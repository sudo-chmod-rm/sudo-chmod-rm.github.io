import data from './spectrum.json' with { type: 'json' } // dB relative to the peak, one value per Hz from 15 to 400

const FIRST = 15
const FLOOR = 60 // dB from top to bottom of the plot, as in the SVG viewBox

/** Where a key moves the reading, or undefined for other keys. */
export function stepTo(key, i, last) {
  const to = { ArrowLeft: i - 1, ArrowDown: i - 1, ArrowRight: i + 1, ArrowUp: i + 1, PageDown: i - 25, PageUp: i + 25, Home: 0, End: last }[key]
  return to === undefined ? undefined : Math.min(Math.max(to, 0), last)
}

export function startSpectrum(root) {
  const plot = root.querySelector('#plot')
  const reading = root.querySelector('#reading')
  const cursor = root.querySelector('#cursor')
  const play = root.querySelector('#play')
  const runs = [...root.querySelectorAll('[data-run]')]
  const audio = new Audio()
  audio.preload = 'none'
  let run, at

  const read = (i) => {
    at = i
    const hz = i + FIRST, text = `${hz} Hz, ${data[run][i].toFixed(1).replace('-', '−')} dB`
    cursor.style.left = `${(i / (data[run].length - 1)) * 100}%`
    plot.ariaValueNow = hz
    plot.ariaValueText = text
    return text
  }
  const point = (i) => {
    reading.textContent = read(i)
    cursor.hidden = false
  }
  const strongest = () => {
    read(data[run].indexOf(0))
    reading.textContent = `Strongest at ${at + FIRST} Hz`
    cursor.hidden = true
  }
  const stopped = () => { play.textContent = 'Play the recording' }
  const show = (name) => {
    run = name
    root.querySelector('#curve').setAttribute('d', data[run].map((db, i) => `${i ? 'L' : 'M'}${i} ${Math.min(-db, FLOOR)}`).join(''))
    runs.forEach((b) => b.setAttribute('aria-pressed', b.dataset.run === run))
    audio.pause()
    audio.src = `${import.meta.env.BASE_URL}engine-${run}.aac`
    strongest()
  }

  runs.forEach((b) => b.addEventListener('click', () => show(b.dataset.run)))
  play.addEventListener('click', () => {
    if (!audio.paused) return audio.pause()
    play.textContent = 'Stop'
    audio.currentTime = 0
    audio.play().catch((error) => {
      if (error.name !== 'AbortError') play.textContent = 'Recording did not load. Try again'
    })
  })
  audio.addEventListener('pause', stopped)

  plot.addEventListener('pointermove', (e) => {
    const box = plot.getBoundingClientRect()
    point(Math.max(0, Math.min(data[run].length - 1, Math.round(((e.clientX - box.left) / box.width) * (data[run].length - 1)))))
  })
  plot.addEventListener('pointerleave', strongest)
  plot.ariaValueMin = FIRST
  plot.ariaValueMax = FIRST + data.idle.length - 1
  plot.addEventListener('keydown', (e) => {
    const to = stepTo(e.key, at, data[run].length - 1)
    if (to === undefined || e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault()
    point(to)
  })
  // the slider speaks its own value, so the reading stays quiet meanwhile
  plot.addEventListener('focus', () => { reading.ariaLive = 'off' })
  plot.addEventListener('blur', () => { strongest(); reading.ariaLive = 'polite' })
  show('idle')
}
