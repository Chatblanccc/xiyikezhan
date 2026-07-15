import { readdir, readFile } from 'node:fs/promises'
import { extname, join, relative } from 'node:path'

const root = process.cwd()
const ignoredDirectories = new Set(['.git', 'node_modules', 'dist', 'coverage', '.turbo'])
const ignoredFiles = new Set(['pnpm-lock.yaml', 'scripts/security-scan.mjs'])
const textExtensions = new Set([
  '.cjs', '.css', '.env', '.example', '.html', '.js', '.json', '.jsx', '.less',
  '.md', '.mjs', '.prisma', '.ts', '.tsx', '.wxml', '.xml', '.yaml', '.yml',
])

const rules = [
  { name: 'private key material', pattern: new RegExp(`-----BEGIN (?:RSA |EC )?PRIVATE ${'KEY'}-----`) },
  { name: 'GitHub token', pattern: new RegExp(`gh[pousr]_${'[A-Za-z0-9]'}{30,}`) },
  { name: 'AWS access key', pattern: new RegExp(`AKIA${'[A-Z0-9]'}{16}`) },
  {
    name: 'non-placeholder WeChat AppSecret',
    pattern: new RegExp(`WECHAT_APP_${'SECRET'}\\s*=\\s*(?!$|<|your-|replace-|example|test|mock)[^\\s#]{16,}`, 'im'),
  },
]

async function collect(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    if (entry.isDirectory() && ignoredDirectories.has(entry.name)) continue
    const absolute = join(directory, entry.name)
    if (entry.isDirectory()) files.push(...await collect(absolute))
    else files.push(absolute)
  }
  return files
}

const findings = []
for (const file of await collect(root)) {
  const workspacePath = relative(root, file).replaceAll('\\', '/')
  if (ignoredFiles.has(workspacePath) || !textExtensions.has(extname(file))) continue
  const source = await readFile(file, 'utf8')
  for (const rule of rules) {
    if (rule.pattern.test(source)) findings.push(`${workspacePath}: ${rule.name}`)
  }
}

if (findings.length) {
  console.error(`Sensitive material scan failed:\n${findings.join('\n')}`)
  process.exit(1)
}

console.log('Sensitive material scan passed.')
