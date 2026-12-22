/**
 * sss-kurallar.mjs — KTL-209 kategori SSS paketi: manifest denetimi, mevcut satır kilidi, sil-yaz satırları, geri alma kararı.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ONAYLI_KIRACI, geriAlKarari, geriAlSatirlari, kategoriKarari, manifestIhlalleri, yazilacakSatirlar, yedekIhlalleri } from '../sss-kurallar.mjs'

const s = (sira: number, o: Record<string, unknown> = {}) => ({ sira, soru_tr: 'Soru?', soru_en: 'Question?', cevap_tr: 'Cevap.', cevap_en: 'Answer.', durum: 'yayinda', kaynak: 'katalog s.1', ...o })
const man = (k: Record<string, unknown> = {}) => ({ kiraci: ONAYLI_KIRACI, kategoriler: [{ kod: 'duct-fans', mevcut: [s(1)], yeni: [s(2)], ...k }] })

describe('sss manifesti', () => {
  it('depodaki manifest ihlalsiz', () => {
    const j = JSON.parse(readFileSync(join(__dirname, '..', 'sss-manifest.json'), 'utf8'))
    expect(manifestIhlalleri(j)).toEqual([])
    expect(j.kategoriler.reduce((n: number, k: { yeni: unknown[] }) => n + k.yeni.length, 0)).toBe(35)
  })
  it('yabancı kiracı, boş EN, kaynaksız, yanlış durum, çakışan sıra ve sağlık sözcüğü yakalanır', () => {
    expect(manifestIhlalleri({ ...man(), kiraci: 'x' })[0]).toMatch(/kiracı/)
    expect(manifestIhlalleri(man({ yeni: [s(2, { cevap_en: ' ' })] })).join()).toMatch(/cevap_en boş/)
    expect(manifestIhlalleri(man({ yeni: [s(2, { kaynak: '' })] })).join()).toMatch(/kaynak yazılmamış/)
    expect(manifestIhlalleri(man({ yeni: [s(2, { durum: 'taslak' })] })).join()).toMatch(/durum yayinda/)
    expect(manifestIhlalleri(man({ yeni: [s(1)] })).join()).toMatch(/iki kez/)
    expect(manifestIhlalleri(man({ yeni: [s(2, { cevap_tr: 'Virüsleri tutar' })] })).join()).toMatch(/sağlık/)
  })
  it('yeni sıra mevcut sıraların ardında olmalı', () => {
    expect(manifestIhlalleri(man({ mevcut: [s(5)], yeni: [s(3)] })).join()).toMatch(/ardında/)
  })
})

describe('kategori kararı ve sil-yaz', () => {
  const k = { mevcut: [s(1)], yeni: [s(2)] }
  it('canlı = mevcut → yazılacak; canlı = mevcut+yeni → zaten yeni; başka → kilit', () => {
    expect(kategoriKarari([s(1)], k).durum).toBe('yazilacak')
    expect(kategoriKarari([s(1), s(2)], k).durum).toBe('zaten-yeni')
    expect(kategoriKarari([s(1, { cevap_tr: 'değişmiş' })], k).durum).toBe('kilit')
    expect(kategoriKarari([], k).durum).toBe('kilit')
  })
  it('yazılacak satırlar mevcut + yeni, kategori kimliğiyle', () => {
    const r = yazilacakSatirlar(k, 'kat-1')
    expect(r.map((x: { sira: number }) => x.sira)).toEqual([1, 2])
    expect(r.every((x: { kategori_id: string }) => x.kategori_id === 'kat-1')).toBe(true)
  })
  it('geri alma: önceki satır varsa eskiye döner, yoksa yeniler arsiv olur (silme yok)', () => {
    expect(geriAlSatirlari(k, 'k').map((x: { sira: number }) => x.sira)).toEqual([1])
    const g = geriAlSatirlari({ mevcut: [], yeni: [s(1), s(2)] }, 'k')
    expect(g.map((x: { durum: string }) => x.durum)).toEqual(['arsiv', 'arsiv'])
  })
  it('geri alma yalnız canlı satırlar yazılan paketle aynıysa', () => {
    expect(geriAlKarari([s(1), s(2)], k).durum).toBe('geri-alinabilir')
    expect(geriAlKarari([s(1)], k).durum).toBe('kilit')
  })
})

describe('geri alma yedeği manifestle bağlı', () => {
  const m = man()
  const yedek = (k: Record<string, unknown>) => ({ kategoriler: [{ kod: 'duct-fans', mevcut: [s(1)], yeni: [s(2)], ...k }] })
  it('manifestle aynı yedek temiz', () => expect(yedekIhlalleri(yedek({}), m)).toEqual([]))
  it('bilinmeyen kod, yinelenen kod ve değişmiş satır yakalanır', () => {
    expect(yedekIhlalleri(yedek({ kod: 'x' }), m).join()).toMatch(/manifestte yok/)
    expect(yedekIhlalleri({ kategoriler: [...yedek({}).kategoriler, ...yedek({}).kategoriler] }, m).join()).toMatch(/iki kez/)
    expect(yedekIhlalleri(yedek({ yeni: [s(2, { cevap_tr: 'sızdırılmış' })] }), m).join()).toMatch(/yeni satırları/)
    expect(yedekIhlalleri(yedek({ mevcut: [] }), m).join()).toMatch(/mevcut satırları/)
  })
})
