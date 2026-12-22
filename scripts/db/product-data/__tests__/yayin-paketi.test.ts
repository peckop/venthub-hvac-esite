/**
 * Yayın paketi (KTL-206 Sanikit, KTL-207 CA WE D): saf kurallar, plan, adım sırası, geri alma ve yazım onayı kapısı.
 * Ağ yok, dosya yazımı yok (yalnız diskteki iki manifest okunur).
 */
import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PAKETLER, alanKarari, bosMu, geriAlKarari, gorselKarari, manifestIhlalleri, planKur, siraliHataMi } from '../yayin-paketi-kurallar.mjs'
import { adimlarKur, geriAlAdimlari, raporDenetle, yazimOnayi, yedekKur } from '../yayin-paketi-yaz.mjs'

const onay = vi.hoisted(() => ({ izin: true, yol: 'anahtar' }))
vi.mock('../_ops-onay.mjs', () => ({
  betikIsNo: () => '805',
  onayDurumu: () => ({ izin: onay.izin, sebep: onay.izin ? 'test' : 'test: onay yok', yol: onay.yol }),
}))

const BURASI = dirname(fileURLToPath(import.meta.url))
const oku = (paket: string) => JSON.parse(readFileSync(join(BURASI, '..', `yayin-${paket}-manifest.json`), 'utf8'))
const klon = <T,>(x: T): T => JSON.parse(JSON.stringify(x))

/** Canlıyı manifestin `beklenen` değerlerinden kurar (hepsi taslak, görsel yok). */
function canliKur(m: ReturnType<typeof oku>) {
  return {
    aile: { id: 'A1', kod: m.aile.kod, ...klon(m.aile.beklenen) },
    modeller: Object.fromEntries(m.modeller.map((x: { sku: string; beklenen: object }, i: number) => [x.sku, { satir: { id: `M${i}`, sku: x.sku, ...klon(x.beklenen) }, gorseller: [] as object[] }])),
  }
}

describe.each(['sanikit', 'ca-we-d'])('manifest %s', (paket) => {
  const m = oku(paket)
  it('kuralları sağlar: izinli alanlar, medya adresleri, sağlık beyanı yok, tüm modellerin ölçüsü var', () => {
    expect(manifestIhlalleri(m, paket)).toEqual([])
    expect(m.modeller.map((x: { sku: string }) => x.sku).sort()).toEqual([...PAKETLER[paket as keyof typeof PAKETLER].skular].sort())
  })
  it('teknik alana ve ad/slug alanlarına dokunmaz', () => {
    const s = JSON.stringify(m)
    for (const k of ['"teknik"', '"slug_tr"', '"ad_tr"']) expect(s.includes(k)).toBe(false)
  })
  it('canlı beklenen durumdaysa plan temizdir ve beş adım sırayla çıkar', () => {
    const plan = planKur(m, canliKur(m))
    expect(plan.ihlal).toEqual([])
    const adimlar = adimlarKur(plan, m)
    expect(adimlar.map((x: { ad: string }) => x.ad)).toEqual(['aile-alan', 'gorsel-taslak', 'aile-durum', 'model', 'gorsel-yayin'])
    // aile alanında yalnız izinli kolonlar
    expect(Object.keys(adimlar[0].satirlar[0]).sort()).toEqual(['aciklama_en', 'aciklama_tr', 'kapak_gorsel_yol', 'kod', 'olcu_cizimi'])
    // model adımı yalnız kısa açıklama + durum
    expect(Object.keys(adimlar[3].satirlar[0]).sort()).toEqual(['durum', 'kisa_aciklama_en', 'kisa_aciklama_tr', 'sku'])
    // görsel yayın adımı tam satır taşır (kuru koşuda zorunlu kolonlar)
    expect(adimlar[4].satirlar[0]).toMatchObject({ foto_turu: expect.any(String), alt_tr: expect.any(String), durum: 'yayinda' })
  })
  it('eski değer kilidi: canlıda beklenenden farklı DOLU alan paketi durdurur (ezme yok)', () => {
    const c = canliKur(m)
    c.aile.aciklama_tr = 'başkasının yazdığı metin'
    expect(planKur(m, c).ihlal.join(' ')).toContain('aciklama_tr')
    const c2 = canliKur(m)
    const sku = m.modeller[0].sku
    c2.modeller[sku].satir.kisa_aciklama_en = 'dolu'
    expect(planKur(m, c2).ihlal.join(' ')).toContain(sku)
    const c3 = canliKur(m)
    c3.aile.durum = 'arsiv'
    expect(planKur(m, c3).ihlal.join(' ')).toContain('durum')
  })
  it('her şey yeni değerdeyse plan boştur (ikinci koşu hiçbir şey yazmaz)', () => {
    const c = canliKur(m)
    Object.assign(c.aile, klon(m.aile.yeni), { durum: 'yayinda' })
    for (const x of m.modeller) {
      Object.assign(c.modeller[x.sku].satir, klon(x.yeni), { durum: 'yayinda' })
      c.modeller[x.sku].gorseller = x.gorseller.map((g: object) => ({ ...g, durum: 'yayinda' }))
    }
    const plan = planKur(m, c)
    expect(plan.ihlal).toEqual([])
    expect(adimlarKur(plan, m)).toEqual([])
  })
})

describe('manifest ihlalleri (kötü girdi)', () => {
  it('sağlık beyanı sözcüğü, başka host, boş alt metin ve izinsiz alan yakalanır', () => {
    const m = oku('sanikit')
    m.aile.yeni.aciklama_tr = 'Virüslere karşı etkilidir'
    m.modeller[0].gorseller[0].yol = 'https://baska.example/x.webp'
    m.modeller[0].gorseller[0].alt_en = ''
    m.modeller[0].yeni.teknik = {}
    const h = manifestIhlalleri(m, 'sanikit').join(' | ')
    expect(h).toContain('sağlık beyanı')
    expect(h).toContain('medya adresinde değil')
    expect(h).toContain('alt metni')
    expect(h).toContain('izinsiz alan: teknik')
  })
  it('yanlış paket adı ve eksik beklenen kilidi yakalanır', () => {
    const m = oku('ca-we-d')
    expect(manifestIhlalleri(m, 'sanikit').join(' ')).toContain('istenen sanikit')
    delete m.aile.beklenen.aciklama_tr
    expect(manifestIhlalleri(m, 'ca-we-d').join(' ')).toContain('beklenen.aciklama_tr yok')
  })
  it('ölçü harfi listede yok ya da sayı değil ise yakalanır; ØE (E) CA WE D listesindedir', () => {
    const m = oku('ca-we-d')
    expect(m.aile.yeni.olcu_cizimi.harf).toContain('E')
    m.aile.yeni.olcu_cizimi.olcu['VRT-16091'].Z = 5
    m.aile.yeni.olcu_cizimi.olcu['VRT-16092'].A = '262'
    const h = manifestIhlalleri(m, 'ca-we-d').join(' | ')
    expect(h).toContain('harfi Z')
    expect(h).toContain('pozitif sayı değil')
  })
})

describe('CA WE D içeriği', () => {
  const m = oku('ca-we-d')
  it('altı model aynı seri görseline foto_turu seri olarak bağlanır; yükleme listesi altı kaynak sayfayı verir, indirme/yükleme yoktur', () => {
    const yollar = new Set(m.modeller.map((x: { gorseller: Array<{ yol: string }> }) => x.gorseller[0].yol))
    expect(yollar.size).toBe(1)
    expect(m.modeller.every((x: { gorseller: Array<{ foto_turu: string }> }) => x.gorseller[0].foto_turu === 'seri')).toBe(true)
    expect(m.yuklenecekGorseller).toHaveLength(1)
    expect(m.yuklenecekGorseller[0].kaynaklar).toHaveLength(6)
    expect(m.yuklenecekGorseller[0].hedef).toBe(m.aile.yeni.kapak_gorsel_yol)
  })
  it('16093: teknik alana dokunulmaz (azami güç canlıda zaten 50; dizi yayınlanmaz)', () => {
    expect(JSON.stringify(m)).not.toContain('"teknik"')
    expect(m.kaynak.not).toContain('12,57,50')
  })
  it('ölçü tablosu katalog s.76 ile aynı: 16092 H = 80,5; 16089 E = 157', () => {
    expect(m.aile.yeni.olcu_cizimi.olcu['VRT-16092'].H).toBe(80.5)
    expect(m.aile.yeni.olcu_cizimi.olcu['VRT-16089'].E).toBe(157)
  })
})

describe('Sanikit içeriği', () => {
  const m = oku('sanikit')
  it('performans değeri yok: teknik alana dokunulmaz; ölçüler s.103/s.105 ile aynı; görsel yükleme yok (medyada var)', () => {
    expect(JSON.stringify(m)).not.toContain('"teknik"')
    expect(m.aile.yeni.olcu_cizimi.olcu['VRT-25095']).toEqual({ A: 318, B: 299, C: 399, D: 215, E: 125, F: 160, G: 85 })
    expect(m.aile.yeni.olcu_cizimi.olcu['VRT-25096']).toEqual({ A: 578, B: 722, C: 366, D: 148, E: 125 })
    expect(m.yuklenecekGorseller).toEqual([])
  })
})

describe('kural işlevleri', () => {
  it('bosMu katı: 0, "0", dizi, nesne doludur', () => {
    for (const dolu of [0, '0', [], {}, { amount: null }, 'x']) expect(bosMu(dolu), JSON.stringify(dolu)).toBe(false)
    for (const bos of [undefined, null, '', '   ']) expect(bosMu(bos), JSON.stringify(bos)).toBe(true)
  })
  it('alanKarari: yazılacak / zaten-yeni / kilit', () => {
    expect(alanKarari({ a: null }, { a: null }, { a: 'x' }).durum).toBe('yazilacak')
    expect(alanKarari({ a: 'x' }, { a: null }, { a: 'x' }).durum).toBe('zaten-yeni')
    expect(alanKarari({ a: 'dolu' }, { a: null }, { a: 'x' }).durum).toBe('kilit')
    expect(alanKarari({ a: '' }, { a: null }, { a: 'x' }).durum).toBe('yazilacak')
    expect(alanKarari({ o: { a: 1, b: 2 } }, { o: { a: 1, b: 2 } }, { o: { b: 2, a: 1 } }).durum).toBe('zaten-yeni')
  })
  it('gorselKarari: yok → yazılacak; aynı → zaten; farklı sıra ya da tür → kilit', () => {
    const g = { yol: 'https://medya.venthub.com.tr/a.webp', foto_turu: 'seri', sira: 1, alt_tr: 'a', alt_en: 'b' }
    expect(gorselKarari([], g).durum).toBe('yazilacak')
    expect(gorselKarari([{ ...g }], g).durum).toBe('zaten-yeni')
    expect(gorselKarari([{ ...g, sira: 2 }], g).durum).toBe('kilit')
    expect(gorselKarari([{ ...g, foto_turu: 'model' }], g).durum).toBe('kilit')
  })
  it('sıralı kuru koşu hataları yalnız hepsi sıralı ise "sınanmadı" sayılır', () => {
    expect(siraliHataMi(['yayındaki satırın ebeveyni yayında değil: aile_id', 'yayına geçen modelin görseli yok (katalog_model_gorsel)'])).toBe(true)
    expect(siraliHataMi(['yayındaki satırın ebeveyni yayında değil: aile_id', 'zorunlu kolon boş: ad_en'])).toBe(false)
    expect(siraliHataMi([])).toBe(false)
  })
  it('raporDenetle: gerçek hata sinanmadi değildir; sayım uyuşmazlığı ve silme yakalanır', () => {
    const adim = { ad: 'x', tablo: 't', beklenenSayim: { guncelle: 1, ekle: 0 }, satirlar: [{}] }
    expect(raporDenetle({ ok: true, ozet: { toplam: 1, guncelle: 1, ekle: 0, sil: 0 }, satirlar: [] }, adim).hatalar).toEqual([])
    expect(raporDenetle({ ok: true, ozet: { toplam: 1, guncelle: 0, ekle: 1, sil: 0 }, satirlar: [] }, adim).hatalar.join(' ')).toContain('ekle 1')
    expect(raporDenetle({ ok: true, ozet: { toplam: 1, guncelle: 1, ekle: 0, sil: 1 }, satirlar: [] }, adim).hatalar.join(' ')).toContain('siliniyor')
    const r = raporDenetle({ ok: false, ozet: { hata: 1 }, satirlar: [{ sira: 1, hatalar: ['zorunlu kolon boş: ad_en'] }] }, adim)
    expect(r.sinanmadi).toBe(false)
    expect(r.hatalar).toHaveLength(1)
  })
})

describe('geri alma', () => {
  const m = oku('sanikit')
  const plan = planKur(m, canliKur(m))
  const yedek = yedekKur(plan, m, 'abc', canliKur(m))
  /** Paket yazılmış canlı: değerler yeni, görseller yayında. */
  function yazilmisCanli() {
    const c = canliKur(m)
    Object.assign(c.aile, klon(m.aile.yeni), { durum: 'yayinda' })
    for (const x of m.modeller) {
      Object.assign(c.modeller[x.sku].satir, klon(x.yeni), { durum: 'yayinda' })
      c.modeller[x.sku].gorseller = x.gorseller.map((g: object) => ({ ...g, durum: 'yayinda' }))
    }
    return c
  }
  it('yazılan yerindeyse: model taslağa + alanlar boşa, görsel arşive, aile taslağa + alanlar eski değere; sıra model → görsel → aile', () => {
    const g = geriAlAdimlari(yedek, yazilmisCanli())
    const adimlar = g.adimlar as Array<{ ad: string; satirlar: Array<Record<string, unknown>> }>
    expect(adimlar.map((x) => x.ad)).toEqual(['geri-model', 'geri-gorsel', 'geri-aile'])
    expect(g.atlanan).toEqual([])
    expect(adimlar[0].satirlar[0]).toMatchObject({ durum: 'taslak', kisa_aciklama_tr: null })
    expect(adimlar[1].satirlar.every((s) => s.durum === 'arsiv')).toBe(true)
    expect(adimlar[2].satirlar[0]).toMatchObject({ kod: 'vortice-sanikit', durum: 'taslak', kapak_gorsel_yol: null, aciklama_tr: null })
    expect(adimlar[2].satirlar[0].olcu_cizimi).toEqual(m.aile.beklenen.olcu_cizimi)
  })
  it('değer sonradan değişmişse o alana dokunulmaz ve raporlanır', () => {
    const c = yazilmisCanli()
    c.aile.aciklama_tr = 'sonradan düzenlendi'
    c.modeller[m.modeller[0].sku].satir.kisa_aciklama_en = 'başka'
    const g = geriAlAdimlari(yedek, c)
    expect(g.atlanan.join(' | ')).toContain('aile.aciklama_tr')
    expect(g.atlanan.join(' | ')).toContain('kisa_aciklama_en')
    expect((g.adimlar as Array<{ satirlar: Array<Record<string, unknown>> }>).at(-1)?.satirlar[0]).not.toHaveProperty('aciklama_tr')
  })
  it('geriAlKarari: boş yazılan değer bozuk yedektir; boş eski değer null döner', () => {
    expect(geriAlKarari('x', '', 'y').eylem).toBe('atla')
    expect(geriAlKarari('x', 'x', '').deger).toBe(null)
    expect(geriAlKarari('x', 'x', { a: 1 }).deger).toEqual({ a: 1 })
  })
})

describe('yazım onayı işlevin içinde aranır', () => {
  it('kuru koşu onay istemez; apply ve rollback özet olmadan, yanlış özetle ya da onaysız atılır; yazılı onay yolu tanımlı değil', () => {
    onay.izin = true
    onay.yol = 'anahtar'
    expect(() => yazimOnayi({ apply: false }, { manifest: 'abc' })).not.toThrow()
    expect(() => yazimOnayi({ apply: true }, { manifest: 'abc' })).toThrow('--beklenen-ozet')
    expect(() => yazimOnayi({ rollback: 'y.json' }, { manifest: 'abc' })).toThrow('--beklenen-ozet')
    expect(() => yazimOnayi({ apply: true, 'beklenen-ozet': 'baska' }, { manifest: 'abc' })).toThrow('uyuşmuyor')
    expect(() => yazimOnayi({ apply: true, 'beklenen-ozet': 'abc' }, { manifest: 'abc' })).not.toThrow()
    onay.izin = false
    expect(() => yazimOnayi({ apply: true, 'beklenen-ozet': 'abc' }, { manifest: 'abc' })).toThrow('YAZIM ONAYI YOK')
    onay.izin = true
    onay.yol = 'yazili'
    expect(() => yazimOnayi({ apply: true, 'beklenen-ozet': 'abc' }, { manifest: 'abc' })).toThrow('yazılı onay yolu tanımlı değil')
  })
})
