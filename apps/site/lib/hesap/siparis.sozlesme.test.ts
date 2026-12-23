// @vitest-environment node
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { anahtarFarki } from '../../../../src/lib/sozlesme/edgeSozlesmeleri'
import { kokIcAktarmalar } from './mimari-bekci'
import { HESAP_HATA_ANAHTARLARI } from './ortak'
import * as siparisModulu from './siparis'
import {
  guvenliIzlemeAdresi,
  KALEM_UST_SINIRI,
  kargoFirmasi,
  SIPARIS_KALEM_OKUNAN_KOLONLAR,
  SIPARIS_OKUNAN_KOLONLAR,
  siparisAdresi,
  siparisleriListele,
} from './siparis'
import {
  agYaniti,
  basari,
  bul,
  bulHepsi,
  dbHatasi,
  sahteVeritabani,
  type CagriKaydi,
  secilenKolonlar,
  semaIhlalleri,
  sirali,
  tipKolonlari,
  type SahteYanit,
  type TabloYuzeyi,
} from './test-destek'

/**
 * INV-SOZLESME-HESABIM-3 (yeni site) · sipariş servisi (ALT-392 PR3, K1). Müşteri KENDİ siparişlerini ve kalemlerini OKUR; yazma yüzeyi yoktur.
 * Kolon listeleri `database.types.ts` satırlarına bağlanır (ortak şemada sipariş okuma listesi yok: bu modül kendi listesini taşır, bağ testtedir).
 * ⚠ En önemli kilit: BAŞKA KULLANICININ siparişi (ve kalemi) sonuçta görünmez; sorguda user_id süzgeci oturum kullanıcısıdır.
 */

const KULLANICI = 'u-1'
const BASKA = 'u-2'
const TEMIZ = { eksik: [], fazla: [] }
const HATA = (kod: keyof typeof HESAP_HATA_ANAHTARLARI) => ({ tur: 'hata', kod, sozlukAnahtari: HESAP_HATA_ANAHTARLARI[kod] })

const YUZEYLER: Record<string, TabloYuzeyi> = {
  // Yazma, güncelleme ve silme yüzeyi TANIMSIZ: herhangi biri ihlaldir. Kalemde user_id kolonu yok; sahiplik order_id IN kendi siparişleri ile sınanır.
  venthub_orders: { okunan: SIPARIS_OKUNAN_KOLONLAR, kullaniciSuzgeci: true },
  venthub_order_items: { okunan: SIPARIS_KALEM_OKUNAN_KOLONLAR, kullaniciSuzgeci: false },
}

type Satir = Record<string, unknown>

const ADRES = { fullAddress: 'Örnek Mah. Deneme Sk. No: 1', district: 'Kadıköy', city: 'İstanbul', postalCode: '34700', address_type: 'shipping' }

/** Veritabanındaki iki kullanıcının satırları: `user_id` kolonu yalnız DB tarafındadır (servis onu SEÇMEZ). */
function siparisSatiri(ek: Satir): Satir {
  return {
    id: 'o-1',
    user_id: KULLANICI,
    order_number: 'W-1001',
    status: 'confirmed',
    payment_status: 'paid',
    total_amount: 1500,
    currency: 'TRY',
    tracking_number: '123456',
    tracking_url: 'https://kargo.example.test/izle/123456',
    carrier: 'Örnek Kargo',
    shipping_carrier: null,
    shipping_address: ADRES,
    created_at: '2026-12-20T10:00:00Z',
    customer_email: 'gizli@example.test',
    payment_token: 'gizli-belirtec',
    ...ek,
  }
}

function kalemSatiri(ek: Satir): Satir {
  return {
    id: 'k-1',
    order_id: 'o-1',
    product_name: 'Örnek ürün',
    product_sku: 'SKU-1',
    quantity: 2,
    unit_price: 600,
    created_at: '2026-12-20T10:00:00Z',
    tenant_id: 'gizli-kiraci',
    ...ek,
  }
}

const SIPARISLER_DB: Satir[] = [
  siparisSatiri({ id: 'o-1', created_at: '2026-12-20T10:00:00Z' }),
  siparisSatiri({ id: 'o-0', order_number: 'W-0999', created_at: '2026-12-01T10:00:00Z', tracking_number: null, tracking_url: null, carrier: null, shipping_carrier: null }),
  // Başka kullanıcının siparişi: hiçbir koşulda sonuçta görünmemeli.
  siparisSatiri({ id: 'o-9', user_id: BASKA, order_number: 'W-9999', created_at: '2026-12-22T10:00:00Z' }),
]
const KALEMLER_DB: Satir[] = [
  kalemSatiri({ id: 'k-1', order_id: 'o-1' }),
  kalemSatiri({ id: 'k-2', order_id: 'o-1', product_name: 'İkinci ürün', product_sku: 'SKU-2', quantity: 1, unit_price: 300, created_at: '2026-12-20T10:00:01Z' }),
  kalemSatiri({ id: 'k-3', order_id: 'o-0', product_name: 'Eski ürün', product_sku: null, quantity: 3, unit_price: 50, created_at: '2026-12-01T10:00:00Z' }),
  // Başka kullanıcının siparişinin kalemi.
  kalemSatiri({ id: 'k-9', order_id: 'o-9', product_name: 'Başkasının ürünü' }),
]

/**
 * Süzgeçleri UYGULAYAN sahte veritabanı: kayıtlı `eq` ve `in` süzgeçleri satırları gerçekten eler, `select` kolonları izdüşürülür. Süzgeç
 * servisten eksikse başka kullanıcının satırı DÖNER (test bu yüzden anlamlıdır; çağrı izleyicisi tek başına bunu kanıtlayamazdı).
 */
function suzgecliDb(siparisler: Satir[] = SIPARISLER_DB, kalemler: Satir[] = KALEMLER_DB): (kayit: CagriKaydi) => SahteYanit {
  return (kayit) => {
    const kaynak = kayit.tablo === 'venthub_orders' ? siparisler : kayit.tablo === 'venthub_order_items' ? kalemler : []
    let satirlar = kaynak.filter((s) =>
      kayit.suzgecler.every((f) => {
        if (f.tur === 'eq') return s[f.kolon] === f.deger
        if (f.tur === 'in') return Array.isArray(f.deger) && f.deger.includes(s[f.kolon])
        return s[f.kolon] !== f.deger
      }),
    )
    for (const sira of [...kayit.siralar].reverse()) {
      satirlar = [...satirlar].sort((a, b) => {
        const x = String(a[sira.kolon])
        const y = String(b[sira.kolon])
        return (x < y ? -1 : x > y ? 1 : 0) * (sira.artan ? 1 : -1)
      })
    }
    const toplam = satirlar.length
    if (kayit.limit !== undefined) satirlar = satirlar.slice(0, kayit.limit)
    const kolonlar = secilenKolonlar(kayit)
    const yanit = basari(satirlar.map((s) => Object.fromEntries(kolonlar.map((k) => [k, s[k]]))))
    return kayit.sayim === undefined ? yanit : { ...yanit, count: toplam }
  }
}

describe('INV-SOZLESME-HESABIM-3 (yeni site) · sipariş: kolon listeleri veritabanı tipine bağlı', () => {
  it('her okunan kolon database.types.ts satırında VAR (olmayan kolon uydurulmaz)', () => {
    // `fazla` = listede olup tipte OLMAYAN kolon.
    expect(anahtarFarki(SIPARIS_OKUNAN_KOLONLAR, tipKolonlari('venthub_orders', 'Row')).fazla).toEqual([])
    expect(anahtarFarki(SIPARIS_KALEM_OKUNAN_KOLONLAR, tipKolonlari('venthub_order_items', 'Row')).fazla).toEqual([])
  })

  it('iç ve kişisel alanlar okunmaz: kimlik, kiracı, müşteri bilgisi, ödeme belirteci ve hata ayrıntısı, yasal onay, fatura bilgisi, fatura adresi', () => {
    const yasak = [
      'user_id',
      'tenant_id',
      'customer_name',
      'customer_email',
      'customer_phone',
      'payment_token',
      'payment_debug',
      'legal_consents',
      'invoice_info',
      'invoice_profile',
      'billing_address',
      'conversation_id',
      'coupon_code',
    ]
    expect(SIPARIS_OKUNAN_KOLONLAR.filter((k) => yasak.includes(k))).toEqual([])
    expect(SIPARIS_KALEM_OKUNAN_KOLONLAR.filter((k) => ['tenant_id', 'product_snapshot', 'price_list_id_snapshot'].includes(k))).toEqual([])
  })

  it('sabotaj: müşteri e-postası ya da olmayan kolon listeye girerse ölçüt KIRMIZI', () => {
    expect(anahtarFarki([...SIPARIS_OKUNAN_KOLONLAR, 'olmayan_kolon'], tipKolonlari('venthub_orders', 'Row')).fazla).toEqual(['olmayan_kolon'])
    expect(anahtarFarki(['user_id', ...SIPARIS_OKUNAN_KOLONLAR].filter((k) => k !== 'id'), SIPARIS_OKUNAN_KOLONLAR)).toEqual({ eksik: ['id'], fazla: ['user_id'] })
  })
})

describe('siparisleriListele', () => {
  it('sipariş + kalem: kalemler kendi siparişine bağlanır, en yeni sipariş önce; yalnız sözleşmedeki alanlar sonuçta', async () => {
    const db = sahteVeritabani({ yanit: suzgecliDb() })
    const sonuc = await siparisleriListele(db.istemci)
    expect(sonuc.tur).toBe('tamam')
    if (sonuc.tur !== 'tamam') return
    expect(sonuc.siparisler.map((s) => s.id)).toEqual(['o-1', 'o-0'])
    expect(sonuc.siparisler[0]).toEqual({
      id: 'o-1',
      order_number: 'W-1001',
      status: 'confirmed',
      payment_status: 'paid',
      total_amount: 1500,
      currency: 'TRY',
      tracking_number: '123456',
      tracking_url: 'https://kargo.example.test/izle/123456',
      kargo_firmasi: 'Örnek Kargo',
      adres: { adres: 'Örnek Mah. Deneme Sk. No: 1', ilce: 'Kadıköy', il: 'İstanbul' },
      created_at: '2026-12-20T10:00:00Z',
      kalemler: [
        { id: 'k-1', order_id: 'o-1', product_name: 'Örnek ürün', product_sku: 'SKU-1', quantity: 2, unit_price: 600 },
        { id: 'k-2', order_id: 'o-1', product_name: 'İkinci ürün', product_sku: 'SKU-2', quantity: 1, unit_price: 300 },
      ],
    })
    expect(sonuc.siparisler[1]?.kalemler).toEqual([{ id: 'k-3', order_id: 'o-0', product_name: 'Eski ürün', product_sku: null, quantity: 3, unit_price: 50 }])
    // Seçilmeyen alanlar (e-posta, ödeme belirteci, kiracı) sonuçta HİÇBİR yerde yok.
    const metin = JSON.stringify(sonuc)
    for (const sizinti of ['gizli@example.test', 'gizli-belirtec', 'gizli-kiraci', 'user_id', 'tenant_id']) expect(metin).not.toContain(sizinti)
  })

  it('iki sorgu, açık kolon listeleri, şema ihlali yok; sipariş: user_id süzgeci + en yeni önce + üst sınır; kalem: yalnız okunan sipariş kimlikleri', async () => {
    const db = sahteVeritabani({ yanit: suzgecliDb() })
    await siparisleriListele(db.istemci)
    expect(db.cagrilar).toHaveLength(2)
    const siparis = bul(db.cagrilar, 'venthub_orders', 'select')
    const kalem = bul(db.cagrilar, 'venthub_order_items', 'select')
    expect(anahtarFarki(secilenKolonlar(siparis), SIPARIS_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(anahtarFarki(secilenKolonlar(kalem), SIPARIS_KALEM_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(siparis?.suzgecler).toEqual([{ tur: 'eq', kolon: 'user_id', deger: KULLANICI }])
    expect(siparis?.siralar).toEqual([{ kolon: 'created_at', artan: false }])
    expect(siparis?.limit).toBe(100)
    for (const sira of siparis?.siralar ?? []) expect(tipKolonlari('venthub_orders', 'Row')).toContain(sira.kolon)
    expect(kalem?.suzgecler).toEqual([{ tur: 'in', kolon: 'order_id', deger: ['o-1', 'o-0'] }])
    expect(kalem?.limit).toBe(KALEM_UST_SINIRI)
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('⚠ BAŞKA KULLANICININ siparişi ve kalemi sonuçta YOK; sorguda user_id = oturum kullanıcısı (kimlik adresten/istemciden gelmez)', async () => {
    const db = sahteVeritabani({ yanit: suzgecliDb() })
    const sonuc = await siparisleriListele(db.istemci)
    expect(sonuc.tur === 'tamam' && sonuc.siparisler.map((s) => s.order_number)).toEqual(['W-1001', 'W-0999'])
    const metin = JSON.stringify(sonuc)
    expect(metin).not.toContain('W-9999')
    expect(metin).not.toContain('Başkasının ürünü')
    expect(metin).not.toContain('o-9')
    expect(bul(db.cagrilar, 'venthub_orders', 'select')?.suzgecler.some((s) => s.tur === 'eq' && s.kolon === 'user_id' && s.deger === KULLANICI)).toBe(true)
  })

  it('oturum başka kullanıcıysa yalnız O kullanıcının siparişi gelir (kimlik oturumdan)', async () => {
    const db = sahteVeritabani({ kullanici: { id: BASKA, email: 'u2@example.com' }, yanit: suzgecliDb() })
    const sonuc = await siparisleriListele(db.istemci)
    expect(sonuc.tur === 'tamam' && sonuc.siparisler.map((s) => s.order_number)).toEqual(['W-9999'])
    expect(sonuc.tur === 'tamam' && sonuc.siparisler[0]?.kalemler.map((k) => k.product_name)).toEqual(['Başkasının ürünü'])
  })

  it('politika gevşese bile: kalem sorgusu başka siparişin kalemini döndürse (sızan satır) hiçbir sipariş kartında görünmez', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([siparisSatiri({})].map((s) => ({ ...s }))), basari([kalemSatiri({ id: 'k-1' }), kalemSatiri({ id: 'k-9', order_id: 'o-9', product_name: 'Başkasının ürünü' })])) })
    const sonuc = await siparisleriListele(db.istemci)
    expect(sonuc.tur === 'tamam' && sonuc.siparisler[0]?.kalemler.map((k) => k.id)).toEqual(['k-1'])
    expect(JSON.stringify(sonuc)).not.toContain('Başkasının ürünü')
  })

  it('sipariş yok: boş liste, hata DEĞİL ve kalem sorgusuna gidilmez', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([])) })
    expect(await siparisleriListele(db.istemci)).toEqual({ tur: 'tamam', siparisler: [], toplam: null })
    expect(db.cagrilar).toHaveLength(1)
    expect(await siparisleriListele(sahteVeritabani({ yanit: sirali({ ...basari(null), count: 0 }) }).istemci)).toEqual({ tur: 'tamam', siparisler: [], toplam: 0 })
  })

  it('kalemsiz sipariş: kalemler boş dizi', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([siparisSatiri({})]), basari([])) })
    const sonuc = await siparisleriListele(db.istemci)
    expect(sonuc.tur === 'tamam' && sonuc.siparisler[0]?.kalemler).toEqual([])
  })

  it('oturum yok → oturum_yok ve tabloya dokunulmaz; sipariş okuması: ağ ve yetki hataları ayrı kodla (kayıt yok ≠ okunamadı)', async () => {
    const yok = sahteVeritabani({ kullanici: null })
    expect(await siparisleriListele(yok.istemci)).toEqual(HATA('oturum_yok'))
    expect(yok.cagrilar).toHaveLength(0)
    expect(await siparisleriListele(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci)).toEqual(HATA('ag_hatasi'))
    expect(await siparisleriListele(sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) }).istemci)).toEqual(HATA('yetki_yok'))
    expect(await siparisleriListele(sahteVeritabani({ yanit: sirali(dbHatasi('XX000', 500)) }).istemci)).toEqual(HATA('veri_hatasi'))
  })

  it('kalem okuması başarısızsa bütün sonuç hata (kalemsiz "boş sipariş" kartı yanıltmasın); hata iletisi sonuca girmez', async () => {
    const sonuc = await siparisleriListele(sahteVeritabani({ yanit: sirali(basari([siparisSatiri({})]), dbHatasi('XX000', 500)) }).istemci)
    expect(sonuc).toEqual(HATA('veri_hatasi'))
    expect(JSON.stringify(sonuc)).not.toContain('ECONNREFUSED')
  })

  it('yalnız okuma: kayıtlı çağrılar yalnız select (insert, update, delete yok); modül yalnız okuma işlevlerini dışa aktarır', async () => {
    const db = sahteVeritabani({ yanit: suzgecliDb() })
    await siparisleriListele(db.istemci)
    expect([...new Set(db.cagrilar.map((k) => k.islem))]).toEqual(['select'])
    expect(bulHepsi(db.cagrilar, 'venthub_orders', 'update')).toEqual([])
    expect(Object.keys(siparisModulu).sort()).toEqual(['KALEM_UST_SINIRI', 'SIPARIS_KALEM_OKUNAN_KOLONLAR', 'SIPARIS_OKUNAN_KOLONLAR', 'guvenliIzlemeAdresi', 'kargoFirmasi', 'siparisAdresi', 'siparisleriListele'])
  })

  it('sabotaj: siparişe UPDATE, kalemden DELETE ya da user_id süzgecsiz sipariş sorgusu denetçide KIRMIZI', () => {
    const kayit = (ek: Partial<CagriKaydi>): CagriKaydi => ({
      tablo: 'venthub_orders',
      islem: 'select',
      secim: 'id',
      yuk: undefined,
      suzgecler: [{ tur: 'eq', kolon: 'user_id', deger: KULLANICI }],
      siralar: [],
      tekil: undefined,
      ...ek,
    })
    expect(semaIhlalleri([kayit({ islem: 'update', secim: undefined, yuk: { status: 'delivered' } })], YUZEYLER, KULLANICI)).toEqual([
      'venthub_orders.update: bu tablo güncellenmez',
      'venthub_orders.update: güncellenen dışı kolon status',
    ])
    expect(semaIhlalleri([kayit({ tablo: 'venthub_order_items', islem: 'delete', secim: undefined })], YUZEYLER, KULLANICI)).toEqual(['venthub_order_items.delete: bu tablodan silinmez'])
    expect(semaIhlalleri([kayit({ suzgecler: [] })], YUZEYLER, KULLANICI)).toEqual(['venthub_orders.select: user_id süzgeci yok'])
    expect(semaIhlalleri([kayit({ secim: 'id,customer_email' })], YUZEYLER, KULLANICI)).toEqual(['venthub_orders.select: okunan dışı kolon customer_email'])
  })
})

describe('siparisleriListele · sayı, kalem sınırı, kargo firması, ham alanlar', () => {
  const cokSiparis = (n: number): Satir[] =>
    Array.from({ length: n }, (_, i) => siparisSatiri({ id: `o-${String(i).padStart(3, '0')}`, order_number: `W-${i}`, created_at: `2026-12-01T10:${String(i % 60).padStart(2, '0')}:00Z` }))

  it('150 sipariş: sayı GERÇEK toplam (150), liste en çok 100 satır; sorgu count: exact ister', async () => {
    const db = sahteVeritabani({ yanit: suzgecliDb(cokSiparis(150), []) })
    const sonuc = await siparisleriListele(db.istemci)
    expect(sonuc.tur === 'tamam' && sonuc.toplam).toBe(150)
    expect(sonuc.tur === 'tamam' && sonuc.siparisler).toHaveLength(100)
    expect(bul(db.cagrilar, 'venthub_orders', 'select')?.sayim).toBe('exact')
  })

  it('sayı sunucudan gelmediyse toplam null (ekran "–" der, 0 yazılmaz); liste yine döner', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([siparisSatiri({})]), basari([])) })
    const sonuc = await siparisleriListele(db.istemci)
    expect(sonuc.tur === 'tamam' && sonuc.toplam).toBeNull()
    expect(sonuc.tur === 'tamam' && sonuc.siparisler).toHaveLength(1)
  })

  it('kalemler en yeni önce okunur (created_at azalan) ve sipariş içinde eskiden yeniye dizilir', async () => {
    const db = sahteVeritabani({ yanit: suzgecliDb() })
    const sonuc = await siparisleriListele(db.istemci)
    expect(bul(db.cagrilar, 'venthub_order_items', 'select')?.siralar).toEqual([{ kolon: 'created_at', artan: false }])
    expect(sonuc.tur === 'tamam' && sonuc.siparisler[0]?.kalemler.map((k) => k.id)).toEqual(['k-1', 'k-2'])
  })

  it('kalem okuması KALEM_UST_SINIRI satıra değerse sessiz kesme YOK: veri_hatasi', async () => {
    const dolu = Array.from({ length: KALEM_UST_SINIRI }, (_, i) => kalemSatiri({ id: `k-${i}` }))
    const db = sahteVeritabani({ yanit: sirali(basari([siparisSatiri({})]), basari(dolu)) })
    expect(await siparisleriListele(db.istemci)).toEqual(HATA('veri_hatasi'))
    // Sınırın bir altı hatasızdır.
    const bir = sahteVeritabani({ yanit: sirali(basari([siparisSatiri({})]), basari(dolu.slice(1))) })
    expect((await siparisleriListele(bir.istemci)).tur).toBe('tamam')
  })

  it.each([
    ['carrier dolu, yedek boş: carrier', { carrier: 'Aras', shipping_carrier: null }, 'Aras'],
    ['ikisi de dolu: carrier ÖNCELİKLİ', { carrier: 'Aras', shipping_carrier: 'Yurtiçi' }, 'Aras'],
    ['carrier null: yedek shipping_carrier', { carrier: null, shipping_carrier: 'Yurtiçi' }, 'Yurtiçi'],
    ['carrier boşluk: yedek', { carrier: '   ', shipping_carrier: ' Yurtiçi ' }, 'Yurtiçi'],
    ['ikisi de boş ya da boşluk: null', { carrier: ' ', shipping_carrier: '' }, null],
  ])('kargo firması: %s', async (_ad, ek, beklenen) => {
    const db = sahteVeritabani({ yanit: sirali(basari([siparisSatiri(ek)]), basari([])) })
    const sonuc = await siparisleriListele(db.istemci)
    expect(sonuc.tur === 'tamam' && sonuc.siparisler[0]?.kargo_firmasi).toBe(beklenen)
    expect(anahtarFarki(secilenKolonlar(bul(db.cagrilar, 'venthub_orders', 'select')), SIPARIS_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(secilenKolonlar(bul(db.cagrilar, 'venthub_orders', 'select'))).toEqual(expect.arrayContaining(['carrier', 'shipping_carrier']))
  })

  it('ham kargo ve adres alanları ile kullanılmayan kolonlar sonuçta YOK; adres yalnız ayrıştırılmış üçlü', async () => {
    const db = sahteVeritabani({ yanit: suzgecliDb() })
    const sonuc = await siparisleriListele(db.istemci)
    const ilk = sonuc.tur === 'tamam' ? sonuc.siparisler[0] : undefined
    for (const yok of ['carrier', 'shipping_carrier', 'shipping_address', 'shipped_at', 'delivered_at', 'invoice_type']) expect(Object.keys(ilk ?? {})).not.toContain(yok)
    expect(ilk?.adres).toEqual({ adres: 'Örnek Mah. Deneme Sk. No: 1', ilce: 'Kadıköy', il: 'İstanbul' })
    expect(JSON.stringify(sonuc)).not.toContain('postalCode')
    expect(SIPARIS_OKUNAN_KOLONLAR).not.toContain('shipped_at')
  })
})

describe('kargoFirmasi', () => {
  it('saf işlev: öncelik carrier, boş ve boşluk yedeğe düşer', () => {
    expect(kargoFirmasi(' Aras ', 'Yurtiçi')).toBe('Aras')
    expect(kargoFirmasi(null, null)).toBeNull()
    expect(kargoFirmasi('', ' ')).toBeNull()
  })
})

describe('siparisAdresi (shipping_address JSON → görünen adres)', () => {
  it('ödeme isteğinin biçimi: fullAddress, district, city', () => {
    expect(siparisAdresi(ADRES)).toEqual({ adres: 'Örnek Mah. Deneme Sk. No: 1', ilce: 'Kadıköy', il: 'İstanbul' })
  })

  it.each([
    ['null', null],
    ['dizi', [ADRES]],
    ['dize', 'İstanbul'],
    ['sayı', 5],
    ['boş nesne', {}],
    ['yalnız boşluk', { fullAddress: '  ', district: '', city: ' ' }],
    ['dize olmayan alanlar', { fullAddress: 5, district: null, city: { a: 1 } }],
  ])('%s: adres yok (null), ekran satırı çizmez', (_ad, ham) => {
    expect(siparisAdresi(ham as never)).toBeNull()
  })

  it('kısmi adres: olan alanlar kalır, eksik alan boş dize', () => {
    expect(siparisAdresi({ city: 'Ankara' })).toEqual({ adres: '', ilce: '', il: 'Ankara' })
  })
})

describe('guvenliIzlemeAdresi (kargo izleme bağlantısı)', () => {
  it('mutlak https adresi geçer; port 443 açık yazılsa da URL.port boştur ve KABUL edilir (varsayılan port)', () => {
    expect(guvenliIzlemeAdresi('https://kargo.example.test/izle/123456')).toBe('https://kargo.example.test/izle/123456')
    expect(guvenliIzlemeAdresi('https://kargo.example.test:443/izle')).toBe('https://kargo.example.test/izle')
  })

  it.each([
    ['null', null],
    ['boş', ''],
    ['javascript:', 'javascript:alert(1)'],
    ['data:', 'data:text/html,<b>x</b>'],
    ['http', 'http://kargo.example.test/izle'],
    ['göreli', '/izle/123'],
    ['protokol-göreli', '//kargo.example.test/izle'],
    ['boşluklu', 'https://kargo.example.test/ izle'],
    ['denetim karakteri', 'https://kargo.example.test/\u0000x'],
    ['bozuk', 'https://'],
    ['kullanıcı adı ve parola', 'https://u:p@kargo.example.test/x'],
    ['yalnız kullanıcı adı', 'https://u@kargo.example.test/x'],
    ['port', 'https://kargo.example.test:8443/x'],
  ])('%s: reddedilir (bağlantı çizilmez)', (_ad, ham) => {
    expect(guvenliIzlemeAdresi(ham)).toBeNull()
  })
})

describe('siparis.ts · mimari karar: üretim kodu kök src\'yi içe aktarmaz', () => {
  const yol = fileURLToPath(new URL('./siparis.ts', import.meta.url))

  it('gerçek dosyada kök src içe aktarması yok; sabotajla KIRMIZI', () => {
    const kaynak = fs.readFileSync(yol, 'utf8')
    expect(kokIcAktarmalar(kaynak, yol)).toEqual([])
    expect(kokIcAktarmalar(`${kaynak}\nconst m = await import(\`../../../../src/lib/\${ad}\`)\n`, yol)).toEqual(['../../../../src/lib/${ad}'])
  })
})
