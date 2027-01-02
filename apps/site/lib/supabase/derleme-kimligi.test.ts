// @vitest-environment node
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { DERLEME_DIZINI_ENV, DERLEME_KIMLIGI_ENV, derlemeKimligiHazirla, type Ortam } from './derleme-kimligi'

/** ALT-460 madde 2: derleme kimliği YALNIZ `next build` komutunda, bir kez ve her derlemede yeni kurulur (kalıcı `.next/cache`te bayat dosya okunmasın). */
const NODE = ['node', '/x/node_modules/next/dist/bin/next']

describe('derlemeKimligiHazirla', () => {
  it('next build: kimlik ve .next/cache/venthub-derleme dizini ortama yazılır', () => {
    const env: Ortam ={}
    expect(derlemeKimligiHazirla([...NODE, 'build'], env, '/uygulama', () => 'k-1')).toBe(true)
    expect(env[DERLEME_KIMLIGI_ENV]).toBe('k-1')
    expect(env[DERLEME_DIZINI_ENV]).toBe(path.join('/uygulama', '.next', 'cache', 'venthub-derleme'))
  })

  it.each([['dev'], ['start'], ['lint'], ['telemetry']])('next %s: kimlik KURULMAZ (paylaşım kapalı, çalışma anı değişmez)', (komut) => {
    const env: Ortam ={}
    expect(derlemeKimligiHazirla([...NODE, komut], env, '/uygulama', () => 'k-1')).toBe(false)
    expect(env).toEqual({})
  })

  it('komut satırı olmayan süreç (vitest, işçi): kurulmaz', () => {
    const env: Ortam ={}
    expect(derlemeKimligiHazirla(['node', '/x/vitest.mjs', 'run'], env, '/uygulama')).toBe(false)
    expect(derlemeKimligiHazirla([], env, '/uygulama')).toBe(false)
    expect(env).toEqual({})
  })

  it('işçi yapılandırmayı yeniden yükler: ana süreçten gelen kimlik EZİLMEZ', () => {
    const env: Ortam ={ [DERLEME_KIMLIGI_ENV]: 'ana', [DERLEME_DIZINI_ENV]: '/ana' }
    expect(derlemeKimligiHazirla([...NODE, 'build'], env, '/baska', () => 'yeni')).toBe(false)
    expect(env[DERLEME_KIMLIGI_ENV]).toBe('ana')
    expect(env[DERLEME_DIZINI_ENV]).toBe('/ana')
  })

  it('her derleme yeni kimlik alır (varsayılan üretici rastgele UUID)', () => {
    const a: Ortam ={}
    const b: Ortam ={}
    derlemeKimligiHazirla([...NODE, 'build'], a, '/u')
    derlemeKimligiHazirla([...NODE, 'build'], b, '/u')
    expect(a[DERLEME_KIMLIGI_ENV]).toMatch(/^[0-9a-f-]{36}$/)
    expect(a[DERLEME_KIMLIGI_ENV]).not.toBe(b[DERLEME_KIMLIGI_ENV])
  })
})
