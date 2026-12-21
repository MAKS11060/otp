# OTP

**Collection of one-time password algorithms.**

HOTP ([RFC 4226](https://datatracker.ietf.org/doc/html/rfc4226)), TOTP ([RFC 6238](https://datatracker.ietf.org/doc/html/rfc6238)), SteamTOTP, and [`otpauth://`](https://github.com/google/google-authenticator/wiki/Key-Uri-Format) URIs. Zero dependencies. Web Crypto only — Node 26+, Deno, Bun, browsers.

<p>
  <a href="https://www.npmjs.com/package/@maks11060/otp"><img src="https://img.shields.io/npm/v/@maks11060/otp" alt="npm"></a>
  <a href="https://www.npmjs.com/package/@maks11060/otp"><img src="https://img.shields.io/npm/types/@maks11060/otp" alt="npm types"></a>
</p>

<p>
  <a href="https://jsr.io/@maks11060/otp"><img src="https://jsr.io/badges/@maks11060/otp" alt="JSR"></a>
  <a href="https://jsr.io/@maks11060/otp/score"><img src="https://jsr.io/badges/@maks11060/otp/score" alt="JSR Score"></a>
  <a href="https://jsr.io/@maks11060"><img src="https://jsr.io/badges/@maks11060" alt="JSR Scope"></a>
</p>

[![CI](https://github.com/MAKS11060/otp/actions/workflows/ci.yml/badge.svg)](https://github.com/MAKS11060/otp/actions/workflows/ci.yml)

## Features

- **HOTP**, **TOTP**, **SteamTOTP** code generation
- **TOTP validation** with configurable time window (± steps)
- **`otpauth://`** URI generation (Google Authenticator format)
- **`readableTotp`** async iterator with `timeLeft`, `AbortSignal` and code caching
- **Subpath exports** for granular imports and smaller bundles
- **Zero dependencies** — pure Web Crypto API (`crypto.subtle`)
- **RFC 4226 / RFC 6238** test vectors verified
- **TypeScript** types bundled (`.d.mts`)

## Install

```bash
pnpm add @maks11060/otp      # npm / pnpm / yarn
deno add jsr:@maks11060/otp  # JSR
bun add @maks11060/otp       # Bun
```

## Imports

Barrel export — everything from the root:

```ts
import {
  hotp,
  otpauth,
  readableTotp,
  steamTotp,
  totp,
  totpValidate,
} from '@maks11060/otp'
```

Subpath exports — smaller bundles, one module per import:

```ts
import {hotp} from '@maks11060/otp/hotp'
import {otpauth} from '@maks11060/otp/otpauth'
import {readableTotp} from '@maks11060/otp/readable'
import {steamTotp} from '@maks11060/otp/steam-totp'
import {totp} from '@maks11060/otp/totp'
```

---

## TOTP

Time-based codes (RFC 6238). The most common case — generate a 6-digit code every 30 seconds.

```ts
import {totp} from '@maks11060/otp'

const secret = crypto.getRandomValues(new Uint8Array(20))

const code = await totp({secret}) // '380577'
const code8 = await totp({secret, digits: 8}) // 8-digit code
const sha = await totp({secret, alg: 'SHA-256'})
```

### Options

| Option       | Type                                     | Default      | Description                                 |
| ------------ | ---------------------------------------- | ------------ | ------------------------------------------- |
| `secret`     | `ArrayBuffer \| Uint8Array<ArrayBuffer>` | —            | Shared secret. Recommended ≥ 20 bytes.      |
| `digits`     | `6 \| 7 \| 8`                            | `6`          | Code length.                                |
| `alg`        | `'SHA-1' \| 'SHA-256' \| 'SHA-512'`      | `'SHA-1'`    | HMAC algorithm (Web Crypto naming).         |
| `stepWindow` | `number`                                 | `30`         | Time step, in seconds.                      |
| `counter`    | `number`                                 | current time | Override the time step (for tests, replay). |

### Validate a code

`totpValidate` checks the current step and `window` additional steps on **each** side.
With `window: 3` and a 30 s step that's ±90 seconds.

```ts
import {totp, totpValidate} from '@maks11060/otp'

const secret = crypto.getRandomValues(new Uint8Array(20))
const code = await totp({secret})

await totpValidate({secret, code}) // true
await totpValidate({secret, code, window: 1}) // true — tighter window
await totpValidate({secret, code: '000000'}) // false
```

### Time helpers

```ts
import {getRemainingTime, getTimeCounter} from '@maks11060/otp'

getRemainingTime() // seconds until next step — 1..30
getRemainingTime(60) // custom step window
getTimeCounter() // current step number
getTimeCounter(60) // current step number, 60 s window
```

---

## HOTP

Counter-based codes (RFC 4226). You keep a counter that increments on every use — typically persisted alongside the account.

```ts
import {hotp} from '@maks11060/otp'

const secret = crypto.getRandomValues(new Uint8Array(20))
const code = await hotp({secret, counter: 1})

// RFC 4226 Appendix D — SHA-1, 6 digits
const rfcSecret = new TextEncoder().encode('12345678901234567890')
await hotp({secret: rfcSecret, counter: 0}) // '755224'
await hotp({secret: rfcSecret, counter: 1}) // '287082'
```

Same options as TOTP, but `counter` is **required** and there is no `stepWindow`.

| Option    | Type                                     | Default   | Description                     |
| --------- | ---------------------------------------- | --------- | ------------------------------- |
| `secret`  | `ArrayBuffer \| Uint8Array<ArrayBuffer>` | —         | Shared secret.                  |
| `counter` | `number`                                 | —         | Non-negative integer. Required. |
| `digits`  | `6 \| 7 \| 8`                            | `6`       | Code length.                    |
| `alg`     | `'SHA-1' \| 'SHA-256' \| 'SHA-512'`      | `'SHA-1'` | HMAC algorithm.                 |

---

## SteamTOTP

Steam's variant of TOTP — a 5-character code from Steam's custom alphabet, fixed 30-second step.

```ts
import {steamTotp} from '@maks11060/otp'

// Node 26+ / Deno / Bun / modern browsers
const secret = Uint8Array.fromBase64('STEAM_SHARED_SECRET')

const code = await steamTotp({secret}) // 'KQXVF'
```

### Options

| Option       | Type                                     | Default      | Description                                                    |
| ------------ | ---------------------------------------- | ------------ | -------------------------------------------------------------- |
| `secret`     | `ArrayBuffer \| Uint8Array<ArrayBuffer>` | —            | Shared secret.                                                 |
| `counter`    | `number`                                 | current time | Override the time step.                                        |
| `timeOffset` | `number`                                 | `0`          | Seconds to add to `Date.now() / 1000` (clock skew correction). |
| `stepWindow` | `number`                                 | `30`         | Do **not** change — Steam uses a fixed 30 s step.              |

---

## otpauth URI

Build an [`otpauth://`](https://github.com/google/google-authenticator/wiki/Key-Uri-Format) URI to render as a QR code.

```ts
import {otpauth} from '@maks11060/otp'

const secret = crypto.getRandomValues(new Uint8Array(20))

otpauth({secret, issuer: 'App name', label: '@username'}).toString()
// 'otpauth://totp/@username?secret=...&algorithm=SHA1&issuer=App+name'

otpauth({secret, label: 'account', type: 'hotp', counter: 1}).toString()
// 'otpauth://hotp/account?secret=...&algorithm=SHA1&counter=1'
```

`secret` is encoded as base32 (unpadded, RFC 4648) — the Google Authenticator convention.

### Options

| Option    | Type                                     | Default  | Description                                                   |
| --------- | ---------------------------------------- | -------- | ------------------------------------------------------------- |
| `label`   | `string`                                 | —        | Account identifier (`issuer:account` or `account`). Required. |
| `secret`  | `ArrayBuffer \| Uint8Array<ArrayBuffer>` | —        | Shared secret. Required.                                      |
| `issuer`  | `string`                                 | —        | Provider / service name.                                      |
| `type`    | `'totp' \| 'hotp'`                       | `'totp'` | OTP type.                                                     |
| `alg`     | `'SHA1' \| 'SHA256' \| 'SHA512'`         | `'SHA1'` | Algorithm — **without** hyphens (Google's format).            |
| `digits`  | `6 \| 7 \| 8`                            | `6`      | Code length.                                                  |
| `period`  | `number`                                 | `30`     | TOTP step, in seconds.                                        |
| `counter` | `number`                                 | —        | HOTP counter. **Required** when `type: 'hotp'`.               |

> **Naming note.** `otpauth` uses Google's algorithm names (`'SHA1'`, `'SHA256'`, `'SHA512'`) because they're part of the URI spec. `totp` / `hotp` use the Web Crypto names (`'SHA-1'`, `'SHA-256'`, `'SHA-512'`). When passing an algorithm from one to the other, adjust the hyphen.

---

## Readable iterator

`readableTotp` is an async generator that yields `{code, timeLeft}` pairs. It regenerates the code on every step boundary and updates `timeLeft` on every tick. Works with `totp` and `steamTotp`.

```ts
import {readableTotp, totp} from '@maks11060/otp'

const secret = crypto.getRandomValues(new Uint8Array(20))

for await (const {code, timeLeft} of readableTotp(totp, {secret})) {
  console.log({code, timeLeft}) // { code: '380577', timeLeft: 15 }
}
```

### Abort

Pass an `AbortSignal` to stop the iterator cleanly. A pending `delay` wakes up immediately on abort — the loop exits without waiting for `updateInterval`.

```ts
const controller = new AbortController()
setTimeout(() => controller.abort(), 10_000)

for await (const {code, timeLeft} of readableTotp(totp, {
  secret,
  signal: controller.signal,
})) {
  console.log({code, timeLeft})
}
```

### Steam

```ts
import {readableTotp, steamTotp} from '@maks11060/otp'

for await (const {code, timeLeft} of readableTotp(steamTotp, {secret})) {
  console.log({code, timeLeft}) // { code: 'KQXVF', timeLeft: 25 }
}
```

Keep `stepWindow` at `30` when iterating Steam codes — Steam uses a fixed 30-second step.

### Options

| Option           | Type          | Default | Description                      |
| ---------------- | ------------- | ------- | -------------------------------- |
| `updateInterval` | `number`      | `1000`  | Yield interval, in milliseconds. |
| `signal`         | `AbortSignal` | —       | Cancellation signal.             |

---

## Supported apps

| App                     | Algorithm | Period |        Digits         |
| ----------------------- | :-------: | :----: | :-------------------: |
| Google Authenticator    |  `SHA1`   |  `30`  |          `6`          |
| Microsoft Authenticator |  `SHA1`   |  `30`  |          `6`          |
| Steam                   |  `SHA1`   |  `30`  | `5` (custom alphabet) |

## License

See [LICENSE](./LICENSE).
