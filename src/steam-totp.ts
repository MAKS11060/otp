import {DT, generateKey, type HotpOptions} from './hotp.ts'

/**
 * Options for generating a `SteamTOTP` code.
 */
export interface SteamTotpOptions {
  /**
   * The secret key to use for generating the `SteamTOTP` code.
   *
   * Must be backed by an `ArrayBuffer` (not `SharedArrayBuffer`).
   */
  secret: HotpOptions['secret']

  /**
   * The counter value to use for generating the `SteamTOTP` code.
   */
  counter?: number

  /**
   * The time offset in seconds to use for generating the `SteamTOTP` code.
   * @default 0
   */
  timeOffset?: number

  /**
   * Time step in seconds.
   *
   * Note: Steam officially uses a fixed 30-second step.
   * Changing this value breaks compatibility with the Steam app.
   * @default 30
   */
  stepWindow?: number
}

const CHARS = '23456789BCDFGHJKMNPQRTVWXY'

/**
 * Generates a `SteamTOTP` code based on the provided options.
 *
 * @param options - The options to use for generating the SteamTOTP code.
 * @returns A promise that resolves to the generated SteamTOTP code.
 * @throws {RangeError} If the computed `counter` is not a non-negative integer.
 *
 * @example
 * ```ts
 * import {steamTotp} from '@maks11060/otp'
 *
 * const secret = Uint8Array.fromBase64('STEAM_SHARED_SECRET')
 * const code = await steamTotp({secret})
 * console.log(code) // 'KQXVF'
 * ```
 */
export const steamTotp = async (options: SteamTotpOptions): Promise<string> => {
  options = {...options} // do not mutate caller's object
  options.timeOffset ??= 0
  options.stepWindow ??= 30

  const counter = options.counter ?? Math.floor(
    (Date.now() / 1000 + options.timeOffset) / options.stepWindow,
  )

  const key = await generateKey(options.secret, counter)

  let value = DT(key)
  let code = ''
  for (let i = 0; i < 5; i++) {
    code += CHARS.charAt(value % CHARS.length)
    value = Math.floor(value / CHARS.length)
  }
  return code
}
