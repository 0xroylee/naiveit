import { expect, spyOn, test } from 'bun:test'
import {
  BoxGeometry,
  DataTexture,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Vector3,
} from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { createWorld } from '../src/world'
import { chase } from '../src/world/camera'
import { type Cue, passenger, radius, ringRadius, sign } from '../src/world/markers'
import { lanes, road } from '../src/world/road'

for (const [width, height] of [
  [390, 844],
  [320, 568],
  [1280, 720],
]) {
  test(`bends keep signs and rings in frame without hiding the waiting faces at ${width} × ${height}`, () => {
    const camera = new PerspectiveCamera()
    const project = (v: Vector3) => {
      v.project(camera)
      return { x: ((1 + v.x) * width) / 2, y: ((1 - v.y) * height) / 2 }
    }
    function disc(center: Vector3, size: number) {
      const rim = new Vector3(size, 0, 0).applyQuaternion(camera.quaternion).add(center)
      const point = project(center)
      return { ...point, r: project(rim).x - point.x }
    }
    let margin = Infinity
    let diameter = Infinity
    let clearance = Infinity
    function checkEdge({ x, y }: { x: number; y: number }, r = 0) {
      margin = Math.min(margin, x - r, width - x - r, y - r, height - y - r)
    }
    for (let beat = 0; beat < 32; beat += 0.25) {
      const path = road(beat)
      chase(camera, width, height, path.bend)
      for (const lane of lanes) {
        for (let msAhead = -100; msAhead <= 900; msAhead += 50) {
          const cue: Cue = { lane, msAhead }
          const marker = disc(new Vector3().copy(sign(path, cue)), radius)
          checkEdge(marker, marker.r)
          diameter = Math.min(diameter, marker.r * 2)
          const { x, z } = path.place(lane, msAhead)
          const ring = ringRadius(msAhead / path.beatMs)
          for (let i = 0; i < 24; i++) {
            const a = (i * Math.PI) / 12
            checkEdge(project(new Vector3(x + ring * Math.cos(a), 0.055, z + ring * Math.sin(a))))
          }

          // Conservative standing head volume. For animals check the trunk as
          // well, since the first chase view hid everything but the horns.
          const actor = passenger(path, cue)
          const center = new Vector3().copy(actor)
          center.y = lane === 'horn' ? 0.7 : 1.4
          const face = disc(center, 0.4)
          checkEdge(face, face.r)
          clearance = Math.min(
            clearance,
            Math.hypot(marker.x - face.x, marker.y - face.y) - marker.r - face.r,
          )
        }
      }
    }
    expect(margin).toBeGreaterThan(0)
    expect(diameter).toBeGreaterThan(27)
    expect(clearance).toBeGreaterThan(0)
  })
}

test('swapping a tree keeps its baked paint and branch height on every bend', async () => {
  const bark = new DataTexture(new Uint8Array([92, 51, 12, 255]), 1, 1)
  const load = async (path: string) => {
    const scene = new Group()
    const branch = new Group()
    branch.position.y = 2
    const map = path === 'world/tree' ? bark : new DataTexture()
    const part = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map }))
    part.position.y = 1
    branch.add(part)
    scene.add(branch)
    return { scene } as GLTF
  }
  const release = spyOn(bark, 'dispose')
  try {
    const world = await createWorld(load)
    try {
      for (const beat of [0, 8, 24]) {
        world.update(390, 844, beat, [])
        let seen = 0
        world.scene.traverseVisible((mesh) => {
          if (!(mesh instanceof InstancedMesh) || mesh.material.map !== bark) return
          const transform = new Matrix4()
          for (let i = 0; i < mesh.count; i++) {
            mesh.getMatrixAt(i, transform)
            const height = new Vector3().setFromMatrixPosition(transform).y
            const size = new Vector3().setFromMatrixScale(transform).y
            expect(height).toBeCloseTo(3 * size - 0.1)
            seen++
          }
        })
        expect(seen).toBeGreaterThan(0)
      }
    } finally {
      world.dispose()
    }
    expect(release).toHaveBeenCalledTimes(1)
  } finally {
    release.mockRestore()
  }
})
