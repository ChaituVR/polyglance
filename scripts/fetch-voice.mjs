import { copyFile, mkdir, readdir, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const model = 'onnx-community/moonshine-tiny-ONNX'
const files = [
  'config.json',
  'generation_config.json',
  'preprocessor_config.json',
  'tokenizer.json',
  'tokenizer_config.json',
  'onnx/encoder_model_quantized.onnx',
  'onnx/decoder_model_merged_quantized.onnx',
]

async function exists(path) {
  return stat(path).then(
    () => true,
    () => false,
  )
}

for (const file of files) {
  const target = join(root, 'public/models', model, file)
  if (await exists(target)) continue
  const res = await fetch(`https://huggingface.co/${model}/resolve/main/${file}`)
  if (!res.ok) throw new Error(`${file}: ${res.status}`)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, Buffer.from(await res.arrayBuffer()))
  console.log('fetched', file)
}

const runtime = join(root, 'node_modules/onnxruntime-web/dist')
const ort = join(root, 'public/ort')
await mkdir(ort, { recursive: true })
for (const file of await readdir(runtime)) {
  if (/^ort-wasm-simd-threaded\.(mjs|wasm)$/.test(file)) await copyFile(join(runtime, file), join(ort, file))
}
console.log('voice model ready')
