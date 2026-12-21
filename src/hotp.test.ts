import assert from 'node:assert/strict'
import {describe, it} from 'node:test'
import {DT, generateKey, hotp} from './hotp.ts'

// RFC 4226 Appendix D uses this ASCII secret
const SECRET_ASCII = '12345678901234567890'
const secret = () => new TextEncoder().encode(SECRET_ASCII)

// RFC 4226 Appendix D test vectors (6 digits, SHA-1, counters 0..9)
const RFC4226_VECTORS = [
  '755224',
  '287082',
  '359152',
  '969429',
  '338314',
  '254676',
  '287922',
  '162583',
  '399871',
  '520489',
]

describe('hotp', () => {
  it('matches RFC 4226 Appendix D test vectors', async () => {
    const s = secret()
    for (let counter = 0; counter < RFC4226_VECTORS.length; counter++) {
      const code = await hotp({secret: s, counter})
      assert.equal(code, RFC4226_VECTORS[counter], `counter=${counter}`)
    }
  })

  it('produces deterministic output for the same input', async () => {
    const s = secret()
    const a = await hotp({secret: s, counter: 42})
    const b = await hotp({secret: s, counter: 42})
    assert.equal(a, b)
  })

  it('supports 6, 7 and 8 digits', async () => {
    const s = secret()
    const c6 = await hotp({secret: s, counter: 0, digits: 6})
    const c7 = await hotp({secret: s, counter: 0, digits: 7})
    const c8 = await hotp({secret: s, counter: 0, digits: 8})
    // RFC 4226 counter=0 with 6 digits is '755224'
    assert.equal(c6, '755224')
    assert.equal(c7, '4755224')
    assert.equal(c8, '84755224')
  })

  it('throws RangeError on invalid digits', async () => {
    await assert.rejects(
      // @ts-expect-error - intentionally invalid at runtime
      hotp({secret: secret(), counter: 0, digits: 5}),
      /digits must be 6, 7 or 8/,
    )
  })

  it('throws RangeError on negative counter', async () => {
    await assert.rejects(
      hotp({secret: secret(), counter: -1}),
      /counter must be a non-negative integer/,
    )
  })

  it('throws RangeError on non-integer counter', async () => {
    await assert.rejects(
      hotp({secret: secret(), counter: 1.5}),
      /counter must be a non-negative integer/,
    )
  })

  it('does not mutate the caller options object', async () => {
    const s = secret()
    const opts = {secret: s, counter: 0}
    await hotp(opts)
    assert.deepEqual(opts, {secret: s, counter: 0})
    assert.equal('digits' in opts, false)
  })

  it('accepts ArrayBuffer secret as well as Uint8Array', async () => {
    const bytes = secret()
    const codeFromBytes = await hotp({secret: bytes, counter: 0})
    const codeFromBuffer = await hotp({secret: bytes.buffer, counter: 0})
    assert.equal(codeFromBytes, codeFromBuffer)
  })
})

describe('generateKey', () => {
  it('returns an Uint8Array of the hash length', async () => {
    for (const [alg, expected] of [['SHA-1', 20], ['SHA-256', 32], ['SHA-512', 64]] as const) {
      const sig = await generateKey(secret(), 0, alg)
      assert.ok(sig instanceof Uint8Array)
      assert.equal(sig.byteLength, expected)
    }
  })

  it('throws on negative counter', async () => {
    await assert.rejects(
      generateKey(secret(), -1),
      /counter must be a non-negative integer/,
    )
  })
})

describe('DT (dynamic truncation)', () => {
  it('works identically on ArrayBuffer and on a Uint8Array view', async () => {
    // 24 bytes with a 20-byte view starting at offset 4
    const full = crypto.getRandomValues(new Uint8Array(24))
    const view = full.subarray(4, 24) // byteOffset = 4, byteLength = 20
    const copy = new Uint8Array(20)
    copy.set(view) // fresh 20-byte buffer at offset 0

    assert.equal(DT(view), DT(copy.buffer))
  })

  it('returns a 31-bit non-negative integer', async () => {
    const sig = await generateKey(secret(), 0)
    const v = DT(sig)
    assert.ok(Number.isInteger(v))
    assert.ok(v >= 0 && v <= 0x7fff_ffff)
  })
})
