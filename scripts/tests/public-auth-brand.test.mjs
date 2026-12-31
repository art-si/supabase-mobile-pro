import assert from 'node:assert/strict'
import test from 'node:test'
import { readPublicAuthBrand } from '../../packages/mobile-core/src/utils/account/login/public-auth-brand.ts'

test('public login branding prefers the configured short name, with safe fallback', () => {
  assert.deepEqual(readPublicAuthBrand({ siteShortName: '  业务台  ', siteName: '集团工作平台', logoUrl: ' https://assets.example.test/mark.png?v=3 ' }), {
    brandName: '业务台', logoUrl: 'https://assets.example.test/mark.png?v=3',
  })
  assert.deepEqual(readPublicAuthBrand({ siteShortName: false, siteName: '集团工作平台' }), { brandName: '集团工作平台', logoUrl: '' })
  assert.deepEqual(readPublicAuthBrand({}), { brandName: '', logoUrl: '' })
})

test('public logo rejects credentialed, insecure, relative and malformed URLs', () => {
  for (const logoUrl of [
    'http://assets.example.test/a.png',
    'https://name:secret@assets.example.test/a.png',
    'https://assets.example.test\\a.png',
    '//assets.example.test/a.png',
    'data:image/png;base64,a',
    'https://assets.example.test/a b.png',
  ]) assert.equal(readPublicAuthBrand({ logoUrl }).logoUrl, '')
})
