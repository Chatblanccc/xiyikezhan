import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const referenceDir = path.join(root, 'design', 'reference-screens')
const captureDir = path.join(root, 'design', 'qa-captures')

const simulatorCrop = { left: 695, top: 90, width: 365, height: 788 }
const viewport = { width: 430, height: 932 }
const gap = 24

const screens = [
  ['home', 'h7DmEN.png'],
  ['product', 'N1ljSl.png'],
  ['cart', 'oqt8u.png'],
  ['checkout', 'dBaro.png'],
  ['success', 'Yomfi.png'],
  ['orders', 'hK3uq.png'],
  ['order-detail', 'iPFDt.png'],
  ['profile', 'n4ZMt.png'],
]

for (const [name, referenceFile] of screens) {
  const implementationPath = path.join(captureDir, `implementation-${name}.png`)
  const implementation = await sharp(path.join(captureDir, `window-${name}.jpg`))
    .extract(simulatorCrop)
    .resize(viewport.width, viewport.height, { fit: 'fill' })
    .png()
    .toBuffer()

  await sharp(implementation).toFile(implementationPath)

  const reference = await sharp(path.join(referenceDir, referenceFile))
    .resize(viewport.width, viewport.height, { fit: 'fill' })
    .png()
    .toBuffer()

  await sharp({
    create: {
      width: viewport.width * 2 + gap,
      height: viewport.height,
      channels: 4,
      background: '#DED6C8',
    },
  })
    .composite([
      { input: reference, left: 0, top: 0 },
      { input: implementation, left: viewport.width + gap, top: 0 },
    ])
    .png()
    .toFile(path.join(captureDir, `compare-${name}.png`))
}

process.stdout.write(`Built ${screens.length} source/implementation comparisons in ${captureDir}\n`)
