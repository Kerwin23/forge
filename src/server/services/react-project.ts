import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { posix } from 'node:path'
import { build, type Plugin } from 'esbuild'
import pkg from '../../../package.json' with { type: 'json' }
import type { SourceFiles } from '../../shared/domain.ts'

const require = createRequire(import.meta.url)
const gameFiles = Object.fromEntries(
  ['Game.jsx', 'board.js', 'game.css'].map((name) => [
    'src/' + name,
    readFileSync(new URL('../templates/' + name, import.meta.url), 'utf8'),
  ]),
)
const index = `<!doctype html><html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Forge App</title>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="./src/main.jsx"></script>
</body>
</html>`
const scaffold = {
  'index.html': index,
  'package.json': JSON.stringify(
    {
      name: 'forge-app',
      private: true,
      type: 'module',
      scripts: { dev: 'vite', build: 'vite build', preview: 'vite preview' },
      dependencies: {
        react: pkg.dependencies.react,
        'react-dom': pkg.dependencies['react-dom'],
      },
      devDependencies: { vite: pkg.devDependencies.vite },
    },
    null,
    2,
  ),
  'src/main.jsx': `import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles.css'

createRoot(document.getElementById('root')).render(<App />)
`,
}

export class ProjectOutputError extends Error {}

export function parseSources(output: string, game: boolean): SourceFiles {
  const invalid = new ProjectOutputError('请重新生成完整的 React 工程')
  if (Buffer.byteLength(output) > 160000) throw invalid
  let files
  try {
    files = JSON.parse(output)?.files
  } catch {
    throw invalid
  }
  if (!files || typeof files !== 'object' || Object.keys(files).length > 24)
    throw invalid
  const seen = new Set<string>()
  for (const [name, content] of Object.entries(files)) {
    const key = name.toLowerCase()
    if (
      !/^src\/(?:[\w-]+\/){0,4}[\w-]+\.(jsx?|css)$/.test(name) ||
      name.length > 120 ||
      seen.has(key) ||
      key === 'src/main.jsx' ||
      (game &&
        Object.keys(gameFiles).some((path) => path.toLowerCase() === key)) ||
      typeof content !== 'string' ||
      !content.trim() ||
      content.includes('\0')
    )
      throw invalid
    seen.add(key)
  }
  if (!files['src/App.jsx'] || !files['src/styles.css']) throw invalid
  return files
}

// Only the trusted React packages may resolve from disk. App modules live
// entirely in memory and never run in the server process.
function virtualProject(files: SourceFiles): Plugin {
  return {
    name: 'forge',
    setup(ctx) {
      ctx.onResolve({ filter: /^src\/main\.jsx$/ }, (args) => {
        if (args.kind === 'entry-point')
          return { path: args.path, namespace: 'app' }
      })
      ctx.onResolve({ filter: /.*/, namespace: 'app' }, (args) => {
        if (
          ['react', 'react/jsx-runtime', 'react-dom/client'].includes(args.path)
        )
          return { path: require.resolve(args.path) }
        if (args.path.startsWith('./') || args.path.startsWith('../')) {
          const relative = posix.join(posix.dirname(args.importer), args.path)
          for (const suffix of ['', '.js', '.jsx']) {
            const path = relative + suffix
            if (path.startsWith('src/') && Object.hasOwn(files, path))
              return { path, namespace: 'app' }
          }
        }
        return { errors: [{ text: 'Invalid project import' }] }
      })
      ctx.onLoad({ filter: /.*/, namespace: 'app' }, ({ path }) => ({
        contents: files[path],
        loader: path.endsWith('.css')
          ? 'css'
          : path.endsWith('.jsx')
            ? 'jsx'
            : 'js',
      }))
    },
  }
}

export async function compileProject(sources: SourceFiles, game: boolean) {
  const files: SourceFiles = {
    ...sources,
    ...(game ? gameFiles : {}),
    ...scaffold,
  }
  const result = await build({
    entryPoints: ['src/main.jsx'],
    plugins: [virtualProject(files)],
    bundle: true,
    write: false,
    metafile: true,
    outfile: 'app.js',
    jsx: 'automatic',
    format: 'iife',
    minify: true,
    logLevel: 'silent',
    define: { 'process.env.NODE_ENV': '"production"' },
    supported: { 'inline-script': true, 'inline-style': true },
  }).catch(() => {
    throw new ProjectOutputError('React 编译失败，请检查语法和模块引用')
  })
  if (game && !Object.hasOwn(result.metafile.inputs, 'app:src/Game.jsx'))
    throw new ProjectOutputError('工程缺少内置棋盘组件，请重新生成')
  const js = result.outputFiles.find((file) => file.path.endsWith('.js'))!.text
  const css = result.outputFiles.find((file) =>
    file.path.endsWith('.css'),
  )!.text
  const html = index.replace(/<\/head>|<script [^>]+><\/script>/g, (tag) =>
    tag === '</head>'
      ? `<style>${css}</style></head>`
      : `<script>${js}</script>`,
  )
  return { files, html }
}
