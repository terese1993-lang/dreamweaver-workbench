import { copyFile, readFile } from 'node:fs/promises'
import { guide } from '../src/guide-schema.ts'

// Keep the last working site live if a maintainer publishes a malformed question.
guide.parse(JSON.parse(await readFile('guide.json', 'utf8')))
await copyFile('guide.json', 'dist/guide.json')
