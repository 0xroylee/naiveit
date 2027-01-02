import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  // Studio and the game must share the same Mesh and Object3D constructors.
  resolve: { dedupe: ['three'] },
})
