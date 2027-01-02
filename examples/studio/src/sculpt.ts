import { Mesh, type Object3D } from 'three'
import { loadBiped, readRecipe, type loadPart } from './character'
import { isQuadruped } from './dimensions'
import { isStyle, styles, styleLabels } from './styles'
import { browserSculpt, sourceParts, surface } from './browser-sculpt'
import { renderProof } from './proof'
import localRecipe from './recipe.json'

declare global {
  interface Window {
    naiveitSculpt: ReturnType<typeof sculpt>
    naiveitProof: typeof renderProof
    naiveitBrowser: typeof generate
  }
}

export type SculptNode = {
  name: string
  parent: number
  matrix: number[]
  mesh?: ReturnType<typeof surface>
}

// Keep local pivots (including empty sockets) so the final puppet can still be posed.
function assembly(model: Object3D) {
  const nodes: SculptNode[] = []
  const names = new Set<string>()
  function visit(object: Object3D, parent: number) {
    if (!object.visible) return
    const base = object.name || object.type
    let name = base
    for (let i = 2; names.has(name); i++) name = base + '_' + i
    names.add(name)
    const node: SculptNode = { name, parent, matrix: object.matrix.toArray() }
    if (object instanceof Mesh) node.mesh = surface(object)
    const index = nodes.push(node) - 1
    for (const child of object.children) visit(child, index)
  }
  model.updateMatrixWorld(true)
  visit(model, -1)
  return nodes
}

async function generate(style: string) {
  const { nodes } = await window.naiveitSculpt
  const bytes = await browserSculpt(nodes, style)
  const reader = new FileReader()
  return new Promise<string>((resolve, reject) => {
    reader.addEventListener('load', () => resolve(String(reader.result).split(',')[1]))
    reader.addEventListener('error', () => reject(reader.error))
    reader.readAsDataURL(new Blob([bytes]))
  })
}

export async function openSculpt(selection: string | null) {
  const query = new URLSearchParams(location.search)
  const requested = query.get('sculpt')
  if (requested && !isStyle(requested)) throw Error('Unknown style. Choose ' + styles.join(', ') + '.')
  window.naiveitBrowser = generate
  window.naiveitProof = renderProof
  window.naiveitSculpt = sculptFromSource(selection)
  if (query.get('naiveit') === 'export') return window.naiveitSculpt

  const { recipe, nodes } = await window.naiveitSculpt
  const style = requested || (recipe.style ?? 'carved-wood')
  if (!isStyle(style)) throw Error('Unknown recipe style. Choose ' + styles.join(', ') + '.')
  const model = await browserSculpt(nodes, style)
  const png = await renderProof(model)
  document.title = recipe.id + ' · ' + styleLabels[style] + ' · Naiveit Studio'
  const sheet = document.createElement('section')
  sheet.setAttribute('aria-label', recipe.id + ' in ' + style)
  for (const [i, view] of ['Three-quarter view', 'Face', 'Back'].entries()) {
    const image = new Image()
    image.alt = view
    image.src = png
    image.style.objectPosition = i * 50 + '% center'
    sheet.append(image)
  }
  const bar = document.createElement('nav')
  bar.setAttribute('aria-label', 'Character proof')
  const choices = document.createElement('div')
  choices.className = 'kit-switch'
  choices.setAttribute('role', 'group')
  choices.setAttribute('aria-label', 'Style')
  bar.append(choices)
  for (const value of styles) {
    const url = new URL(location.href)
    url.searchParams.set('sculpt', value)
    const link = document.createElement('a')
    link.href = url.href
    link.textContent = styleLabels[value]
    if (value === style) link.setAttribute('aria-current', 'page')
    choices.append(link)
  }
  for (const [ext, href] of [
    ['png', png],
    ['glb', URL.createObjectURL(new Blob([model], { type: 'model/gltf-binary' }))],
  ]) {
    const link = document.createElement('a')
    link.href = href
    link.download = recipe.id + '-' + style + '.' + ext
    link.textContent = 'Save ' + ext.toUpperCase()
    bar.append(link)
  }
  document.body.className = 'sculpt'
  document.body.replaceChildren(bar, sheet)
  document.body.dataset.ready = 'true'
}

async function sculptFromSource(selection: string | null) {
  const parts = sourceParts()
  try {
    return await sculpt(selection, parts.load)
  } finally {
    parts.dispose()
  }
}

// These parts load only when the recipe selects one of them.
const fullParts = ['woman-face', 'low-bun', 'kurta', 'sari']

async function sculpt(selection: string | null, load: typeof loadPart) {
  if (isQuadruped(localRecipe)) {
    const { loadTerrier, terrierPose } = await import('./quadruped-view')
    const { bind } = await loadTerrier(localRecipe, load)
    const actor = bind(localRecipe)
    actor.pose(terrierPose('rest', 0))
    return { recipe: localRecipe, nodes: assembly(actor.model) }
  }
  const recipe = { ...readRecipe(selection), defaultActor: 'biped' }
  const actor = await loadBiped({
    load,
    propActions: recipe.head === 'bartender-face',
    fullWardrobe:
      fullParts.includes(recipe.head) || fullParts.includes(recipe.hair) || fullParts.includes(recipe.outfit),
  })
  actor.pose(0, 'rest', recipe)
  // Studio mirrors gaze onto a second portrait at runtime. In the standalone
  // puppet the canonical controls must move the visible features directly.
  if (recipe.head === 'bartender-face') {
    const portrait = actor.head.children.find((child) => child.name === 'head')!
    for (const { name, node } of actor.skeleton.controls) {
      const target = portrait.getObjectByName(name)!
      while (target.children.length) node.attach(target.children[0])
      target.removeFromParent()
    }
  }
  return { recipe, nodes: assembly(actor.model) }
}
