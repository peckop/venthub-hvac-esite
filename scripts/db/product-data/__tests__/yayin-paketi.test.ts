/**
 * Yayın paketi (KTL-206 Sanikit, KTL-207 CA WE D): saf kurallar, plan, adım sırası, geri alma ve yazım onayı kapısı.
 * Ağ yok, dosya yazımı yok (yalnız diskteki iki manifest okunur).
 */
import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PAKETLER, alanKarari, bagintiIhlalleri, bosMu, geriAlKarari, gorselKarari, manifestIhlalleri, oranIhlalleri, planKur, siraliHataMi, yasakMi } from '../yayin-paketi-kurallar.mjs'
import { adimlarKur, argumanlar, geriAlAdimlari, main, medyaAdresleri, medyadaOlmayanlar, raporDenetle, yazimOnayi, yedekIhlalleri, yedekKur } from '../yayin-paketi-yaz.mjs'
import { createHash } from 'node:crypto'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'

/** `no`: yazılı onay yolunda Recep'in "onayladığı" iş numarası (yalnız o numarayı bildiren giriş betiği açılır; gerçek `onayDurumu` ile aynı kural). */
const onay = vi.hoisted(() => ({ izin: true, yol: 'anahtar', no: '809' }))
vi.mock('../_ops-onay.mjs', async () => {
  const fs = await import('node:fs')
  return {
    betikIsNo: (p: string) => /^[ \t]*\*?[ \t]*OPS-ONAY-NO:[ \t]*(\d{1,4})[ \t]*\r?$/m.exec(fs.readFileSync(p, 'utf8').slice(0, 4096))?.[1] ?? null,
    onayDurumu: (_a: unknown, _e: unknown, _d: unknown, s?: { isNo?: string | null }) => {
      if (onay.yol === 'anahtar') return { izin: onay.izin, sebep: onay.izin ? 'test' : 'test: onay yok', yol: 'anahtar' }
      const var_ = onay.izin && !!s?.isNo && s.isNo === onay.no
      return { izin: var_, sebep: var_ ? 'test' : 'test: bu numara için yazılı onay yok', yol: var_ ? 'yazili' : 'yok' }
    },
  }
})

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
  it('ölçü tablosu: 16092 H = 80,5 (katalog s.76); 16089 ØE = 197 (üretici sayfası; katalog 157 yazar, satır tekrarı)', () => {
    expect(m.aile.yeni.olcu_cizimi.olcu['VRT-16092'].H).toBe(80.5)
    expect(m.aile.yeni.olcu_cizimi.olcu['VRT-16089'].E).toBe(197)
    expect(m.aile.yeni.olcu_cizimi.kaynak.not).toContain('157')
  })
  it('H + E/2 bağıntısı gövde boyu başına sabit (büyük 179,5, küçük 141,5); bozulursa yakalanır', () => {
    const oc = m.aile.yeni.olcu_cizimi
    expect(bagintiIhlalleri(oc)).toEqual([])
    const k = klon(oc)
    k.olcu['VRT-16089'].E = 157
    expect(bagintiIhlalleri(k).join(' | ')).toContain('A=360 grubunda VRT-16089')
    const b = klon(oc)
    delete b.olcu['VRT-16087'].H
    expect(bagintiIhlalleri(b).join(' | ')).toContain('terim eksik')
    const y = klon(oc)
    delete y.baginti
    expect(bagintiIhlalleri(y)).toEqual([])
  })
})

describe('Sanikit içeriği', () => {
  const m = oku('sanikit')
  it('performans değeri yok: teknik alana dokunulmaz; ölçüler s.103/s.105 ile aynı; görsel yükleme yok (medyada var)', () => {
    expect(JSON.stringify(m)).not.toContain('"teknik"')
    // 250: ØF ve G üretici ürün sayfasından (katalog s.103 tablosu 160 / 85 yazıyor, çizimle çelişir); 400: C ve D çizimle çeliştiği için yok
    expect(m.aile.yeni.olcu_cizimi.olcu['VRT-25095']).toEqual({ A: 318, B: 299, C: 399, D: 215, E: 125, F: 85, G: 478 })
    expect(m.aile.yeni.olcu_cizimi.olcu['VRT-25096']).toEqual({ A: 578, B: 722, E: 125 })
  })
  it('KTL-208 oran kuralı: tablo değeri çizimle çelişirse yakalanır (katalogdaki 160/85 ve 400 C/D), istisna gerekçeyle kabul edilir, CA WE D çizimi tutarlı', () => {
    const oc = JSON.parse(JSON.stringify(m.aile.yeni.olcu_cizimi))
    expect(oranIhlalleri(oc)).toEqual([])
    const kat = JSON.parse(JSON.stringify(oc))
    kat.olcu['VRT-25095'].F = 160
    kat.olcu['VRT-25095'].G = 85
    expect(oranIhlalleri(kat).join(' | ')).toContain('VRT-25095 G: tablo 85 çizimle çelişiyor')
    const cd = JSON.parse(JSON.stringify(oc))
    cd.olcu['VRT-25096'].C = 366
    cd.olcu['VRT-25096'].D = 148
    const h = oranIhlalleri(cd).join(' | ')
    expect(h).toContain('VRT-25096 C: tablo 366')
    expect(h).toContain('VRT-25096 D: tablo 148')
    const e = JSON.parse(JSON.stringify(oc))
    delete e.cizim[1].oranIstisna
    expect(oranIhlalleri(e).join(' | ')).toContain('VRT-25096 E: tablo 125')
    // CA WE D s.76 (manifestte olcumPx yok; çizimde ölçülen çizgi uzunlukları burada, küçük boy VRT-16091 referans)
    const ca = { olcu: { 'VRT-16091': { A: 262, B: 345, C: 127, D: 113, E: 97, G: 142, H: 93 } }, cizim: [{ kaynakSayfa: 76, referansModel: 'VRT-16091', olcumPx: { A: 346, B: 454, C: 170, D: 152, E: 128, G: 188, H: 123 } }] }
    expect(oranIhlalleri(ca)).toEqual([])
    expect(oranIhlalleri({ olcu: ca.olcu, cizim: [{ ...ca.cizim[0], olcumPx: { A: 346 } }] }).join(' | ')).toContain('en az 3 ölçülebilir harf')
  })
  it('KTL-208: iki model de kendi çizimine bağlı (250 → s.103, 400 → s.105); her harfin konumu ya da "çizimde yok" kaydı var; yükleme listesi yalnız 250 çizimi', () => {
    const c = m.aile.yeni.olcu_cizimi.cizim as Array<{ kaynakSayfa: number; modeller: string[]; gorsel: string; konum: Record<string, unknown> }>
    expect(c.map((x) => [x.kaynakSayfa, x.modeller])).toEqual([[103, ['VRT-25095']], [105, ['VRT-25096']]])
    expect(Object.keys(c[0].konum).sort()).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G'])
    expect(Object.values(c[0].konum).every((k) => Array.isArray(k))).toBe(true)
    // 400: ØE çizimde var (s.105 sayfa kelime kutusu), F ve G yok
    expect(Array.isArray(c[1].konum.E)).toBe(true)
    expect(c[1].konum.F).toBe('çizimde yok')
    expect(m.yuklenecekGorseller.map((y: { hedef: string }) => y.hedef)).toEqual([c[0].gorsel])
    expect(m.eksikGorseller).toEqual([])
  })
  it('KTL-208 kuralları: geçersiz konum, paket dışı model ve geçersiz yükleme kaynağı yakalanır; katalog sayfası kırpması geçerli kaynaktır', () => {
    const k = klon(m)
    k.aile.yeni.olcu_cizimi.cizim[0].konum.A = [1.4, 0.2]
    k.aile.yeni.olcu_cizimi.cizim[0].modeller = ['VRT-99999']
    k.yuklenecekGorseller[0].kaynaklar[0] = { belge: 'x' }
    const h = manifestIhlalleri(k, 'sanikit').join(' | ')
    expect(h).toContain('konum[A] geçersiz')
    expect(h).toContain('paketin dışında')
    expect(h).toContain('katalog sayfası kırpması değil')
    expect(manifestIhlalleri(m, 'sanikit')).toEqual([])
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
    expect(() => yazimOnayi({ apply: true, 'beklenen-ozet': 'abc' }, { manifest: 'abc' })).toThrow('YAZIM ONAYI YOK')
    onay.yol = 'anahtar'
  })
})

describe('yazılı onay yolu (OPS-804): paket başına ince giriş betiği, 809 / 810', () => {
  const giris = (p: string) => join(BURASI, '..', `yayin-${p}-yaz.mjs`)
  const ozetDisk = (p: string) => createHash('sha256').update(readFileSync(join(BURASI, '..', `yayin-${p}-manifest.json`), 'utf8').replace(/\r\n/g, '\n')).digest('hex')
  const yaz = (paket: string, ozet: string, g: string | null) => yazimOnayi({ apply: true, paket, 'beklenen-ozet': ozet } as never, { manifest: ozet }, g)
  const ayarla = (no: string) => { onay.izin = true; onay.yol = 'yazili'; onay.no = no }

  it('giriş betiklerinin başlığı doğru numarayı ve DİSKTEKİ manifestin özetini taşır (manifest değişince başlık da değişmeli)', () => {
    for (const [p, no] of [['sanikit', '809'], ['ca-we-d', '810']] as const) {
      const b = readFileSync(giris(p), 'utf8')
      expect(/^[ \t]*\*?[ \t]*OPS-ONAY-NO:[ \t]*(\d+)[ \t]*$/m.exec(b)?.[1]).toBe(no)
      expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(b)?.[1]).toBe(ozetDisk(p))
    }
  })
  it('kendi numarasının yazılı onayı kendi paketini açar (Sanikit 809, CA WE D 810)', () => {
    ayarla('809')
    expect(() => yaz('sanikit', ozetDisk('sanikit'), giris('sanikit'))).not.toThrow()
    ayarla('810')
    expect(() => yaz('ca-we-d', ozetDisk('ca-we-d'), giris('ca-we-d'))).not.toThrow()
  })
  it('bir paketin onayı ötekini AÇAMAZ: 809 onayı CA WE D girişini, 810 onayı Sanikit girişini açmaz', () => {
    ayarla('809')
    expect(() => yaz('ca-we-d', ozetDisk('ca-we-d'), giris('ca-we-d'))).toThrow('YAZIM ONAYI YOK')
    ayarla('810')
    expect(() => yaz('sanikit', ozetDisk('sanikit'), giris('sanikit'))).toThrow('YAZIM ONAYI YOK')
  })
  it('Sanikit girişiyle CA WE D paketi (ya da tersi) koşulamaz: numara ve özet paketle eşleşmeli', () => {
    ayarla('809')
    expect(() => yaz('ca-we-d', ozetDisk('ca-we-d'), giris('sanikit'))).toThrow('OPS-ONAY-NO')
    ayarla('810')
    expect(() => yaz('sanikit', ozetDisk('sanikit'), giris('ca-we-d'))).toThrow('OPS-ONAY-NO')
  })
  it('giriş betiği olmadan (ortak dosya doğrudan) yazılı onay yolu açılmaz; başlığındaki özet diskteki manifestle uyuşmayan giriş reddedilir', () => {
    ayarla('809')
    expect(() => yaz('sanikit', ozetDisk('sanikit'), null)).toThrow('YAZIM ONAYI YOK')
    const sahte = join(mkdtempSync(join(tmpdir(), 'yayin-giris-')), 'sahte-yaz.mjs')
    writeFileSync(sahte, `/**\n * OPS-ONAY-NO: 809\n * OPS-ONAY-MANIFEST-SHA256: ${'a'.repeat(64)}\n */\n`)
    expect(() => yaz('sanikit', ozetDisk('sanikit'), sahte)).toThrow('onaylı pakette değil')
  })
  it('ince giriş --paket kabul etmez (paket sabit); anahtar yolu iki pakette de eskisi gibi çalışır', async () => {
    const istek = vi.fn(async () => { throw new Error('ağ çağrılmamalıydı') })
    ayarla('809')
    await expect(main(['--paket', 'ca-we-d', '--cikti', mkdtempSync(join(tmpdir(), 'yayin-test-'))], { paket: 'sanikit', giris: giris('sanikit'), istek })).rejects.toThrow('paket sabit')
    expect(istek).not.toHaveBeenCalled()
    onay.izin = true
    onay.yol = 'anahtar'
    expect(() => yaz('sanikit', ozetDisk('sanikit'), null)).not.toThrow()
    expect(() => yaz('ca-we-d', ozetDisk('ca-we-d'), null)).not.toThrow()
  })
  it('YASAK_SOZCUK: sanitasyon / arıtma / purif kökleri yakalanır, ürün adı "Sanikit" takılmaz; Sanikit görsel alt metinleri temizdir', () => {
    for (const t of ['hava sanitasyon kiti', 'air sanitisation kit', 'Air Sanitizer', 'arıtılması', 'air purification', 'VORT SANIKIT 250 hava sanitasyon kiti']) expect(yasakMi(t)).toBe(true)
    for (const t of ['VORT SANIKIT 250 fotokataliz modüllü kit', 'VORT SANIKIT 250 kit with photocatalysis module', 'Sanikit', 'SANIKIT']) expect(yasakMi(t)).toBe(false)
    const k = klon(oku('sanikit'))
    k.modeller[0].gorseller[0].alt_tr = 'VORT SANIKIT 250 hava sanitasyon kiti'
    expect(manifestIhlalleri(k, 'sanikit').join(' ')).toContain('sağlık beyanı')
  })
  it('YASAK_SOZCUK (KTL-334): "arit" kelime içinde yanlış ret üretmez, arıtma çekimleri yine yakalanır', () => {
    for (const t of ['Harita', 'Haritası', 'Clarity', 'Parity', 'Maritime', 'Charity', 'Arithmetic', 'Karıştırma', 'Kapasite']) expect(yasakMi(t), t).toBe(false)
    for (const t of ['arıtma', 'Hava arıtıcı', 'arıtılması', 'arıtılır', 'havayı arıtır', 'arıtan cihaz', 'ARITMA', 'arıtım', 'arıtımı', 'arıtıp', 'arıtacak', 'arıtsın', 'hava-arıtıcı', 'hava\u00A0arıtıcı', 'hava\u2011arıtma']) expect(yasakMi(t), t).toBe(true)
  })
  it('YASAK_SOZCUK (tur 3): antimikrobiyal, germicidal, tireli ve NBSP\'li yazım yakalanır; olcu_cizimi metin yaprakları da taranır', () => {
    for (const t of ['antimicrobial', 'antimikrobiyal', 'germicidal', 'vi-rus', 'viru\u00A0s', 'bak\u2011teri']) expect(yasakMi(t)).toBe(true)
    const k = klon(oku('sanikit'))
    k.aile.yeni.olcu_cizimi.kaynak.belge = 'Virüs temizleme testi'
    expect(manifestIhlalleri(k, 'sanikit').join(' ')).toContain('sağlık beyanı')
  })
})

describe('geri alma (main --rollback): önce kuru koşu, kimlik bağı, geri okuma', () => {
  const m = oku('sanikit')
  const ozet = createHash('sha256').update(readFileSync(join(BURASI, '..', 'yayin-sanikit-manifest.json'), 'utf8').replace(/\r\n/g, '\n')).digest('hex')
  /** Paket yazılmış canlı: değerler yeni, görseller yayında, kimlikler sabit. */
  function yazilmis() {
    const c = canliKur(m)
    Object.assign(c.aile, klon(m.aile.yeni), { durum: 'yayinda' })
    for (const x of m.modeller) {
      Object.assign(c.modeller[x.sku].satir, klon(x.yeni), { durum: 'yayinda' })
      c.modeller[x.sku].gorseller = x.gorseller.map((g: object, i: number) => ({ ...g, model_id: c.modeller[x.sku].satir.id, durum: 'yayinda', sira: i + 1 }))
    }
    return c
  }
  function kur(rpc: (b: { p_kuru_kosu: boolean; p_tablo: string; p_satirlar: unknown[] }) => unknown) {
    const c = yazilmis()
    const cagrilar: Array<{ kuru: boolean; tablo: string }> = []
    const istek = vi.fn(async (yol: string, sec?: { body?: string }) => {
      if (yol.startsWith('katalog_aile?')) return [c.aile]
      if (yol.startsWith('katalog_model?')) return m.modeller.map((x: { sku: string }) => c.modeller[x.sku].satir)
      if (yol.startsWith('katalog_model_gorsel?')) return m.modeller.flatMap((x: { sku: string }) => c.modeller[x.sku].gorseller)
      const b = JSON.parse(sec?.body ?? '{}')
      cagrilar.push({ kuru: b.p_kuru_kosu, tablo: b.p_tablo })
      return rpc(b)
    })
    const plan = planKur(m, canliKur(m))
    const yedek = yedekKur(plan, m, ozet, c)
    const yol = join(mkdtempSync(join(tmpdir(), 'yayin-yedek-')), 'yedek.json')
    return { c, istek, cagrilar, yedek, yol }
  }
  const tamam = (b: { p_satirlar: unknown[] }) => ({ ok: true, ozet: { toplam: b.p_satirlar.length, sil: 0 }, satirlar: [] })
  const argv = (yol: string) => ['--paket', 'sanikit', '--cikti', mkdtempSync(join(tmpdir(), 'yayin-test-')), '--rollback', yol, '--beklenen-ozet', ozet]

  it('her adım ÖNCE kuru koşulur, sonra yazılır; sıra model → görsel → aile; yazım sonrası okuma ile kapanır', async () => {
    onay.izin = true
    onay.yol = 'anahtar'
    const k = kur(tamam)
    writeFileSync(k.yol, JSON.stringify(k.yedek))
    // sahte canlı değişmediği için geri okuma "hâlâ adım var" der: kuru/yazım sırası bundan önce ölçülür
    await expect(main(argv(k.yol), { istek: k.istek, head: async () => 200 })).rejects.toThrow('geri alınacak adım var')
    const kuru = k.cagrilar.filter((x) => x.kuru).map((x) => x.tablo)
    const yazim = k.cagrilar.filter((x) => !x.kuru).map((x) => x.tablo)
    expect(kuru).toEqual(['katalog_model', 'katalog_model_gorsel', 'katalog_aile'])
    expect(yazim).toEqual(['katalog_model', 'katalog_model_gorsel', 'katalog_aile'])
    expect(k.cagrilar.findIndex((x) => !x.kuru)).toBeGreaterThan(k.cagrilar.map((x) => x.kuru).lastIndexOf(true))
  })
  it('kuru koşu gerçek bir RPC reddi verirse HİÇBİR ŞEY yazılmaz (kod 3)', async () => {
    onay.izin = true
    onay.yol = 'anahtar'
    const k = kur((b) => (b.p_kuru_kosu && b.p_tablo === 'katalog_model_gorsel' ? { ok: false, ozet: { hata: 1 }, satirlar: [{ sira: 1, hatalar: ['zorunlu kolon boş: foto_turu'] }] } : tamam(b)))
    writeFileSync(k.yol, JSON.stringify(k.yedek))
    await expect(main(argv(k.yol), { istek: k.istek, head: async () => 200 })).rejects.toMatchObject({ kod: 3 })
    expect(k.cagrilar.filter((x) => !x.kuru)).toEqual([])
  })
  it('yedekteki model kimliği paketin canlı modellerinden değilse yazılmadan durur (kod 3)', async () => {
    onay.izin = true
    onay.yol = 'anahtar'
    const k = kur(tamam)
    const y = klon(k.yedek)
    y.gorselDurumOnceki = [{ model_id: 'BASKA-MODEL', yol: m.modeller[0].gorseller[0].yol, onceki: 'arsiv' }]
    writeFileSync(k.yol, JSON.stringify(y))
    await expect(main(argv(k.yol), { istek: k.istek, head: async () => 200 })).rejects.toMatchObject({ kod: 3, message: expect.stringContaining('canlı modellerinden değil') })
    expect(k.cagrilar).toEqual([])
  })
})

describe('denetçi bulguları (B1-B5)', () => {
  const m = oku('sanikit')
  const ozet = createHash('sha256').update(readFileSync(join(BURASI, '..', 'yayin-sanikit-manifest.json'), 'utf8').replace(/\r\n/g, '\n')).digest('hex')

  it('B1: geri alma sonrası (görseller arşivde) yeniden uygulama görselleri taslak adımına alır, model adımı gizlenmez', () => {
    const c = canliKur(m)
    for (const x of m.modeller) c.modeller[x.sku].gorseller = x.gorseller.map((g: object) => ({ ...g, durum: 'arsiv' }))
    const plan = planKur(m, c)
    expect(plan.ihlal).toEqual([])
    const toplam = m.modeller.reduce((n: number, x: { gorseller: object[] }) => n + x.gorseller.length, 0)
    expect(plan.adimlar.gorseller.length).toBe(toplam)
    expect(plan.adimlar.gorseller.every((g: { mevcut: boolean }) => g.mevcut)).toBe(true)
    const ad = adimlarKur(plan, m)
    expect(ad.find((x: { ad: string }) => x.ad === 'gorsel-taslak')?.beklenenSayim).toEqual({ ekle: 0, guncelle: toplam })
    expect(ad.map((x: { ad: string }) => x.ad)).toEqual(['aile-alan', 'gorsel-taslak', 'aile-durum', 'model', 'gorsel-yayin'])
  })
  it('B1: görseli hiç olmayan ve taslağa da alınmayan model ihlaldir (sıralı hata diye gizlenemez)', () => {
    const k = klon(m)
    const c = canliKur(k)
    k.modeller[0].gorseller = []
    expect(planKur(k, c).ihlal.join(' ')).toContain('görseli yok')
  })
  it('B2: --manifest ve --kiraci kabul edilmez; kiracı sabittir', () => {
    expect(() => argumanlar(['--manifest', 'x.json'])).toThrow('bilinmeyen argüman')
    expect(() => argumanlar(['--kiraci', 'baska'])).toThrow('bilinmeyen argüman')
    const k = klon(m)
    k.kiraci = '00000000-0000-0000-0000-000000000000'
    expect(manifestIhlalleri(k, 'sanikit').join(' ')).toContain('onaylı kiracı değil')
  })
  it('B3: medyada olmayan adres (HEAD ≠ 200) ve ağ hatası "yok" sayılır; kapak, görsel ve çizim adresleri toplanır', async () => {
    const adresler = medyaAdresleri(m)
    expect(adresler).toContain(m.aile.yeni.kapak_gorsel_yol)
    expect(adresler).toContain(m.aile.yeni.olcu_cizimi.cizim[0].gorsel)
    const yok = await medyadaOlmayanlar(['a', 'b', 'c'], async (u: string) => { if (u === 'c') throw new Error('ağ'); return u === 'a' ? 200 : 404 })
    expect(yok).toEqual(['b (HTTP 404)', 'c (HTTP ağ hatası)'])
  })
  it('B4: main içinde onay kapısı ağdan ÖNCE işler: özet yok, yanlış özet ya da onay yokken hiçbir istek atılmaz (apply ve rollback)', async () => {
    const istek = vi.fn(async () => { throw new Error('ağ çağrılmamalıydı') })
    const cikti = mkdtempSync(join(tmpdir(), 'yayin-test-'))
    const o = { istek, head: async () => 200 }
    onay.izin = true
    onay.yol = 'anahtar'
    await expect(main(['--paket', 'sanikit', '--cikti', cikti, '--apply'], o)).rejects.toThrow('--beklenen-ozet')
    await expect(main(['--paket', 'sanikit', '--cikti', cikti, '--rollback', 'y.json'], o)).rejects.toThrow('--beklenen-ozet')
    await expect(main(['--paket', 'sanikit', '--cikti', cikti, '--apply', '--beklenen-ozet', 'baska'], o)).rejects.toThrow('uyuşmuyor')
    onay.izin = false
    await expect(main(['--paket', 'sanikit', '--cikti', cikti, '--apply', '--beklenen-ozet', ozet], o)).rejects.toThrow('YAZIM ONAYI YOK')
    onay.izin = true
    expect(istek).not.toHaveBeenCalled()
  })
  it('B3+B4: görsel medyada yokken uygulama yazmadan durur (kod 3); yazım RPC çağrısı yok', async () => {
    const c = canliKur(m)
    const yazimlar: unknown[] = []
    const istek = vi.fn(async (yol: string, sec?: { body?: string }) => {
      if (yol.startsWith('katalog_aile?')) return [c.aile]
      if (yol.startsWith('katalog_model?')) return m.modeller.map((x: { sku: string }) => c.modeller[x.sku].satir)
      if (yol.startsWith('katalog_model_gorsel?')) return []
      const b = JSON.parse(sec?.body ?? '{}')
      if (!b.p_kuru_kosu) yazimlar.push(b)
      const n = b.p_satirlar.length
      const taslak = b.p_tablo === 'katalog_model_gorsel' && b.p_satirlar[0].durum === 'taslak'
      const gy = b.p_tablo === 'katalog_model_gorsel' && !taslak
      return { ok: true, ozet: { toplam: n, sil: 0, ...(taslak ? { ekle: n, guncelle: 0 } : gy ? {} : { guncelle: n, ekle: 0 }) }, satirlar: [] }
    })
    const cikti = mkdtempSync(join(tmpdir(), 'yayin-test-'))
    onay.izin = true
    onay.yol = 'anahtar'
    await expect(main(['--paket', 'sanikit', '--cikti', cikti, '--apply', '--beklenen-ozet', ozet], { istek, head: async () => 404 })).rejects.toMatchObject({ kod: 3, message: expect.stringContaining('medyada yok') })
    expect(yazimlar).toEqual([])
  })
  it('B5: yasak sözcük büyük İ, aksan ve birleşik karakterle atlatılamaz; yeni sözcükler de yakalanır', () => {
    for (const t of ['VİRÜS', 'virüs', 'BAKTERİ', 'vi\u0307ru\u0308s', 'Bakteri'.normalize('NFD'), 'dezenfekte eder', 'mikrop', 'steril', 'alerji', 'COVID-19']) expect(yasakMi(t)).toBe(true)
    expect(yasakMi('Hava kiti; ısı geri kazanımlı')).toBe(false)
  })
  it('B5 (tur 2): sıfır genişlikli karakter, yumuşak tire, tam genişlikli harf ve yeni sözcükler yakalanır; görsel alt metni de taranır', () => {
    for (const t of ['vi\u200Brus', 'vi\u00ADrus', '\uFF56\uFF49\uFF52\uFF55\uFF53', 'hijyen sağlar', 'infection']) expect(yasakMi(t)).toBe(true)
    const k = klon(m)
    k.modeller[0].gorseller[0].alt_tr = 'Virüs temizleyen kit'
    expect(manifestIhlalleri(k, 'sanikit').join(' ')).toContain('sağlık beyanı')
  })
  it('DİĞER-1: yedek başka aile koduna, bilinmeyen modele ya da geçersiz duruma çevrilmişse geri alma durur', () => {
    const plan = planKur(m, canliKur(m))
    const y = yedekKur(plan, m, 'abc', canliKur(m))
    expect(yedekIhlalleri(y, m)).toEqual([])
    const k = klon(y)
    k.aile.kod = 'baska-aile'
    k.aile.durumOnceki = 'sil'
    k.modeller[0].sku = 'XXX-1'
    expect(yedekIhlalleri(k, m).length).toBe(4)
  })
  it('DİĞER-1 (tur 3): yedekteki yazılan/önceki değer, durum ve görsel yolu manifestle bağlıdır; elle değiştirilmiş yedek reddedilir', () => {
    const plan = planKur(m, canliKur(m))
    const y = yedekKur(plan, m, 'abc', canliKur(m))
    const a = klon(y)
    a.aile.alanlar.aciklama_tr.onceki = 'rastgele eski'
    expect(yedekIhlalleri(a, m).join(' ')).toContain('önceki değer manifestin beklenen değeri değil')
    const b = klon(y)
    b.aile.alanlar.aciklama_tr.yazilan = 'başka metin'
    expect(yedekIhlalleri(b, m).join(' ')).toContain('yazılan değer manifestin yeni değeri değil')
    const c = klon(y)
    c.aile.alanlar.slug_tr = { onceki: 'x', yazilan: 'y' }
    expect(yedekIhlalleri(c, m).join(' ')).toContain('manifestte yazılan alan değil')
    const d = klon(y)
    d.aile.durumOnceki = 'yayinda'
    d.olusturulanGorseller[0].yol = 'https://medya.venthub.com.tr/baska.webp'
    expect(yedekIhlalleri(d, m).length).toBe(2)
  })
  it('DİĞER-2: ölçü çizimi görseli medya adresinde değilse manifest reddedilir', () => {
    const k = klon(m)
    k.aile.yeni.olcu_cizimi.cizim[0].gorsel = 'https://baska.example/x.png'
    expect(manifestIhlalleri(k, 'sanikit').join(' ')).toContain('olcu_cizimi.cizim görseli medya adresinde değil')
  })
})
