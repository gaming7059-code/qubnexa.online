import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import fs from 'node:fs'
import path from 'node:path'

function pdfjsAssetsPlugin(): Plugin {
  return {
    name: 'pdfjs-assets-sync',
    buildStart() {
      const targetDir = path.resolve(process.cwd(), 'public/pdfjs')
      const sourceDir = path.resolve(process.cwd(), 'node_modules/pdfjs-dist')
      const pkgPath = path.join(sourceDir, 'package.json')
      if (!fs.existsSync(pkgPath)) return

      const { version } = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version: string }
      const versionMarkerPath = path.join(targetDir, '.version')
      const syncedVersion = fs.existsSync(versionMarkerPath)
        ? fs.readFileSync(versionMarkerPath, 'utf8').trim()
        : ''

      const requiredDirs = ['cmaps', 'standard_fonts', 'wasm', 'iccs']
      const missingSubdirs = requiredDirs.some((d) => !fs.existsSync(path.join(targetDir, d)))
      const workerTarget = path.join(targetDir, 'pdf.worker.min.mjs')

      if (syncedVersion !== version || missingSubdirs || !fs.existsSync(workerTarget)) {
        fs.mkdirSync(targetDir, { recursive: true })
        fs.copyFileSync(path.join(sourceDir, 'build/pdf.worker.min.mjs'), workerTarget)
        for (const sub of requiredDirs) {
          const srcSub = path.join(sourceDir, sub)
          if (fs.existsSync(srcSub)) {
            fs.cpSync(srcSub, path.join(targetDir, sub), { recursive: true, force: true })
          }
        }
        fs.writeFileSync(versionMarkerPath, `${version}\n`, 'utf8')
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ command }) => {
  const isDev = command === 'serve'
  // Default base path is '/' unless overridden by VITE_BASE_PATH
  const base = isDev
    ? '/'
    : process.env.VITE_BASE_PATH ?? '/'

  return {
    base,
    plugins: [pdfjsAssetsPlugin(), react(), tailwindcss()],
    resolve: {
      // Keep ONNX Runtime's large WebAssembly binary external. Transformers.js
      // loads the version-matched runtime from its CDN at first neural-TTS use.
      conditions: ['onnxruntime-web-use-extern-wasm', 'module', 'browser', 'development|production'],
    },
    build: {
      outDir: 'dist',
    },
  }
})
