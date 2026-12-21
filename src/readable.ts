import {getRemainingTime} from './totp.ts'

/**
 * Promise-based `setTimeout` that wakes up early if `signal` aborts.
 *
 * Uses only Web API timers (`setTimeout`, `AbortSignal`) — no `node:*` imports.
 * The abort listener is always removed to avoid leaking on long-lived signals.
 */
const delay = (ms: number, signal?: AbortSignal): Promise<void> => {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve()
    let timer: ReturnType<typeof setTimeout>
    const onAbort = (): void => {
      clearTimeout(timer)
      resolve()
    }
    timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, {once: true})
  })
}

/**
 * Options for {@linkcode readableTotp}.
 */
export interface ReadableTotpOptions {
  /**
   * How often to yield a new value, in milliseconds.
   *
   * Values larger than `stepWindow * 1000` are allowed but may skip updates
   * (the code will still be regenerated if the step changed since the last yield).
   *
   * @default 1000
   */
  updateInterval?: number

  /**
   * Signal that stops the generator when aborted.
   *
   * After abort, the generator finishes cleanly (no exception thrown):
   * a pending `delay` resolves immediately and the loop exits.
   */
  signal?: AbortSignal
}

/**
 * An object containing the remaining time and the `TOTP` code.
 */
export interface TotpCode {
  /**
   * Remaining seconds until the current code expires (`1..stepWindow`).
   */
  timeLeft: number

  /**
   * The generated `TOTP` code.
   */
  code: string
}

/**
 * Creates a pull-based async iterable that yields `{code, timeLeft}` pairs.
 *
 * Behavior:
 * - On each step boundary (`stepWindow`), `fn(options)` is invoked to regenerate the code.
 * - Within a step, the cached code is reused; only `timeLeft` is recomputed on each tick.
 * - Yields on every `updateInterval` tick; if the consumer is slow, intermediate ticks are skipped.
 * - Stops cleanly when `signal` aborts (a pending `delay` wakes up immediately).
 *
 * Works with any OTP generator whose options include `secret` and optional `stepWindow`
 * (e.g. `totp`, `steamTotp`). For `steamTotp`, keep `stepWindow` at `30` —
 * Steam uses a fixed 30-second step.
 *
 * @param fn - OTP generator (`totp`, `steamTotp`, etc.).
 * @param options - Options passed to `fn`, plus `updateInterval` / `signal`.
 * @returns An async generator of `{code, timeLeft}` objects.
 * @throws {RangeError} If `stepWindow` or `updateInterval` is not a positive finite number.
 *
 * @example
 * ```ts
 * import {readableTotp, totp} from '@maks11060/otp'
 *
 * const secret = crypto.getRandomValues(new Uint8Array(20))
 *
 * for await (const {code, timeLeft} of readableTotp(totp, {secret})) {
 *   console.log({code, timeLeft}) // { code: "380577", timeLeft: 15 }
 * }
 * ```
 *
 * @example
 * ```ts
 * // Cancellation with AbortController
 * const controller = new AbortController()
 * setTimeout(() => controller.abort(), 10_000)
 *
 * for await (const {code, timeLeft} of readableTotp(totp, {
 *   secret,
 *   signal: controller.signal,
 * })) {
 *   console.log({code, timeLeft})
 * }
 * ```
 *
 * @example
 * ```ts
 * // Steam — stepWindow stays 30
 * import {readableTotp, steamTotp} from '@maks11060/otp'
 *
 * const secret = Uint8Array.fromBase64('STEAM_SHARED_SECRET')
 *
 * for await (const {code, timeLeft} of readableTotp(steamTotp, {secret})) {
 *   console.log({code, timeLeft})
 * }
 * ```
 */
export async function* readableTotp<
  T extends {
    secret: ArrayBuffer | Uint8Array<ArrayBuffer>
    stepWindow?: number
  },
>(
  fn: (options: T) => Promise<string>,
  options: T & ReadableTotpOptions,
): AsyncGenerator<TotpCode, void, unknown> {
  const stepWindow = options.stepWindow ?? 30
  const updateInterval = options.updateInterval ?? 1000
  const {signal} = options

  if (!Number.isFinite(stepWindow) || stepWindow <= 0) {
    throw new RangeError(`stepWindow must be a positive finite number, got ${stepWindow}`)
  }
  if (!Number.isFinite(updateInterval) || updateInterval <= 0) {
    throw new RangeError(`updateInterval must be a positive finite number, got ${updateInterval}`)
  }
  if (signal?.aborted) return

  let lastStep = -1
  let code = ''

  while (!signal?.aborted) {
    const currentStep = Math.floor(Date.now() / 1000 / stepWindow)

    if (currentStep !== lastStep) {
      // Update `lastStep` only after `fn` succeeds, so a thrown error
      // does not poison the cache and the next iteration retries.
      code = await fn(options)
      lastStep = currentStep
    }

    // Bail out if the signal fired while `fn` was running.
    if (signal?.aborted) return

    yield {
      code,
      timeLeft: getRemainingTime(stepWindow),
    }

    await delay(updateInterval, signal)
  }
}
