import { build } from 'vite'
import { copyFile } from 'node:fs/promises'

await build({
  configFile: false,
  root: 'lite',
  base: './',
  publicDir: false,
  build: { outDir: '../dist/lite', emptyOutDir: false },
})
await copyFile('lite/styles.json', 'dist/lite/styles.json')
