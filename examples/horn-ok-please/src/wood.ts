import { MeshStandardMaterial, type BufferGeometry, type Mesh, type Object3D } from 'three'
import { carve, pigment, surface } from '../../studio/src/browser-sculpt'

function sculpt(mesh: Mesh) {
  const raw = mesh.geometry
  mesh.geometry = carve(mesh.name, surface(mesh), 'carved-wood')
  raw.dispose()
}

// Use the same sculpt as Studio export, directly on the live joint tree.
// A GLB round trip would discard the drape weights and hidden rig controls.
export function wood() {
  const grain = typeof document === 'undefined' ? null : pigment('carved-wood')
  const material = new MeshStandardMaterial({ ...grain, vertexColors: true, roughness: 0.84 })
  function puppet(root: Object3D) {
    const originals = new Set<MeshStandardMaterial>()
    root.traverseVisible((part) => {
      const mesh = part as Mesh<BufferGeometry, MeshStandardMaterial>
      // Moving hemlines need their original vertices for the leg fitter.
      if (!mesh.isMesh || mesh.parent?.name === 'drape') return
      sculpt(mesh)
      originals.add(mesh.material)
      mesh.material = material
    })
    for (const old of originals) old.dispose()
  }
  function dispose() {
    grain?.map.dispose()
    grain?.normalMap.dispose()
  }
  return { material, sculpt, puppet, dispose }
}
