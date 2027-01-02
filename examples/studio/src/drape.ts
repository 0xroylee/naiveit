import { type BufferGeometry, DoubleSide, MathUtils, Mesh, type Object3D, Vector3 } from 'three'
import type { BuildSizes } from './build'

// Sculta bind heights, in metres. Both garments share the courier's pelvis.
const pelvisY = 0.575
const hipY = 0.565
const kneeY = 0.325
const { lerp, smoothstep } = MathUtils

export function bindDrape(model: Object3D, cloth: Object3D, long: boolean) {
  // Keep these meshes together, outside the static torso reshape.
  model.getObjectByName('pelvis')!.add(cloth)
  cloth.position.setScalar(0)
  const panels = cloth.children.map((mesh) => {
    if (!(mesh instanceof Mesh)) throw Error('Expected a direct mesh under drape')
    // The reverse of the open hem is visible when seated.
    mesh.material.side = DoubleSide
    mesh.position.setScalar(0)
    const geometry = mesh.geometry
    const position = geometry.getAttribute('position')
    // A loft is solid in the GLB. The flat end caps span both legs and cut
    // through the trim in a stride. Keep only the sides of each cloth tube.
    const indices: number[] = []
    const index = geometry.index
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      const a = index ? index.getX(i) : i
      const b = index ? index.getX(i + 1) : i + 1
      const c = index ? index.getX(i + 2) : i + 2
      if (position.getY(a) !== position.getY(b) || position.getY(a) !== position.getY(c))
        indices.push(a, b, c)
    }
    geometry.setIndex(indices)
    // Always seek from the carving. The hem and border share the same weights.
    const rest = Array.from({ length: position.count }, (_, i) => {
      const x = position.getX(i)
      const y = position.getY(i)
      const z = position.getZ(i)
      return {
        x,
        y,
        z,
        left: smoothstep(x, -0.04, 0.04),
        waist: smoothstep(y, 0.486, 0.628),
        shin: long ? 1 - smoothstep(y, 0.22, 0.43) : 0,
        ankle: 1 - smoothstep(y, 0.17, 0.27),
      }
    })
    return { geometry, position, rest }
  })
  const sizes = { girth: 1, build: 0, shoulders: 1 }
  type Panels = typeof panels
  type Sizes = typeof sizes
  const deform = fitter(model, panels, sizes)
  function fit(settings?: BuildSizes & { build?: number }) {
    if (settings) {
      sizes.build = settings.build ?? 0
      sizes.shoulders = Math.max(1, settings.shoulderScale)
      sizes.girth = lerp(settings.legScale, 1.5, sizes.build)
    }
    deform()
  }

  // A Three.js clone shares all geometry. Copy just the moving cloth, retaining
  // the original carving weights even when the source is already posed.
  function bindClone(copy: Object3D) {
    const meshes = new Map<BufferGeometry, Mesh>()
    copy.traverse((node) => {
      if (node instanceof Mesh) meshes.set(node.geometry, node)
    })
    const independent = panels.map(({ geometry: shared, rest }) => {
      const mesh = meshes.get(shared)
      if (!mesh || copy === model) throw Error('Expected a fresh clone of the posed biped')
      const geometry = shared.clone()
      mesh.geometry = geometry
      return { geometry, position: geometry.getAttribute('position'), rest }
    })
    return {
      fit: fitter(copy, independent, { ...sizes }),
      dispose: () => independent.forEach(({ geometry }) => geometry.dispose()),
    }
  }
  return { fit, bindClone }

  function fitter(root: Object3D, surfaces: Panels, dimensions: Sizes) {
    const torso = root.getObjectByName('torso')!
    const legs = ['R', 'L'].map((side) => ({
      hip: root.getObjectByName('hip' + side)!,
      knee: root.getObjectByName('knee' + side)!,
      point: new Vector3(),
    }))
    const waist = new Vector3()
    const lower = new Vector3()
    const point = new Vector3()
    return () => {
      const { girth, build, shoulders } = dimensions
      for (const { geometry, position, rest } of surfaces) {
        for (let i = 0; i < rest.length; i++) {
          const v = rest[i]
          // Follow each thigh to the knee and each shin to the ankle. Blend
          // across the front so a stride never tears an opening down the centre.
          for (const { hip, knee, point: leg } of legs) {
            const length = hip.scale.y
            // A knee-length tunic slides up the back of the bent thigh.
            const tuck = long ? 0 : smoothstep(-v.z, -0.04, 0.05) * smoothstep(knee.rotation.x, 0.6, 1.57)
            const lift = tuck * 0.082 * (1 - smoothstep(v.y, 0.35, 0.49))
            leg.set(0, (v.y + lift - hipY) * length, v.z * girth * (1 - 0.24 * tuck))
            if (v.shin) {
              lower.set(0, (v.y - kneeY) * length, v.z * girth).applyQuaternion(knee.quaternion)
              lower.addScaledVector(knee.position, length)
              leg.lerp(lower, v.shin)
            }
            leg.applyQuaternion(hip.quaternion)
            // Let the sari fall vertically over each shoe. At a high Build
            // the shins shorten while the shoes get taller.
            if (v.ankle) {
              lower.set(0, (v.y - kneeY) * length, 0).applyQuaternion(knee.quaternion)
              lower.addScaledVector(knee.position, length).applyQuaternion(hip.quaternion)
              lower.y += 0.018 * build
              lower.z += v.z * girth
              leg.lerp(lower, v.ankle)
            }
            leg.x += v.x * girth
            leg.y += hip.position.y
            leg.z += hip.position.z
          }
          point.lerpVectors(legs[0].point, legs[1].point, v.left)
          if (v.waist) {
            const depth = v.z > 0 ? 1.2 : 0.3
            waist.set(
              v.x * shoulders * (1 + 0.65 * build),
              v.y - pelvisY + 0.045 * build,
              v.z * (1 + depth * build),
            )
            point.lerp(waist.applyQuaternion(torso.quaternion), v.waist)
          }
          position.setXYZ(i, point.x, point.y, point.z)
        }
        position.needsUpdate = true
        geometry.computeVertexNormals()
        geometry.computeBoundingSphere()
        geometry.computeBoundingBox()
      }
    }
  }
}
