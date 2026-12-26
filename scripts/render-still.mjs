import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

// snapshot_display occasionally reports a write failure even when the shell
// exits successfully. Only retry an explicit write failure on a static screen.
// No image is examined to decide whether another sample should be taken.
export function harmonyStill({ foreground, shell, receive, retries }) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const path = '/data/local/tmp/render-' + randomUUID() + '.png'
    foreground()
    try {
      const log = shell('snapshot_display -t png -f ' + path)
      if (/error: snapshot .*write to .*failed/i.test(log) && attempt < 2) {
        retries.push({ attempt: attempt + 1, message: log.trim() })
        shell('sleep 0.5')
        continue
      }
      assert.match(log, /success: snapshot .*as png/i)
      const image = receive(path)
      assert.equal(image.toString('hex', 0, 8), '89504e470d0a1a0a', 'Expected a PNG snapshot')
      return image
    } finally {
      shell('rm -f ' + path)
    }
  }
}
