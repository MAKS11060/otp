import {DT, generateKey, type HotpOptions} from './hotp.ts'

/**
 * Options for generating a `TOTP` code.
 */
export interface TotpOptions {
  /**
   * The secret key to use for generating the `TOTP` code.
   *
   * Must be backed by an `ArrayBuffer` (not `SharedArrayBuffer`).
   *
   * The recommended `secret` length is above `20` bytes.
   */
  secret: HotpOptions['secret']

  /**
   * The number of digits to use for the `TOTP` code.
   * @default 6
   */
  digits?: 6 | 7 | 8

  /**
   * The counter value to use for generating the `TOTP` code.
   *
   * Uses the current time with `stepWindow` seconds by default.
   */
  counter?: number

  /**
   * The time interval in seconds to use for generating the `TOTP` code.
   * @default 30
   */
  stepWindow?: number

  /**
   * The hashing algorithm to use for generating the `TOTP` code.
   * @default 'SHA-1'
   */
  alg?: 'SHA-1' | 'SHA-256' | 'SHA-512'
}

/**
 * Options for validating a `TOTP` code.
 * Extends the {@linkcode TotpOptions} interface.
 */
export interface TotpValidateOptions extends TotpOptions {
  /**
   * The `TOTP` code to validate.
   */
  code: string

  /**
   * Number of additional time steps to check on each side of the current step.
   *
   * For `stepWindow = 30` and `window = 3`, codes within ±90 seconds are accepted.
   * @default 3
   */
  window?: number
}

/**
 * Returns the remaining seconds until the current TOTP code expires.
 *
 * @param stepWindow - The time step in seconds. Default `30`.
 * @returns Remaining time in seconds (1..stepWindow).
 */
export const getRemainingTime = (stepWindow: number = 30): number => {
  return stepWindow - (Math.floor(Date.now() / 1000) % stepWindow)
}

/**
 * Returns the current time counter for the given step size.
 *
 * @param step - The step size in seconds. Defaults to `30`.
 * @returns The current time step.
 */
export const getTimeCounter = (step: number = 30): number => {
  return Math.floor(Date.now() / 1000 / step)
}

/**
 * Generates a `TOTP` code based on the provided options.
 *
 * @param options - The options to use for generating the TOTP code.
 * @returns A promise that resolves to the generated TOTP code.
 * @throws {RangeError} If `digits` is invalid or `counter` is not a non-negative integer.
 *
 * @example
 * ```ts
 * import {totp} from '@maks11060/otp'
 *
 * const secret = crypto.getRandomValues(new Uint8Array(20))
 * const code = await totp({secret}) // '380577'
 * ```
 */
export const totp = async (options: TotpOptions): Promise<string> => {
  options = {...options} // do not mutate caller's object
  options.digits ??= 6
  options.stepWindow ??= 30
  options.counter ??= getTimeCounter(options.stepWindow)

  if (![6, 7, 8].includes(options.digits)) {
    throw new RangeError(`digits must be 6, 7 or 8, got ${options.digits}`)
  }

  const key = await generateKey(options.secret, options.counter, options.alg)
  const num = DT(key)
  return (num % 10 ** options.digits).toString().padStart(options.digits, '0')
}

/**
 * Validates a `TOTP` code based on the provided options.
 *
 * Checks the current time step and `window` additional steps on each side (±window).
 *
 * @param options - The options to use for validating the TOTP code.
 * @returns A promise that resolves to `true` if the code is valid, `false` otherwise.
 *
 * @example
 * ```ts
 * import {totp, totpValidate} from '@maks11060/otp'
 *
 * const secret = crypto.getRandomValues(new Uint8Array(20))
 * const code = await totp({secret})
 *
 * await totpValidate({secret, code}) // true
 * ```
 */
export const totpValidate = async (options: TotpValidateOptions): Promise<boolean> => {
  options = {...options} // do not mutate caller's object
  options.window ??= 3
  options.stepWindow ??= 30
  options.counter ??= getTimeCounter(options.stepWindow)

  const check = async (i: number) => options.code === (await totp({...options, counter: options.counter! + i}))

  for (let i = 0; i <= options.window; i++) {
    if (await check(i)) return true
    if (i > 0 && await check(-i)) return true
  }

  return false
}
