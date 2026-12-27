import type { Lane } from '../../shared/domain.ts'
export interface AgentEngine {
  generate(prompt: string, signal: AbortSignal): Promise<string>
}
export const instructions = `只返回完整 <!doctype html><html> 中文应用直到 </html>，内联 CSS JS，无外部资源、网络、框架、导航、eval 或父页访问。只实现用户要求的功能，修改时保留原有功能和布局。精美响应式设计，使用安全的 textContent 显示输入。持久数据只用 localStorage.getItem/setItem，兼容旧版所有键与结构，不要初始化覆盖。同步渲染，保持代码精简，禁止省略。禁止外部字体、link、脚本 src、iframe 和模块导入。不要显示无关按钮、图标或虚构数据。考虑最窄 320px。以下 DOM 约定是必需接口，严格按选择器提供真实可见控件，禁止隐藏原生 checkbox，禁止延迟渲染和入场动画。
若为待办：始终显示 #left 即使为空也显示 0。按钮需始终可见，删除按钮不能仅 hover 时可用。初始空数组，localStorage 的 tasks 键存 JSON [{id:string,text:string,done:boolean}]。使用 input#task、button#add、每条可见的 .row 内有 .label 纯文字、checkbox、button.del 删除，#left 仅含剩余数字。给每一行独立绑定事件，使用 const/let 块级作用域和事件目标读取 checked，不要用 var 共享循环变量。
若为计算器：用真实 button 文字数字、+、−、×、÷、=、C，#display 只输出数字结果或错误信息，连续运算在等号后输入新数字须重新开始，除零显示中文错误。不要输出解释或推理。`

// Keep future features out of the initial requirements.
export function generationInput(
  request: string,
  previous?: string,
  lane?: Lane,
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
  return JSON.stringify({ request, previous, filterControl, approach })
}
