import type { Lane, SourceFiles } from '../../shared/domain.ts'
export interface AgentEngine {
  generate(prompt: string, signal: AbortSignal): Promise<string>
}
export const instructions = `只返回一个合法 JSON 对象 {"files":{"src/App.jsx":"完整组件源码","src/styles.css":"完整样式","src/Panel.jsx":"完整组件源码"}}。文件内容为 JSON 字符串，换行用 \\n，双引号须转义。禁止 Markdown、HTML 文档或说明。
生成中文多文件 React 19 应用。必须包含默认导出 React 组件的 src/App.jsx 和非空 src/styles.css。按功能拆分组件、逻辑文件并导入使用。文件名只用英文字母、数字、连字符、下划线。仅允许 src/ 下的 .jsx、.js、.css 文件，含 JSX 的文件用 .jsx。入口、package.json 和挂载由平台提供，自动加载 styles.css。只从 react 和工程内相对路径导入，使用的 hooks 或 React 变量必须显式导入。禁止外部资源、网络、导航、eval、iframe、父页访问和 dangerouslySetInnerHTML。
修改时 previous 为稳定工程源码或旧 HTML。保留原有功能、布局和数据，返回全部应用源文件，不要重复平台入口和内置文件。只实现用户要求的功能。精美响应式设计，用 JSX 文本显示输入。持久数据只用 localStorage.getItem/setItem，兼容旧版所有键与结构，不要初始化覆盖。同步渲染，保持代码精简，禁止省略。禁止外部字体、link、脚本 src。不要显示无关按钮、图标或虚构数据。考虑最窄 320px。以下 DOM 约定是必需接口，严格按选择器提供真实可见控件，禁止隐藏原生 checkbox，禁止延迟渲染和入场动画。
若为待办：始终显示 #left 即使为空也显示 0。按钮需始终可见，删除按钮不能仅 hover 时可用。初始空数组，localStorage 的 tasks 键存 JSON [{id:string,text:string,done:boolean}]。使用 input#task、button#add、每条可见的 .row 内有 .label 纯文字、checkbox、button.del 删除，#left 仅含剩余数字。给每一行独立绑定事件，使用 const/let 块级作用域和事件目标读取 checked，不要用 var 共享循环变量。
若为计算器：用真实 button 文字数字、+、−、×、÷、=、C，#display 只输出数字结果或错误信息，连续运算在等号后输入新数字须重新开始，除零显示中文错误。不要输出解释或推理。`

// Keep future features out of the initial requirements.
export function generationInput(
  request: string,
  previous?: string | SourceFiles,
  lane?: Lane,
  game = false,
) {
  const filterControl = /仅看未完成|只看未完成/.test(request)
    ? '仅看未完成用可见原生 checkbox#filter，默认关闭。打开时从 DOM 移除已完成行，关闭重新显示，保留所有数据。'
    : undefined
  const approach = !lane
    ? undefined
    : previous
      ? lane === 'A'
        ? '保留原有设计和位置。新增控件靠近它操作的对象，例如列表上方。'
        : '保留原有设计和位置。将新增控件合并到已有的工具栏或统计栏，用紧凑横向排列。'
      : lane === 'A'
        ? '明亮、留白充裕、精致简约的浅色设计，清晰分组与柔和圆角。'
        : '以深色为底，使用明亮强调色与高对比度排版，紧凑的工具面板。'
  const builtIn = game
    ? "数字合并游戏。必须在 src/App.jsx 中 import Game from './Game.jsx' 并直接显示 <Game />。平台提供 src/Game.jsx、src/board.js 和 src/game.css，不要输出这些文件。组件已实现 4×4 棋盘、方向键、滑动、分数、最佳记录、重开、存档和胜负判断。不要重复实现棋盘或绑定按键。在外层实现用户要求，通过 .game .board、.game .tile、.game .scores、.game .arrows 和 --accent 自定义样式。"
    : undefined
  return JSON.stringify({ request, previous, filterControl, approach, builtIn })
}
