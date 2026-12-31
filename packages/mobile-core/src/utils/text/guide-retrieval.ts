/**
 * Local, extractive help. Fit a character n-gram nearest-neighbour index on the
 * current screen's permitted examples only. Questions, records and sessions
 * never leave the device; the answer is always a reviewed handbook entry.
 */
export interface GuideAction {
  key: string
  label: string
  icon: string
}

export interface GuideSection extends GuideAction {
  tone?: 'accent' | 'info' | 'warning'
  color?: string
}

export interface GuideTopic {
  section?: string
  icon?: string
  actions?: readonly GuideAction[]
  title: string
  purpose: string
  examples: readonly string[]
  steps: readonly string[]
}

export interface UsageGuide {
  name: string
  intro: string
  topics: readonly GuideTopic[]
  assistant?: { title: string; greeting: string }
  onlineScope?: { outsideScopeMessage: string }
  sections?: readonly GuideSection[]
  shortcuts?: readonly GuideAction[]
}

export function topic(title: string, purpose: string, examples: string[], steps: string[]): GuideTopic {
  return { title, purpose, examples, steps }
}

function operationWording(value: string) {
  return value.normalize('NFKC').trim().toLowerCase().replace(/[ \t]+/g, '')
    .replace(/^(?:你好[,，]?|您好[,，]?)?(?:请问一下|请问|我想问一下|我想知道)?/, '')
    .replace(/[?？!！。]+$/, '').replace(/(?:呢|呀|啊)$/, '')
}

// This gate matches the entire question. The fuzzy handbook search below is
// useful for suggestions but cannot authorize sending free text to a model.
export function matchOnlineGuideTopic(topics: readonly GuideTopic[], question: string) {
  if (!question || question.length > 120) return undefined
  const query = operationWording(question)
  return topics.find(entry => [entry.title, ...entry.examples].some(label => operationWording(label) === query))
}

function terms(input: string) {
  const clean = input.toLowerCase().slice(0, 120)
    .replace(/请问|想知道|我想|怎么样|怎么|怎样|如何|为什么|在哪[儿里]?|可以|什么|操作|一下|这个|我的|需要|能不能|能否|[呀啊嘛呢吗么的了]/g, '')
  const words = clean.match(/[a-z0-9]+|[\u3400-\u9fff]+/g) || []
  const counts = new Map<string, number>()
  for (const word of words) {
    if (/^[a-z0-9]/.test(word)) {
      counts.set(word, 1)
      continue
    }
    for (let i = 0; i < word.length; i++) {
      for (let n = 1; n <= 3 && i + n <= word.length; n++) {
        const gram = word.slice(i, i + n)
        counts.set(gram, n === 1 ? 0.42 : 1)
      }
    }
  }
  return counts
}

export function trainGuide(topics: readonly GuideTopic[]) {
  const examples = topics.flatMap(entry =>
    [entry.title, ...entry.examples].map(label => ({ entry, vector: terms(label) })))
  const frequency = new Map<string, number>()
  for (const { vector } of examples) {
    vector.forEach((_, word) => frequency.set(word, (frequency.get(word) || 0) + 1))
  }
  function normalize(vector: Map<string, number>) {
    let length = 0
    vector.forEach((weight, word) => {
      const idf = 1 + Math.log((examples.length + 1) / ((frequency.get(word) || 0) + 1))
      const value = weight * idf
      length += value * value
      vector.set(word, value)
    })
    if (length) vector.forEach((value, word) => vector.set(word, value / Math.sqrt(length)))
    return vector
  }
  for (const { vector } of examples) normalize(vector)

  return (question: string) => {
    const query = normalize(terms(question))
    const scores = new Map<GuideTopic, number>()
    for (const { entry, vector } of examples) {
      let cosine = 0
      let phrase = false
      query.forEach((value, word) => {
        const known = vector.get(word)
        if (!known) return
        if (word.length > 1) phrase = true
        cosine += value * known
      })
      // Don't turn an accidental shared character into an instruction.
      if (phrase || query.size === 1) scores.set(entry, Math.max(scores.get(entry) || 0, cosine))
    }
    return Array.from(scores, ([entry, score]) => ({ entry, score }))
      .filter(item => item.score >= 0.12)
      .sort((left, right) => right.score - left.score)
      .slice(0, 4)
  }
}

export interface GuideReply {
  question: string
  topic: string
  summary: string
  steps: readonly string[]
  step: number
  suggestions: { text: string; preset?: string }[]
}

const ordinalWords = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十']
export function answerGuideQuestion(
  topics: readonly GuideTopic[], match: ReturnType<typeof trainGuide>, question: string,
  previous?: GuideTopic, previousStep = 0, preset = '',
): GuideReply {
  const safePrevious = previous && topics.find(item => item.title === previous.title)
  const exact = topics.find(item => item.title === (preset || question))
  const [best, second] = exact ? [] : match(question)
  const strong = best && best.score > 0.26 && (!second || best.score - second.score > 0.04) ? best.entry : undefined
  const shorthand = question.trim().replace(/[？?。，！!\s]/g, '')
  const ordinal = shorthand.match(/^(?:详细说说|再说下|那)?第([一二三四五六七八九十0-9]+)步(?:怎么做|怎么弄|在哪|是什么|呢)?$/)?.[1]
  const following = /^(那|然后|再)?(下一步|接下来|然后)(怎么做|做什么|怎么办|呢|是什么)?$/.test(shorthand)
  const more = /^(那|再)?(具体怎么做|详细点|详细说说|展开说说|这一项呢|这一步怎么做|怎么操作)$/.test(shorthand)
  const stepQuestion = Number(ordinal) || (ordinal ? ordinalWords.indexOf(ordinal) + 1 : 0)
  const contextual = !exact && Boolean(safePrevious && (stepQuestion || following || more))
  const entry = contextual ? safePrevious : (exact || strong)
  if (!entry) {
    const matches = match(question).map(item => item.entry)
    const alternatives = (matches.length ? matches : topics).slice(0, 3)
    return { question, topic: '', summary: matches.length
      ? '我还不能确定你问的是哪项操作。选一个相关问题，或补充应用名称和动作。'
      : '这个问题没有匹配到本系统的操作说明。可以换个问法，或从下方选一个问题。',
    steps: [], step: 0, suggestions: alternatives.map(item => ({ text: item.title, preset: item.title })) }
  }
  const index = contextual ? stepQuestion || (following ? previousStep + 1 : previousStep || 1) : 0
  if (index > entry.steps.length) {
    return { question, topic: entry.title, summary: '这项操作的步骤已经讲完。可以回看完整流程，或再问其他操作。',
      steps: [], step: entry.steps.length, suggestions: [{ text: entry.title, preset: entry.title }] }
  }
  const next = index || 1
  const nextChoices = next < entry.steps.length ? [{ text: '下一步怎么做？' }] : []
  return { question, topic: entry.title, summary: index ? '' : entry.purpose,
    steps: index ? entry.steps.slice(index - 1, index) : entry.steps, step: index,
    suggestions: index ? [...nextChoices, { text: entry.title, preset: entry.title }]
      : [{ text: '第一步怎么做？' }, ...topics.filter(item => item !== entry).slice(0, 2).map(item => ({ text: item.title, preset: item.title }))] }
}
