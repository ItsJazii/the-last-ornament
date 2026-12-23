import { readFile, writeFile, readdir } from 'node:fs/promises'
const root = new URL('../dist/', import.meta.url)
const html = await readFile(new URL('index.html', root), 'utf8')
const entry = html.match(/<script type="module"[^>]*src="\/([^"]+)"[^>]*><\/script>/)
if (!entry) throw Error('Missing production entry point')
const script = await readFile(new URL(entry[1], root), 'utf8')
const files = {}
for (const folder of ['audio', 'textures', 'models', 'art']) {
  for (const name of await readdir(new URL('assets/' + folder + '/', root))) {
    const key = folder + '/' + name
    const file = await readFile(new URL('assets/' + key, root))
    files[key] = file.toString('base64')
  }
}
const boot = `
const mediaTypes={mp3:'audio/mpeg',jpg:'image/jpeg',png:'image/png',glb:'model/gltf-binary',ttf:'font/ttf',txt:'text/plain'}
function decode(data){
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(data)
  const text=atob(data)
  const bytes=new Uint8Array(text.length)
  for(let i=0;i<text.length;i++)bytes[i]=text.charCodeAt(i)
  return bytes
}
window.ornamentFiles={}
for(const [path,data] of Object.entries(${JSON.stringify(files)})){
  const bytes=decode(data)
  const type=mediaTypes[path.split('.').pop()]
  window.ornamentFiles[path]=URL.createObjectURL(new Blob([bytes],{type}))
}`
const output = html.replace(
  entry[0],
  () => '<script type="module">{' + boot + '}\n' + script.replaceAll('</script', '<\/script') + '</script>',
)
await writeFile(new URL('The Last Ornament.html', root), output)
console.log('Embedded', Object.keys(files).length, 'local files')
