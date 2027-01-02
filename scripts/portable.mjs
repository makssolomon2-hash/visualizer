import { readFileSync, writeFileSync } from 'node:fs'

// Include both silent clips in the single-file build, even offline.
const files = path => readFileSync('dist' + path, 'utf8')
function script(path) {
  return files(path).replace(/\/assets\/[\w-]+\.mp4/g,
    file => 'data:video/mp4;base64,' + readFileSync('dist' + file).toString('base64'))
}
const html = files('/index.html')
  .replace(/<script [^>]*src="(\/assets\/[^"]+\.js)"[^>]*><\/script>/,
    (_, path) => `<script type="module">${script(path)}</script>`)
  .replace(/<link [^>]*href="(\/assets\/[^"]+\.css)"[^>]*>/,
    (_, path) => `<style>${files(path)}</style>`)
if (html.includes('"/assets/')) throw new Error('Unresolved assets in standalone build')
writeFileSync('dist/Triad.html', html)
