// Concrete weights used by shared screens, clipped to the 400–700 axis in H5.
export const tmsWeights = [400, 500, 550, 600, 620, 650, 680, 690, 700]

export function nativeTextProfile(recipe, platform) {
  if (platform !== 'android' && platform !== 'harmony') return
  if (recipe.nativeTypography === 'tms-sc') return 'tms-sc'
  if (recipe.nativeTypography === 'noto-sc') return platform
}

export function textFonts(profile) {
  if (profile === 'tms-sc') return tmsWeights.map(weight => 'tms-sc-' + weight + '.ttf')
  if (profile === 'harmony') return [400, 500, 700].map(weight => 'pro-sc-' + weight + '.ttf')
  return []
}

export function tmsFamily(value) {
  const weight = value === 'bold' ? 700 : value === 'normal' || value == null ? 400 : Number(value)
  if (!Number.isFinite(weight)) return
  const nearest = tmsWeights.reduce((a, b) => Math.abs(weight - b) < Math.abs(weight - a) ? b : a)
  return 'TmsSC' + nearest
}
