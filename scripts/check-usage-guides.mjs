// Node >=22.13. Unit/contract coverage only; pair with check-workspace-visual-h5.cjs.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const app = name => 'modules/supabase-mobile-' + name + '/src/'
const core = 'packages/mobile-core/src/'
const bindings = { workspaceName: JSON.parse(read(app('workspace') + 'manifest.json')).name }
function load(file, names) {
  const source = read(file)
  assert.doesNotMatch(source, /(?:fetch\(|uni\.|localStorage|sessionStorage|process\.env|https?:\/\/|import\.meta|Authorization)/)
  const script = stripTypeScriptTypes(source.replace(/^import [^\n]+$/gm, '').replace(/^export /gm, ''))
  return runInNewContext(script + '\n;({' + names + '})', { ...bindings })
}
Object.assign(bindings, load(core + 'guide-retrieval.ts', 'topic,trainGuide,answerGuideQuestion'))
const { trainGuide } = bindings
const { workspaceGuide } = load(app('workspace') + 'workspace-guide.ts', 'workspaceGuide')

const { driverGuide } = load(app('tms-driver') + 'usage-guide.ts', 'driverGuide')

const { shipperGuide, staffGuide } = load(app('tms-shipper') + 'usage-guide.ts', 'shipperGuide,staffGuide')

const codes = ['platform','tms','vms','smis','mdm','fms','hr','mes','pmis','scm','wms','driver','shipper']
const full = workspaceGuide(codes, codes, ['note', 'fishing'])
assert.equal(full.name, bindings.workspaceName)
const minimal = workspaceGuide(['platform', 'smis'], [], [])
// Workspace answers are allowed to request a known operation, never to launch a URL.
const availableActions = guide => guide.topics.flatMap(item => item.actions || []).map(action => action.key)
const limited = workspaceGuide(['tms-driver', 'fms', 'hr'], ['tms-driver', 'fms'], ['fishing'])
const keys = availableActions(limited)
assert.equal(keys.includes('app:tms-driver'), true)
assert.equal(keys.includes('app:fms'), true)
assert.equal(keys.includes('tool:fishing'), true)
assert.equal(keys.some(key => ['app:hr', 'app:tms', 'app:shipper', 'tool:note'].includes(key)), false)
assert.doesNotMatch(JSON.stringify(limited), /时光记事|记笔记|https?:|\.html/)
assert.equal(availableActions(minimal).some(key => /^(tool|app):/.test(key)), false)
assert.equal(full.sections.length, 5)
for (const guide of [full, minimal, limited, workspaceGuide([], [], [])]) {
  assert.equal(new Set(guide.topics.map(entry => entry.title)).size, guide.topics.length)
  assert.ok(guide.topics.every(entry => guide.sections.some(group => group.key === entry.section)))
  assert.ok(guide.sections.every(group => guide.topics.some(entry => entry.section === group.key)))
}
assert.doesNotMatch(JSON.stringify(minimal), /指定司机|平台管理|隐患治理|车辆台账|钓友集|记事/)
assert.doesNotMatch(JSON.stringify(shipperGuide(false)), /提交发货委托/)
assert.doesNotMatch(JSON.stringify(staffGuide(false,true)), /待配载/)
const cases = [
  [limited, '司机端怎么接单', /发货到签收/], [limited, '收付款核销', /核销/],
  [full, '库存在哪查', /库存/], [full, '设备维护', /设备/],
  [full, '钓友集', /出钓/], [full, '写日记', /笔记/],
  [full, '我想给员工开权限', /平台账号/], [full,'第一次使用工作台',/第一次使用/],
  [full,'司机怎么接单', /发货到签收/], [full,'TMS', /发货到签收/],
  [full,'怎么查挂车', /车辆档案/], [full,'点不动图标', /灰色/],
  [full,'安全管理随手拍', /现场隐患/], [full,'VMS', /车辆档案/],
  [driverGuide,'装货打卡', /提货/],
  [shipperGuide(true),'我要发货', /委托/], [staffGuide(true,false),'待配载', /待配载/]
]
for (const [guide, query, expected] of cases) {
  const hits = trainGuide(guide.topics)(query)
  assert.match(hits[0]?.entry.title || '', expected, guide.name + '：' + query)
  assert.ok(hits.every(({entry}) => guide.topics.includes(entry)))
}
for (const value of ['', '   ', '天气预报', '1234567890', '🌧️']) assert.equal(trainGuide(full.topics)(value).length, 0)
for (const name of ['workspace','tms-driver','tms-shipper']) {
  const source = read(app(name) + 'pages/' + (name === 'smis' ? 'workbench' : 'home') + '/index.vue')
  assert.match(source, /<MobileUsageGuide /)
  assert.match(source, /label="AI 使用指南"/)
}
for (const name of ['platform','tms','vms','smis','wms','hr','mdm','mes','fms','scm','pmis']) {
  const source = read(app(name)+'pages/'+(name === 'smis' ? 'workbench' : 'home')+'/index.vue')
  assert.doesNotMatch(source, /MobileUsageGuide|AI 使用指南|guideOpen|usage-guide|MobilePendingHome/, name)
}
for (const component of ['MobileModulePage','MobileModuleWorkbench']) {
  assert.doesNotMatch(read(core+'components/'+component+'.vue'), /MobileUsageGuide|AI 使用指南|assistant-chat/)
}

const { answerGuideQuestion } = bindings
const answer = (question, previous, step, preset) =>
  answerGuideQuestion(full.topics, trainGuide(full.topics), question, previous, step, preset)
const opened = answer('如何给员工开权限')
assert.match(opened.topic, /账号和权限/)
const active = full.topics.find(item => item.title === opened.topic)
assert.ok(active)
assert.equal(answer('第二步怎么做？', active).steps[0], active.steps[1])
assert.equal(answer('下一步怎么做？', active, 2).steps[0], active.steps[2])
assert.match(answer('下一步怎么做？', active, 3).summary, /已经讲完/)
assert.equal(answer('天气预报', active, 1).steps.length, 0)
assert.match(answer('司机怎么接单', active, 1).topic, /发货到签收/)
assert.equal(answerGuideQuestion(minimal.topics, trainGuide(minimal.topics), '第二步怎么做？', active).steps.length, 0)
assert.equal(answer(active.title, undefined, 0, active.title).steps.length, 3)
console.log('OK: 11 business apps without guides, workspace and mobile clients, permission subsets, empty and unknown questions, ' + cases.length + ' example questions')
