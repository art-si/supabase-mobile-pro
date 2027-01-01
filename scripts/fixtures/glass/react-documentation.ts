// Text and display values from the MIT React documentation at 2107a389.
// The isolated comparison and its gallery share these strings. They are not application data.
import type { GlassPreview } from '@mobile-core/glass-preview'

export const reactExampleContent: GlassPreview = {
  messages: {
    title: 'Spring launch',
    news: [
      ['Event created', 'Friday, June 12 at 10:00', 'Undo'],
      ['Message sent', 'To the whole design team', 'Undo'],
      ['Hollis joined the board', 'They can edit the launch plan', 'Open'],
      ['Invoice sent', 'Inès Moreau · $240.00', 'View'],
    ],
    tips: [
      ['Hollis Grant', 'Can you review the draft before noon?', 'HG', '#2563eb'],
      ['Inès Moreau', 'The invoice went out this morning.', 'IM', '#db2777'],
      ['Tomás Rey', 'Lunch at one? The usual place.', 'TR', '#059669'],
    ],
    typeSamples: [
      ['Success', 'Changes saved', ''],
      ['Info', 'A new version is ready', 'Reload the page to use it.'],
      ['Warning', 'Storage is almost full', ''],
      ['Error', 'Changes not saved', 'You are offline. Reconnect, then try again.'],
      ['Promise', 'Uploading photos…', ''],
    ],
    failure: 'Upload failed',
    retryHint: 'Check your connection and try again.',
    success: 'Photos uploaded',
    successHint: '12 photos added to Summer trip',
  },
  counter: { values: { day: '8.4', week: '52.1', month: '214', year: '2,480' }, unit: 'km', label: 'Distance this' },
  card: { title: 'Istanbul', value: '16°', label: 'Cloudy', note: 'H:19° L:15°' },
  legend: [
    { title: 'Design review', note: '10:00 · Studio', colour: '#0a84ff' },
    { title: 'Team standup', note: '14:30 · Room 4', colour: '#ff6b3d' },
  ],
  gauges: [
    ['Phone', 82, 'Smartphone'], ['Earbuds', 64, 'Headphones'], ['Watch', 18, 'SmartWatch01'],
  ],
  ring: { value: '420', max: '600', label: 'Move · kcal' },
  bar: { title: 'Now playing', label: 'Slow Liquid', note: 'Glasswork', value: '1:12', max: '-2:04' },
  palette: {
    title: 'Lisbon, May', count: '8 photos', open: 'Share album', done: 'Link copied',
    dialog: 'Share This Album', hint: 'Anyone with the link can see all 8 photos. You can turn it off at any time.',
    confirm: 'Copy Link', cancel: 'Not Now',
  },
  rows: [
    ['Starter', '$0', 'One project, community support'],
    ['Team', '$24', 'Unlimited projects, shared library'],
    ['Scale', '$96', 'Audit log, SSO and priority support'],
  ],
  badges: {
    highlight: 'Popular', title: 'Night Drive LP', before: '$26', after: '$18', label: 'Sale',
    note: 'Tonight, 21:00 · Hall B', tint: 'Sold out',
  },
  dialog: { prompt: 'Save the changes to “Spring launch”?', hint: 'Everyone on the team will see the new name.' },
  tip: { show: 'New message', action: 'Reply', selected: 'Replying to' },
  transition: {
    ready: '$48.00', start: 'Pay now', pending: 'Paying', done: 'Paid',
    reset: 'Back to the order', hint: 'Two tickets, Friday at 20:00',
  },
  validation: { check: 'Subscribe', valid: 'Subscribed' },
}
