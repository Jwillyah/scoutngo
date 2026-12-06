/*
 * THE OLD DEFAULT KIT, TAKEN OFF THE PHONES IT WAS PUT ON (Batch SIMPLE-6, k1).
 *
 * Before 4fb04c8 (SIMPLE-5 G1) the default kit was the owner's own: his
 * bodies, lenses, drone and shooting style. The kit amendments
 * (src/lib/kitAmendments.ts) changed that kit on first load and STORED it, on
 * every device, testers' included, under KIT_PROFILE_STORAGE_KEY. G1 emptied
 * the default, but a stored kit is never replaced by a default, so those
 * phones still open on one person's gear.
 *
 * ONCE PER DEVICE, before the app reads its state (src/main.tsx), this wipes a
 * stored kit ONLY when it is EXACTLY one the old code could have left there
 * with nobody touching it. A kit edited in any way (a lens taken out, a name
 * changed, a body added, the order changed) does not match and is left alone,
 * byte for byte. After a wipe the kit is empty, and Kit opens on the generic
 * list or Skip like any first open (src/components/KitProfile.tsx). Nothing is
 * sent anywhere: this reads and writes localStorage on this phone and nothing
 * else.
 *
 * WHY HASHES AND NOT THE KIT. The kit is one person's gear and style, and
 * none of it may ship again (tests/noPersonalKit.test.ts, and
 * scripts/audit-personal-kit.mjs on the bundle). So the old kit is matched by
 * a one-way fingerprint: SHA-256 of its canonical JSON (canonicalJson below).
 *
 * WHICH SHAPES, AND WHY THREE. Every stored profile the old builds could
 * write without a person editing it was worked out by replaying the
 * historical code itself (DEFAULT_KIT, reviveKitProfile, reviveShelved,
 * applyAmendments, as App.tsx's effect called them; that effect is the same
 * at every build from 3f9ef67 to 4fb04c8^) over every build in that range,
 * a device loading any subset of them in order. The profile is only written
 * when an amendment changes something, so a device that loaded the first
 * amendment build and stopped holds amendment 1 only; one that came back
 * after the next holds 1 and 2; one that met all four holds the last shape.
 * Three distinct stored profiles are reachable, and nothing else. The replay
 * script was a one-off and is not in the repo (it would carry the kit); its
 * output is in docs/batches/simple6-causes.md (k1).
 *
 * THE BAG'S STYLE TEXT GOES WITH IT. The stored selection (KIT_STORAGE_KEY)
 * carries the old style as `styleNotes`, shown in Kit's style box. When the
 * kit is wiped, the selection goes too if its style text is still that old
 * default (one shape at every build since the selection existed); if the
 * shooter wrote their own, the selection stays. Shelved ids name gear that
 * no longer exists, and an id like that could later shelve a catalog lens of
 * the same id, so the shelf goes with the kit.
 */
import { KIT_PROFILE_STORAGE_KEY, KIT_STORAGE_KEY, SHELVED_STORAGE_KEY } from './kitSelection.ts'

/** Set once the stored kit has been checked on this device. */
export const KIT_CLEANUP_STORAGE_KEY = 'scoutngo.kitCleanup.v1'

/** SHA-256 (hex) of canonicalJson(stored profile), for every profile the old code could have stored untouched. */
export const OLD_DEFAULT_PROFILE_SHA256: readonly string[] = [
  /* amendment 1 only (a build of 25 Oct, then never opened again) */
  '3c83dedac82793dea4ae412cd86d3a70e8eb2c74dab01b2af233a038545b881a',
  /* amendments 1 and 2 */
  'e7f797507dde26778defd811772dff79f0b9d95dbeb27a5d7bdf69ae677ce5fb',
  /* all four: the shape on nearly every device */
  '1fce6f2bb17e25a837ad226530e49f6c5d6b447eb16adb2c5e3b8acb3cea95ec',
]

/** SHA-256 (hex) of the old default style text exactly as the bag stored it (`styleNotes`, a string, hashed as UTF-8). */
export const OLD_DEFAULT_STYLE_SHA256: readonly string[] = [
  '87896ab6b846e425907a99c96361f4f130e2030ce031f899fc6d06628e718507',
]

/*
 * CANONICAL JSON. The same data gives the same text whatever order its keys
 * were written in and whatever whitespace it was stored with:
 *   - object keys sorted by UTF-16 code unit (Array.prototype.sort's default), at every depth
 *   - arrays keep their order (the order of lenses is the shooter's, and a change to it is an edit)
 *   - no whitespace anywhere; strings and numbers exactly as JSON.stringify writes them
 * It only ever sees what JSON.parse returned, so there is no undefined, function or cycle to handle.
 */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
      .join(',')}}`
  }
  return JSON.stringify(value)
}

/*
 * SHA-256 (FIPS 180-4) of the UTF-8 bytes of `text`, as lowercase hex.
 * Synchronous on purpose: it runs before the first render, and
 * crypto.subtle.digest is async (and absent outside a secure context).
 */
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])

export function sha256Hex(text: string): string {
  const bytes = new TextEncoder().encode(text)
  const bitLength = bytes.length * 8
  /* Message, a 1 bit, zeros, then the 64-bit length: a whole number of 64-byte blocks. */
  const padded = new Uint8Array(Math.ceil((bytes.length + 9) / 64) * 64)
  padded.set(bytes)
  padded[bytes.length] = 0x80
  const view = new DataView(padded.buffer)
  view.setUint32(padded.length - 8, Math.floor(bitLength / 0x100000000))
  view.setUint32(padded.length - 4, bitLength >>> 0)

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ])
  const w = new Uint32Array(64)
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n))
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4)
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)
      w[i] = w[i - 16] + s0 + w[i - 7] + s1
    }
    let [a, b, c, d, e, f, g, hh] = h
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0
      hh = g
      g = f
      f = e
      e = (d + t1) >>> 0
      d = c
      c = b
      b = a
      a = (t1 + t2) >>> 0
    }
    h[0] += a
    h[1] += b
    h[2] += c
    h[3] += d
    h[4] += e
    h[5] += f
    h[6] += g
    h[7] += hh
  }
  return Array.from(h, (x) => x.toString(16).padStart(8, '0')).join('')
}

/** The fingerprint of a stored JSON text, or null when it is not JSON. */
export function storedFingerprint(raw: string): string | null {
  try {
    return sha256Hex(canonicalJson(JSON.parse(raw) as unknown))
  } catch {
    return null
  }
}

export interface KitCleanup {
  /** Already checked on this device (the marker was set); nothing was read. */
  alreadyRan: boolean
  /** The stored kit was the old default and is gone. */
  wiped: boolean
  /** The bag went with it (its style text was the old default too). */
  selectionWiped: boolean
}

type KeyStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/**
 * Wipes the stored kit when it is exactly the old default, once per device.
 *
 * With no stored kit there is nothing to check and nothing is written, not
 * even the marker: no old build is left to store one, so a later check costs
 * one read and finds nothing. Storage that throws leaves everything as it was.
 */
export function cleanUpOldDefaultKit(
  storage: KeyStore = localStorage,
  profiles: readonly string[] = OLD_DEFAULT_PROFILE_SHA256,
  styles: readonly string[] = OLD_DEFAULT_STYLE_SHA256,
): KitCleanup {
  const none: KitCleanup = { alreadyRan: false, wiped: false, selectionWiped: false }
  try {
    if (storage.getItem(KIT_CLEANUP_STORAGE_KEY) !== null) return { ...none, alreadyRan: true }
    const raw = storage.getItem(KIT_PROFILE_STORAGE_KEY)
    if (raw === null) return none

    const fingerprint = storedFingerprint(raw)
    let result = none
    if (fingerprint !== null && profiles.includes(fingerprint)) {
      let selectionWiped = false
      const selection = storage.getItem(KIT_STORAGE_KEY)
      if (selection !== null) {
        const notes = styleNotesOf(selection)
        if (notes !== null && styles.includes(sha256Hex(notes))) {
          storage.removeItem(KIT_STORAGE_KEY)
          selectionWiped = true
        }
      }
      storage.removeItem(SHELVED_STORAGE_KEY)
      storage.removeItem(KIT_PROFILE_STORAGE_KEY)
      result = { ...none, wiped: true, selectionWiped }
    }
    storage.setItem(KIT_CLEANUP_STORAGE_KEY, result.wiped ? 'wiped' : 'kept')
    return result
  } catch {
    return none
  }
}

function styleNotesOf(raw: string): string | null {
  try {
    const parsed = JSON.parse(raw) as { styleNotes?: unknown } | null
    return typeof parsed?.styleNotes === 'string' ? parsed.styleNotes : null
  } catch {
    return null
  }
}
