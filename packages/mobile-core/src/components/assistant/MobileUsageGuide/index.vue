<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { cancelChat, chatFailure, chatInputIssue, chatLimit, chatNotice, createChatTask, guideChatKey, type ChatAnswer, type ChatTask } from '../../../utils/text/assistant-chat'
import MobileAssistantQuestion from './modules/MobileAssistantQuestion.vue'
import MobileAssistantAnswer from './modules/MobileAssistantAnswer.vue'
import { answerGuideQuestion, matchOnlineGuideTopic, trainGuide, type GuideReply, type UsageGuide } from '../../../utils/text/guide-retrieval'
import MobileAction from '../../actions/MobileAction/index.vue'
import MobileBottomSheet from '../../overlays/MobileBottomSheet/index.vue'
import MobileAssistantComposer from './modules/MobileAssistantComposer.vue'
import MobileAssistantWelcome from './modules/MobileAssistantWelcome.vue'
import MobileAssistantShortcuts from '../MobileAssistantShortcuts/index.vue'
import MobileAssistantMark from '../MobileAssistantMark/index.vue'
import MobileDirectoryTabs from '../../navigation/MobileDirectoryTabs/index.vue'
import MobileInlineLabel from '../../forms/MobileInlineLabel/index.vue'
import MobileIcon from '../../base/MobileIcon/index.vue'

defineOptions({ options: { virtualHost: true, styleIsolation: 'apply-shared' } })
const visible = defineModel<boolean>({ required: true })
const props = defineProps<{ guide: UsageGuide; artwork?: string; avatarUrl?: string; userName?: string; pendingLabel?: string }>()
const emit = defineEmits<{ action: [key: string] }>()
const section = ref('')
// Rebind the inline tab buttons together with their selected state on Vapor.
const categoryKey = computed(() => {
  // #ifdef APP-HARMONY
  return section.value
  // #endif
  // #ifndef APP-HARMONY
  return 'categories'
  // #endif
})
const tabs = computed(() => (props.guide.sections || []).map(group => ({ value: group.key, label: group.label })))
const entries = computed(() => props.guide.topics.filter(item => item.section === section.value))
const examples = computed(() => {
  // Start with distinct kinds of work, even when a section has many entries.
  const topics = props.guide.topics
  const first = topics.filter((item, index) => topics.findIndex(other => other.section === item.section) === index)
  return [...first, ...topics.filter(item => !first.includes(item))].map(item => ({
    text: item.title, icon: item.icon || 'help'
  }))
})
const actions = computed(() => new Map(props.guide.topics.map(item => [item.title, item.actions])))
const title = computed(() => section.value ? '操作分类' : props.guide.assistant?.title || 'AI 使用指南')
const input = ref('')
const editorVersion = ref(0)
const keyboard = ref(0)
const target = ref('')
type Turn = GuideReply & { online?: boolean; chat?: ChatAnswer; error?: string }
const turns = ref<Turn[]>([])
const sendOnline = inject(guideChatKey, null)
const limit = sendOnline ? chatLimit : 120
const busy = ref(false)
const issue = ref('')
let pending: ChatTask | undefined
function stop() {
  const task = pending
  pending = undefined
  if (task) {
    cancelChat(task)
    if (!input.value) input.value = turns.value[turns.value.length - 1]?.question || task.question
    turns.value = turns.value.slice(0, -1)
  }
  busy.value = false
}
onBeforeUnmount(stop)
const context = ref('')
const stage = ref(0)
let pendingAction = ''
const model = computed(() => trainGuide(props.guide.topics))
const contextTopic = computed(() => props.guide.topics.find(item => item.title === context.value))
const scope = computed(() => JSON.stringify(props.guide))

function reset() {
  stop()
  issue.value = ''
  input.value = ''
  turns.value = []
  context.value = ''
  stage.value = 0
  target.value = ''
  keyboard.value = 0
  section.value = ''
  // A scrolled answer can leave the native welcome heading above the viewport.
  if (visible.value) void nextTick(() => {
    if (visible.value && !section.value && !turns.value.length) target.value = 'guide-top'
  })
}
watch(visible, open => {
  if (!open) reset()
  else pendingAction = ''
})
watch(scope, () => {
  pendingAction = ''
  reset()
}, { flush: 'sync' })

function browse(key: string) {
  section.value = key
  target.value = ''
  void nextTick(() => {
    target.value = !key && turns.value.length ? 'guide-latest' : 'guide-top'
  })
}
function leaveTo(key: string) {
  if (!visible.value || pendingAction) return
  pendingAction = key
  visible.value = false
}
function afterLeave() {
  const key = pendingAction
  pendingAction = ''
  if (key && !visible.value) emit('action', key)
}

function editDraft(value: string) {
  if (busy.value) return
  input.value = value
  issue.value = ''
}

function ask(text: string, preset = '', handbook = false, fromEditor = false) {
  const question = text.trim().slice(0, limit)
  if (!question || !visible.value || busy.value) return
  const scopeRule = props.guide.onlineScope
  const approved = scopeRule && !preset ? matchOnlineGuideTopic(props.guide.topics, question) : undefined
  const previous = handbook || scopeRule || !turns.value[turns.value.length - 1]?.online ? contextTopic.value : undefined
  let reply = answerGuideQuestion(props.guide.topics, model.value, question, previous, stage.value, preset || approved?.title)
  const outsideScope = scopeRule && !preset && !reply.step && !approved
  if (outsideScope) {
    reply = { question, topic: '', step: 0, summary: scopeRule.outsideScopeMessage, steps: [],
      suggestions: props.guide.topics.slice(0, 3).map(item => ({ text: item.title, preset: item.title })) }
    context.value = ''
    stage.value = 0
  }
  const online = sendOnline && !preset && !reply.step && !outsideScope
  issue.value = sendOnline && !preset && !reply.step ? chatInputIssue(question) : ''
  if (issue.value) return
  if (fromEditor) {
    // Retire this textarea before the approval dialog can replay its last blur value.
    input.value = ''
    keyboard.value = 0
    editorVersion.value++
  }
  if (online && sendOnline) {
    const task = createChatTask(approved?.title || question, scopeRule ? [] : turns.value)
    pending = task
    busy.value = true
    context.value = reply.topic
    stage.value = 0
    const current: Turn = { ...reply, online: true }
    turns.value = [...turns.value.slice(-19), current]
    const finish = (result: Partial<Turn>) => {
      if (pending !== task || !visible.value) return
      turns.value[turns.value.length - 1] = { ...current, ...result }
      pending = undefined
      busy.value = false
    }
    void sendOnline(task).then(chat => finish({ chat }), error => finish({ error: chatFailure(error) }))
  } else {
    if (reply.topic) {
      context.value = reply.topic
      stage.value = reply.step
    }
    turns.value = [...turns.value.slice(-19), reply]
  }
  section.value = ''
  target.value = ''
  // #ifndef H5
  uni.hideKeyboard()
  // #endif
  void nextTick(() => { if (visible.value && turns.value.length) target.value = 'guide-latest' })
}
function submit() {
  if (busy.value) stop()
  else ask(input.value, '', false, true)
}
</script>

<template>
  <MobileBottomSheet v-model="visible" :title="title" close-label="关闭使用指南"
    dialog-id="usage-guide" fullscreen glass-controls :hide-toolbar="!section" :keyboard-height="keyboard" @after-leave="afterLeave">
    <template #heading>
      <view class="guide-heading">
        <MobileAction v-if="section" variant="icon" glass-material="clear" class="guide-back" aria-label="返回对话" @click="browse('')">
          <MobileIcon name="back" size="20px" tone="accent" />
        </MobileAction>
        <MobileAssistantMark v-else size="medium" />
        <text class="guide-head-title" :class="{ 'guide-head-title--center': section }" role="heading" aria-level="2">{{ title }}</text>
        <MobileAction v-if="turns.length && !section" class="guide-new" variant="link" aria-label="新对话" @click="reset">
          <MobileInlineLabel icon="add" icon-size="16px" label="新对话" control label-tone="accent" />
        </MobileAction>
      </view>
    </template>
    <template #toolbar>
      <view class="mobile-workbench-directory">
        <MobileDirectoryTabs :key="categoryKey" :items="tabs" :selected="section" label="操作分类" inline
          controls="guide-top" @select="browse(tabs[$event].value)" />
      </view>
    </template>
    <scroll-view v-if="visible" class="guide-scroll" scroll-y :scroll-into-view="target" :show-scrollbar="false" enhanced>
    <view id="guide-top" class="guide" :class="{ 'guide--directory': section || !tabs.length, 'guide--welcome': !section && !turns.length && tabs.length }">
      <MobileAssistantWelcome v-if="!section && !turns.length && guide.sections && guide.assistant && artwork"
        :greeting="guide.assistant.greeting" :prompt="guide.intro" :artwork="artwork" group-label="按业务查看操作"
        :groups="guide.sections" :starters="examples" :question="input" @browse="browse" @ask="ask($event, $event)" />
      <view v-else-if="section || !turns.length">
        <view v-if="!section" class="guide-welcome">
          <view class="guide-emblem" aria-hidden="true"><MobileIcon name="message" size="27px" color="var(--mobile-workspace-accent)" /></view>
          <text class="guide-title" role="heading" aria-level="3">{{ guide.name }}使用助手</text>
          <text class="guide-summary">{{ guide.intro }} 可以直接提问，也可以从下面开始。</text>
        </view>
        <text class="guide-caption">{{ section ? '选择要了解的操作' : '猜你想问' }}</text>
        <view class="mobile-group">
          <MobileAction v-for="entry in section ? entries : guide.topics" :key="entry.title" class="mobile-row" block wrap
            :aria-label="entry.title" @click="ask(entry.title, entry.title)">
            <MobileIcon v-if="entry.icon" :name="entry.icon" size="20px" color="var(--mobile-workspace-accent)" />
            <view class="mobile-row__body"><text class="mobile-row__label">{{ entry.title }}</text></view>
            <MobileIcon name="chevron" size="15px" tone="muted" />
          </MobileAction>
        </view>
      </view>
      <view v-else aria-live="polite">
        <view v-for="(turn, i) in turns" :id="i === turns.length - 1 ? 'guide-latest' : undefined" :key="i" class="guide-turn">
          <MobileAssistantQuestion :text="turn.question" :show-avatar="!!guide.assistant" :avatar-url="avatarUrl" :name="userName" />
          <view class="guide-speaker">
            <MobileAssistantMark size="small" />
            <text class="guide-byline">{{ title }}</text>
          </view>
          <MobileAssistantAnswer v-if="turn.online" :reply="turn.chat" :error="turn.error" :busy="busy" :pending-label="pendingLabel" @retry="ask(turn.question)" />
          <view v-if="!turn.online || (turn.topic && (turn.chat || turn.error))" class="guide-card">
            <text v-if="turn.online" class="guide-reference">相关操作指南</text>
            <text v-if="turn.topic" class="guide-title" role="heading" aria-level="3">{{ turn.topic }}</text>
            <text v-if="turn.summary" class="guide-summary">{{ turn.summary }}</text>
            <view v-for="(step, index) in turn.steps" :key="index" class="guide-step">
              <view class="guide-num"><text class="guide-ordinal">{{ turn.step ? turn.step + index : index + 1 }}</text></view>
              <text class="guide-copy">{{ step }}</text>
            </view>
            <view v-if="i === turns.length - 1" class="guide-suggestions">
              <MobileAction v-for="action in actions.get(turn.topic)" :key="action.key" class="guide-launch" variant="link"
                :aria-label="action.label" wrap block @click="leaveTo(action.key)">
                <MobileInlineLabel :icon="action.icon" :label="action.label" icon-size="18px" label-tone="accent" icon-color="var(--mobile-workspace-accent)" />
                <MobileIcon name="arrow-right" size="16px" color="var(--mobile-workspace-accent)" />
              </MobileAction>
              <MobileAction v-for="choice in turn.suggestions" :key="choice.text" class="guide-launch" variant="link" wrap
                :aria-label="choice.text" @click="ask(choice.text, choice.preset, true)">
                <text class="guide-link">{{ choice.text }}</text>
              </MobileAction>
            </view>
          </view>
          <MobileAction v-if="i === turns.length - 1 && tabs.length && !busy" variant="link" class="guide-browse"
            aria-label="按分类查看操作" @click="browse(tabs[0].value)">
            <MobileInlineLabel icon="work" label="按分类查看操作" icon-size="16px" label-tone="accent" />
          </MobileAction>
        </view>
      </view>
    </view>
    </scroll-view>
    <template #footer>
      <view class="guide-dock">
        <MobileAssistantShortcuts v-if="!keyboard && guide.shortcuts?.length" class="guide-tools"
          :disabled="busy" :items="guide.shortcuts" @select="leaveTo" />
        <text v-if="issue" class="guide-issue" role="alert">{{ issue }}</text>
        <MobileAssistantComposer :key="editorVersion" :model-value="input" field="guide-question" :limit="limit" enter-to-send
          :busy="busy" :send-label="busy ? '停止回答' : '发送问题'" @update:model-value="editDraft"
          :placeholder="turns.length ? '还想了解什么？' : sendOnline ? '问 AI 或查操作步骤…' : '说说你想办的事…'" @send="submit" @keyboard="keyboard = $event" />
        <text class="guide-footnote">{{ sendOnline ? chatNotice : '仅在本机查找操作步骤，请勿输入密码或单号' }}{{ input.length > limit - 25 ? ' · ' + input.length + '/' + limit : '' }}</text>
      </view>
    </template>
  </MobileBottomSheet>
</template>

<style scoped>
.guide, .guide-welcome, .guide-card, .guide-turn, .guide-dock { display: flex; flex-direction: column; min-width: 0; }
.guide, .guide-dock { box-sizing: border-box; width: 100%; max-width: var(--mobile-workspace-max-width); align-self: center; margin: 0 auto; }
.guide-scroll { height: 100%; width: 100%; }
.guide { padding: 0 var(--mobile-workspace-inset) var(--mobile-space-6); }
.guide--directory { padding-top: var(--mobile-space-3); }
.guide-heading, .guide-speaker, .guide-step { display: flex; flex-direction: row; min-width: 0; }
.guide-heading, .guide-speaker { align-items: center; }
.guide-heading { min-height: 44px; }
/* #ifdef APP && VUE3-VAPOR */
.guide-new { --mobile-inline-control-size: var(--mobile-type-label, 14px); }
/* #endif */
.guide-head-title { flex: 1; min-width: 0; margin-left: 9px; line-height: 1.45; color: var(--mobile-workspace-ink); font-size: var(--mobile-type-subtitle); font-weight: var(--mobile-font-semibold); }
.guide-emblem, .guide-num { display: flex; align-items: center; justify-content: center; flex-shrink: 0; background-color: var(--mobile-workspace-accent-surface); }
.guide-head-title--center { text-align: center; margin-left: var(--mobile-space-3); }
.guide-back.mobile-action { background-color: var(--mobile-workspace-canvas); border-radius: 22px; }
.guide-emblem { width: 52px; height: 52px; border-radius: var(--mobile-glass-radius, 14px); margin-bottom: var(--mobile-space-3); }
.guide-welcome { padding: var(--mobile-space-5) var(--mobile-space-1); }
.guide-browse.mobile-action { align-self: flex-start; font-size: var(--mobile-type-name); margin-top: var(--mobile-space-2); color: var(--mobile-workspace-accent); }
.guide-card { background-color: var(--mobile-workspace-surface); border: 1px solid var(--mobile-workspace-line); border-radius: var(--mobile-workspace-card-radius, 16px); padding: var(--mobile-space-4); }
.guide-title, .guide-copy { color: var(--mobile-workspace-ink); line-height: 1.55; }
.guide-title { font-size: var(--mobile-type-title); font-weight: var(--mobile-font-semibold); }
.guide-summary, .guide-caption, .guide-speaker, .guide-footnote { color: var(--mobile-workspace-muted); line-height: 1.55; }
.guide-summary, .guide-caption, .guide-copy, .guide-link { font-size: var(--mobile-type-body); }
.guide-summary { margin-top: var(--mobile-space-1); }
.guide-caption { display: block; margin: var(--mobile-space-2) 0 var(--mobile-space-2) var(--mobile-space-1); font-weight: var(--mobile-font-semibold); }
.guide-turn { padding: var(--mobile-space-3) 0; }
/* #ifdef APP-HARMONY */
.guide-copy, .guide-link { word-break: break-all; }
/* #endif */
/* #ifndef APP-HARMONY */
.guide-copy, .guide-link { word-break: break-word; }
/* #endif */
.guide-speaker, .guide-footnote, .guide-ordinal { font-size: var(--mobile-type-caption); }
.guide-speaker { margin: var(--mobile-space-3) 0 var(--mobile-space-1) var(--mobile-space-1); }
.guide-step { align-items: flex-start; margin-top: var(--mobile-space-3); }
.guide-num { width: 24px; height: 24px; border-radius: 12px; margin-right: var(--mobile-space-2); }
.guide-copy { flex: 1; min-width: 0; }
.guide-ordinal, .guide-link { color: var(--mobile-workspace-accent); font-weight: var(--mobile-font-semibold); }
.guide-suggestions { padding-top: var(--mobile-space-2); }
.guide-byline { margin-left: var(--mobile-space-2); color: var(--mobile-workspace-muted); font-size: var(--mobile-type-name); }
.guide-launch.mobile-action {
  --mobile-action-link-height: 46px;
  display: flex; flex-direction: row; align-items: center; font-size: var(--mobile-type-action); font-weight: 600; color: var(--mobile-workspace-accent);
  width: 100%; padding: 0 4px; min-height: 46px; justify-content: space-between; text-align: left;
  --mobile-inline-label-color: var(--mobile-workspace-accent);
}
.guide-issue { color: var(--tms-red-strong); font-size: var(--mobile-type-label); padding: 4px; }
.guide-reference { display: block; color: var(--mobile-workspace-muted); font-size: var(--mobile-type-label); margin-bottom: 4px; }
.guide-footnote { text-align: center; margin-top: 7px; }
/* #ifdef H5 */
.guide--welcome { min-height: 100%; background: linear-gradient(178deg, var(--mobile-workspace-accent-surface), transparent 255px); }
.guide-copy { overflow-wrap: anywhere; }
@media (max-height: 470px) {
  .guide-tools { display: none; }
  .guide-footnote { margin-top: 3px; }
}
/* #endif */
</style>
