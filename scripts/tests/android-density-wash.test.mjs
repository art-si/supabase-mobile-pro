import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { workspaceWashPlan } from '../../packages/mobile-core/src/utils/glass/dock/native-workspace-wash.ts'

const plan = workspaceWashPlan({
  width: 411, height: 838, base: '#f2f3f7', accent: '#0f6b5b', dark: false, tabbed: true, auth: false
})

// Independent projection into the uploaded plan. The 1080×2201 window
// covers only part of the last column and row of its 412×839 CSS viewport.
function expected(x, y) {
  const px = (x + .5) / 2.625 * plan.width / 412
  const py = (y + .5) / 2.625 * plan.height / 839
  const row = 1 + (y - 1) % 574
  let rank = 0
  for (let bit = 0; bit < 3; bit++) rank = rank * 4 + 2 * ((row >> bit) & 1) + ((x >> bit) & 1)
  const offset = (rank - 31.5) * 4
  const noise = Math.fround((offset - Math.sign(offset) * .5) / 255)
  const rgb = [plan.base >> 16, (plan.base >> 8) & 255, plan.base & 255]
  const lights = plan.layers.split(',').map(Number)
  for (let i = 0; i < lights.length; i += 8) {
    const [cx, cy, rx, ry, alpha, ...source] = lights.slice(i, i + 8)
    const a = alpha * (1 - Math.hypot((px - cx) / rx, (py - cy) / ry))
    const coverage = Math.floor(255 * a + .5 - 1 / 1024)
    if (coverage <= 0) continue
    for (let c = 0; c < 3; c++) {
      rgb[c] = Math.min(coverage, Math.floor(source[c] * a + noise + .5 - 1 / 1024))
        + Math.round(rgb[c] * (255 - coverage) / 255)
    }
  }
  return 0xff000000 + (rgb[0] << 16) + (rgb[1] << 8) + rgb[2]
}

test('Android wash samples physical centres across strip and tile seams with a bounded fallback', t => {
  const source = readFileSync(new URL('../../packages/mobile-core/uni_modules/mobile-pro-glass/utssdk/app-android/GlassWash.java', import.meta.url), 'utf8')
  const grid = source.slice(source.indexOf('static final class Grid'), source.indexOf('private static Grid measure'))
  const raster = source.slice(source.indexOf('static final class Raster'), source.lastIndexOf('}'))
  const limit = source.match(/private static final int MAX_PIXELS = [^;]+;/)[0]
  const dir = mkdtempSync(join(tmpdir(), 'android-density-wash-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const file = join(dir, 'Check.java')
  const rows = [0, 1, 29, 30, 31, 573, 574, 575, 576, 1148, 1149, 1722, 1723, 2189, 2190, 2200]
  const columns = [0, 1, 2, 3, 4, 5, 6, 7, 29, 128, 367, 510, 646, 922, 1078, 1079]
  writeFileSync(file, `import java.util.Arrays;
    class Check {
      ${limit}
      ${grid}
      ${raster}
      static Raster image(Grid grid) {
        return new Raster(grid, ${plan.base}, "${plan.layers}", ${plan.width}, ${plan.height});
      }
      public static void main(String[] args) {
        Grid view = Grid.align(411,838,1082,2202,0,-1,1080,2201,2.625f);
        Raster r = image(view);
        if (r.width != 1080 || r.height != 2201 || r.tile != 576 || r.width * r.stripRows > 32768)
          throw new AssertionError("physical bounds or scratch memory");
        for (Grid other : new Grid[] { Grid.align(411,838,1079,2201,0,0,1079,2201,2.625f),
              Grid.align(411,838,1080,2201,0,0,1080,2201,2.6251f) }) {
          if (view.width != other.width || view.height != other.height ||
              view.bitmapKey("same").equals(other.bitmapKey("same"))) throw new AssertionError("cache");
        }
        Raster over = image(Grid.align(683,683,2048,2049,0,0,2048,2049,3f));
        Raster ime = image(Grid.align(360,400,1080,1200,0,0,1080,2201,3f));
        if (over.width != 683 || over.height != 683 || over.tile != 256 ||
            ime.width != 360 || ime.height != 400) throw new AssertionError("logical fallback");
        int[] pixels = new int[r.width * r.stripRows];
        for (int y = 0; y < r.height;) {
          int n = r.paint(pixels, y);
          if (n <= 0 || y + n > r.height) throw new AssertionError("strip");
          for (int row : new int[] {${rows}}) if (row >= y && row < y + n)
            for (int x : new int[] {${columns}})
              System.out.println(Integer.toUnsignedString(pixels[(row - y) * r.width + x]));
          y += n;
        }
      }
    }`)
  const result = spawnSync('java', [file], { encoding: 'utf8', windowsHide: true })
  if (result.error?.code === 'ENOENT') return t.skip('The Android JDK is unavailable')
  assert.equal(result.status, 0, result.error?.message || result.stderr)
  const actual = result.stdout.trim().split(/\s+/).map(Number)
  assert.equal(actual.length, rows.length * columns.length)
  for (const y of rows) for (const x of columns) assert.equal(actual.shift(), expected(x, y), `pixel ${x},${y}`)
})
