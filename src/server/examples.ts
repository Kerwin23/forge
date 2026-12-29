import { readFileSync } from 'node:fs'
import type { Lane, SourceFiles } from '../shared/domain.ts'

function template(name: string) {
  return readFileSync(new URL('./templates/' + name, import.meta.url), 'utf8')
}

export function exampleSources(
  kind: string,
  filter: boolean,
  theme: Lane = 'A',
  lane?: Lane,
): SourceFiles {
  const [component, title] =
    kind === '2048'
      ? ['Game', '数字合流 · 2048']
      : kind === 'calc'
        ? ['Calculator', '简约计算器']
        : ['Todo', '今日清单']
  const props =
    component === 'Todo' ? ` filter={${filter}} near={${lane === 'A'}}` : ''
  const sources: SourceFiles = {
    'src/App.jsx': `import ${component} from './${component}.jsx'

export default function App() {
  return (
    <main>
      <small>${theme === 'B' ? 'NIGHT SHIFT' : 'DAYLIGHT'} / 01</small>
      <h1>${title}</h1>
      <${component}${props} />
    </main>
  )
}
`,
    'src/styles.css':
      template('styles.css') + (theme === 'B' ? template('night.css') : ''),
  }
  if (component !== 'Game')
    sources['src/' + component + '.jsx'] = template(component + '.jsx')
  return sources
}
