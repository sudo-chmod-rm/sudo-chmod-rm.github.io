// assets/gears/*.stl -> public/gears.glb (compressed) + src/gears.json (measurements)
import { writeFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { TEETH } from '../src/train.js'
import { loadGear } from './load-gear.mjs'

const out = fileURLToPath(new URL('../public/gears.glb', import.meta.url))
const doc = new Document()
const buffer = doc.createBuffer()
const scene = doc.createScene()
const measured = {}

for (const name of Object.keys(TEETH)) {
  const { geometry, ...m } = loadGear(name)
  measured[name] = m
  geometry.deleteAttribute('normal')
  const g = mergeVertices(toCreasedNormals(geometry, 0.5))
  const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', accessor('VEC3', g.attributes.position.array))
    .setAttribute('NORMAL', accessor('VEC3', g.attributes.normal.array))
    .setIndices(accessor('SCALAR', new Uint16Array(g.index.array)))
  // the page scales and places gears by this outer node; compression rewrites the inner one
  scene.addChild(doc.createNode(name).addChild(doc.createNode().setMesh(doc.createMesh(name).addPrimitive(prim))))
}

await MeshoptEncoder.ready
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high' }))
await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(out, doc)
writeFileSync(new URL('../src/gears.json', import.meta.url), JSON.stringify(measured, null, 2) + '\n')
console.log(`gears.glb ${(statSync(out).size / 1024).toFixed(0)} KB`)
