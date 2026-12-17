const root = document.documentElement
const picker = document.querySelector('.picker')
const language = document.querySelector('#language')
const settings = document.querySelector('dialog')
const openSettings = document.querySelector('#open')
const labels = document.querySelectorAll('[data-zh]')
for (const label of labels) label.dataset.en = label.textContent

function localize(zh) {
  root.lang = zh ? 'zh-CN' : 'en'
  language.lang = zh ? 'en' : 'zh-CN'
  language.firstElementChild.textContent = zh ? 'EN' : '中文'
  picker.setAttribute('aria-label', zh ? '时段' : 'Time of day')
  openSettings.setAttribute('aria-label', zh ? '显示设置' : 'Display settings')
  for (const label of labels) label.textContent = zh ? label.dataset.zh : label.dataset.en
}

localize(navigator.language.toLowerCase().startsWith('zh'))
language.addEventListener('click', () => localize(root.lang === 'en'))
openSettings.addEventListener('click', () => settings.showModal())
function syncSelection() {
  root.dataset.scene = picker.querySelector(':checked').value
}
picker.addEventListener('change', syncSelection)
window.addEventListener('pageshow', syncSelection)

// A system preference always wins over the preview toggle.
for (const [key, preference] of [['opaque', 'transparency'], ['still', 'motion']]) {
  const input = document.getElementById(key)
  const system = matchMedia('(prefers-reduced-' + preference + ': reduce)')
  let manual = false
  function applyPreference() {
    input.disabled = system.matches
    input.checked = manual || system.matches
    root.toggleAttribute('data-' + key, input.checked)
  }
  input.addEventListener('change', () => {
    manual = input.checked
    applyPreference()
  })
  system.addEventListener?.('change', applyPreference)
  applyPreference()
}

// Deterministic decorative background, drawn once without a render loop.
let seed = 719
function random() {
  seed = seed * 16807 % 2147483647
  return seed / 2147483647
}
const ripples = document.querySelector('#ripples')
for (let i = 0; i < 490; i++) {
  const y = random() ** 1.6
  const reflection = i % 3 === 0
  const x = reflection ? 844 + (random() - .5) * (68 + y * 316) : random() * 1440
  const stroke = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  stroke.setAttribute('d', 'M' + x + ' ' + (517 + y * 282) + 'h' + (5 + random() * 63))
  stroke.setAttribute('stroke', reflection ? 'var(--sun)' : 'var(--glint)')
  stroke.setAttribute('stroke-width', .55 + y * 1.9)
  stroke.setAttribute('opacity', random() * (reflection ? .75 : .33))
  ripples.append(stroke)
}
const pines = document.querySelector('#pines')
for (const [start, end, y] of [[418, 563, 562], [828, 1000, 538]]) {
  for (let x = start; x < end; x += 3) {
    const scale = (.15 + Math.sin((x - start) / (end - start) * Math.PI)) * (.4 + random() * .92)
    const tree = document.createElementNS('http://www.w3.org/2000/svg', 'use')
    tree.setAttribute('href', '#pine')
    tree.setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(' + scale + ')')
    pines.append(tree)
  }
}
