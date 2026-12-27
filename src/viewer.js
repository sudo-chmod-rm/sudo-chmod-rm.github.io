import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

const FOV = 28
const SECONDS = 6 // for the whole pull-apart
/** Lets the page respond between two heavy steps. */
const breathe = () => new Promise((done) => setTimeout(done))
export const calm = matchMedia('(prefers-reduced-motion: reduce)')

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
export const loadModel = (name) => loader.loadAsync(`${import.meta.env.BASE_URL}${name}.glb`)

/** Plain geometry in millimetres. */
export function plain(mesh) {
  const g = new THREE.BufferGeometry().setIndex(mesh.geometry.index)
  for (const name of ['position', 'normal']) {
    const from = mesh.geometry.attributes[name]
    const to = new THREE.BufferAttribute(new Float32Array(from.count * 3), 3)
    for (let i = 0; i < from.count; i++) to.setXYZ(i, from.getX(i), from.getY(i), from.getZ(i))
    g.setAttribute(name, to)
  }
  return g.applyMatrix4(mesh.matrix)
}

/**
 * Shows a z-up model that can be turned by hand and pulled apart. `state.goal` is 0 for together, 1 for apart.
 * What differs between models:
 *   look(name) -> material; shape(mesh, material) -> geometry
 *   plan(name, height, middle) -> { bolt } and whatever pose(plan, p) -> { offset, angle } needs
 *   drop(p): how far the ground sinks; radius(p, fit): what the camera has to fit, both in scene units
 *   scale: scene units per mm; from: where the camera starts; shade: strength of the shadow
 */
export async function showModel(canvas, gltf, state, { look, shape = plain, plan, pose, drop, radius, scale = 1, from, shade, turned = () => {} }) {
  await breathe()
  const ready = new Map() // parts that repeat share one geometry
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.shadowMap.enabled = true

  const scene = new THREE.Scene()
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture
  await breathe()
  scene.environmentIntensity = 0.75
  const key = new THREE.DirectionalLight('#fff4e6', 2.1)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.normalBias = 0.6
  key.shadow.radius = 9
  key.shadow.bias = -0.0005
  Object.assign(key.shadow.camera, { left: -700, right: 700, top: 700, bottom: -700, near: 100, far: 2600 })
  scene.add(key)

  const jig = new THREE.Group()
  jig.rotation.x = -Math.PI / 2 // the CAD file is z-up
  const box = new THREE.Box3().setFromObject(gltf.scene)
  const center = box.getCenter(new THREE.Vector3())
  const pieces = [...gltf.scene.children].map((node) => {
    const at = node.position.clone().sub(center)
    const middle = new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3()).sub(center)
    const name = node.name.replaceAll('_', ' '), material = look(name)
    node.traverse((o) => {
      if (!o.isMesh) return
      o.material = material
      if (!ready.has(o.geometry)) ready.set(o.geometry, shape(o, material))
      o.geometry = ready.get(o.geometry)
      o.position.set(0, 0, 0)
      o.quaternion.identity()
      o.scale.set(1, 1, 1)
      o.castShadow = o.receiveShadow = true
    })
    jig.add(node)
    return { node, at, seat: node.quaternion.clone(), plan: plan(name, node.position.z, middle) }
  })
  jig.scale.setScalar(scale)
  scene.add(jig)
  const height = box.getSize(new THREE.Vector3()).z * scale
  const ground = new THREE.Mesh(new THREE.CircleGeometry(1500, 48), new THREE.ShadowMaterial({ color: '#0a1230', opacity: shade }))
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)

  const camera = new THREE.PerspectiveCamera(FOV, 1, 50, 8000)
  camera.position.set(...from)
  const controls = new OrbitControls(camera, canvas)
  controls.enableZoom = controls.enablePan = false // the wheel keeps scrolling the page
  controls.minPolarAngle = 0.5
  controls.maxPolarAngle = 1.5 // stay above the ground
  controls.enableDamping = !calm.matches
  canvas.style.touchAction = 'pan-y' // sideways swipes turn the jig, vertical ones scroll

  // to a screen reader each model is a slider: how far it has been turned
  Object.assign(canvas, { role: 'slider', ariaValueMin: 0, ariaValueMax: 359 })
  const tell = () => {
    const degrees = (Math.round(-controls.getAzimuthalAngle() * THREE.MathUtils.RAD2DEG) + 360) % 360
    canvas.ariaValueNow = degrees
    canvas.ariaValueText = `Turned to ${degrees} degrees`
  }
  tell()

  const lift = new THREE.Vector3()
  const spin = new THREE.Quaternion(), axis = new THREE.Vector3()
  let p = 0, speed = 0, last = 0, hand = false, running = false
  const place = () => {
    for (const { node, at, seat, plan } of pieces) {
      const { offset, angle } = pose(plan, p)
      node.position.fromArray(offset).add(at)
      if (plan.bolt) node.quaternion.copy(seat).premultiply(spin.setFromAxisAngle(axis.fromArray(plan.bolt.axis), angle))
    }
    ground.position.y = -height / 2 - drop(p) - 1
  }
  const frameSize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.setViewOffset(w, h, 0, h * 0.05, w, h) // seen from above, the near end hangs low
    draw() // resizing blanks the canvas, so repaint before the browser shows it
    wake()
  }
  const frame = (now) => {
    const dt = Math.min((now - last) / 1000, 0.1)
    last = now
    const { goal } = state
    // speed builds and reverses gradually, so pressing the button halfway through stays smooth
    speed += ((goal ? 1 : -1) / SECONDS - speed) * (1 - Math.exp(-9 * dt))
    p = Math.min(Math.max(p + speed * dt, 0), 1)
    if (p === goal) speed = 0
    const moved = draw()
    if (!moved && p === goal) {
      running = false
      renderer.setAnimationLoop(null)
    }
  }
  const draw = () => {
    place()
    // more room than height lets the jig come closer
    const fit = Math.min(camera.aspect, 1 + Math.max(camera.aspect - 1, 0) * 0.5, 1.12)
    const distance = radius(p, fit) / Math.sin((FOV * Math.PI) / 360) / fit
    camera.position.setLength(distance)
    const moved = controls.update()
    // the light travels with the viewer, so no side turns dark
    key.position.copy(camera.position).setLength(900).add(lift.set(-300, 650, 0).applyAxisAngle(camera.up, controls.getAzimuthalAngle()))
    renderer.render(scene, camera)
    return moved
  }
  const wake = () => {
    if (running) return
    running = true
    last = performance.now()
    renderer.setAnimationLoop(frame)
  }

  controls.addEventListener('start', () => {
    hand = true
    wake()
  })
  controls.addEventListener('change', () => {
    wake()
    tell()
    if (hand) turned(camera) // only the jig being turned leads
  })
  canvas.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: 0.2, ArrowRight: -0.2 }[e.key]
    if (!step) return
    e.preventDefault()
    hand = true
    camera.position.applyAxisAngle(camera.up, step)
    wake()
  })
  await renderer.compileAsync(scene, camera) // in the background, where the browser can
  new ResizeObserver(frameSize).observe(canvas)
  frameSize()

  const follow = (from) => {
    hand = false
    camera.position.copy(from.position)
    wake()
  }
  const lost = new Promise((_, reject) => canvas.addEventListener('webglcontextlost', () => {
    renderer.setAnimationLoop(null)
    reject(new Error('WebGL context lost'))
  }))
  return { camera, wake, follow, lost }
}

/** The button that takes a model apart and puts it back. */
export function pullApart(button, state, [apart, together], wake) {
  button.addEventListener('click', () => {
    state.goal = state.goal ? 0 : 1
    button.textContent = state.goal ? together : apart
    wake()
  })
}
