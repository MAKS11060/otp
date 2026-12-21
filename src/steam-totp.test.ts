import assert from 'node:assert/strict'
import {afterEach, describe, it} from 'node:test'
import {mock} from 'node:test'
import {steamTotp} from './steam-totp.ts'

const SECRET = new TextEncoder().encode('12345678901234567890')
const CHARS = '23456789BCDFGHJKMNPQRTVWXY'

afterEach(() => {
  mock.timers.reset()
})

describe('steamTotp', () => {
  it('produces a 5-char code from the Steam alphabet', async () => {
    const code = await steamTotp({secret: SECRET, counter: 0})
    assert.equal(code.length, 5)
    for (const ch of code) {
      assert.ok(CHARS.includes(ch), `unexpected char ${ch}`)
    }
  })

  it('is deterministic for the same counter', async () => {
    const a = await steamTotp({secret: SECRET, counter: 42})
    const b = await steamTotp({secret: SECRET, counter: 42})
    assert.equal(a, b)
  })

  it('produces different codes for different counters', async () => {
    const a = await steamTotp({secret: SECRET, counter: 0})
    const b = await steamTotp({secret: SECRET, counter: 1})
    assert.notEqual(a, b)
  })

  it('uses the current time when counter is omitted', async () => {
    mock.timers.enable({apis: ['Date']})
    mock.timers.setTime(30_000) // 30_000 ms = 30 s → counter 1
    const a = await steamTotp({secret: SECRET})
    const b = await steamTotp({secret: SECRET, counter: 1})
    assert.equal(a, b)
  })

  it('applies timeOffset to the computed counter', async () => {
    mock.timers.enable({apis: ['Date']})
    const baseMs = 1_000_000_000
    mock.timers.setTime(baseMs)

    // steamTotp uses Math.floor((Date.now() / 1000 + timeOffset) / 30)
    const baseCounter = Math.floor(baseMs / 1000 / 30)
    const offsetSeconds = 300
    const offsetSteps = Math.floor(offsetSeconds / 30) // 10

    const base = await steamTotp({secret: SECRET})
    const shifted = await steamTotp({secret: SECRET, timeOffset: offsetSeconds})
    const explicit = await steamTotp({secret: SECRET, counter: baseCounter + offsetSteps})

    assert.equal(shifted, explicit)
    assert.notEqual(shifted, base)
  })

  it('does not mutate the caller options object', async () => {
    const opts = {secret: SECRET, counter: 0}
    await steamTotp(opts)
    assert.deepEqual(opts, {secret: SECRET, counter: 0})
  })

  it('throws RangeError on negative counter', async () => {
    await assert.rejects(
      steamTotp({secret: SECRET, counter: -1}),
      /counter must be a non-negative integer/,
    )
  })
})
