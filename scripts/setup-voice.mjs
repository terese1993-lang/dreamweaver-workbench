import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'

const source =
  'https://huggingface.co/csukuangfj/sherpa-onnx-streaming-zipformer-small-ctc-zh-int8-2025-04-01/resolve/763e4e5169ede1a08c65ee03b20ee6adb797ad0a/model.int8.onnx'
const target = new URL('../public/voice/model.int8.onnx', import.meta.url)
const expected = '68c9c943840f7d9cf3e8a4970ba50f404feb5277f611fa82b7e72267786fa84a'
const installed = existsSync(target)

async function download() {
  const response = await fetch(source, { signal: AbortSignal.timeout(180000) })
  if (!response.ok) throw Error('模型下载失败，HTTP ' + response.status)
  return Buffer.from(await response.arrayBuffer())
}

try {
  const data = installed ? await readFile(target) : process.argv[2] ? await readFile(process.argv[2]) : await download()
  if (createHash('sha256').update(data).digest('hex') !== expected)
    throw Error('语音模型校验失败，请核对文件。已有文件不会被覆盖。')
  if (!installed) await writeFile(target, data, { flag: 'wx' })
  console.log('语音模型 SHA-256 校验通过。使用生产版时请重新运行 npm run build。')
} catch (error) {
  console.error(error.message)
  console.error('可手动下载并使用 npm run setup:voice -- <文件路径> 安装。\n' + source)
  process.exitCode = 1
}
