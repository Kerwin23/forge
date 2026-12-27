import type { Lane } from '../shared/domain.ts'
const shell = (
  title: string,
  body: string,
  script: string,
  theme: Lane,
) => `<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>
<style>
*{box-sizing:border-box}body{background:#f5f6fa;color:#25273a;font:16px system-ui;margin:0;padding:10vh 4%}main{max-width:480px;background:white;margin:auto;border-radius:24px;padding:7%;box-shadow:0 15px 50px #30307010}small{letter-spacing:3px;color:#7061dc;font-weight:700}h1{margin:10px 0 24px}button,input{font:inherit;padding:12px;border:0;border-radius:10px;background:#f1f2f8;min-width:0}button{cursor:pointer}button:hover{filter:brightness(.94)}form,.row,footer{display:flex;align-items:center;gap:10px}#task,.label{flex:1;overflow-wrap:anywhere}.row{border-bottom:1px solid #eee;padding:10px 0}.del{background:none;color:#888}input{accent-color:#6754da}input:checked+span{text-decoration:line-through;color:#999}footer{justify-content:space-between;margin-top:24px;font-size:14px;color:#666}#add,button:last-child.equal{color:white;background:#6754da}#keys{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}#display{text-align:right;font-size:36px;overflow:auto;margin:20px 0}
main{padding:clamp(18px,5%,34px);max-width:450px}input[type=checkbox]{width:17px;height:17px;margin:0;cursor:pointer}label{display:inline-flex;align-items:center;gap:6px;cursor:pointer}.toolbar{display:flex;align-items:center;justify-content:end;font-size:14px;margin-top:18px;color:inherit}footer{flex-wrap:wrap}#task{width:100px}.empty{text-align:center;font-size:14px;color:#83859a;padding:32px 0;border-bottom:1px solid #80808026}.row{padding:12px 0;border-color:#80808036}button.del{font-size:13px}.del:hover{color:#d65f60}
${theme === 'B' ? `body{background:#101c22;color:#e4f3ed}main{background:#1c2c33;border:1px solid #3d5158;border-radius:16px;box-shadow:0 12px 30px #0003}small,#left{color:#76e4be}button,input{background:#314249;color:#effff7;border:1px solid #ffffff12;border-radius:8px}input{accent-color:#73e7bf}input::placeholder,footer,.del,.empty{color:#a3bbbf}#add,button:last-child.equal{background:#76e4be;color:#132f29;font-weight:600}#keys button:nth-child(4n):not(.equal){color:#75f2bc}#display{font-family:ui-monospace,monospace}h1{font-size:24px}` : ''}
</style><main><small>${theme === 'B' ? 'NIGHT SHIFT' : 'DAYLIGHT'} / 01</small><h1>${title}</h1>${body}</main>
<script>${script}</script></html>`
export function example(
  calc: boolean,
  filter: boolean,
  theme: Lane = 'A',
  lane?: Lane,
) {
  if (calc)
    return shell(
      '简约计算器',
      '<div id="display">0</div><div id="keys"></div>',
      `
let a, op, fresh=true
const d=document.querySelector('#display')
for(const key of '789÷456×123-C0+='){
 const b=document.createElement('button')
 b.textContent=key
 if(key==='=')b.className='equal'
 b.onclick=()=>{
  if(key==='C'){a=op=null;fresh=true;d.textContent='0';return}
  if(/\\d/.test(key)){d.textContent=fresh||d.textContent==='0'?key:d.textContent+key;fresh=false;return}
  const n=Number(d.textContent)
  if(!Number.isFinite(n))return
  if(op&&!fresh)d.textContent=String(op==='+'?a+n:op==='-'?a-n:op==='×'?a*n:n?a/n:'错误')
  a=Number(d.textContent);op=key==='='?null:key;fresh=true
  if(!Number.isFinite(a)){a=op=null;d.textContent='错误'}
 }
 document.querySelector('#keys').append(b)
}`,
      theme,
    )
  const toggle = filter
    ? '<label><input type="checkbox" id="filter">仅看未完成</label>'
    : ''
  return shell(
    '今日清单',
    `<form><input id="task" placeholder="添加一件小事" required><button id="add">添加</button></form>${toggle && lane === 'A' ? '<div class="toolbar">' + toggle + '</div>' : ''}<section></section><footer><span>还剩 <b id="left"></b> 项</span>${lane !== 'A' ? toggle : ''}</footer>`,
    `
const $=s=>document.querySelector(s)
let tasks=JSON.parse(localStorage.getItem('tasks')||'[]')
function save(){localStorage.setItem('tasks',JSON.stringify(tasks));render()}
function render(){
 $('section').replaceChildren()
 if(!tasks.length) $('section').innerHTML='<div class="empty">还没有事项，写下第一件小事吧</div>'
 $('#left').textContent=tasks.filter(t=>!t.done).length
 for(const t of tasks){
  if($('#filter')?.checked&&t.done)continue
  const row=document.createElement('div')
  row.className='row'
  row.innerHTML='<input type="checkbox"><span class="label"></span><button class="del">删除</button>'
  row.children[0].checked=t.done
  row.children[0].onchange=e=>{t.done=e.target.checked;save()}
  row.children[1].textContent=t.text
  row.children[2].onclick=()=>{tasks=tasks.filter(x=>x!==t);save()}
  $('section').append(row)
 }
}
$('form').onsubmit=e=>{
 e.preventDefault()
 const text=$('#task').value.trim()
 if(text)tasks.push({id:crypto.randomUUID(),text,done:false})
 $('#task').value='';save()
}
if($('#filter'))$('#filter').onchange=render
render()`,
    theme,
  )
}
