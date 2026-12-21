import assert from 'node:assert/strict'
import {afterEach, describe, it} from 'node:test'
import {mock} from 'node:test'
import {readableTotp} from './readable.ts'
import {totp, type TotpOptions} from './totp.ts'

const SECRET = new TextEncoder().encode('12345678901234567890')

afterEach(() => {
  mock.timers.reset()
})

describe('readableTotp', () => {
  it('yields a valid code on first iteration', async () => {
    mock.timers.enable({apis: ['Date']})
    mock.timers.setTime(0)

    const gen = readableTotp(totp, {secret: SECRET, updateInterval: 1})
    const {value, done} = await gen.next()
    assert.equal(done, false)
    assert.ok(value)
    assert.match(value.code, /^\d{6}$/)
    assert.equal(value.timeLeft, 30)
    await gen.return(undefined)
  })

  it('caches the code within the same step', async () => {
    mock.timers.enable({apis: ['Date']})
    mock.timers.setTime(0)

    let calls = 0
    const spy = async (opts: TotpOptions): Promise<string> => {
      calls++
      return totp(opts)
    }

    const gen = readableTotp(spy, {secret: SECRET, updateInterval: 1, stepWindow: 30})
    await gen.next()
    await gen.next()
    await gen.next()
    assert.equal(calls, 1, 'fn should be invoked once per step')
    await gen.return(undefined)
  })

  it('regenerates the code on a step boundary', async () => {
    mock.timers.enable({apis: ['Date']})
    mock.timers.setTime(0)

    let calls = 0
    const spy = async (opts: TotpOptions): Promise<string> => {
      calls++
      return totp(opts)
    }

    const gen = readableTotp(spy, {secret: SECRET, updateInterval: 1, stepWindow: 30})
    const first = await gen.next()
    assert.equal(calls, 1)
    assert.equal(first.value?.code, await totp({secret: SECRET, counter: 0}))

    // Advance to the next step
    mock.timers.setTime(30_000)
    const second = await gen.next()
    assert.equal(calls, 2)
    assert.equal(second.value?.code, await totp({secret: SECRET, counter: 1}))
    assert.notEqual(first.value?.code, second.value?.code)
    await gen.return(undefined)
  })

  it('stops cleanly when signal is aborted before start', async () => {
    const controller = new AbortController()
    controller.abort()

    const gen = readableTotp(totp, {secret: SECRET, signal: controller.signal})
    const result = await gen.next()
    assert.equal(result.done, true)
  })

  it('wakes up immediately when aborted mid-delay', async () => {
    const controller = new AbortController()
    const gen = readableTotp(totp, {
      secret: SECRET,
      updateInterval: 60_000, // huge — must wake on abort, not on timer
      signal: controller.signal,
    })

    const first = await gen.next()
    assert.equal(first.done, false)

    const t0 = performance.now()
    controller.abort()
    const second = await gen.next()
    const elapsed = performance.now() - t0

    assert.equal(second.done, true)
    assert.ok(elapsed < 200, `expected fast abort, took ${elapsed.toFixed(1)}ms`)
  })

  it('keeps producing codes after multiple steps', async () => {
    mock.timers.enable({apis: ['Date']})
    mock.timers.setTime(0)

    const gen = readableTotp(totp, {secret: SECRET, updateInterval: 1})
    const codes: string[] = []
    for (const t of [0, 30_000, 60_000]) {
      mock.timers.setTime(t)
      const {value} = await gen.next()
      assert.ok(value)
      codes.push(value.code)
    }
    assert.equal(new Set(codes).size, 3, 'each step should yield a distinct code')
    await gen.return(undefined)
  })

  it('throws RangeError on invalid stepWindow', async () => {
    await assert.rejects(
      (async () => {
        const gen = readableTotp(totp, {secret: SECRET, stepWindow: 0})
        await gen.next()
      })(),
      /stepWindow must be a positive finite number/,
    )
  })

  it('throws RangeError on invalid updateInterval', async () => {
    await assert.rejects(
      (async () => {
        const gen = readableTotp(totp, {secret: SECRET, updateInterval: -1})
        await gen.next()
      })(),
      /updateInterval must be a positive finite number/,
    )
  })

  it('does not mutate the caller options object', async () => {
    mock.timers.enable({apis: ['Date']})
    mock.timers.setTime(0)

    const opts = {secret: SECRET, updateInterval: 1}
    const gen = readableTotp(totp, opts)
    await gen.next()
    await gen.return(undefined)
    assert.deepEqual(opts, {secret: SECRET, updateInterval: 1})
  })
})
