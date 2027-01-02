import {
  Box3,
  Color,
  Fog,
  DirectionalLight,
  HemisphereLight,
  OrthographicCamera,
  Scene,
  WebGLRenderer,
  PlaneGeometry,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  Vector3,
} from 'three'
import type { QuadrupedRecipe } from './dimensions'
import { loadBiped, readRecipe, type Action } from './character'

export function proof() {
  const scene = new Scene()
  const renderer = new WebGLRenderer({ antialias: true })
  renderer.setSize(600, 720, false)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const camera = new OrthographicCamera(-0.75, 0.75, 0.9, -0.9, 0.1, 25)
  const key = new DirectionalLight('#ffebcc', 2.7)
  key.position.set(-3, 5, 3)
  key.castShadow = true
  Object.assign(key.shadow.camera, { left: -1.2, right: 1.2, bottom: -1.2, top: 1.2, near: 0.5, far: 10 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -0.0002
  key.shadow.normalBias = 0.003
  key.shadow.radius = 5
  key.shadow.mapSize.set(1024, 1024)
  const rim = new DirectionalLight('#ffd6a2', 2)
  rim.position.set(1, 3, -4)
  const floor = new Mesh(new PlaneGeometry(20, 20), new MeshStandardMaterial({ color: '#71847d' }))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.background = new Color('#243130')
  scene.fog = new Fog(0x243130, 6, 11)
  scene.add(floor, key, rim, new HemisphereLight('#fff8e9', '#c1ae99', 1.5))
  const canvas = document.createElement('canvas')
  canvas.id = 'proof'
  canvas.width = 1200
  canvas.height = 800
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#151e1d'
  ctx.fillRect(0, 0, 1200, 800)
  ctx.fillStyle = '#e9d6b1'
  ctx.font = '18px system-ui'
  function finish() {
    renderer.dispose()
    document.body.className = 'proof'
    document.body.replaceChildren(canvas)
    document.body.dataset.ready = 'true'
  }
  return { scene, renderer, camera, ctx, finish }
}

export async function terrierSheet(recipe: QuadrupedRecipe) {
  const { loadTerrier, terrierPose } = await import('./quadruped-view')
  const { bind } = await loadTerrier(recipe)
  const actor = bind(recipe)
  const { scene, renderer, camera, ctx, finish } = proof()
  scene.add(actor.model)
  function view(index: number, label: string, angle: number, action = 'rest', ms = 0) {
    actor.model.rotation.y = angle
    actor.pose(terrierPose(action, ms))
    actor.model.updateMatrixWorld(true)
    const bounds = new Box3().setFromObject(label === 'Face' ? actor.head : actor.model, true)
    const center = bounds.getCenter(new Vector3())
    const size = bounds.getSize(new Vector3())
    camera.zoom = 0.83 * Math.min(1.5 / size.x, 1.8 / size.y)
    camera.position.copy(center).add(new Vector3(0, 0.45, 5))
    camera.lookAt(center)
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
    const x = (index % 4) * 300
    const y = Math.floor(index / 4) * 400
    ctx.drawImage(renderer.domElement, x, y, 300, 360)
    ctx.fillText(label, x + 14, y + 386)
  }
  view(0, 'Front', 0)
  view(1, 'Profile', Math.PI / 2)
  view(2, 'Three-quarter', -0.68)
  view(3, 'Back', Math.PI)
  view(4, 'Face', 0)
  view(5, 'Stride', 1.1, 'walk', 250)
  view(6, 'Sit', -0.86, 'sit')
  view(7, 'Beg', 0.65, 'beg', 250)
  finish()
}

export async function sheet(compare: boolean, selection: ReturnType<typeof readRecipe>) {
  const recipe = selection
  const actor = await loadBiped({ propActions: recipe.head === 'bartender-face', fullWardrobe: true })
  const { scene, renderer, camera, ctx, finish } = proof()
  scene.add(actor.model)
  function view(label: string, x: number, y: number, angle: number, action: Action = 'rest', zoom = 1) {
    actor.model.rotation.y = angle
    actor.pose(0, action, recipe)
    const focus = actor.head.getWorldPosition(new Vector3())
    const height = zoom > 1 ? focus.y + 0.11 : 0.76
    camera.zoom = zoom
    camera.position.set(0, height + 0.23, 5)
    camera.lookAt(0, height, 0)
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
    ctx.drawImage(renderer.domElement, x, y, 300, 360)
    ctx.fillText(label, x + 14, y + 386)
  }
  if (compare) {
    const source = new Image()
    source.src = new URL('../art/reference.png', import.meta.url).href
    await source.decode()
    ctx.drawImage(source, 0, 0, 800, 451)
    ctx.fillText('Original cast', 20, 484)
    view(recipe.id, 875, 32, 0)
    ctx.font = '17px system-ui'
    const columns = [
      'Original courier',
      'Current face',
      recipe.parcel ? 'Parcel grip' : 'Cuff clearance',
      'Side profile',
    ]
    ctx.drawImage(
      source,
      (532 * source.width) / 800,
      (102 * source.height) / 451,
      (110 * source.width) / 800,
      (90 * source.height) / 451,
      0,
      513,
      300,
      246,
    )
    function detail(column: number, angle: number, action: Action, y: number, zoom: number) {
      actor.model.rotation.y = angle
      actor.pose(0, action, recipe)
      camera.zoom = zoom
      camera.position.set(0, y + 0.23, 5)
      camera.lookAt(0, y, 0)
      camera.updateProjectionMatrix()
      renderer.render(scene, camera)
      ctx.drawImage(renderer.domElement, 0, 114, 600, 492, column * 300, 513, 300, 246)
    }
    const offset = (recipe.legScale - 1) * 0.48
    detail(1, 0, 'rest', 1.22 + offset, 2.5)
    detail(2, -0.5, recipe.parcel ? 'offer' : 'rest', (recipe.parcel ? 0.92 : 0.72) + offset, 1.95)
    detail(3, Math.PI / 2, 'rest', 0.94 + offset, 1.26)
    columns.forEach((title, i) => ctx.fillText(title, i * 300 + 14, 786))
  } else {
    view('Front', 0, 0, 0)
    view('Profile', 300, 0, Math.PI / 2)
    view('Three-quarter', 600, 0, -0.68)
    view('Back', 900, 0, Math.PI)
    view('Face', 0, 400, 0, 'rest', 2.18)
    view('Stride', 300, 400, 0.64, 'walk')
    view('Bow', 600, 400, -0.52, 'bow')
    view('Grip', 900, 400, 0.3, 'offer')
  }
  finish()
}
