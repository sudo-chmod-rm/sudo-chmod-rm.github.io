// SolidWorks mesh export -> public/<name>.glb. Usage: node scripts/build-guillotine.mjs mesh.json guillotine-v2
// mesh.json: { parts: { name: [x, y, z, …] }, instances: [{ part, m }] }; mm, with m in SolidWorks MathTransform order.
import { readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { BufferAttribute, BufferGeometry } from 'three'
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

const HARDWARE = /Washer|Screw|Nut|Bearing/ // supplier models with far more triangles than the page needs
const { parts, instances } = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const out = fileURLToPath(new URL(`../public/${process.argv[3]}.glb`, import.meta.url))
const doc = new Document()
const buffer = doc.createBuffer()
const scene = doc.createScene()
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])

const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
const meshes = Object.fromEntries(Object.entries(parts).map(([name, points]) => {
  let g = mergeVertices(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(points), 3)), 0.002)
  if (HARDWARE.test(name)) {
    const [index] = MeshoptSimplifier.simplify(new Uint32Array(g.index.array), g.attributes.position.array, 3, 4500, 0.02)
    g.setIndex(new BufferAttribute(index, 1))
  }
  g = mergeVertices(toCreasedNormals(g, 0.6))
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', accessor('VEC3', g.attributes.position.array))
    .setAttribute('NORMAL', accessor('VEC3', g.attributes.normal.array))
    .setIndices(accessor('SCALAR', new Uint16Array(g.index.array)))
  console.log(name, points.length / 9, '->', g.index.count / 3)
  return [name, doc.createMesh(name).addPrimitive(prim)]
}))

for (const { part, m } of instances) {
  scene.addChild(doc.createNode(part)
    .setMatrix([m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, m[9] * 1000, m[10] * 1000, m[11] * 1000, 1])
    .addChild(doc.createNode().setMesh(meshes[part])))
}
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high' }))
await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(out, doc)
console.log(`${process.argv[3]}.glb ${(statSync(out).size / 1024).toFixed(0)} KB, ${instances.length} parts`)
