import { defineConfig, type PluginOption } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const TREE_PATH = resolve(__dirname, 'tree.json')
const DEFAULT_TREE = {
  nodes: [{ id: 'root', label: 'X', shape: 'action', x: 0, y: 0 }],
  edges: [],
}

function treeApi(): PluginOption {
  return {
    name: 'tree-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url || !req.url.startsWith('/api/tree')) return next()

        if (req.method === 'GET') {
          try {
            const body = existsSync(TREE_PATH)
              ? readFileSync(TREE_PATH, 'utf8')
              : JSON.stringify(DEFAULT_TREE, null, 2)
            res.setHeader('Content-Type', 'application/json')
            res.setHeader('Cache-Control', 'no-store')
            res.statusCode = 200
            res.end(body)
          } catch (err) {
            res.statusCode = 500
            res.end(JSON.stringify({ ok: false, error: String(err) }))
          }
          return
        }

        if (req.method === 'PUT') {
          let body = ''
          req.on('data', (chunk) => {
            body += chunk
          })
          req.on('end', () => {
            try {
              JSON.parse(body)
              writeFileSync(TREE_PATH, body)
              res.statusCode = 200
              res.end('{"ok":true}')
            } catch (err) {
              res.statusCode = 400
              res.end(JSON.stringify({ ok: false, error: String(err) }))
            }
          })
          return
        }

        res.statusCode = 405
        res.end('{"ok":false,"error":"method not allowed"}')
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), treeApi()],
  server: {
    port: 7070,
    strictPort: true,
    host: true,
  },
})
