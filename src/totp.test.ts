import assert from 'node:assert/strict'
import {afterEach, describe, it} from 'node:test'
import {mock} from 'node:test'
import {getRemainingTime, getTimeCounter, totp, totpValidate} from './totp.ts'

// RFC 6238 test vectors (8 digits). Secrets per algorithm from the RFC.
const SECRETS = {
  'SHA-1': new TextEncoder().encode('12345678901234567890'),
  'SHA-256': new TextEncoder().encode('12345678901234567890123456789012'),
  'SHA-512': new TextEncoder().encode('1234567890123456789012345678901234567890123456789012345678901234'),
}

// [time, SHA-1, SHA-256, SHA-512]
const RFC6238_VECTORS: Array<[number, string, string, string]> = [
  [59, '94287082', '46119246', '90693936'],
  [1111111109, '07081804', '68084774', '25091201'],
  [1111111111, '14050471', '67062674', '99943326'],
  [1234567890, '89005924', '91819424', '93441116'],
  [2000000000, '69279037', '90698825', '38618901'],
  [20000000000, '65353130', '77737706', '47863826'],
]

afterEach(() => {
  mock.timers.reset()
})

describe('totp', () => {
  it('matches RFC 6238 test vectors for SHA-1, SHA-256, SHA-512', async () => {
    for (const [time, sha1, sha256, sha512] of RFC6238_VECTORS) {
      const counter = Math.floor(time / 30)
      assert.equal(
        await totp({secret: SECRETS['SHA-1'], counter, digits: 8, alg: 'SHA-1'}),
        sha1,
        `SHA-1   t=${time}`,
      )
      assert.equal(
        await totp({secret: SECRETS['SHA-256'], counter, digits: 8, alg: 'SHA-256'}),
        sha256,
        `SHA-256 t=${time}`,
      )
      assert.equal(
        await totp({secret: SECRETS['SHA-512'], counter, digits: 8, alg: 'SHA-512'}),
        sha512,
        `SHA-512 t=${time}`,
      )
    }
  })

  it('uses the current time when counter is omitted', async () => {
    mock.timers.enable({apis: ['Date']})
    mock.timers.setTime(59 * 1000) // t = 59 => counter = 1
    const code = await totp({secret: SECRETS['SHA-1'], digits: 8})
    assert.equal(code, '94287082')
  })

  it('throws RangeError on invalid digits', async () => {
    await assert.rejects(
      // @ts-expect-error - intentionally invalid at runtime
      totp({secret: SECRETS['SHA-1'], digits: 9}),
      /digits must be 6, 7 or 8/,
    )
  })

  it('does not mutate the caller options object', async () => {
    const opts = {secret: SECRETS['SHA-1'], digits: 8 as const}
    await totp(opts)
    assert.deepEqual(opts, {secret: SECRETS['SHA-1'], digits: 8})
  })
})

describe('getRemainingTime', () => {
  it('returns stepWindow - (now % stepWindow)', () => {
    mock.timers.enable({apis: ['Date']})
    mock.timers.setTime(0) // 0 % 30 = 0 → 30 remaining
    assert.equal(getRemainingTime(), 30)
    mock.timers.setTime(29_999) // 29 % 30 = 29 → 1 remaining
    assert.equal(getRemainingTime(), 1)
    mock.timers.setTime(30_000) // 30 % 30 = 0 → 30 remaining
    assert.equal(getRemainingTime(), 30)
  })

  it('respects custom stepWindow', () => {
    mock.timers.enable({apis: ['Date']})
    mock.timers.setTime(0)
    assert.equal(getRemainingTime(60), 60)
  })
})

describe('getTimeCounter', () => {
  it('returns floor(now / (1000 * step))', () => {
    mock.timers.enable({apis: ['Date']})
    mock.timers.setTime(59_999)
    assert.equal(getTimeCounter(), 1) // floor(59.999/30) = 1
    mock.timers.setTime(60_000)
    assert.equal(getTimeCounter(), 2)
  })
})

describe('totpValidate', () => {
  const secret = SECRETS['SHA-1']

  it('accepts a code for the current counter', async () => {
    const counter = 1000
    const code = await totp({secret, counter})
    assert.equal(await totpValidate({secret, counter, code}), true)
  })

  it('rejects a code for a mismatched counter with window = 0', async () => {
    const code = await totp({secret, counter: 1000})
    assert.equal(await totpValidate({secret, counter: 1001, code, window: 0}), false)
  })

  it('accepts codes within ±window steps', async () => {
    const counter = 1000
    const code = await totp({secret, counter})

    assert.equal(await totpValidate({secret, counter: counter + 1, code, window: 1}), true)
    assert.equal(await totpValidate({secret, counter: counter - 1, code, window: 1}), true)
    assert.equal(await totpValidate({secret, counter: counter + 2, code, window: 1}), false)
    assert.equal(await totpValidate({secret, counter: counter + 2, code, window: 2}), true)
  })

  it('accepts a code generated at the current time (no explicit counter)', async () => {
    mock.timers.enable({apis: ['Date']})
    mock.timers.setTime(1_700_000_000_000)
    const code = await totp({secret})
    assert.equal(await totpValidate({secret, code}), true)
  })

  it('does not mutate the caller options object', async () => {
    const opts = {secret, counter: 1000, code: '000000'}
    await totpValidate(opts)
    assert.deepEqual(Object.keys(opts).sort(), ['code', 'counter', 'secret'])
  })
})
