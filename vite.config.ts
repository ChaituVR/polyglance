import { defineConfig, type Plugin } from 'vite'

function devCommands(): Plugin {
  return {
    name: 'polyglance-dev-commands',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__say', (req, res) => {
        const text = new URL(req.url ?? '', 'http://localhost').searchParams.get('text') ?? ''
        server.ws.send('polyglance:say', { text })
        res.end('sent\n')
      })
      server.middlewares.use('/__reset', (_req, res) => {
        server.ws.send('polyglance:reset', {})
        res.end('sent\n')
      })
      server.middlewares.use('/__hear', (req, res) => {
        const chunks: Buffer[] = []
        req.on('data', chunk => chunks.push(chunk as Buffer))
        req.on('end', () => {
          server.ws.send('polyglance:hear', { pcm: Buffer.concat(chunks).toString('base64') })
          res.end('sent\n')
        })
      })
    },
  }
}

export default defineConfig({
  base: './',
  appType: 'mpa',
  plugins: [devCommands()],
  server: { host: true, port: 5173 },
  build: { target: 'esnext' },
})
