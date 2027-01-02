import { readFileSync, writeFileSync } from 'node:fs'

// Include the poses and motion maps in the single-file build, even offline.
const files = path => readFileSync('dist' + path, 'utf8')
function script(path) {
  return files(path).replace(/\/assets\/[\w-]+\.(webp|png)/g,
    (file, ext) => 'data:image/' + ext + ';base64,' + readFileSync('dist' + file).toString('base64'))
}
const html = files('/index.html')
  .replace(/<script [^>]*src="(\/assets\/[^"]+\.js)"[^>]*><\/script>/,
    (_, path) => `<script type="module">${script(path)}</script>`)
  .replace(/<link [^>]*href="(\/assets\/[^"]+\.css)"[^>]*>/,
    (_, path) => `<style>${files(path)}</style>`)
if (html.includes('"/assets/')) throw new Error('Unresolved assets in standalone build')
writeFileSync('dist/Triad.html', html)
