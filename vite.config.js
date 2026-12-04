import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
// ใช้ commit hash บน Vercel; build ในเครื่องใช้ timestamp กัน cache ชนกัน
const commit = (process.env.VERCEL_GIT_COMMIT_SHA || '').trim()
const appVersion = commit
  ? `${pkg.version}+${commit.slice(0, 7)}`
  : `${pkg.version}.${Date.now().toString(36)}`

// ใส่ <meta name="app-version"> เพื่อให้หน้าเว็บตรวจได้ว่ามี deploy ใหม่หรือยัง
function injectAppVersion(version) {
  return {
    name: 'inject-app-version',
    transformIndexHtml(html) {
      return {
        html,
        tags: [
          {
            tag: 'meta',
            attrs: { name: 'app-version', content: version },
            injectTo: 'head',
          },
        ],
      }
    },
  }
}

export default defineConfig({
  plugins: [vue(), tailwindcss(), injectAppVersion(appVersion)],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
