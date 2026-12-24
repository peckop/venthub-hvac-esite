/**
 * KTL-292: Lineo ES özet metni + AVE-30110/30111 kısa açıklama EN (4 hücre): saf kurallar, manifest, onay kapısı, jsonb kontrol hesabı.
 * Ağ yok. Kaynak dosya testi dosya yoksa atlanır (CI'da prototip kopyası yok).
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { manifestIhlalleri, modelGeriAl, modelKarari, ozetGeriAl, ozetKarari, ozetYeni } from '../ktl292-en-bosluk-kurallar.mjs'
import { argumanlar, manifestOzeti, yazimOnayi } from '../ktl292-en-bosluk-yaz.mjs'
import { seriKaydiHesapla, ustAileHesapla } from '../ktl292-jsonb-kontrol.mjs'
import { kaynakDosyaIhlalleri } from '../_kaynak-ozeti.mjs'

const yol = join(__dirname, '..', 'ktl292-en-bosluk-manifest.json')
const manifest = JSON.parse(readFileSync(yol, 'utf8'))
const oz = manifest.ozet[0]
const icerik = { sss: [{ s: { en: 'q' } }], ozet: { 'vortice-lineo': { metin: { en: 'a', tr: 'b' } } } }
const model = manifest.model_kisa_en[0]

describe('KTL-292 manifest', () => {
  it('onaylı pakette: 1 özet (TR+EN), 2 model (EN), ihlal yok', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(manifest.ozet).toHaveLength(1)
    expect(manifest.model_kisa_en.map((s: { sku: string }) => s.sku)).toEqual(['AVE-30110', 'AVE-30111'])
  })
  it('yanlış kiracı, fazla/yanlış hedef, kısa metin ve eksik kilit reddedilir', () => {
    expect(manifestIhlalleri({ ...manifest, kiraci: 'baska' }).join()).toContain('onaylı kiracı değil')
    expect(manifestIhlalleri({ ...manifest, ozet: [{ ...oz, anahtar: 'vortice-lineo' }] }).join()).toContain('özet hedefi onaylı değil')
    expect(manifestIhlalleri({ ...manifest, ozet: [{ ...oz, en: 'kısa' }] }).join()).toContain('özet en')
    expect(manifestIhlalleri({ ...manifest, model_kisa_en: [{ ...model, tr_canli: '' }, manifest.model_kisa_en[1]] }).join()).toContain('tr_canli')
    expect(manifestIhlalleri({ ...manifest, model_kisa_en: [model] }).join()).toContain('1 model satırı')
  })
  it('manifest özeti yazıcı başlığındaki onaylı özetle aynı (OPS-ONAY-NO 897)', () => {
    const baslik = readFileSync(join(__dirname, '..', 'ktl292-en-bosluk-yaz.mjs'), 'utf8')
    expect(/OPS-ONAY-MANIFEST-SHA256: ([0-9a-f]{64})/.exec(baslik)?.[1]).toBe(manifestOzeti(yol))
    expect(/OPS-ONAY-NO: 897/.test(baslik)).toBe(true)
  })
  it.skipIf(!existsSync(manifest.kaynak_dosyalar[0].yol))('kaynak dosya özeti tutuyor', () => {
    expect(kaynakDosyaIhlalleri(manifest)).toEqual([])
  })
})

describe('KTL-292 özet kararı (yalnız boş hücre)', () => {
  it('anahtar yoksa yazılır; aynı değer zaten-yeni; başka dolu değer beklenmeyen', () => {
    expect(ozetKarari(icerik, oz).durum).toBe('yazilacak')
    const var_ = { ...icerik, ozet: { ...icerik.ozet, [oz.anahtar]: { metin: { en: oz.en, tr: oz.tr } } } }
    expect(ozetKarari(var_, oz).durum).toBe('zaten-yeni')
    const farkli = { ...icerik, ozet: { ...icerik.ozet, [oz.anahtar]: { metin: { en: 'başka', tr: 'metin' } } } }
    expect(ozetKarari(farkli, oz).durum).toBe('beklenmeyen')
    expect(ozetKarari(null, oz).durum).toBe('beklenmeyen')
  })
  it('yeni icerik yalnız o anahtarı ekler, sss ve öbür serilere dokunmaz', () => {
    const y = ozetYeni(icerik, oz)
    expect(y.sss).toEqual(icerik.sss)
    expect(y.ozet['vortice-lineo']).toEqual(icerik.ozet['vortice-lineo'])
    expect(y.ozet[oz.anahtar].metin).toEqual({ en: oz.en, tr: oz.tr })
  })
  it('geri alma: yazılan yerindeyse anahtar kalkar, değişmişse dokunulmaz', () => {
    const y = ozetYeni(icerik, oz)
    const g = ozetGeriAl(y, oz, null)
    expect(g.durum).toBe('geri')
    expect(g.icerik).toEqual(icerik)
    const degismis = { ...y, ozet: { ...y.ozet, [oz.anahtar]: { metin: { en: 'sonradan', tr: 'değişti' } } } }
    expect(ozetGeriAl(degismis, oz, null).durum).toBe('atla')
  })
})

describe('KTL-292 model kararı', () => {
  const canli = { sku: model.sku, durum: 'yayinda', kisa_aciklama_tr: model.tr_canli, kisa_aciklama_en: null }
  it('boş EN yazılır; aynı değer zaten-yeni; dolu başka değer ya da kayan Türkçe yazılmaz', () => {
    expect(modelKarari(canli, model).durum).toBe('yazilacak')
    expect(modelKarari({ ...canli, kisa_aciklama_en: model.deger }, model).durum).toBe('zaten-yeni')
    expect(modelKarari({ ...canli, kisa_aciklama_en: 'başka' }, model).durum).toBe('beklenmeyen')
    expect(modelKarari({ ...canli, kisa_aciklama_tr: 'değişmiş' }, model).durum).toBe('beklenmeyen')
    expect(modelKarari(undefined, model).durum).toBe('canlida-yok')
  })
  it('geri alma yalnız yazılan değer yerindeyse', () => {
    expect(modelGeriAl({ kisa_aciklama_en: model.deger }, model).durum).toBe('geri')
    expect(modelGeriAl({ kisa_aciklama_en: 'sonradan' }, model).durum).toBe('atla')
  })
})

describe('KTL-292 onay kapısı', () => {
  it('kuru koşu onay istemez; yazım özetsiz ve yanlış özetle durur', () => {
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x']))).not.toThrow()
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply']))).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply', '--beklenen-ozet', 'a'.repeat(64)]))).toThrow(/eşleşmiyor/)
  })
  it('doğru özet bile OPS onayı olmadan yazdırmaz', () => {
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply', '--beklenen-ozet', manifestOzeti(yol)]), {})).toThrow(/YAZIM ONAYI YOK/)
  })
  it('bilinmeyen bayrak reddedilir', () => {
    expect(() => argumanlar(['--sil'])).toThrow(/bilinmeyen/)
  })
})

describe('KTL-292 jsonb kontrol hesabı (KTL-280 eksiği)', () => {
  const protoAile = {
    lineo: { sss: [{ soru: 'q' }], ozet: { 'lineo-es': { metin: ['x'] }, lineo: { metin: ['y'] } }, katalog: { giris: { metin: ['g'] } } },
    punto: { sss: [{ soru: 'a' }, { soru: 'b' }], ozet: {}, katalog: {} },
  }
  const canliUst = {
    lineo: { sss: [{ s: { en: 'q' } }], ozet: { 'vortice-lineo': { metin: { en: 'y' } } }, katalogModu: { giris: { metin: { en: ['g'] } } } },
    punto: { sss: [{ s: { en: 'a' } }], ozet: {} },
  }
  it('gerekçesiz boşu (lineo-es özeti) ve hariçteki SSS\'i ayırır', () => {
    const r = ustAileHesapla({ protoAile, canliUst, haricUst: { punto: ['sss[1]'] }, haricGiris: {} })
    expect(r.gerekcesiz).toEqual(['lineo ozet.lineo-es.metin'])
    expect(r.gerekceli).toEqual(['punto sss[1]'])
  })
  it('hariçte olmayan eksik SSS gerekçesiz sayılır', () => {
    const r = ustAileHesapla({ protoAile, canliUst, haricUst: {}, haricGiris: {} })
    expect(r.gerekcesiz).toContain('punto sss[1]')
  })
  it('canlıda başka adla dolu özet eksik sayılmaz', () => {
    const r = ustAileHesapla({ protoAile: { radon: { ozet: { 'ca-rm-es': { metin: ['m'] } } } }, canliUst: { radon: { ozet: { 'vortice-radon-range-roof': { metin: { en: 'm' } } } } }, haricUst: {}, haricGiris: {} })
    expect(r.gerekcesiz).toEqual([])
    expect(r.canlida_baska_adla).toHaveLength(1)
  })
  it('katalogModu bütünüyle yoksa giriş gerekçeli (zemin görselleri), katalogModu var giriş yoksa gerekçesiz', () => {
    const p = { sss: [], ozet: {}, katalog: { giris: { metin: ['g'] } } }
    expect(ustAileHesapla({ protoAile: { x: p }, canliUst: { x: {} }, haricUst: {}, haricGiris: {} }).gerekceli[0]).toContain('katalogModu bütünüyle yok')
    expect(ustAileHesapla({ protoAile: { x: p }, canliUst: { x: { katalogModu: {} } }, haricUst: {}, haricGiris: {} }).gerekcesiz).toEqual(['x giris'])
  })
  it('seri_kaydi SSS: hariç yolundaki gerekçeli, dışındaki gerekçesiz', () => {
    const protoSeri = { s1: { sss: [{ s: { en: 'a' } }, { s: { en: 'b' } }, { s: { en: 'c' } }] } }
    const r = seriKaydiHesapla({ protoSeri, canliSeri: { s1: { sss: [{ s: { en: 'a' } }] } }, haricSeri: { s1: ['sss[1]'] } })
    expect(r.gerekceli).toEqual(['s1 sss[1]'])
    expect(r.gerekcesiz).toEqual(['s1 sss[2]'])
  })
})
