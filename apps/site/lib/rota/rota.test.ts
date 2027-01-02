import { describe, expect, it } from 'vitest'
import { DILLER, type Dil } from '@/lib/dil'
import { MODEL_ADRES_AYIRICISI, modelAdresParcasi, modelAdresiniAyir } from '@/lib/katalog/model-adresi'
import { beklenenAdresler, hamTohum } from './ham-tohum'
import { adresCoz, rotaAdresi } from './cozucu'
import { adresUret, markaTumUrunleriAdresi } from './kural'
import { SITE_EKI_KAYITLARI } from './site-eki'
import { ROTA_TABLOSU } from './tablo'
import { tabloUret, tohumSemasi, tohumdanAdresKayitlari, tohumdanTablo } from './tohum'
import type { AdresKaydi, RotaTuru } from './tipler'

/**
 * INV-YENI-SITE-ROTA-1 (ALT-261 Dalga 0 parça D, plan §2.8 madde 1-3): tohumdaki her adres rota modülünde aynı
 * hedefe çözülür ve `adresUret` aynı adresi geri verir. Beklenen değer yükleyiciden değil, ham tohum dosyasından
 * (`ham-tohum.ts`) gelir.
 *
 * Sayılar 15 Aralık 2026 sürümünde `tohum/adres.json` (sha256 dd259850..., LF) üzerinde ölçüldü (URN-201; önceki sürüm 11 Aralık 19:37,
 * sha256 e225071f...). Fark: model 1165 -> 1307 (f-VRP53n 2026-12-15 partisi, +142), seri (`aile`) 104 -> 105 (`vortice-ca-we-d`),
 * mekân 10 -> 11 (`otopark`); kategori, üst aile, bina, marka, rehber, sabit, kök değişmedi. Plan §2.8 sabit için 22
 * yazar; tohum 28 taşır (VRP-13: `odeme`, `odeme-sonuc`; VRP-36: `giris`, `kayit`, `sifremi-unuttum`, `sifre-yenile`) ve tohumun
 * kendi `_sayim.sabit` değeri 28'dir. Rehber 5'ten 18'e çıktı (VRP-36: rehber.json'daki eksik 13 yazı eklendi; tohum `_damga`).
 * Hepsinin EN karşılığı `null`dur (EN slug kararı bekliyor), bu yüzden adres sayısı kayıt sayısının iki katından 18 eksiktir.
 * Toplam kayıt = 1303 + 105 + 17 + 33 + 16 + 7 + 18 + 28 + 4 = 1531; adres = 1531 x 2 - 18 = 3044.
 */
const SAYIM: Readonly<Record<RotaTuru, number>> = {
  urun: 1303,
  aile: 105,
  aileSayfa: 17,
  kategori: 33,
  uygulama: 16,
  marka: 7,
  rehber: 18,
  sabit: 28,
  kok: 4,
}

describe('INV-YENI-SITE-ROTA-1: eşlik', () => {
  it('tohum dosyası kendi sayım bloğuyla tutarlı (ölçülen sayılar sabit)', () => {
    const ham = hamTohum()
    // `seri: 104` prototipin KENDİ sayım alanıdır ve bayat kalmıştır (15 Aralık dosyasında `aile` anahtarı 105; `vortice-ca-we-d` sayıma
    // girmedi). Değer bilerek eski bırakıldı: prototip `_sayim.seri`yi düzeltince bu satır da güncellenir; gerçek sayı aşağıda `aile` anahtarlarından.
    expect(ham._sayim).toMatchObject({
      kategori: 33,
      aileSayfa: 17,
      seri: 104,
      model: 1303,
      mekan: 11,
      bina: 5,
      uygulama: 16,
      marka: 7,
      rehber: 18,
      sabit: 28,
      cakisma: 0,
    })
    expect(Object.keys(ham.kategori)).toHaveLength(33)
    expect(Object.keys(ham.aileSayfa)).toHaveLength(17)
    expect(Object.keys(ham.aile)).toHaveLength(105)
    expect(Object.keys(ham.model)).toHaveLength(1303)
    expect(Object.keys(ham.uygulama.mekan)).toHaveLength(11)
    expect(Object.keys(ham.uygulama.bina)).toHaveLength(5)
    expect(Object.keys(ham.sabit)).toHaveLength(28)
    // `_liste` (liste sayfası) marka ve rehber sayımına girmez; kök kaydı olur.
    expect(Object.keys(ham.marka).filter((k) => k !== '_liste')).toHaveLength(7)
    expect(Object.keys(ham.rehber).filter((k) => k !== '_liste')).toHaveLength(18)
    expect(Object.keys(ham.kok)).toHaveLength(2)
  })

  it('ROTA_TABLOSU tür başına tohumla aynı sayıda kayıt taşır', () => {
    // STS-78: tohum kayıtları + site eki (tohumda olmayan yeni site sayfaları, `site-eki.ts`); tohum sayımı değişmez.
    const tohumlu = ROTA_TABLOSU.filter((kayit) => !SITE_EKI_KAYITLARI.includes(kayit))
    expect(ROTA_TABLOSU).toHaveLength(tohumlu.length + SITE_EKI_KAYITLARI.length)
    const sayim: Record<string, number> = {}
    for (const kayit of tohumlu) sayim[kayit.tur] = (sayim[kayit.tur] ?? 0) + 1
    expect(sayim).toEqual(SAYIM)
    expect(tohumlu).toHaveLength(1531)
  })

  it('(tur, kimlik) tabloda tek; tohumdaki her kimlik tabloya girmiş', () => {
    const gorulen = new Set<string>()
    for (const kayit of ROTA_TABLOSU) {
      const anahtar = `${kayit.tur}:${kayit.kimlik}`
      expect(gorulen.has(anahtar), anahtar).toBe(false)
      gorulen.add(anahtar)
    }
    const beklenen = new Set(beklenenAdresler(hamTohum()).map((b) => `${b.tur}:${b.kimlik}`))
    // STS-78: site eki kimlikleri tohumda beklenmez, tabloda ek olarak bulunur.
    for (const kayit of SITE_EKI_KAYITLARI) beklenen.add(`${kayit.tur}:${kayit.kimlik}`)
    expect(gorulen).toEqual(beklenen)
  })

  it('tohumdaki her adres aynı kayda çözülür ve adresUret aynı adresi geri verir', () => {
    const beklenenler = beklenenAdresler(hamTohum())
    // 1531 kayıt x 2 dil - 18 (EN slug'ı olmayan rehber yazısı) = 3044 adres.
    expect(beklenenler).toHaveLength(3044)
    const sorunlar: string[] = []
    for (const b of beklenenler) {
      const hedef = adresCoz(b.adres)
      if (hedef?.tur !== b.tur || hedef.kimlik !== b.kimlik || hedef.dil !== b.dil) {
        sorunlar.push(`coz ${b.adres} -> ${JSON.stringify(hedef)} (beklenen ${b.tur}:${b.kimlik}:${b.dil})`)
      }
      const kayit: AdresKaydi = { tur: b.tur, kimlik: b.kimlik, slug: slugKaydi(b.dil, b.slug) }
      const uretilen = adresUret(kayit, b.dil)
      if (uretilen !== b.adres) sorunlar.push(`uret ${b.tur}:${b.kimlik}:${b.dil} -> ${uretilen} (beklenen ${b.adres})`)
      const bulunan = rotaAdresi(b.tur, b.kimlik, b.dil)
      if (bulunan !== b.adres) sorunlar.push(`rotaAdresi ${b.tur}:${b.kimlik}:${b.dil} -> ${bulunan} (beklenen ${b.adres})`)
    }
    expect(sorunlar).toEqual([])
  })

  it('EN slug kararı bekleyen 18 rehber yazısı yalnız TR adresi alır (EN sayfa çizilmez)', () => {
    const ham = hamTohum()
    const yazilar = Object.entries(ham.rehber).filter(([k]) => k !== '_liste')
    expect(yazilar).toHaveLength(18)
    for (const [kimlik, uc] of yazilar) {
      expect(uc.en).toBeNull()
      const kayit = ROTA_TABLOSU.find((r) => r.tur === 'rehber' && r.kimlik === kimlik)
      expect(kayit?.adres.tr).toBe(uc.tr)
      expect(kayit?.adres.en).toBe('')
      expect(rotaAdresi('rehber', kimlik, 'en')).toBeNull()
      expect(adresCoz(uc.tr)).toEqual({ tur: 'rehber', kimlik, dil: 'tr' })
      // EN adresi tahmin edilse de çözülmez.
      expect(adresCoz(uc.tr.replace('/tr/bilgi-merkezi/', '/en/knowledge-hub/'))).toBeNull()
    }
  })

  it('seri kaydındaki canliTr ESKİ canlı adrestir: rota tablosuna yaşayan adres olarak girmez, hiçbir kayda çözülmez', () => {
    // Tohum `aile.<kimlik>.canliTr` (eşlendiği canlı aile adresi, `kural.seriKimlik`): yükleyici yalnız `tr`/`en` okur (zod
    // şeması fazla alanı atar). Yaşayan sayılırsa eski adres 200 sanılır ve 308 haritasından düşer.
    const seriler = Object.entries(hamTohum().aile as Record<string, { tr: string; canliTr?: string | null }>)
    const canliAdresler = seriler.flatMap(([, uc]) => (typeof uc.canliTr === 'string' ? [uc.canliTr] : []))
    expect(canliAdresler).toHaveLength(46)
    const tablodakiler = new Set(ROTA_TABLOSU.flatMap((kayit) => Object.values(kayit.adres)))
    for (const canli of canliAdresler) {
      expect(adresCoz(canli), canli).toBeNull()
      expect(tablodakiler.has(canli), canli).toBe(false)
    }
    // Karşı örnek: serinin kendi (yeni) adresi çözülür; sınanan şey alanın yok sayılması, tablonun boşluğu değildir.
    expect(seriler.every(([kimlik, uc]) => adresCoz(uc.tr)?.kimlik === kimlik)).toBe(true)
  })

  it('sığınak mekânı adres taşır ama ürün grubuna yönlenir (ayrı sayfa çizilmez)', () => {
    const siginak = ROTA_TABLOSU.find((r) => r.tur === 'uygulama' && r.kimlik === 'siginak')
    expect(siginak?.yonlenir).toEqual({ tur: 'kategori', kimlik: 'siginak' })
    expect(rotaAdresi('kategori', 'siginak', 'tr')).toBe('/tr/urunler/siginak-havalandirma')
    // Başka hiçbir kayıt yönlenir taşımaz.
    expect(ROTA_TABLOSU.filter((r) => r.yonlenir !== undefined).map((r) => r.kimlik)).toEqual(['siginak'])
  })

  it('marka "tüm ürünleri" bağlantısı (A14) tohumdaki tumUrunler ile aynı', () => {
    const ham = hamTohum()
    for (const [marka, kayit] of Object.entries(ham.marka)) {
      if (marka === '_liste') continue
      for (const dil of DILLER) expect(markaTumUrunleriAdresi(marka, dil)).toBe(kayit.tumUrunler[dil])
    }
  })

  it('adres şablonu ({no}) dolu değerle çözülür, şablonun kendisi de kayda eşlenir', () => {
    expect(rotaAdresi('sabit', 'teklif-onay', 'tr')).toBe('/tr/teklif/{no}')
    expect(rotaAdresi('sabit', 'teklif-onay', 'en', { no: 'TK-2026-0001' })).toBe('/en/quote/TK-2026-0001')
    expect(adresCoz('/tr/teklif/{no}')).toEqual({ tur: 'sabit', kimlik: 'teklif-onay', dil: 'tr' })
    expect(adresCoz('/tr/teklif/TK-2026-0001')).toEqual({
      tur: 'sabit',
      kimlik: 'teklif-onay',
      dil: 'tr',
      parametreler: { no: 'TK-2026-0001' },
    })
  })
})

describe('tohum yükleyici: bozuk girdi sessizce geçmez', () => {
  it('beklenen bölüm önekiyle başlamayan adres hata verir', () => {
    const ham = hamTohum()
    const kategori = ham.kategori['konut']
    if (kategori === undefined) throw new Error('tohumda konut kategorisi yok')
    kategori.tr = '/tr/kategori/konut-havalandirma-urunleri'
    expect(() => tohumdanAdresKayitlari(tohumSemasi.parse(ham))).toThrow(/konut/)
  })

  it('model adresi SKU ile bitmiyorsa hata verir (A1/A2)', () => {
    const ham = hamTohum()
    const model = ham.model['VRT-17160']
    if (model === undefined) throw new Error('tohumda VRT-17160 yok')
    model.tr = '/tr/urunler/baska-bir-metin-p-vrt-99999'
    expect(() => tohumdanTablo(tohumSemasi.parse(ham))).toThrow(/VRT-17160/)
  })

  it('geçerli tohum yeniden yüklenince aynı tabloyu verir (belirlenimci)', () => {
    expect([...tohumdanTablo(tohumSemasi.parse(hamTohum())), ...SITE_EKI_KAYITLARI]).toEqual(ROTA_TABLOSU)
  })

  it('tabloUret, slug null olan dil için boş adres yazar', () => {
    const tablo = tabloUret([{ tur: 'rehber', kimlik: 'x', slug: { tr: 'x-nedir', en: null } }])
    expect(tablo).toEqual([{ tur: 'rehber', kimlik: 'x', adres: { tr: '/tr/bilgi-merkezi/x-nedir', en: '' } }])
  })
})

/**
 * KTL-152 uyumu. Model adresinin son parçası `<slug>-p-<sku küçük>`dir; veritabanında `slug_<dil>` SONEKSİZ saklanır ve
 * `modelAdresiylaGetir` parçayı `modelAdresiniAyir` ile (slug, SKU) çiftine bölüp iki kolonu ayrı eşler. Tohum adresi sonek
 * taşımalı ama TEK sonek: çift sonek (`<slug>-p-<sku>-p-<sku>`) soyulduktan sonra bir sonek daha kalır ve sorgu hiçbir satırı
 * bulamaz. Adres kuralı (`adresUret`) yalnız "sonekle biter ve önünde metin var" der; çift soneği YAKALAMAZ (aşağıda sınanır).
 * Slug'ın kendi içinde `-p-` taşıması (15 Aralık tohumunda 7 model: "9 P LL S", "CMS ... P R" adları) çift sonek DEĞİLDİR; son `-p-` ayırır.
 * Geri dönen değer sorunun adıdır, sorun yoksa `null`.
 */
function modelSonekSorunu(sku: string, parca: string): string | null {
  const sonek = `${MODEL_ADRES_AYIRICISI}${sku.toLowerCase()}`
  if (!parca.endsWith(sonek)) return `"${sonek}" ile bitmiyor`
  const govde = parca.slice(0, parca.length - sonek.length)
  if (govde === '') return 'sonekten önce slug yok'
  if (govde.endsWith(sonek)) return 'çift sonek'
  if (govde.includes(sonek)) return 'sonek slug içinde de geçiyor'
  const ayrik = modelAdresiniAyir(parca)
  if (ayrik === null) return 'modelAdresiniAyir parçayı çözemedi'
  if (ayrik.sku !== sku || ayrik.slug !== govde) return `ayırma "${ayrik.slug}" / ${ayrik.sku} verdi, beklenen "${govde}" / ${sku}`
  if (modelAdresParcasi(ayrik.slug, ayrik.sku) !== parca) return 'yeniden kurulan parça farklı'
  return null
}

describe('INV-YENI-SITE-ROTA-1: model adres soneki (KTL-152)', () => {
  it('denetim işlevi iyi ve kötü sentetik girdiyi ayırır (kendi kendini sınar)', () => {
    expect(modelSonekSorunu('VRT-17160', 'vortice-lineo-100-p-vrt-17160')).toBeNull()
    // Slug kendi içinde `-p-` taşıyabilir: son `-p-` ayırıcıdır.
    expect(modelSonekSorunu('VRT-12454', 'vortice-vario-230-9-p-ll-s-p-vrt-12454')).toBeNull()
    expect(modelSonekSorunu('VRT-17160', 'vortice-lineo-100-p-vrt-17160-p-vrt-17160')).toBe('çift sonek')
    expect(modelSonekSorunu('VRT-17160', 'vortice-lineo-100')).toMatch(/ile bitmiyor/)
    expect(modelSonekSorunu('VRT-17160', 'vortice-lineo-100-p-vrt-99999')).toMatch(/ile bitmiyor/)
    expect(modelSonekSorunu('VRT-17160', '-p-vrt-17160')).toBe('sonekten önce slug yok')
    expect(modelSonekSorunu('VRT-17160', 'vortice-p-vrt-17160-lineo-p-vrt-17160')).toBe('sonek slug içinde de geçiyor')
  })

  it('tohumdaki her model adresi (TR ve EN) TAM BİR sonek taşır, çift sonek yok; model.ts sorgusunun (slug, SKU) çifti geri kurulur', () => {
    const sorunlar: string[] = []
    let adresSayisi = 0
    for (const [sku, uc] of Object.entries(hamTohum().model)) {
      for (const dil of DILLER) {
        const adres = uc[dil]
        if (adres === null) {
          sorunlar.push(`${sku} (${dil}): adres yok`)
          continue
        }
        adresSayisi++
        const sorun = modelSonekSorunu(sku, adres.split('/').at(-1) ?? '')
        if (sorun !== null) sorunlar.push(`${sku} (${dil}): ${sorun}`)
      }
    }
    expect(sorunlar).toEqual([])
    // 1303 model x 2 dil (15 Aralık tohumu).
    expect(adresSayisi).toBe(2606)
  })

  it('sabotaj: tohum kopyasında bir modelin adresine ikinci sonek eklenirse yükleyici GEÇER ama bu kapı kırmızı verir', () => {
    const ham = hamTohum()
    const model = ham.model['VRT-17160']
    if (model === undefined) throw new Error('tohumda VRT-17160 yok')
    const sonek = `${MODEL_ADRES_AYIRICISI}vrt-17160`
    model.tr = `${model.tr}${sonek}`
    // Yükleyici ve adres kuralı yalnız "sonekle biter" der: çift sonek sessizce geçerdi (kapının varlık sebebi).
    expect(() => tohumdanTablo(tohumSemasi.parse(ham))).not.toThrow()
    expect(modelSonekSorunu('VRT-17160', model.tr.split('/').at(-1) ?? '')).toBe('çift sonek')
  })
})

function slugKaydi(dil: Dil, slug: string): Record<Dil, string | null> {
  const diger = DILLER.find((d) => d !== dil)
  if (diger === undefined) throw new Error('dil listesi tek elemanlı')
  // Yalnız sınanan dilin slug'ı doldurulur; öbür dil bu testte üretilmez.
  return { [dil]: slug, [diger]: null } as Record<Dil, string | null>
}
