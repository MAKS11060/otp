/**
 * Options for generating a `HOTP` code.
 */
export interface HotpOptions {
  /**
   * The secret key to use for generating the `HOTP` code.
   *
   * Must be backed by an `ArrayBuffer` (not `SharedArrayBuffer`), because
   * `crypto.subtle.importKey` requires a `BufferSource`.
   *
   * The recommended `secret` length is above `20` bytes.
   */
  secret: ArrayBuffer | Uint8Array<ArrayBuffer>

  /**
   * The counter value to use for generating the `HOTP` code.
   * Must be a non-negative integer.
   */
  counter: number

  /**
   * The number of digits to use for the `HOTP` code.
   * @default 6
   */
  digits?: 6 | 7 | 8

  /**
   * The hashing algorithm to use for generating the `HOTP` code.
   * @default 'SHA-1'
   */
  alg?: 'SHA-1' | 'SHA-256' | 'SHA-512'
}

/**
 * Generates a `HOTP` code based on the provided options.
 *
 * @param options - The options to use for generating the HOTP code.
 * @returns A promise that resolves to the generated HOTP code.
 * @throws {RangeError} If `counter` is not a non-negative integer or `digits` is invalid.
 *
 * @example
 * ```ts
 * import {hotp} from '@maks11060/otp'
 *
 * const secret = crypto.getRandomValues(new Uint8Array(20))
 *
 * const code = await hotp({secret, counter: 1})
 * ```
 */
export const hotp = async (options: HotpOptions): Promise<string> => {
  options = {...options}
  options.digits ??= 6

  if (![6, 7, 8].includes(options.digits)) {
    throw new RangeError(`digits must be 6, 7 or 8, got ${options.digits}`)
  }

  const key = await generateKey(options.secret, options.counter, options.alg)
  const num = DT(key)
  return (num % 10 ** options.digits).toString().padStart(options.digits, '0')
}

/**
 * Generates an HMAC signature for `counter` using the given secret.
 *
 * @param secret - The secret key to use for generating the signature.
 * @param counter - The counter value to sign.
 * @param alg - The hashing algorithm. Defaults to `'SHA-1'`.
 * @returns A promise that resolves to the HMAC signature.
 * @throws {RangeError} If `counter` is not a non-negative integer.
 *
 * @example
 * ```ts
 * import {generateKey} from '@maks11060/otp'
 *
 * const secret = crypto.getRandomValues(new Uint8Array(20))
 * const key = await generateKey(secret, 0)
 * ```
 */
export const generateKey = async (
  secret: ArrayBuffer | Uint8Array<ArrayBuffer>,
  counter: number,
  alg: 'SHA-1' | 'SHA-256' | 'SHA-512' = 'SHA-1',
): Promise<Uint8Array<ArrayBuffer>> => {
  const key = await crypto.subtle.importKey(
    'raw',
    secret,
    {name: 'HMAC', hash: alg},
    true,
    ['sign'],
  )

  return new Uint8Array(await crypto.subtle.sign('HMAC', key, padCounter(counter)))
  // return crypto.subtle.sign('HMAC', key, padCounter(counter))
}

/**
 * Serializes `counter` as a big-endian 64-bit unsigned integer.
 * @throws {RangeError} If `counter` is not a non-negative integer.
 */
const padCounter = (counter: number): ArrayBuffer => {
  if (!Number.isInteger(counter) || counter < 0) {
    throw new RangeError(`counter must be a non-negative integer, got ${counter}`)
  }
  const buffer = new ArrayBuffer(8)
  const bView = new DataView(buffer)
  bView.setBigUint64(0, BigInt(counter))
  return buffer
}

/**
 * Performs dynamic truncation on the provided hash value (RFC 4226 §5.3).
 *
 * Works with both `ArrayBuffer` and `Uint8Array` (respecting `byteOffset`) without copying.
 *
 * @param HS - The hash value to truncate.
 * @returns The truncated hash value (31-bit unsigned integer).
 */
export const DT = (HS: ArrayBuffer | Uint8Array<ArrayBuffer>): number => {
  const view = HS instanceof ArrayBuffer ? new Uint8Array(HS) : HS
  const bView = new DataView(view.buffer, view.byteOffset, view.byteLength)
  const offset = bView.getUint8(view.byteLength - 1) & 0xf
  return bView.getUint32(offset) & 0x7fff_ffff
}
