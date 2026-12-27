import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import measured from './gears.json'
import { RPM, angles, layout } from './train.js'

const FOV = 24
const COAST = 2.2 // how quickly a released train slows, per second
const FASTEST = 45 // input shaft, rad/s after release

export async function startGears(canvas, button) {
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.shadowMap.enabled = true

  const scene = new THREE.Scene()
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.42
  const key = new THREE.DirectionalLight('#fff', 1.75)
  key.position.set(-300, 330, 190)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.bias = -0.0006
  key.shadow.normalBias = 0.4
  Object.assign(key.shadow.camera, { left: -220, right: 220, top: 220, bottom: -220, near: 10, far: 900 })
  scene.add(key)

  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${import.meta.env.BASE_URL}gears.glb`)
  const steel = new THREE.MeshStandardMaterial({ color: '#8f9dc9', roughness: 0.4 })
  const train = new THREE.Group()
  const plan = layout(measured)
  const handles = [] // plain discs standing in for the gears when finding what the pointer is on
  const shafts = plan.map(({ x, y, gears }, k) => {
    const shaft = new THREE.Group()
    shaft.position.set(x, y, 0)
    for (const { name, z } of gears) {
      const { bore, width, radius } = measured[name]
      // gears further back are bluer, so white teeth stay readable against white gears
      const paint = new THREE.MeshStandardMaterial({ color: new THREE.Color('#a9bbf2').lerp(new THREE.Color('#ffffff'), z / plan[4].gears[0].z), roughness: 0.6 })
      const gear = gltf.scene.getObjectByName(name)
      gear.position.z = z
      gear.traverse((o) => o.isMesh && (o.material = paint))
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(bore * 0.97, bore * 0.97, width + 6, 48), steel)
      rod.rotation.x = Math.PI / 2
      rod.position.z = z
      shaft.add(gear, rod)
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 40).rotateX(Math.PI / 2))
      handle.position.set(x, y, z)
      handle.userData.shaft = k
      handles.push(handle)
    }
    shaft.traverse((o) => { o.castShadow = o.receiveShadow = true })
    train.add(shaft)
    return shaft
  })
  const center = new THREE.Box3().setFromObject(train).getCenter(new THREE.Vector3())
  train.position.copy(center).negate()
  const discs = new THREE.Group().add(...handles)
  discs.position.copy(train.position)
  discs.visible = false
  const pivot = new THREE.Group().add(train, discs)
  scene.add(pivot)

  const camera = new THREE.PerspectiveCamera(FOV, 1, 10, 4000)
  let input = 0 // angle of the first shaft
  let speed = 0
  let grabbed = null
  let last = 0
  let running = false

  const draw = () => {
    angles(input, measured).forEach((angle, k) => { shafts[k].rotation.z = angle })
    renderer.render(scene, camera)
  }

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h) return
    const phone = w < 704
    pivot.rotation.set(-0.3, -0.42, phone ? -0.62 : 0)
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    // wide: the train runs off the lower right corner; phone: it fills its own band
    const across = phone ? 250 : Math.max(345, 235 * camera.aspect)
    camera.position.z = across / camera.aspect / 2 / Math.tan((FOV * Math.PI) / 360)
    // keep clear of the button: up on squarer windows, right on small wide ones
    const square = camera.aspect < 1.5
    const right = !square && w < 1400 ? 0.19 : 0.155
    camera.setViewOffset(w, h, phone ? 0 : -w * right, phone ? 0 : -h * (square ? 0.04 : 0.15), w, h)
    camera.updateProjectionMatrix()
    scene.updateMatrixWorld()
    draw()
  }

  const frame = (now) => {
    const dt = Math.min((now - last) / 1000, 0.1)
    last = now
    if (!grabbed) {
      input += speed * dt
      speed *= Math.exp(-COAST * dt)
    }
    draw()
    if (!grabbed && Math.abs(speed) < 0.02) {
      running = false
      renderer.setAnimationLoop(null)
    }
  }
  const run = () => {
    if (running) return
    running = true
    last = performance.now()
    renderer.setAnimationLoop(frame)
  }

  const ray = new THREE.Raycaster()
  const aim = (e) => {
    const box = canvas.getBoundingClientRect()
    ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera)
  }
  const find = (e) => { aim(e); return ray.intersectObjects(handles, false)[0] }
  // direction from the grabbed shaft to the pointer, measured in the plane of the gear face
  const bearing = (e) => {
    aim(e)
    const from = train.worldToLocal(ray.ray.origin.clone())
    const to = train.worldToLocal(ray.ray.at(1000, new THREE.Vector3())).sub(from)
    const p = from.addScaledVector(to, (grabbed.z - from.z) / to.z)
    return Math.atan2(p.y - plan[grabbed.shaft].y, p.x - plan[grabbed.shaft].x)
  }

  canvas.addEventListener('pointerdown', (e) => {
    const hit = find(e)
    if (!hit || e.button) return
    grabbed = { shaft: hit.object.userData.shaft, z: train.worldToLocal(hit.point.clone()).z, time: e.timeStamp }
    grabbed.angle = bearing(e)
    speed = 0
    canvas.setPointerCapture(e.pointerId)
    canvas.style.cursor = 'grabbing'
    run()
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!grabbed) {
      canvas.style.cursor = find(e) ? 'grab' : ''
      return
    }
    const angle = bearing(e)
    const moved = Math.atan2(Math.sin(angle - grabbed.angle), Math.cos(angle - grabbed.angle))
    // each mesh reverses direction, so odd shafts turn against the first one
    const turned = moved * (RPM[0] / RPM[grabbed.shaft]) * (grabbed.shaft % 2 ? -1 : 1)
    input += turned
    speed = THREE.MathUtils.lerp(speed, turned / Math.max((e.timeStamp - grabbed.time) / 1000, 0.004), 0.35)
    grabbed.angle = angle
    grabbed.time = e.timeStamp
  })
  const release = (e) => {
    if (!grabbed) return
    const held = e.timeStamp - grabbed.time > 80
    speed = held || still.matches ? 0 : THREE.MathUtils.clamp(speed, -FASTEST, FASTEST)
    grabbed = null
    canvas.style.cursor = ''
  }
  canvas.addEventListener('pointerup', release)
  canvas.addEventListener('pointercancel', release)
  button.addEventListener('click', () => { speed = still.matches ? 4 : 26; run() })

  new ResizeObserver(resize).observe(canvas)
  resize()
  if (!still.matches) { speed = 14; run() } // one short spin on arrival

  return new Promise((_, reject) => canvas.addEventListener('webglcontextlost', () => {
    renderer.setAnimationLoop(null)
    reject(new Error('WebGL context lost'))
  }))
}
