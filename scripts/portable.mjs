import { readFileSync, writeFileSync } from 'node:fs'

// The production build has a single JS entry, one stylesheet, and no assets.
const files = path => readFileSync('dist' + path, 'utf8')
const html = files('/index.html')
  .replace(/<script [^>]*src="(\/assets\/[^"]+\.js)"[^>]*><\/script>/,
    (_, path) => `<script type="module">${files(path)}</script>`)
  .replace(/<link [^>]*href="(\/assets\/[^"]+\.css)"[^>]*>/,
    (_, path) => `<style>${files(path)}</style>`)
if (html.includes('"/assets/')) throw new Error('Unresolved assets in standalone build')
writeFileSync('dist/Triad.html', html)
