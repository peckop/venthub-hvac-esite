import { createRequire } from 'node:module'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * ALT-360 · `ci` toplayıcısının (scripts/ci/ci-toplayici.cjs) karar tablosu. İş akışı bağlantısı: src/__tests__/conformance/ci-test-shard.test.ts (INV-CI-SHARD-1).
 * Zorunlu kontrol `ci` bu kararla yeşil/kırmızı olur; her belirsizlik KIRMIZIDIR. Aşağıdaki her satır tek bir bozulma yoludur (bozma testi).
 */
const require_ = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '../../..')
type Sonuc = 'success' | 'failure' | 'cancelled' | 'skipped'
const T = require_(path.join(KOK, 'scripts/ci/ci-toplayici.cjs')) as {
  karar: (g: { needs: unknown; olay: string | undefined; eylem?: string }) => { tamam: boolean; nedenler: string[] }
  main: (ortam: Record<string, string | undefined>, yaz?: (m: string) => void) => number
  shardBeklenir: (olay: string | undefined, eylem?: string) => boolean
}

const needs = (ci: Sonuc | undefined, shard: Sonuc | undefined) => ({
  ...(ci ? { ci: { result: ci, outputs: {} } } : {}),
  ...(shard ? { 'test-shard': { result: shard, outputs: {} } } : {}),
})

describe('ALT-360 · ci toplayıcısı: pull_request (edited değil) — dört shard success olmalı', () => {
  it('derleme success + shard success → YEŞİL', () => {
    expect(T.karar({ needs: needs('success', 'success'), olay: 'pull_request', eylem: 'synchronize' }).tamam).toBe(true)
  })
  it.each(['failure', 'cancelled', 'skipped'] as const)('shard %s → KIRMIZI (iptal/atlanan/hiç başlamayan shard yeşil sayılmaz)', (s) => {
    const r = T.karar({ needs: needs('success', s), olay: 'pull_request', eylem: 'opened' })
    expect(r.tamam).toBe(false)
    expect(r.nedenler.join(' ')).toContain(`test-shard ${s}`)
  })
  it.each(['failure', 'cancelled', 'skipped'] as const)('derleme %s → KIRMIZI (shard yeşil olsa da)', (d) => {
    const r = T.karar({ needs: needs(d, 'success'), olay: 'pull_request', eylem: 'reopened' })
    expect(r.tamam).toBe(false)
    expect(r.nedenler.join(' ')).toContain(`derleme işi (ci-derleme) ${d}`)
  })
  it('ikisi de kırmızıysa iki neden de yazılır', () => {
    const r = T.karar({ needs: needs('failure', 'failure'), olay: 'pull_request', eylem: 'synchronize' })
    expect(r.nedenler).toHaveLength(2)
  })
})

describe('ALT-360 · ci toplayıcısı: shard koşmayan olaylar (push, elle koşum, edited)', () => {
  it.each([
    ['push', ''],
    ['workflow_dispatch', ''],
    ['pull_request', 'edited'],
  ])('%s/%s: derleme success + shard skipped → YEŞİL', (olay, eylem) => {
    expect(T.karar({ needs: needs('success', 'skipped'), olay, eylem }).tamam).toBe(true)
  })
  it('shard orada da koşup success olursa kapı kırılmaz', () => {
    expect(T.karar({ needs: needs('success', 'success'), olay: 'push', eylem: '' }).tamam).toBe(true)
  })
  it.each(['failure', 'cancelled'] as const)('push: shard %s → KIRMIZI', (s) => {
    expect(T.karar({ needs: needs('success', s), olay: 'push', eylem: '' }).tamam).toBe(false)
  })
  it.each(['failure', 'cancelled', 'skipped'] as const)('edited: derleme %s → KIRMIZI (edited koşusunda testler derleme işinde koşar)', (d) => {
    expect(T.karar({ needs: needs(d, 'skipped'), olay: 'pull_request', eylem: 'edited' }).tamam).toBe(false)
  })
})

describe('ALT-360 · ci toplayıcısı: okunamayan girdi KIRMIZIDIR', () => {
  it('shard girdisi hiç yok', () => {
    expect(T.karar({ needs: needs('success', undefined), olay: 'pull_request', eylem: 'synchronize' }).tamam).toBe(false)
  })
  it('derleme girdisi hiç yok', () => {
    expect(T.karar({ needs: needs(undefined, 'success'), olay: 'pull_request', eylem: 'synchronize' }).tamam).toBe(false)
  })
  it('bilinmeyen sonuç dizesi', () => {
    expect(T.karar({ needs: { ci: { result: 'neutral' }, 'test-shard': { result: 'success' } }, olay: 'pull_request', eylem: 'synchronize' }).tamam).toBe(false)
  })
  it.each([null, undefined, 'x', 42, []])('needs=%j → KIRMIZI', (n) => {
    expect(T.karar({ needs: n, olay: 'pull_request', eylem: 'synchronize' }).tamam).toBe(false)
  })
  it.each([undefined, '', 'issues', 'pull_request_target'])('tanınmayan olay %j → KIRMIZI', (olay) => {
    expect(T.karar({ needs: needs('success', 'success'), olay }).tamam).toBe(false)
  })
})

describe('ALT-360 · ci toplayıcısı: komut satırı çekirdeği', () => {
  const yaz = () => undefined
  const env = (n: unknown, olay = 'pull_request', eylem = 'synchronize') => ({ NEEDS_JSON: typeof n === 'string' ? n : JSON.stringify(n), OLAY: olay, EYLEM: eylem })
  it('yeşil karar 0', () => {
    expect(T.main(env(needs('success', 'success')), yaz)).toBe(0)
  })
  it('kırmızı karar 1 ve neden `::error::` olarak yazılır', () => {
    const satirlar: string[] = []
    expect(T.main(env(needs('success', 'cancelled')), (m) => satirlar.push(m))).toBe(1)
    expect(satirlar.some((s) => s.startsWith('::error::') && s.includes('test-shard cancelled'))).toBe(true)
  })
  it('bozuk JSON 1', () => {
    expect(T.main(env('{bozuk'), yaz)).toBe(1)
  })
  it('NEEDS_JSON hiç yok 1', () => {
    expect(T.main({ OLAY: 'pull_request', EYLEM: 'synchronize' }, yaz)).toBe(1)
  })
  it('EYLEM yok (push olayı) ve shard skipped → 0', () => {
    expect(T.main({ NEEDS_JSON: JSON.stringify(needs('success', 'skipped')), OLAY: 'push' }, yaz)).toBe(0)
  })
})

describe('ALT-360 · shardBeklenir: ci.yml test-shard `if` kuralıyla aynı', () => {
  it.each([
    ['pull_request', 'opened', true],
    ['pull_request', 'synchronize', true],
    ['pull_request', 'edited', false],
    ['push', '', false],
    ['workflow_dispatch', '', false],
  ])('%s/%s → %s', (olay, eylem, beklenen) => {
    expect(T.shardBeklenir(olay, eylem)).toBe(beklenen)
  })
})
