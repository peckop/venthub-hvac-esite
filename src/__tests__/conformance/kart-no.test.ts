// @vitest-environment node
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-KART-NO-1..3 (ARC-412) — kart numarası kalıpları tek modülde (scripts/board/kart-no.cjs).
 * NİÇİN: dokuz yerde ayrı yazılmış kalıp ayrışmıştı: kart-kapat `I18-7`yi yakalamıyordu, siradaki-kart-no `2026-12` başlığını
 * kart sayıyordu, iki kancanın ön ek listesi ayrı kopyaydı. SABOTAJ KOLLARI: bir tüketici kalıbı yeniden yazarsa 3. test kırmızı;
 * kalıplardan biri iç içe niceleyiciye dönerse uzun girdi testi süre aşımıyla kırmızı.
 */
const require_ = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '..', '..', '..')
const KN = require_(path.join(KOK, 'scripts', 'board', 'kart-no.cjs')) as {
  ONEKLER: string[]
  bilinenNo: (b?: string) => RegExp
  aramaNo: (b?: string, sonek?: string) => RegExp
  baslikNo: (bitis?: string, uc3d?: boolean) => RegExp
  TAM_NO: RegExp
}

const TUKETICILER = [
  '.claude/hooks/kartsiz-beklenti-kapisi.cjs',
  '.claude/hooks/kartsiz-emir-uyarisi.cjs',
  'scripts/board/bayat-karar-denetimi.cjs',
  'scripts/board/kanban-tutarlilik.cjs',
  'scripts/board/kart-kapat.cjs',
  'scripts/board/pencere-kilidi.cjs',
  'scripts/board/siradaki-kart-no.cjs',
  'scripts/board/teslim-kart-koprusu.cjs',
]

describe('INV-KART-NO-1 · kalıplar', () => {
  it('bilinenNo: yalnız bilinen önek; UTF-8 ve SHA-256 kart sayılmaz; I18 ve 3D sayılır', () => {
    const bul = (m: string) => m.match(KN.bilinenNo('g')) ?? []
    expect(bul('bak ARC-412 ve OPS-1, UTF-8, SHA-256, I18-7, 3D-12 ARC-123456')).toEqual(['ARC-412', 'OPS-1', 'I18-7', '3D-12'])
  })
  it('aramaNo: büyük harfli herhangi önek, harf sonekli alt kart isteğe bağlı; tarih ve küçük harf sayılmaz', () => {
    expect('2026-12 utf-8 ALT-37e ARC-5'.match(KN.aramaNo('g'))).toEqual(['ARC-5'])
    expect('ALT-37e x'.match(KN.aramaNo('', '[a-z]?'))?.[1]).toBe('ALT-37e')
    expect('GR-5 I18-7'.match(KN.aramaNo('g'))).toEqual(['GR-5', 'I18-7'])
  })
  it('baslikNo: başın numarası; tarih başlığı ve numarasız başlık null; I18-7 geçerli', () => {
    expect(KN.baslikNo().exec('ARC-412: başlık')?.[1]).toBe('ARC-412')
    expect(KN.baslikNo().exec('  I18-7 · x')?.[1]).toBe('I18-7')
    expect(KN.baslikNo().exec('2026-12 rapor')).toBeNull()
    expect(KN.baslikNo().exec('ARC-123456')).toBeNull()
    expect(KN.baslikNo('(?![A-Za-z0-9])').exec('ALT-37e x')).toBeNull()
    expect(KN.baslikNo().exec('3D-5 x')).toBeNull() // Kokpit ile aynı varsayılan
    expect(KN.baslikNo(undefined, true).exec('3D-5 x')?.[1]).toBe('3D-5')
  })
  it('siradaki-kart-no 3D kartlarını sayar (denetçi bulgusu: 3D-1 önerip çakışma yaratıyordu)', () => {
    const sk = require_(path.join(KOK, 'scripts', 'board', 'siradaki-kart-no.cjs')) as { siradaki: (b: string[], o: string) => { enBuyuk: number; siradaki: string; kartSayisi: number } }
    const r = sk.siradaki(['3D-5 · x', '3D-9 · y', 'ARC-1 · z'], '3D')
    expect(r).toMatchObject({ enBuyuk: 9, siradaki: '3D-10', kartSayisi: 2 })
  })
  it('TAM_NO: yalnız numara; I18-7 ve 3D-5 geçerli, boşluk ve sonek geçersiz', () => {
    for (const ok of ['ARC-1', 'I18-7', '3D-5', 'ÇAĞ-12']) expect(KN.TAM_NO.test(ok), ok).toBe(true)
    for (const kotu of ['ARC-', 'ARC-123456', 'A-1', 'ARC-1 ', 'ARC-1e', '2026-12']) expect(KN.TAM_NO.test(kotu), kotu).toBe(false)
  })
  it('fabrika her çağrıda yeni nesne verir (global lastIndex paylaşılmaz)', () => {
    expect(KN.bilinenNo('g')).not.toBe(KN.bilinenNo('g'))
  })
})

describe('INV-KART-NO-2 · düşmanca girdi doğrusal sürede biter', () => {
  it('çok uzun ve tekrarlı girdi (600 KB) her kalıpta 2 sn altında', () => {
    const girdiler = ['A'.repeat(600_000), 'ARC-'.repeat(150_000), ('AB1-' + '9'.repeat(40) + ' ').repeat(15_000), '-'.repeat(600_000) + 'X']
    const bas = Date.now()
    for (const g of girdiler) {
      g.match(KN.bilinenNo('g'))
      g.match(KN.aramaNo('g', '[a-z]?'))
      KN.baslikNo().exec(g)
      KN.TAM_NO.test(g)
    }
    expect(Date.now() - bas).toBeLessThan(2000)
  })
})

describe('INV-KART-NO-3 · tüketiciler kalıbı yeniden yazmaz', () => {
  it.each(TUKETICILER)('%s kart-no.cjs modülünden alır, kendi `ÖNEK-\\d` kalıbı yok', (rel) => {
    const kaynak = fs
      .readFileSync(path.join(KOK, rel), 'utf8')
      .split(/\r?\n/)
      .filter((s) => !/^\s*(\/\/|\*|\/\*)/.test(s))
      .join('\n')
    expect(kaynak).toContain('kart-no.cjs')
    // ÖNEK-\d{...} ya da ÖNEK-\d+ biçiminde elle yazılmış numara kalıbı kalmamalı.
    expect(kaynak).not.toMatch(/\]\{\d,\d\}\)?-\(?\\d/)
    expect(kaynak).not.toMatch(/\|(?:ARC|OPS)\|[A-Z0-9|]+\)-\\d/)
  })
  it('kartsiz-emir-uyarisi KART_NO ile pencere-kilidi aynı önek listesini kullanır', () => {
    const emir = require_(path.join(KOK, '.claude', 'hooks', 'kartsiz-emir-uyarisi.cjs')) as { KART_NO: RegExp }
    expect(emir.KART_NO.source).toBe(KN.bilinenNo().source)
    const beklenti = require_(path.join(KOK, '.claude', 'hooks', 'kartsiz-beklenti-kapisi.cjs')) as { ONEKLER: string[] }
    expect(beklenti.ONEKLER).toEqual(KN.ONEKLER)
  })
})
