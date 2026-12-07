/**
 * KTL-114 · eşitleme kıyası. Ağa, UnoPIM'e, diske çıkmaz.
 *
 * Kilitlenenler:
 *   1. EŞİT ve sha'sı aynı seri yeniden ölçülmez.
 *   2. sha'sı değişen, listeden düşen ya da durumu EŞİT olmayan seri yeniden ölçülür.
 *   3. Tabloda olmayan yeni veri dosyası listelenir.
 *   4. Defterdeki gerçek tablo okunabiliyor ve her satırın sekiz sütunu var.
 *   5. KARARLA KAPALI EŞİT gibi davranır; sha değişirse yine ölçülür (KTL-119).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tabloOku, yenidenOlculecek, listeOku, ISARET_BASLA, ISARET_BITIS } from '../esitleme-kiyas.mjs'

const defter = (satirlar: string[]) => [
  'giriş', ISARET_BASLA,
  '| Seri | Design veri dosyası | sha256 (ilk 16) | Karşılaştırma | Yazım paketi | Yazılan / silinen | Doğrulama | Durum |',
  '|---|---|---|---|---|---|---|---|',
  ...satirlar, ISARET_BITIS, 'son',
].join('\n')
const satir = (seri: string, dosya: string, sha: string, durum: string) => `| ${seri} | ${dosya} | ${sha} | 2026-12-07 | — | 0 / 0 | — | ${durum} |`
const SHA_A = 'a'.repeat(64)
const SHA_B = 'b'.repeat(64)

describe('esitleme-kiyas', () => {
  const tablo = tabloOku(defter([
    satir('esit', 'esit-veri-2026-10-16.json', SHA_A.slice(0, 16), 'EŞİT'),
    satir('degisen', 'degisen-veri-2026-10-16.json', SHA_A.slice(0, 16), 'EŞİT'),
    satir('acik', 'acik-veri-2026-10-16.json', SHA_A.slice(0, 16), 'AÇIK: fark 1'),
    satir('dusen', 'dusen-veri-2026-10-16.json', SHA_A.slice(0, 16), 'EŞİT'),
    satir('olculmedi', '—', '—', 'ÖLÇÜLMEDİ (Design veri dosyası yok)'),
    satir('kararla', 'kararla-veri-2026-11-18.json', SHA_A.slice(0, 16), 'KARARLA KAPALI: 50 Hz'),
    satir('kararla-degisen', 'kararla-degisen-veri-2026-11-18.json', SHA_A.slice(0, 16), 'KARARLA KAPALI: 50 Hz'),
  ]))
  const liste = [
    { path: 'project/esit-veri-2026-10-16.json', size: 1, sha256: SHA_A },
    { path: 'project/degisen-veri-2026-10-16.json', size: 1, sha256: SHA_B },
    { path: 'project/acik-veri-2026-10-16.json', size: 1, sha256: SHA_A },
    { path: 'project/kararla-veri-2026-11-18.json', size: 1, sha256: SHA_A },
    { path: 'project/kararla-degisen-veri-2026-11-18.json', size: 1, sha256: SHA_B },
    { path: 'project/yeni-veri-2026-12-01.json', size: 1, sha256: SHA_A },
    { path: 'project/veri/aile/esit.tr.json', size: 1, sha256: SHA_B },
  ]
  const s = yenidenOlculecek(tablo, liste)
  const seriler = s.map((x) => x.seri)

  it('EŞİT ve sha aynı seri ölçülmez', () => { expect(seriler).not.toContain('esit') })
  it('sha değişen, düşen ve EŞİT olmayan seri ölçülür', () => {
    expect(seriler).toEqual(expect.arrayContaining(['degisen', 'acik', 'dusen', 'olculmedi']))
  })
  it('tabloda olmayan yeni veri dosyası listelenir, veri dışı dosya listelenmez', () => {
    expect(s.filter((x) => x.seri === '(yeni)').map((x) => x.sebep)).toEqual(['tabloda olmayan veri dosyası: yeni-veri-2026-12-01.json'])
  })
  it('KARARLA KAPALI ve sha aynı seri ölçülmez (EŞİT gibi; KTL-119)', () => { expect(seriler).not.toContain('kararla') })
  it('KARARLA KAPALI ama sha değişen seri yeniden ölçülür', () => {
    expect(s.find((x) => x.seri === 'kararla-degisen')?.sebep).toMatch(/^sha değişti/)
  })
  it('dosya listesi düz dizi ya da { files } biçiminde okunur, başka biçim hata verir', () => {
    expect(listeOku(liste)).toBe(liste)
    expect(listeOku({ surum: 'x', dosya: 3, files: liste })).toBe(liste)
    expect(() => listeOku({ surum: 'x' })).toThrow()
  })
  it('işaret yoksa hata verir', () => { expect(() => tabloOku('tablo yok')).toThrow() })
  it('defterdeki gerçek tablo okunur, her satırın durumu dolu', () => {
    const gercek = tabloOku(readFileSync(join(__dirname, '../../../docs/defter/katalog-unopim-icerik.md'), 'utf8'))
    expect(gercek.length).toBeGreaterThan(50)
    for (const r of gercek) expect(r.durum.length).toBeGreaterThan(0)
  })
})
