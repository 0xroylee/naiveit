import type { PerspectiveCamera } from 'three'

export function chase(camera: PerspectiveCamera, width: number, height: number, bend: number) {
  const wide = width > height
  camera.aspect = width / height
  camera.fov = wide ? 62 : camera.aspect < 0.51 ? 78 : 70
  camera.updateProjectionMatrix()
  camera.position.set(-bend * 0.45, 8, 10)
  camera.lookAt(0, 0, 10 - 8 / Math.tan(((wide ? 29 : 25) * Math.PI) / 180))
  camera.rotateZ(-bend * 0.058)
  camera.updateMatrixWorld()
}
