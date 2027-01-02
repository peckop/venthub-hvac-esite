/**
 * KTL-289: İngilizce ana sayfa rehber kartları (icerik_yazi.baslik_en, kart_ozeti_en): saf kurallar, manifest ve onay kapısı.
 * Ağ yok. Kaynak dosya testi dosya yoksa atlanır (CI'da prototip kopyası yok).
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { manifestIhlalleri, yaziGeriAl, yaziKarari } from '../ktl289-yazi-en-kurallar.mjs'
import { argumanlar, manifestOzeti, yazimOnayi } from '../ktl289-yazi-en-yaz.mjs'
import { kaynakDosyaIhlalleri } from '../_kaynak-ozeti.mjs'

const yol = join(__dirname, '..', 'ktl289-yazi-en-manifest.json')
const manifest = JSON.parse(readFileSync(yol, 'utf8'))
const satir = { kod: 'x-yazi', alan: 'baslik_en', deger: 'Centrifugal or axial fan? How to choose a fan' }

describe('KTL-289 manifest', () => {
  it('onaylı pakette: 3 yazı, 6 hücre, ihlal yok', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(manifest.yazi_en).toHaveLength(6)
    expect(new Set(manifest.yazi_en.map((s: { kod: string }) => s.kod))).toEqual(new Set(['isi-geri-kazanim-cihazi-nedir', 'sessiz-fan-secimi', 'radyal-aksiyel-fan-secimi']))
  })
  it('alıntı ile değer birebir aynı (çeviri ya da düzeltme yok)', () => {
    for (const s of manifest.yazi_en) expect(s.alinti).toBe(s.deger)
  })
  it('yanlış kiracı, fazla alan, kısa metin ve eksik hücre reddedilir', () => {
    expect(manifestIhlalleri({ ...manifest, kiraci: 'baska' }).join()).toContain('onaylı kiracı değil')
    expect(manifestIhlalleri({ ...manifest, yazi_en: [...manifest.yazi_en, { ...manifest.yazi_en[0], alan: 'govde' }] }).join()).toContain('yazılabilen alan değil')
    expect(manifestIhlalleri({ ...manifest, yazi_en: manifest.yazi_en.map((s: object, i: number) => (i === 0 ? { ...s, deger: 'kısa' } : s)) }).join()).toContain('15-160')
    expect(manifestIhlalleri({ ...manifest, yazi_en: manifest.yazi_en.slice(1) }).join()).toContain('5 hücre')
  })
  it('manifest özeti yazıcı başlığındaki onaylı özetle aynı (OPS-ONAY-NO 895)', () => {
    const baslik = readFileSync(join(__dirname, '..', 'ktl289-yazi-en-yaz.mjs'), 'utf8')
    expect(/OPS-ONAY-MANIFEST-SHA256: ([0-9a-f]{64})/.exec(baslik)?.[1]).toBe(manifestOzeti(yol))
    expect(/OPS-ONAY-NO: 895/.test(baslik)).toBe(true)
  })
  it.skipIf(!existsSync(manifest.kaynak_dosyalar[0].yol))('kaynak dosya özeti tutuyor', () => {
    expect(kaynakDosyaIhlalleri(manifest)).toEqual([])
  })
})

describe('KTL-289 karar (yalnız boş hücre)', () => {
  it('boş hücre yazılır, aynı değer zaten-yeni, başka dolu değer beklenmeyen', () => {
    expect(yaziKarari({ baslik_en: null }, satir).durum).toBe('yazilacak')
    expect(yaziKarari({ baslik_en: '  ' }, satir).durum).toBe('yazilacak')
    expect(yaziKarari({}, satir).durum).toBe('yazilacak')
    expect(yaziKarari({ baslik_en: satir.deger }, satir).durum).toBe('zaten-yeni')
    expect(yaziKarari({ baslik_en: 'Başka metin' }, satir)).toEqual({ durum: 'beklenmeyen', onceki: 'Başka metin' })
  })
  it('geri alma yalnız yazılan değer yerindeyse', () => {
    expect(yaziGeriAl({ baslik_en: satir.deger }, satir).durum).toBe('geri')
    expect(yaziGeriAl({ baslik_en: 'sonradan değişti' }, satir).durum).toBe('atla')
    expect(yaziGeriAl(undefined, satir).durum).toBe('atla')
  })
})

describe('KTL-289 onay kapısı', () => {
  it('kuru koşu onay istemez; yazım özetsiz ve yanlış özetle durur', () => {
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x']))).not.toThrow()
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply']))).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply', '--beklenen-ozet', 'a'.repeat(64)]))).toThrow(/eşleşmiyor/)
  })
  it('bilinmeyen argüman reddedilir', () => {
    expect(() => argumanlar(['--yaz'])).toThrow(/bilinmeyen argüman/)
  })
})
