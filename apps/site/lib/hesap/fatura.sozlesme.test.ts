// @vitest-environment node
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import {
  anahtarFarki,
  HESAP_FATURA_OKUNAN_KOLONLAR,
  HESAP_SIPARIS_SAHIPLIK_OKUNAN_KOLONLAR,
} from '../../../../src/lib/sozlesme/edgeSozlesmeleri'
import * as faturaModulu from './fatura'
import { FATURA_OKUNAN_KOLONLAR, siparisFaturalariniListele } from './fatura'
import { kokIcAktarmalar } from './mimari-bekci'
import { HESAP_HATA_ANAHTARLARI } from './ortak'
import {
  agYaniti,
  basari,
  dbHatasi,
  sahteVeritabani,
  secilenKolonlar,
  semaIhlalleri,
  sirali,
  tipKolonlari,
  type CagriKaydi,
  type TabloYuzeyi,
} from './test-destek'

/**
 * INV-SOZLESME-HESABIM-2 (yeni site) · fatura (order_invoices) okuma servisi, YENİ AYAK (STS-7 PR-2, sözleşme 9).
 *
 * Eski ayak: src/__tests__/conformance/sozlesme-hesabim.test.ts. Hesabım yüzeyi YALNIZ OKUMA ve yalnız sipariş kimliğiyle:
 * yazma (fatura kesme) yönetici işidir ve burada YOKTUR; yönetici ve iç kolonlar (issued_by, note, created_at) seçilmez.
 *
 * SİPARİŞ SAHİPLİĞİ (güvenlik bulgusu D1): `order_invoices` tablosunda kullanıcı kolonu yoktur ve çağıranın verdiği sipariş
 * kimliği oturum kullanıcısınınki olmak zorunda DEĞİLDİR. Servis RLS'e güvenmez (ortak.ts ilkesi): fatura sorgusundan ÖNCE
 * `venthub_orders` üzerinde `id + user_id` süzgeciyle yalnız `id` okur; satır yoksa `bulunamadi` döner ve `order_invoices`'a hiç
 * gidilmez. Sahiplik sorgusunun ağ/yetki/veri hatası da aynı hata eşlemesiyle döner.
 *
 * ⚠ ÖLÇÜLEN DURUM (eski ayakta pin testi var): `order_invoices` üzerinde müşteri SELECT politikası bugün YOKTUR; müşteri
 * oturumuyla bu servis RLS yüzünden sahip olunan siparişte bile BOŞ liste görür ve boşluğu "yetki yok"tan AYIRT EDEMEZ (PostgREST
 * satırı gizler, hata vermez). Hesabım ekranı faturaları göstermeden önce politika (URUN/Recep, migration) kararı gerekir. Servis
 * sözleşmesi politika gelince DEĞİŞMEZ; bu not ve pin testi birlikte güncellenir.
 */

const KULLANICI = 'u-1'
const TEMIZ = { eksik: [], fazla: [] }
const YUZEYLER: Record<string, TabloYuzeyi> = {
  // order_invoices'ta kullanıcı kolonu yok: sahiplik sipariş üzerinden doğrulanır (venthub_orders, user_id süzgeci ŞART).
  order_invoices: { okunan: HESAP_FATURA_OKUNAN_KOLONLAR, kullaniciSuzgeci: false },
  venthub_orders: { okunan: HESAP_SIPARIS_SAHIPLIK_OKUNAN_KOLONLAR, kullaniciSuzgeci: true },
}

const FATURA = { id: 'f-1', order_id: 'o-1', invoice_no: 'VH-2026-0001', invoice_date: '2026-12-01', invoice_type: 'e-arsiv' }
const SAHIP = basari({ id: 'o-1' })
const HATA = (kod: keyof typeof HESAP_HATA_ANAHTARLARI) => ({ tur: 'hata', kod, sozlukAnahtari: HESAP_HATA_ANAHTARLARI[kod] })

/**
 * Sahiplik düzeni ihlalleri (boş dizi = temiz): ilk çağrı `venthub_orders` üzerinde id + user_id süzgeçli tekil okuma olmalı ve
 * `order_invoices`'a giden her çağrı ondan SONRA gelmeli. Sabotaj testleri bu denetçiyi bozulmuş çağrı günlüğüyle sınar.
 */
function sahiplikIhlalleri(cagrilar: readonly CagriKaydi[], siparisId: string, kullaniciId: string): string[] {
  const ihlaller: string[] = []
  const sahiplikSirasi = cagrilar.findIndex((k) => k.tablo === 'venthub_orders')
  const faturaSirasi = cagrilar.findIndex((k) => k.tablo === 'order_invoices')
  if (faturaSirasi >= 0 && sahiplikSirasi < 0) ihlaller.push('sahiplik sorgusu yok')
  if (faturaSirasi >= 0 && sahiplikSirasi >= 0 && faturaSirasi < sahiplikSirasi) ihlaller.push('fatura sorgusu sahiplikten ÖNCE')
  const sahiplik = cagrilar[sahiplikSirasi]
  if (sahiplik !== undefined) {
    const beklenen = [
      { tur: 'eq', kolon: 'id', deger: siparisId },
      { tur: 'eq', kolon: 'user_id', deger: kullaniciId },
    ]
    if (JSON.stringify(sahiplik.suzgecler) !== JSON.stringify(beklenen)) ihlaller.push('sahiplik süzgeçleri id + user_id değil')
    if (sahiplik.islem !== 'select' || sahiplik.tekil !== 'maybeSingle') ihlaller.push('sahiplik okuması tekil select değil')
  }
  return ihlaller
}

describe('INV-SOZLESME-HESABIM-2 (yeni site) · fatura: kolon listesi ortak şemaya birebir uyar', () => {
  it('okunan liste = HESAP_FATURA_OKUNAN_KOLONLAR; yönetici ve iç kolonlar yok', () => {
    expect(anahtarFarki(FATURA_OKUNAN_KOLONLAR, HESAP_FATURA_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    const ileri: (typeof FATURA_OKUNAN_KOLONLAR)[number][] = [...HESAP_FATURA_OKUNAN_KOLONLAR]
    const geri: (typeof HESAP_FATURA_OKUNAN_KOLONLAR)[number][] = [...FATURA_OKUNAN_KOLONLAR]
    expect(ileri).toEqual(geri)
    expect(FATURA_OKUNAN_KOLONLAR.filter((k) => ['issued_by', 'note', 'created_at'].includes(k))).toEqual([])
  })

  it('sabotaj: issued_by sızarsa ya da kolon düşerse ölçüt KIRMIZI', () => {
    expect(anahtarFarki([...FATURA_OKUNAN_KOLONLAR, 'issued_by'], HESAP_FATURA_OKUNAN_KOLONLAR).fazla).toEqual(['issued_by'])
    expect(anahtarFarki(FATURA_OKUNAN_KOLONLAR.filter((k) => k !== 'invoice_no'), HESAP_FATURA_OKUNAN_KOLONLAR).eksik).toEqual(['invoice_no'])
  })
})

describe('siparisFaturalariniListele · sipariş sahipliği (güvenlik bulgusu D1)', () => {
  it('(1) sahiplik sorgusu fatura sorgusundan ÖNCE ve id + user_id süzgeciyle yapılır; yalnız `id` okunur, tekil sorgudur', async () => {
    const db = sahteVeritabani({ yanit: sirali(SAHIP, basari([FATURA])) })
    expect(await siparisFaturalariniListele(db.istemci, 'o-1')).toEqual({ tur: 'tamam', faturalar: [FATURA] })
    expect(db.cagrilar.map((k) => `${k.tablo}.${k.islem}`)).toEqual(['venthub_orders.select', 'order_invoices.select'])
    const sahiplik = db.cagrilar[0]
    expect(secilenKolonlar(sahiplik)).toEqual(['id'])
    expect(anahtarFarki(secilenKolonlar(sahiplik), HESAP_SIPARIS_SAHIPLIK_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(sahiplik?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'id', deger: 'o-1' },
      { tur: 'eq', kolon: 'user_id', deger: KULLANICI },
    ])
    expect(sahiplik?.tekil).toBe('maybeSingle')
    expect(sahiplikIhlalleri(db.cagrilar, 'o-1', KULLANICI)).toEqual([])
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('(2) başkasının (ya da olmayan) siparişi bulunamadi döner ve order_invoices\'a HİÇ gidilmez; tek çağrı sahiplik sorgusudur', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(null)) })
    expect(await siparisFaturalariniListele(db.istemci, 'o-baskasi')).toEqual(HATA('bulunamadi'))
    expect(db.cagrilar.map((k) => k.tablo)).toEqual(['venthub_orders'])
    expect(db.cagrilar.some((k) => k.tablo === 'order_invoices')).toBe(false)
    expect(db.cagrilar[0]?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'id', deger: 'o-baskasi' },
      { tur: 'eq', kolon: 'user_id', deger: KULLANICI },
    ])
  })

  it('(3) sahiplik sorgusunda ağ, yetki ve veri hatası aynı hata eşlemesiyle döner; fatura sorgusuna GİDİLMEZ; kişisel veri sızmaz', async () => {
    const durumlar: Array<[ReturnType<typeof agYaniti>, ReturnType<typeof HATA>]> = [
      [agYaniti(), HATA('ag_hatasi')],
      [dbHatasi('42501', 403), HATA('yetki_yok')],
      [dbHatasi('XX000', 500), HATA('veri_hatasi')],
    ]
    const sonuclar: unknown[] = []
    for (const [yanit, beklenen] of durumlar) {
      const db = sahteVeritabani({ yanit: sirali(yanit) })
      const sonuc = await siparisFaturalariniListele(db.istemci, 'o-1')
      expect(sonuc).toEqual(beklenen)
      expect(db.cagrilar.map((k) => k.tablo)).toEqual(['venthub_orders'])
      sonuclar.push(sonuc)
    }
    // Sahiplik sorgusu fırlatırsa (ağ istisnası) da aynı eşleme.
    const firlatan = sahteVeritabani({
      yanit: () => {
        throw new Error('ayse@example.com bağlantı koptu')
      },
    })
    const firlatSonucu = await siparisFaturalariniListele(firlatan.istemci, 'o-1')
    expect(firlatSonucu).toEqual(HATA('ag_hatasi'))
    sonuclar.push(firlatSonucu)
    expect(JSON.stringify(sonuclar)).not.toMatch(/ayse|ECONNREFUSED|10\.0\.0\.5/)
  })

  it('sabotaj: sahiplik çağrısı silinirse, sıra ters olursa ya da user_id süzgeci düşerse denetçi KIRMIZI görür', () => {
    const kayit = (ek: Partial<CagriKaydi>): CagriKaydi => ({
      tablo: 'venthub_orders',
      islem: 'select',
      secim: 'id',
      yuk: undefined,
      suzgecler: [
        { tur: 'eq', kolon: 'id', deger: 'o-1' },
        { tur: 'eq', kolon: 'user_id', deger: KULLANICI },
      ],
      siralar: [],
      tekil: 'maybeSingle',
      ...ek,
    })
    const fatura = kayit({ tablo: 'order_invoices', secim: 'id', suzgecler: [{ tur: 'eq', kolon: 'order_id', deger: 'o-1' }], tekil: undefined })
    expect(sahiplikIhlalleri([kayit({}), fatura], 'o-1', KULLANICI)).toEqual([])
    expect(sahiplikIhlalleri([fatura], 'o-1', KULLANICI)).toEqual(['sahiplik sorgusu yok'])
    expect(sahiplikIhlalleri([fatura, kayit({})], 'o-1', KULLANICI)).toEqual(['fatura sorgusu sahiplikten ÖNCE'])
    expect(sahiplikIhlalleri([kayit({ suzgecler: [{ tur: 'eq', kolon: 'id', deger: 'o-1' }] }), fatura], 'o-1', KULLANICI)).toEqual([
      'sahiplik süzgeçleri id + user_id değil',
    ])
    expect(sahiplikIhlalleri([kayit({ tekil: undefined }), fatura], 'o-1', KULLANICI)).toEqual(['sahiplik okuması tekil select değil'])
    // Şema denetçisi: sahiplik okuması fazladan kolon (user_id) seçerse ya da yazarsa da kırmızı.
    expect(semaIhlalleri([kayit({ secim: 'id,user_id' })], YUZEYLER, KULLANICI)).toEqual(['venthub_orders.select: okunan dışı kolon user_id'])
    expect(semaIhlalleri([kayit({ islem: 'update', secim: undefined, yuk: { status: 'x' } })], YUZEYLER, KULLANICI)).toEqual([
      'venthub_orders.update: bu tablo güncellenmez',
      'venthub_orders.update: güncellenen dışı kolon status',
    ])
  })
})

describe('siparisFaturalariniListele', () => {
  it('yalnız şemadaki kolonları seçer, sipariş süzgeci koyar, en yeni önce sıralar; sahiplikten sonra tek fatura sorgusu, yazma yok', async () => {
    const db = sahteVeritabani({ yanit: sirali(SAHIP, basari([FATURA])) })
    expect(await siparisFaturalariniListele(db.istemci, 'o-1')).toEqual({ tur: 'tamam', faturalar: [FATURA] })
    expect(db.cagrilar).toHaveLength(2)
    const cagri = db.cagrilar[1]
    expect(cagri?.tablo).toBe('order_invoices')
    expect(cagri?.islem).toBe('select')
    expect(anahtarFarki(secilenKolonlar(cagri), HESAP_FATURA_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(cagri?.suzgecler).toEqual([{ tur: 'eq', kolon: 'order_id', deger: 'o-1' }])
    expect(cagri?.siralar).toEqual([{ kolon: 'created_at', artan: false }])
    for (const sira of cagri?.siralar ?? []) expect(tipKolonlari('order_invoices', 'Row')).toContain(sira.kolon)
    expect(tipKolonlari('venthub_orders', 'Row')).toEqual(expect.arrayContaining(['id', 'user_id']))
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('boş veri hata DEĞİL: sahip olunan siparişte boş liste', async () => {
    expect(await siparisFaturalariniListele(sahteVeritabani({ yanit: sirali(SAHIP, basari([])) }).istemci, 'o-1')).toEqual({ tur: 'tamam', faturalar: [] })
    expect(await siparisFaturalariniListele(sahteVeritabani({ yanit: sirali(SAHIP, basari(null)) }).istemci, 'o-1')).toEqual({ tur: 'tamam', faturalar: [] })
  })

  it('boş sipariş kimliği: gecersiz_girdi; ağa ve oturuma çıkılmaz', async () => {
    const db = sahteVeritabani()
    expect(await siparisFaturalariniListele(db.istemci, '  ')).toEqual(HATA('gecersiz_girdi'))
    expect(db.cagrilar).toHaveLength(0)
    expect(db.oturum.cagri).toBe(0)
  })

  it('oturum yok: oturum_yok ve tabloya dokunulmaz (anonim çağrı sessiz boş liste görmez; sahiplik sorgusu da atılmaz)', async () => {
    const db = sahteVeritabani({ kullanici: null })
    expect(await siparisFaturalariniListele(db.istemci, 'o-1')).toEqual(HATA('oturum_yok'))
    expect(db.cagrilar).toHaveLength(0)
  })

  it('fatura sorgusunda hata yolları: ağ, yetki (RLS reddi), diğer; kişisel veri sızmaz', async () => {
    const sonuclar = [
      await siparisFaturalariniListele(sahteVeritabani({ yanit: sirali(SAHIP, agYaniti()) }).istemci, 'o-1'),
      await siparisFaturalariniListele(sahteVeritabani({ yanit: sirali(SAHIP, dbHatasi('42501', 403)) }).istemci, 'o-1'),
      await siparisFaturalariniListele(sahteVeritabani({ yanit: sirali(SAHIP, dbHatasi('XX000', 500)) }).istemci, 'o-1'),
    ]
    expect(sonuclar).toEqual([HATA('ag_hatasi'), HATA('yetki_yok'), HATA('veri_hatasi')])
    expect(JSON.stringify(sonuclar)).not.toMatch(/ayse|ECONNREFUSED/)
  })
})

describe('fatura.ts · hesabım yüzeyi salt okunur', () => {
  it('modül yalnız okuma işlevini ve kolon listesini dışa aktarır (fatura kesme/güncelleme yönetici işidir)', () => {
    expect(Object.keys(faturaModulu).sort()).toEqual(['FATURA_OKUNAN_KOLONLAR', 'siparisFaturalariniListele'])
  })

  it('sabotaj: yazma çağrısı, yönetici kolonu ve tablo dışı erişim denetçide KIRMIZI', () => {
    const kayit = (ek: Partial<CagriKaydi>): CagriKaydi => ({
      tablo: 'order_invoices',
      islem: 'select',
      secim: 'id',
      yuk: undefined,
      suzgecler: [],
      siralar: [],
      tekil: undefined,
      ...ek,
    })
    expect(semaIhlalleri([kayit({ islem: 'insert', secim: undefined, yuk: { invoice_no: 'x' } })], YUZEYLER, KULLANICI)).toEqual([
      'order_invoices.insert: bu tabloya yazılmaz',
      'order_invoices.insert: yazılan dışı kolon invoice_no',
    ])
    expect(semaIhlalleri([kayit({ secim: 'id,issued_by' })], YUZEYLER, KULLANICI)).toEqual(['order_invoices.select: okunan dışı kolon issued_by'])
    expect(semaIhlalleri([kayit({ islem: 'delete', secim: undefined })], YUZEYLER, KULLANICI)).toEqual(['order_invoices.delete: bu tablodan silinmez'])
    expect(semaIhlalleri([kayit({ tablo: 'baska_tablo' })], YUZEYLER, KULLANICI)).toEqual(['tablo dışı: baska_tablo'])
  })
})

describe('fatura.ts · mimari karar: üretim kodu kök src\'yi içe aktarmaz', () => {
  const yol = fileURLToPath(new URL('./fatura.ts', import.meta.url))

  it('gerçek dosyada kök src içe aktarması yok; sabotajla KIRMIZI', () => {
    const kaynak = fs.readFileSync(yol, 'utf8')
    expect(kokIcAktarmalar(kaynak, yol)).toEqual([])
    expect(kokIcAktarmalar(`${kaynak}\nimport '../../../../src/lib/sozlesme/edgeSozlesmeleri'\n`, yol)).toEqual(['../../../../src/lib/sozlesme/edgeSozlesmeleri'])
  })
})
