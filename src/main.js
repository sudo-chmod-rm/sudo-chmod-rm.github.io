import { startSpectrum } from './spectrum.js'
import { startParts } from './parts.js'

startSpectrum(document.querySelector('.spectrum'))

const root = document.documentElement
if (root.classList.contains('live')) {
  import('./gears.js')
    .then(({ startGears }) => startGears(document.querySelector('#gears'), document.querySelector('#turn')))
    .catch((error) => {
      console.error(error)
      root.classList.remove('live') // fall back to the still picture
    })

  // each 3D model loads when its section is about to come into view
  const whenNear = (model, start) => new IntersectionObserver(([entry], watcher) => {
    if (!entry.isIntersecting) return
    watcher.disconnect()
    start().catch((error) => {
      console.error(error)
      model.classList.add('off') // the photos below still show it
    })
  }, { rootMargin: '900px' }).observe(model)
  const gearbox = document.querySelector('#gearbox'), tools = document.querySelector('#tools'), jig = document.querySelector('#jig')
  whenNear(gearbox, () => import('./gearbox.js').then(({ startGearbox }) => startGearbox(gearbox)))
  whenNear(tools, () => import('./tools.js').then(({ startTools }) => startTools(tools)))
  whenNear(jig, () => import('./guillotine.js').then(({ startGuillotine }) => startGuillotine(jig)))
}

startParts(document)
