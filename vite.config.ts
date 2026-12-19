import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { brotliCompressSync, constants as zlibConst, gzipSync } from 'node:zlib'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

/**
 * Сжатые копии файлов сборки рядом с оригиналом (`.br`, `.gz`) — Caddy отдаёт их как есть
 * (`file_server { precompressed br gzip }` в Caddyfile), без сжатия на лету. Brotli сам Caddy не умеет, а он
 * на 15–20 % меньше gzip: стартовый бандл на мобильном — меньше байт до первого показа формы (18.12.2026).
 * Только Node (zlib), без зависимостей.
 */
function precompress(): Plugin {
  let outDir = 'dist'
  return {
    name: 'cf-precompress',
    apply: 'build',
    configResolved(c) { outDir = resolve(c.root, c.build.outDir) },
    closeBundle() {
      // После упавшей сборки папки может не быть — не подменяем настоящую ошибку своей.
      if (!existsSync(outDir)) return
      const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
        const p = join(dir, n)
        return statSync(p).isDirectory() ? walk(p) : [p]
      })
      for (const file of walk(outDir)) {
        if (!/\.(js|css|html|svg|json|txt|map)$/.test(file)) continue
        const buf = readFileSync(file)
        if (buf.length < 1024) continue
        writeFileSync(`${file}.br`, brotliCompressSync(buf, {
          params: { [zlibConst.BROTLI_PARAM_QUALITY]: 11, [zlibConst.BROTLI_PARAM_SIZE_HINT]: buf.length },
        }))
        writeFileSync(`${file}.gz`, gzipSync(buf, { level: 9 }))
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [tailwindcss(), react(), precompress()],
  // Версия сборки — в отчёты об ошибках (utils/clientErrors.ts → реестр инцидентов Loot Arena).
  define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version || 'dev') },
  server: {
    port: 5174,
  },
})
