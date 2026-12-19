const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { assemblePackage } = require('./package-web.cjs')

test('package staging contains Web runtime payload under cloudmeet-web and excludes secrets/tooling', async () => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cloudmeet-web-package-'))
  const source = path.join(temp, 'source')
  const output = path.join(temp, 'staging')
  await fs.mkdir(source, { recursive: true })
  for (const relative of [
    'index.html', 'config.js', 'LICENSE', 'lang/main.json', 'css/all.css', 'css/custom.css',
    'fonts/font.woff2', 'images/logo.png', 'libs/app.bundle.min.js',
    'static/close.html', 'sounds/tone.wav', 'resources/version.txt', 'resources/robots.txt', 'resources/private.json',
    '.env', 'node_modules/pkg/index.js', '.git/config', 'deploy-local.sh'
  ]) {
    const file = path.join(source, relative)
    await fs.mkdir(path.dirname(file), { recursive: true })
    await fs.writeFile(file, relative)
  }

  await fs.writeFile(path.join(source, 'index.html'), '<script src="libs/app.bundle.min.js?v=139"></script><link rel="stylesheet" href="css/all.css">')
  await fs.writeFile(path.join(source, 'static', 'prejoin.html'), '<script src="libs/lib-jitsi-meet.min.js?v=139.1"></script>')
  const root = await assemblePackage({ sourceDir: source, outputDir: output, version: '0.0.7' })
  assert.match(await fs.readFile(path.join(root, 'index.html'), 'utf8'), /libs\/app\.bundle\.min\.js\?v=0\.0\.7/)
  assert.match(await fs.readFile(path.join(root, 'index.html'), 'utf8'), /href="css\/all\.css\?v=0\.0\.7"/)
  assert.match(await fs.readFile(path.join(root, 'static', 'prejoin.html'), 'utf8'), /libs\/lib-jitsi-meet\.min\.js\?v=0\.0\.7/)
  const files = await fs.readdir(root, { recursive: true })
  assert.ok(files.includes('index.html'))
  assert.ok(files.includes(path.join('css', 'all.css')))
  assert.ok(files.includes(path.join('css', 'custom.css')))
  assert.ok(files.includes(path.join('libs', 'app.bundle.min.js')))
  assert.ok(files.includes(path.join('resources', 'version.txt')))
  assert.ok(files.includes(path.join('resources', 'robots.txt')))
  assert.ok(files.includes('robots.txt'), 'robots.txt must be served from the package root')
  assert.ok(!files.includes(path.join('resources', 'private.json')))
  assert.ok(!files.some(file => /(^|[\\/])(?:\.env|node_modules|\.git|deploy-local\.sh)(?:$|[\\/])/.test(file)))
  assert.equal(path.basename(root), 'cloudmeet-web')
  await fs.rm(temp, { recursive: true })
})

test('package staging rejects missing required Web payload directories/files', async () => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cloudmeet-web-package-'))
  await assert.rejects(assemblePackage({ sourceDir: temp, outputDir: path.join(temp, 'out') }), /required/i)
  await fs.rm(temp, { recursive: true })
})

test('package staging rejects missing required runtime directories', async () => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'cloudmeet-web-package-'))
  const source = path.join(temp, 'source')
  await fs.mkdir(path.join(source, 'css'), { recursive: true })
  await fs.mkdir(path.join(source, 'libs'), { recursive: true })
  for (const file of ['index.html', 'config.js', 'LICENSE', 'css/all.css']) {
    await fs.writeFile(path.join(source, file), file)
  }
  await assert.rejects(assemblePackage({ sourceDir: source, outputDir: path.join(temp, 'out') }), /fonts/)
  await fs.rm(temp, { recursive: true })
})
