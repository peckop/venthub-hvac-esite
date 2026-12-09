/**
 * KATALOG · İçerik eğrisi → yerel UnoPIM yazıcısı (KTL-137/138): saf yardımcılar ve CLI önkoşulları. Ağa ÇIKMAZ (kuru koşu
 * kolu UnoPIM'e bağlanır; burada yalnız önkoşul hataları sınanır).
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

import { hedefDisi, refMetni } from '../egri-unopim-yaz-kurallar.mjs'

const BETIK = join(__dirname, '..', 'egri-unopim-yaz.mjs')
const gecici = mkdtempSync(join(tmpdir(), 'egri-unopim-'))
afterAll(() => rmSync(gecici, { recursive: true, force: true }))

const calistir = (args: string[], env: Record<string, string> = {}) => {
  try {
    const out = execFileSync('node', [BETIK, ...args], { encoding: 'utf8', env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] })
    return { kod: 0, out }
  } catch (e) {
    const x = e as { status: number; stderr: string; stdout: string }
    return { kod: x.status, out: `${x.stdout}${x.stderr}` }
  }
}

describe('refMetni', () => {
  it('kısa metin aynen kalır', () => expect(refMetni('Doc_x.pdf s.6')).toBe('Doc_x.pdf s.6'))
  it('250 karakteri aşan metin cümle sınırında kesilir', () => {
    const uzun = `${'A'.repeat(100)}. ${'B'.repeat(200)}. ${'C'.repeat(100)}.`
    const r = refMetni(uzun)
    expect(r.length).toBeLessThanOrEqual(250)
    expect(r.endsWith('.')).toBe(true)
  })
  it('cümle sınırı yoksa üç noktayla biter ve 250 aşmaz', () => {
    const r = refMetni('X'.repeat(400))
    expect(r.length).toBeLessThanOrEqual(250)
    expect(r.endsWith('...')).toBe(true)
  })
  it('boş girdi boş metin', () => expect(refMetni(undefined)).toBe(''))
})

describe('hedefDisi', () => {
  const urun = (ek: Record<string, unknown>, ustAlan = 1) => ({ sku: 'A', updated_at: 'x', ustAlan, values: { common: { weight_kg: 4, ...ek }, categories: ['k'] } })
  it('üç eğri alanı ve updated_at farkı yok sayılır', () => {
    const a = urun({})
    const b = { ...urun({ pq_curve: '[[0,1],[1,0]]', pq_curve_kaynak: 'kitapcik_grafik', pq_curve_kaynak_ref: 'r' }), updated_at: 'y' }
    expect(hedefDisi(a)).toBe(hedefDisi(b))
  })
  it('başka bir teknik alan değişirse fark yakalanır', () => {
    const a = urun({})
    const b = urun({ weight_kg: 9 })
    b.values.common.weight_kg = 9
    expect(hedefDisi(a)).not.toBe(hedefDisi(b))
  })
  it('üst düzey alan (status gibi) değişirse fark yakalanır', () => expect(hedefDisi(urun({}, 1))).not.toBe(hedefDisi(urun({}, 2))))
})

describe('CLI önkoşulları', () => {
  it('--plan ve --yedek yoksa girdi hatası (2)', () => expect(calistir([]).kod).toBe(2))
  it('yerel olmayan UNOPIM_KOK reddedilir (2), hiçbir istek atılmaz', () => {
    const r = calistir(['--plan', 'p.json', '--yedek', 'y.json'], { UNOPIM_KOK: 'https://venthub.com.tr' })
    expect(r.kod).toBe(2)
    expect(r.out).toMatch(/yalnız yerel/)
  })
  it('geçersiz etiketli plan satırı girdi hatası (2), UnoPIM\'e bağlanmadan', () => {
    const plan = join(gecici, 'plan.json')
    writeFileSync(plan, JSON.stringify([{ sku: 'VRT-1', durum: 'hazir', pq_curve: '[[0,1],[1,0]]', pq_curve_kaynak: 'olcum', kaynak_metni: 'x' }]))
    const r = calistir(['--plan', plan, '--yedek', join(gecici, 'y.json')])
    expect(r.kod).toBe(2)
    expect(r.out).toMatch(/etiket\/eğri geçersiz/)
  })
  it('hazır satırı olmayan plan girdi hatası (2)', () => {
    const plan = join(gecici, 'bos.json')
    writeFileSync(plan, JSON.stringify([{ sku: 'VRT-1', durum: 'bekliyor' }]))
    expect(calistir(['--plan', plan, '--yedek', join(gecici, 'y2.json')]).kod).toBe(2)
  })
})
