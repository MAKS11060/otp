/**
 * Options for generating an `HOTP` entry.
 */
interface Hotp {
  type?: 'hotp'

  /**
   * The counter value to use for generating the `HOTP` code.
   *
   * Required if `type` is `'hotp'`.
   */
  counter?: number
}

/**
 * Options for generating a `TOTP` entry.
 */
interface Totp {
  type?: 'totp'

  /**
   * The time interval in seconds to use for generating the `TOTP` code.
   *
   * Only relevant if `type` is `'totp'`.
   * @default 30 seconds
   */
  period?: number
}

/**
 * Options for generating an `OTP` authentication URI.
 * {@link https://github.com/google/google-authenticator/wiki/Key-Uri-Format Format}
 */
export type OtpAuthUriOptions = {
  /**
   * The `label` to use for identifying the account associated with the key.
   * {@link https://github.com/google/google-authenticator/wiki/Key-Uri-Format#label Label format}
   */
  label: string

  /**
   * The secret key to use for generating the `OTP` code.
   *
   * Must be backed by an `ArrayBuffer` (not `SharedArrayBuffer`) so the same
   * value can be passed to `totp`/`hotp`.
   *
   * The recommended `secret` length is above `20` bytes.
   */
  secret: ArrayBuffer | Uint8Array<ArrayBuffer>

  /**
   * The issuer parameter indicating the provider or service this account is associated with.
   */
  issuer?: string

  /**
   * The type of code to generate.
   * @default 'totp'
   */
  type?: 'totp' | 'hotp'

  /**
   * The hashing algorithm to use for generating the `OTP` code.
   * @default 'SHA1'
   */
  alg?: 'SHA1' | 'SHA256' | 'SHA512'

  /**
   * The number of digits to use for the `OTP` code.
   * @default 6
   */
  digits?: 6 | 7 | 8
} & (Totp | Hotp)

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

/**
 * Encodes bytes as RFC 4648 base32 without padding (Google Authenticator convention).
 */
const encodeBase32 = (data: Uint8Array): string => {
  let bits = 0
  let value = 0
  let output = ''
  for (const byte of data) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31]
  }
  return output
}

/**
 * Generates an {@link https://github.com/google/google-authenticator/wiki/Key-Uri-Format otpauth} URI.
 *
 * @param options - The options to use for generating the URI.
 * @returns The generated `OTP` authentication URI.
 * @throws {Error} If `type === 'hotp'` and `counter` is missing.
 *
 * @example
 * ```ts
 * import {otpauth} from '@maks11060/otp'
 *
 * otpauth({secret, issuer: 'App name', label: '@user'}).toString()
 * // 'otpauth://totp/%40user?secret=...&algorithm=SHA1&issuer=App+name'
 * ```
 */
export const otpauth = (options: OtpAuthUriOptions): URL => {
  options = {...options}
  options.type ??= 'totp'
  options.alg ??= 'SHA1'

  if (options.type === 'hotp' && options.counter === undefined) {
    throw new Error('counter is required for HOTP')
  }

  const uri = new URL(`otpauth://${options.type}/${options.label}`)
  const bytes: Uint8Array<ArrayBuffer> = options.secret instanceof ArrayBuffer
    ? new Uint8Array(options.secret)
    : options.secret
  uri.searchParams.set('secret', encodeBase32(bytes))
  uri.searchParams.set('algorithm', options.alg)

  if (options.issuer) uri.searchParams.set('issuer', options.issuer)
  if (options.digits !== undefined) {
    uri.searchParams.set('digits', options.digits.toString())
  }

  if (options.type === 'totp') {
    if (options.period !== undefined) {
      uri.searchParams.set('period', options.period.toString())
    }
  } else if (options.type === 'hotp') {
    if (options.counter !== undefined) {
      uri.searchParams.set('counter', options.counter.toString())
    }
  }

  return uri
}
