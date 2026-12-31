import { ref } from 'vue'

// The Web and native previews share only state owned by the open control gallery.
export function useGlassPreview() {
  const section = ref('预览')
  const cardTab = ref('城市')
  const page = ref(0)
  const name = ref('')
  const query = ref('')
  const destination = ref('')
  const volume = ref(60)
  const remind = ref(true)
  const repeat = ref(false)
  const sheet = ref(false)
  const snap = ref(0.6)
  const dialog = ref(false)

  function changeVolume(action: string) {
    if (action === '重置') volume.value = 60
    else volume.value = Math.max(0, Math.min(100, volume.value + (action === '增大' ? 5 : -5)))
    return '当前音量 ' + volume.value + '%'
  }

  return { section, cardTab, page, name, query, destination, volume, remind, repeat, sheet, snap, dialog, changeVolume }
}
