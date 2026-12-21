import assert from 'node:assert/strict'
import {describe, it} from 'node:test'
import {otpauth} from './otpauth.ts'

const SECRET = new TextEncoder().encode('12345678901234567890')
// RFC 4226 secret in unpadded base32
const SECRET_B32 = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'

describe('otpauth', () => {
  it('builds a default TOTP URI', () => {
    const uri = otpauth({secret: SECRET, label: 'user@example.com'})
    assert.equal(uri.protocol, 'otpauth:')
    assert.equal(uri.hostname, 'totp')
    assert.equal(decodeURIComponent(uri.pathname.slice(1)), 'user@example.com')
    assert.equal(uri.searchParams.get('secret'), SECRET_B32)
    assert.equal(uri.searchParams.get('algorithm'), 'SHA1')
  })

  it('encodes issuer and label correctly', () => {
    const uri = otpauth({
      secret: SECRET,
      label: 'user@example.com',
      issuer: 'My App',
    })
    assert.equal(uri.searchParams.get('issuer'), 'My App')
    assert.equal(decodeURIComponent(uri.pathname.slice(1)), 'user@example.com')
  })

  it('passes through digits, period, alg and type', () => {
    const uri = otpauth({
      secret: SECRET,
      label: 'a',
      issuer: 'i',
      type: 'totp',
      alg: 'SHA256',
      digits: 8,
      period: 60,
    })
    assert.equal(uri.searchParams.get('digits'), '8')
    assert.equal(uri.searchParams.get('period'), '60')
    assert.equal(uri.searchParams.get('algorithm'), 'SHA256')
  })

  it('produces a HOTP URI with counter', () => {
    const uri = otpauth({secret: SECRET, label: 'a', type: 'hotp', counter: 5})
    assert.equal(uri.hostname, 'hotp')
    assert.equal(uri.searchParams.get('counter'), '5')
  })

  it('accepts counter = 0 for HOTP (not treated as missing)', () => {
    const uri = otpauth({secret: SECRET, label: 'a', type: 'hotp', counter: 0})
    assert.equal(uri.searchParams.get('counter'), '0')
  })

  it('throws when HOTP is missing counter', () => {
    assert.throws(
      () => otpauth({secret: SECRET, label: 'a', type: 'hotp'}),
      /counter is required for HOTP/,
    )
  })

  it('omits optional params when not provided', () => {
    const uri = otpauth({secret: SECRET, label: 'a'})
    assert.equal(uri.searchParams.has('digits'), false)
    assert.equal(uri.searchParams.has('period'), false)
    assert.equal(uri.searchParams.has('issuer'), false)
  })

  it('accepts ArrayBuffer secret', () => {
    const uri = otpauth({secret: SECRET.buffer, label: 'a'})
    assert.equal(uri.searchParams.get('secret'), SECRET_B32)
  })

  it('does not mutate the caller options object', () => {
    const opts = {secret: SECRET, label: 'a'}
    otpauth(opts)
    assert.deepEqual(opts, {secret: SECRET, label: 'a'})
  })
})
