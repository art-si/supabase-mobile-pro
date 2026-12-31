import { readText as stringValue } from '../../data/api-values.ts'
export type PublicAuthBrand = { brandName: string; logoUrl: string }

// The policy is public, but the client should never request non-HTTPS or credentialed logo URLs.
export function readPublicAuthBrand(config: Record<string, unknown>): PublicAuthBrand {
  const logo = stringValue(config.logoUrl, 1600)
  return {
    brandName: stringValue(config.siteShortName, 48) || stringValue(config.siteName, 48),
    logoUrl: /^https:\/\/[a-z0-9.-]+(?::[0-9]{1,5})?\/[^\s\\]+$/i.test(logo) && !logo.includes('@') ? logo : '',
  }
}
