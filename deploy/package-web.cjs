const fs = require('node:fs/promises')
const path = require('node:path')

const ROOT_FILES = file => /\.js$|\.html$/.test(file)
const REQUIRED = ['index.html', 'config.js', 'LICENSE', 'css/all.css', 'libs', 'fonts', 'images', 'static', 'sounds', 'lang', 'resources']
const DIRECTORIES = ['fonts', 'images', 'libs', 'static', 'sounds', 'lang']

async function exists(file) {
  try {
    await fs.access(file)
    return true
  } catch {
    return false
  }
}

async function assemblePackage({ sourceDir, outputDir }) {
  if (!sourceDir || !outputDir) throw new TypeError('sourceDir and outputDir are required')
  const source = path.resolve(sourceDir)
  const root = path.resolve(outputDir, 'cloudmeet-web')
  for (const relative of REQUIRED) {
    if (!await exists(path.join(source, relative))) throw new Error(`Required Web package input is missing: ${relative}`)
  }
  if (await exists(root)) throw new Error(`Package output already exists: ${root}`)

  await fs.mkdir(root, { recursive: true })
  const entries = await fs.readdir(source, { withFileTypes: true })
  for (const entry of entries.filter(item => item.isFile() && ROOT_FILES(item.name))) {
    await fs.copyFile(path.join(source, entry.name), path.join(root, entry.name))
  }
  for (const directory of DIRECTORIES) {
    const from = path.join(source, directory)
    if (!await exists(from)) throw new Error(`Required Web package input is missing: ${directory}`)
    if (directory === 'resources') continue
    await fs.cp(from, path.join(root, directory), { recursive: true, errorOnExist: true })
  }
  const resources = path.join(source, 'resources')
  const textFiles = (await fs.readdir(resources, { withFileTypes: true }))
    .filter(entry => entry.isFile() && entry.name.endsWith('.txt'))
  if (!textFiles.length) throw new Error('Required Web package input is missing: resources/*.txt')
  await fs.mkdir(path.join(root, 'resources'), { recursive: true })
  for (const entry of textFiles) {
    await fs.copyFile(path.join(resources, entry.name), path.join(root, 'resources', entry.name))
  }
  const css = path.join(source, 'css', 'all.css')
  if (await exists(css)) {
    await fs.mkdir(path.join(root, 'css'), { recursive: true })
    await fs.copyFile(css, path.join(root, 'css', 'all.css'))
  }
  return root
}

async function main(args) {
  const options = Object.fromEntries(args.map(arg => {
    const match = arg.match(/^--([^=]+)=(.*)$/)
    if (!match) throw new Error(`Expected --name=value argument: ${arg}`)
    return [match[1], match[2]]
  }))
  if (!options.source || !options.output) throw new Error('Usage: node deploy/package-web.cjs --source=PATH --output=PATH')
  console.log(await assemblePackage({ sourceDir: options.source, outputDir: options.output }))
}

if (require.main === module) main(process.argv.slice(2)).catch(error => {
  console.error(error.message)
  process.exitCode = 1
})

module.exports = { assemblePackage }
