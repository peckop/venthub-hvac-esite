import { describe, expect, it } from 'vitest'
import { sozluk } from '@/i18n'
import { DILLER } from '@/lib/dil'
import { KURULU_SAYFALAR } from './adres'
import { AYAR_SEKMELERI, AYARLAR_GENEL, MODUL_PLANI, PANEL_MENUSU, PLAN_SAYFALARI, PROTOTIP_ISKELET, yakindaToplu } from './modul-plan'

/**
 * Prototip menüsünün HAM kimlik listesi (`C:/tmp/ops653/site/servis/templates/_kart/moduller.js`, md5 9a31f673, 62461 bayt; `panel/` klasörü ARŞİV, kaynak değil).
 * Modül sırası `SIRA` dizisi satır 38 (`mh` firma ayarına bağlı, canlıda yok): satis, satinalma, stok, uretim, servis, cari, katalog, muhasebe, magaza.
 * Satır numaraları her modülün `menu:` satırıdır: satis 13 · cari 16 · stok 20 · satinalma 22 · servis 24 · uretim 26 · muhasebe 28 · magaza 30 · katalog 33.
 * Elle yazılmıştır, koddan hesaplanmaz: bir madde menüden kaybolursa bu liste kırmızı olur.
 * Satış İşler'in son iki maddesi (mu-fatura, mu-tahsilat) satır 13'te yalnız `muhasebeVar()` (rol Ön muhasebe modülünü görüyorsa: super_admin ve admin) iken çizilir.
 */
const PROTOTIP_MENU: readonly (readonly [string, readonly (readonly [string, readonly string[]])[]])[] = [
  ['satis', [
    ['pn.g-isler', ['takip', 'firsatlar', 'talepler', 'teklifler', 'siparisler', 'st-irsaliye', 'mu-fatura', 'mu-tahsilat']],
    ['pn.g-kayitlar', ['projeler', 'yerler', 'teklif-urunleri']],
    ['pn.g-s-rapor', ['s-rapor']],
    ['pn.g-ayar-s', ['ay-satis']],
  ]],
  ['satinalma', [
    ['pn.g-sa-is', ['sa-oneri', 'sa-tedarikci-teklif', 'sa-siparis', 'sa-cerceve', 'sa-mal-kabul']],
    ['pn.g-sa-kayit', ['sa-tedarikciler']],
    ['pn.g-sa-ayar', ['sa-ayarlar']],
  ]],
  ['stok', [
    ['pn.g-st-is', ['st-urun-stok', 'st-hareket', 'st-rezervasyon', 'st-sayim', 'st-transfer', 'st-ek-maliyet', 'st-sevkiyat']],
    ['pn.g-st-kayit', ['st-depolar']],
    ['pn.g-st-rapor', ['st-rapor']],
    ['pn.g-st-ayar', ['st-ayarlar']],
  ]],
  ['uretim', [
    ['pn.g-ur-is', ['ur-talep', 'ur-fason', 'ur-sevk', 'ur-kabul']],
    ['pn.g-ur-rapor', ['ur-maliyet']],
    ['pn.g-ur-ayar', ['ur-ayarlar']],
  ]],
  ['servis', [
    ['pn.g-sv-is', ['sv-bugun', 'sv-talepler', 'sv-is-emri', 'sv-planlama']],
    ['pn.g-sv-kayit', ['sv-cihaz', 'sv-sozlesme']],
    ['pn.g-sv-rapor', ['sv-hakedis']],
    ['pn.g-sv-ayar', ['sv-ayarlar']],
  ]],
  ['cari', [
    ['pn.g-c-is', ['mutabakat', 'bayi-basvuru', 'c-takip']],
    ['pn.g-c-kayit', ['cariler', 'kisiler']],
    ['pn.g-c-rapor', ['c-ekstre']],
    ['pn.g-c-ayar', ['c-ayarlar']],
  ]],
  ['katalog', [
    ['pn.g-k-kayit', ['urunler', 'seriler', 'fiyatlar']],
    ['pn.g-ayar-k', ['teknik', 'k-iliski', 'k-birim']],
  ]],
  ['muhasebe', [
    ['pn.g-mu-is', ['mu-alis', 'mu-gelen', 'mu-odeme', 'mu-kasa', 'mu-banka', 'mu-cek', 'mu-masraf']],
    ['pn.g-mu-kayit', ['mu-acilis', 'mu-butce']],
    ['pn.g-mu-rapor', ['mu-raporlar', 'mu-kdv', 'mu-butce-rapor', 'mu-aktarim']],
    ['pn.g-mu-ayar', ['mu-ayarlar', 'mu-odeme-kosul', 'mu-esles-kural']],
  ]],
  ['magaza', [
    ['pn.g-icerik', ['yazilar', 'gorseller', 'sayfalar', 'menuler', 'anasayfa', 'rehberler', 'site-bilgi', 'site-yonlendirme']],
    ['pn.g-site-icerik', ['gorunum', 'markalar', 'site-urunler']],
    ['pn.g-site-satis', ['site-siparisler', 'site-siparis-durum', 'site-iadeler', 'site-kuponlar', 'site-kullanicilar', 'site-sepetler']],
    ['pn.g-ayar-m', ['site-satis', 'site-yasal', 'site-bayi', 'site-seo']],
  ]],
]

/**
 * Modül planı veri bütünlüğü (TSR-257, şartname PM-1). Beklenen sayılar prototipten (VHModulPlan: 8 modül, SAYFA 58 kimlik; TSR-259 ile kurulan `urunler` eklendi = 59)
 * ve şartnamenin D-4 satırından (Satış 8 kart, Ön muhasebe 7 kart) elle alınmıştır; koddan hesaplanmaz.
 */
const SEKIZ_MODUL = ['satis', 'cari', 'stok', 'satinalma', 'muhasebe', 'katalog', 'servis', 'uretim']

describe('MODUL_PLANI', () => {
  it('tam sekiz modül', () => {
    expect(Object.keys(MODUL_PLANI).sort()).toEqual([...SEKIZ_MODUL].sort())
    expect(Object.values(MODUL_PLANI).map((m) => m.ad)).toEqual(['Satış', 'Cari', 'Stok', 'Satınalma', 'Ön muhasebe', 'Katalog', 'Servis', 'Üretim'])
  })

  it('her modülde ad, özet, bağ, adım dolu; kart sayıları şartnameyle aynı', () => {
    for (const [kimlik, m] of Object.entries(MODUL_PLANI)) {
      for (const alan of [m.ad, m.ozet, m.bag, m.adim]) expect(alan.trim(), kimlik).not.toBe('')
      expect(m.kartlar.length, kimlik).toBeGreaterThan(0)
    }
    expect(MODUL_PLANI.satis.kartlar).toHaveLength(8)
    expect(MODUL_PLANI.muhasebe.kartlar).toHaveLength(7)
    expect(MODUL_PLANI.satis.ozet).toBe('Talepten siparişe. Proje, teklif, revizyon, onay, sipariş.')
  })

  it('kart başlığı ve madde modül içinde tekrarlanmaz, maddesiz kart yok (anahtar çakışması olmasın)', () => {
    for (const [kimlik, m] of Object.entries(MODUL_PLANI)) {
      const basliklar = m.kartlar.map((k) => k.baslik)
      expect(new Set(basliklar).size, kimlik).toBe(basliklar.length)
      for (const kart of m.kartlar) {
        expect(kart.maddeler.length, `${kimlik}/${kart.baslik}`).toBeGreaterThan(0)
        expect(new Set(kart.maddeler).size, `${kimlik}/${kart.baslik}`).toBe(kart.maddeler.length)
      }
    }
  })
})

describe('PLAN_SAYFALARI', () => {
  const kimlikler = Object.keys(PLAN_SAYFALARI)

  it('sayfa kimliği çift yok (elle sayı yok: sayım her panel PR\'ında çakışırdı; eksik/fazla kimliği menü testi yakalar)', () => {
    expect(kimlikler.length).toBeGreaterThan(0)
    expect(new Set(kimlikler).size).toBe(kimlikler.length)
  })

  it('her kimliğin modülü planda (ya da Mağaza) ve adı var', () => {
    for (const kimlik of kimlikler) {
      const sayfa = PLAN_SAYFALARI[kimlik as keyof typeof PLAN_SAYFALARI]
      expect([...SEKIZ_MODUL, 'magaza'], kimlik).toContain(sayfa.modul)
      expect(sayfa.ad.trim(), kimlik).not.toBe('')
    }
    // Planı olmayan tek modül: Mağaza, tek sayfa.
    // Mağaza menüsü prototipteki (satis/templates/_kart/moduller.js:30) dört grup ve sıradadır; her satır ya plan iskeletindedir ya kuruludur.
    const magazaMenusu = PANEL_MENUSU.find((m) => m.kimlik === 'magaza')
    expect(magazaMenusu?.gruplar.map((g) => [g.baslik, g.sayfalar])).toEqual([
      ['pn.g-icerik', ['yazilar', 'gorseller', 'sayfalar', 'menuler', 'anasayfa', 'rehberler', 'site-bilgi', 'site-yonlendirme']],
      ['pn.g-site-icerik', ['gorunum', 'markalar', 'site-urunler']],
      ['pn.g-site-satis', ['site-siparisler', 'site-siparis-durum', 'site-iadeler', 'site-kuponlar', 'site-kullanicilar', 'site-sepetler']],
      ['pn.g-ayar-m', ['site-satis', 'site-yasal', 'site-bayi', 'site-seo']],
    ])
    const magazaPlani = kimlikler.filter((k) => PLAN_SAYFALARI[k as keyof typeof PLAN_SAYFALARI].modul === 'magaza')
    for (const k of magazaMenusu?.gruplar.flatMap((g) => g.sayfalar) ?? []) {
      expect(magazaPlani.includes(k) || Object.hasOwn(KURULU_SAYFALAR, k), k).toBe(true)
    }
  })

  it('her kimlik için iki dilde sayfa adı sözlükte dolu', () => {
    for (const dil of DILLER) {
      const s: Readonly<Record<string, string>> = sozluk(dil)
      for (const kimlik of kimlikler) expect((s[`pn.${kimlik}`] ?? '').trim(), `${dil}/${kimlik}`).not.toBe('')
    }
  })
})

describe('PANEL_MENUSU', () => {
  it('planın her sayfası menüde (modül menüsü, Ayarlar ilk grubu ya da Satış ayarları sekmesi olarak) tam bir kez', () => {
    const menudekiler = [...PANEL_MENUSU.flatMap((m) => m.gruplar.flatMap((g) => g.sayfalar)), ...AYARLAR_GENEL, ...Object.values(AYAR_SEKMELERI).flat()]
    expect(menudekiler).toHaveLength(Object.keys(PLAN_SAYFALARI).length)
    expect([...menudekiler].sort()).toEqual(Object.keys(PLAN_SAYFALARI).sort())
  })

  it('TSR-285 düzeltme: modül SIRASI, grup ve madde kimlikleri prototip moduller.js menüsüyle birebir (elle eksik kalmasın)', () => {
    expect(PANEL_MENUSU.map((m) => m.kimlik)).toEqual(PROTOTIP_MENU.map(([modul]) => modul))
    for (const [modul, gruplar] of PROTOTIP_MENU) {
      const gercek = PANEL_MENUSU.find((m) => m.kimlik === modul)
      expect(gercek?.gruplar.map((g) => [g.baslik, [...g.sayfalar]]), modul).toEqual(gruplar)
    }
  })

  it('TSR-285 düzeltme: prototipte iskelete düşen (hedefsiz s(id), moduller.js 26) kimlikler yalnız Üretim\'in altısıdır; Yakında toplama bunlara bağlıdır', () => {
    expect([...PROTOTIP_ISKELET].sort()).toEqual(['ur-ayarlar', 'ur-fason', 'ur-kabul', 'ur-maliyet', 'ur-sevk', 'ur-talep'])
    const uretim = PANEL_MENUSU.find((m) => m.kimlik === 'uretim')?.gruplar ?? []
    expect(yakindaToplu(uretim)).toEqual([{ baslik: 'pn.g-yakinda', sayfalar: ['ur-talep', 'ur-fason', 'ur-sevk', 'ur-kabul', 'ur-maliyet', 'ur-ayarlar'] }])
    const satis = PANEL_MENUSU.find((m) => m.kimlik === 'satis')?.gruplar ?? []
    expect(yakindaToplu(satis)).toEqual(satis)
  })

  it('TSR-285 düzeltme: Ayarlar şeridinin ilk grubu ve Satış ayarları sekmeleri prototipteki gibi (moduller.js 77, 13)', () => {
    expect([...AYARLAR_GENEL]).toEqual(['firma', 'ay-numara', 'ay-eposta', 'ay-onay-kural', 'ay-ortak', 'kullanicilar'])
    expect(AYAR_SEKMELERI).toEqual({ 'ay-satis': ['ay-teklif', 'ay-pdf', 'ay-kosul'] })
  })

  it('TSR-285 düzeltme: ilgili kart verilmişse modül planında vardır (on bir yeni kimlik dahil)', () => {
    for (const kimlik of ['st-irsaliye', 'yerler', 'bayi-basvuru', 'cariler', 'sv-talepler', 'mu-alis', 'mu-gelen', 'mu-acilis', 'mu-butce', 'mu-kdv', 'mu-butce-rapor', 'ay-satis'] as const) {
      const sayfa = PLAN_SAYFALARI[kimlik]
      const ilgili: string | null = sayfa.ilgili
      if (ilgili !== null) expect(MODUL_PLANI[sayfa.modul as keyof typeof MODUL_PLANI].kartlar.map((k) => k.baslik), kimlik).toContain(ilgili)
    }
  })

  it('modül ve ara başlık adları iki dilde sözlükte dolu; grup boş değil', () => {
    for (const dil of DILLER) {
      const s: Readonly<Record<string, string>> = sozluk(dil)
      for (const modul of PANEL_MENUSU) {
        expect((s[modul.ad] ?? '').trim(), `${dil}/${modul.ad}`).not.toBe('')
        for (const grup of modul.gruplar) {
          expect(grup.sayfalar.length, grup.baslik).toBeGreaterThan(0)
          expect((s[grup.baslik] ?? '').trim(), `${dil}/${grup.baslik}`).not.toBe('')
        }
      }
    }
  })

  it('TSR-285: prototipteki dokuz menü maddesi prototipteki modül, grup ve sırayla menüde', () => {
    const grup = (modul: string, baslik: string) => PANEL_MENUSU.find((m) => m.kimlik === modul)?.gruplar.find((g) => g.baslik === baslik)?.sayfalar
    expect(grup('satis', 'pn.g-isler')?.slice(0, 3)).toEqual(['takip', 'firsatlar', 'talepler'])
    expect(grup('cari', 'pn.g-c-is')).toEqual(['mutabakat', 'bayi-basvuru', 'c-takip'])
    expect(grup('stok', 'pn.g-st-is')).toEqual(['st-urun-stok', 'st-hareket', 'st-rezervasyon', 'st-sayim', 'st-transfer', 'st-ek-maliyet', 'st-sevkiyat'])
    expect(grup('satinalma', 'pn.g-sa-is')).toEqual(['sa-oneri', 'sa-tedarikci-teklif', 'sa-siparis', 'sa-cerceve', 'sa-mal-kabul'])
    expect(grup('muhasebe', 'pn.g-mu-ayar')).toEqual(['mu-ayarlar', 'mu-odeme-kosul', 'mu-esles-kural'])
    expect(grup('satis', 'pn.g-ayar-s')).toEqual(['ay-satis'])
  })

  it('TSR-285: dokuz yeni madde planda modülüyle kayıtlı; ilgili kart (varsa) modül planında gerçekten bulunur', () => {
    const yeni = { firsatlar: 'satis', 'c-takip': 'cari', 'st-ek-maliyet': 'stok', 'sa-cerceve': 'satinalma', 'mu-odeme-kosul': 'muhasebe', 'mu-esles-kural': 'muhasebe', 'ay-eposta': 'satis', 'ay-onay-kural': 'satis', 'ay-ortak': 'satis' } as const
    for (const [kimlik, modul] of Object.entries(yeni)) {
      const sayfa = PLAN_SAYFALARI[kimlik as keyof typeof yeni]
      expect(sayfa.modul, kimlik).toBe(modul)
      const ilgili: string | null = sayfa.ilgili
      if (ilgili !== null) expect(MODUL_PLANI[modul].kartlar.map((k) => k.baslik), kimlik).toContain(ilgili)
    }
  })

  it('iskelet sözlük anahtarları (ik.*) iki dilde dolu', () => {
    for (const dil of DILLER) {
      const s: Readonly<Record<string, string>> = sozluk(dil)
      for (const anahtar of ['ik.adim', 'ik.alt', 'ik.bag', 'ik.baslik-yok', 'ik.kapsam', 'ik.kapsam-alt', 'ik.kapsam-modul', 'ik.dizin-baslik', 'ik.dizin-alt', 'ik.dizin-not', 'tx.e_konumN', 'go.konum-a']) {
        expect((s[anahtar] ?? '').trim(), `${dil}/${anahtar}`).not.toBe('')
      }
    }
  })
})
