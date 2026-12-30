import { build } from 'vite'
import { copyFile } from 'node:fs/promises'

await build({
  configFile: false,
  root: 'lite',
  base: './',
  publicDir: false,
  worker: { format: 'es' },
  // The shared session resolves files relative to the page. Reuse the root
  // model and capture worklet without publishing a second copy under /lite/.
  plugins: [
    {
      name: 'lite-voice-path',
      enforce: 'pre',
      transform(code, id) {
        if (id.endsWith('/src/microphone.ts')) return code.replaceAll("'./voice/", "'../voice/")
      },
    },
  ],
  build: { outDir: '../dist/lite', emptyOutDir: false },
})
await copyFile('lite/styles.json', 'dist/lite/styles.json')
