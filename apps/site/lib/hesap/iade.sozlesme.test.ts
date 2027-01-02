// @vitest-environment node
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { anahtarFarki, HESAP_IADE_KALEM_OKUNAN_KOLONLAR, HESAP_IADE_KALEM_YAZILAN_KOLONLAR, HESAP_IADE_OKUNAN_KOLONLAR } from '../../../../src/lib/sozlesme/edgeSozlesmeleri'
import * as iadeModulu from './iade'
import { IADE_OKUNAN_KOLONLAR, IADE_YAZILAN_KOLONLAR, iadeleriListele, iadeTalebiOlustur, type IadeTalebiGirdisi } from './iade'
import { kokIcAktarmalar } from './mimari-bekci'
import { HESAP_HATA_ANAHTARLARI } from './ortak'
import { SIPARIS_KALEM_OKUNAN_KOLONLAR } from './siparis'
import {
  agYaniti,
  basari,
  bul,
  dbHatasi,
  sahteVeritabani,
  secilenKolonlar,
  semaIhlalleri,
  sirali,
  tipKolonlari,
  yukAnahtarlari,
  yukDegeri,
  type CagriKaydi,
  type TabloYuzeyi,
} from './test-destek'

/**
 * INV-SOZLESME-HESABIM-2 (yeni site) · iade servisi, YENİ AYAK (STS-7 PR-2, sözleşme 9).
 *
 * Eski ayak: src/__tests__/conformance/sozlesme-hesabim.test.ts. Müşteri iadelerini OKUR ve talep AÇAR; iade DURUMU istemcide
 * YAZILMAZ (kural 11: durum monoton ve yöneticiden/Edge'den gelir). `iade_istemci_kayit_bekcisi` tetiği istemciden status ≠
 * 'requested', refund_amount, admin_notes, approved_at, processed_at, completed_at yazımını ve her UPDATE'i reddeder; bu servis
 * zaten o alanları ve güncelleme/silme yüzeyini hiç taşımaz (modül yalnız iki işlev dışa aktarır).
 */

const KULLANICI = 'u-1'
const TEMIZ = { eksik: [], fazla: [] }
const YUZEYLER: Record<string, TabloYuzeyi> = {
  // Güncelleme ve silme yüzeyi TANIMSIZ: herhangi bir UPDATE/DELETE denetçide ihlaldir.
  venthub_returns: { okunan: HESAP_IADE_KALEM_OKUNAN_KOLONLAR, yazilan: HESAP_IADE_KALEM_YAZILAN_KOLONLAR, kullaniciSuzgeci: true },
  // Talep açarken ürün ve miktar sunucuda doğrulanır: sahiplik (yalnız `id`, user_id süzgeciyle) ve kalem (sözleşmedeki kalem kolonlarından alt küme; yazma yok).
  venthub_orders: { okunan: ['id'], kullaniciSuzgeci: true },
  venthub_order_items: { okunan: SIPARIS_KALEM_OKUNAN_KOLONLAR, kullaniciSuzgeci: false },
}

const IADE = { id: 'r-1', order_id: 'o-1', reason: 'hasarli', description: 'Ürün: Fan × 2\n\nFan kanadı kırık', status: 'requested', created_at: '2026-12-02T10:00:00Z' }
const GIRDI: IadeTalebiGirdisi = { order_id: 'o-1', reason: 'hasarli', description: 'Fan kanadı kırık', kalem_id: 'k-1', miktar: 2 }
const SIPARIS_SATIRI = { id: 'o-1' }
const KALEM = { id: 'k-1', order_id: 'o-1', product_name: 'Fan', quantity: 3 }
/** Doğrulama okumaları (sipariş, kalem) ve ekleme yanıtı sırayla. */
const TAM_YANIT = () => sirali(basari(SIPARIS_SATIRI), basari(KALEM), basari([]), basari(IADE))
const HATA = (kod: keyof typeof HESAP_HATA_ANAHTARLARI) => ({ tur: 'hata', kod, sozlukAnahtari: HESAP_HATA_ANAHTARLARI[kod] })

describe('INV-SOZLESME-HESABIM-2 (yeni site) · iade: kolon listeleri ortak şemaya birebir uyar', () => {
  it('okunan ve yazılan listeler = HESAP_IADE_* (iki yönde atanabilirlik dahil)', () => {
    expect(anahtarFarki(IADE_OKUNAN_KOLONLAR, HESAP_IADE_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(anahtarFarki(IADE_YAZILAN_KOLONLAR, HESAP_IADE_KALEM_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
    const ileri: (typeof IADE_YAZILAN_KOLONLAR)[number][] = [...HESAP_IADE_KALEM_YAZILAN_KOLONLAR]
    const geri: (typeof HESAP_IADE_KALEM_YAZILAN_KOLONLAR)[number][] = [...IADE_YAZILAN_KOLONLAR]
    expect(ileri).toEqual(geri)
  })

  it('yazılan listede durum ve yönetici alanları YOK; okunan listede admin_notes ve refund_amount YOK', () => {
    expect(IADE_YAZILAN_KOLONLAR.filter((k) => ['status', 'refund_amount', 'admin_notes', 'approved_at', 'processed_at', 'completed_at', 'requested_at'].includes(k))).toEqual([])
    expect(IADE_OKUNAN_KOLONLAR.filter((k) => ['admin_notes', 'refund_amount', 'user_id', 'tenant_id'].includes(k))).toEqual([])
  })

  it('sabotaj: status yazılan listeye girerse ya da okunan listeye admin_notes sızarsa ölçüt KIRMIZI', () => {
    expect(anahtarFarki([...IADE_YAZILAN_KOLONLAR, 'status'], HESAP_IADE_KALEM_YAZILAN_KOLONLAR).fazla).toEqual(['status'])
    expect(anahtarFarki([...IADE_OKUNAN_KOLONLAR, 'admin_notes'], HESAP_IADE_OKUNAN_KOLONLAR).fazla).toEqual(['admin_notes'])
  })
})

describe('iadeleriListele', () => {
  it('yalnız şemadaki kolonları seçer, kullanıcı süzgeci koyar, en yeni önce; yazma yok', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([IADE])) })
    expect(await iadeleriListele(db.istemci)).toEqual({ tur: 'tamam', iadeler: [IADE] })
    const cagri = db.cagrilar[0]
    expect(db.cagrilar).toHaveLength(1)
    expect(cagri?.tablo).toBe('venthub_returns')
    expect(anahtarFarki(secilenKolonlar(cagri), HESAP_IADE_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(cagri?.suzgecler).toEqual([{ tur: 'eq', kolon: 'user_id', deger: KULLANICI }])
    expect(cagri?.siralar).toEqual([{ kolon: 'created_at', artan: false }])
    expect(cagri?.limit).toBe(100)
    for (const sira of cagri?.siralar ?? []) expect(tipKolonlari('venthub_returns', 'Row')).toContain(sira.kolon)
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('boş veri hata DEĞİL; oturum yok → oturum_yok ve tabloya dokunulmaz; ağ ve yetki hataları', async () => {
    expect(await iadeleriListele(sahteVeritabani({ yanit: sirali(basari([])) }).istemci)).toEqual({ tur: 'tamam', iadeler: [] })
    expect(await iadeleriListele(sahteVeritabani({ yanit: sirali(basari(null)) }).istemci)).toEqual({ tur: 'tamam', iadeler: [] })
    const db = sahteVeritabani({ kullanici: null })
    expect(await iadeleriListele(db.istemci)).toEqual(HATA('oturum_yok'))
    expect(db.cagrilar).toHaveLength(0)
    expect(await iadeleriListele(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci)).toEqual(HATA('ag_hatasi'))
    expect(await iadeleriListele(sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) }).istemci)).toEqual(HATA('yetki_yok'))
  })
})

describe('iadeTalebiOlustur', () => {
  it('INSERT yükü şemadaki YAZILAN kolonlarla birebir ve elle çözülmüş örnekle aynı; user_id oturumdan; DURUM YAZILMAZ', async () => {
    const db = sahteVeritabani({ yanit: TAM_YANIT() })
    expect(await iadeTalebiOlustur(db.istemci, GIRDI)).toEqual({ tur: 'tamam', iade: IADE })
    const insert = bul(db.cagrilar, 'venthub_returns', 'insert')
    expect(anahtarFarki(yukAnahtarlari(insert), HESAP_IADE_KALEM_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
    // Ürün satırının adı KALEMDEN gelir (istemci ad yollamaz); elle yazılmış beklenen değer.
    expect(insert?.yuk).toEqual({ user_id: 'u-1', order_id: 'o-1', reason: 'hasarli', description: 'Ürün: Fan × 2\n\nFan kanadı kırık', order_item_id: 'k-1', quantity: 2 })
    expect(yukAnahtarlari(insert)).not.toContain('status')
    expect(anahtarFarki(secilenKolonlar(insert), HESAP_IADE_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(insert?.tekil).toBe('single')
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('çağıran status, refund_amount, admin_notes, user_id, tenant_id göndermeye çalışsa da yüke GİRMEZ (iade durumu istemcide yazılmaz)', async () => {
    const db = sahteVeritabani({ yanit: TAM_YANIT() })
    const kotu = {
      ...GIRDI,
      status: 'refunded',
      refund_amount: 99999,
      admin_notes: 'onaylandı',
      approved_at: '2026-12-02T00:00:00Z',
      user_id: 'baska',
      tenant_id: 't-9',
    } as unknown as IadeTalebiGirdisi
    await iadeTalebiOlustur(db.istemci, kotu)
    const insert = bul(db.cagrilar, 'venthub_returns', 'insert')
    expect(yukAnahtarlari(insert).sort()).toEqual(['description', 'order_id', 'order_item_id', 'quantity', 'reason', 'user_id'])
    expect(yukDegeri(insert, 'user_id')).toBe('u-1')
  })

  it.each([
    ['verilmedi', undefined],
    ['boş dize', ''],
    ['yalnız boşluk', '   '],
  ])('açıklama %s: yalnız ürün satırı yazılır', async (_ad, description) => {
    const db = sahteVeritabani({ yanit: TAM_YANIT() })
    const temel = { order_id: 'o-1', reason: 'diger', kalem_id: 'k-1', miktar: 1 }
    await iadeTalebiOlustur(db.istemci, description === undefined ? temel : { ...temel, description })
    expect(yukDegeri(bul(db.cagrilar, 'venthub_returns', 'insert'), 'description')).toBe('Ürün: Fan × 1')
  })

  it('ürün adı tek satıra iner ve kırpılır: satır sonu ve uzun ad ürün satırını bozmaz', async () => {
    const uzun = `Fan\nSatır ${'x'.repeat(300)}`
    const db = sahteVeritabani({ yanit: sirali(basari(SIPARIS_SATIRI), basari({ ...KALEM, product_name: uzun }), basari([]), basari(IADE)) })
    await iadeTalebiOlustur(db.istemci, { ...GIRDI, description: null })
    const aciklama = String(yukDegeri(bul(db.cagrilar, 'venthub_returns', 'insert'), 'description'))
    expect(aciklama.includes('\n')).toBe(false)
    expect(aciklama.startsWith('Ürün: Fan Satır x')).toBe(true)
    expect(aciklama.endsWith(' × 2')).toBe(true)
    expect(aciklama.length).toBe('Ürün: '.length + 120 + ' × 2'.length)
  })

  it('miktar kalem adedini aşarsa (3\'e 4) ya da adede eşitse: aşan reddedilir ve INSERT yapılmaz; eşit kabul edilir', async () => {
    const asan = sahteVeritabani({ yanit: sirali(basari(SIPARIS_SATIRI), basari(KALEM)) })
    expect(await iadeTalebiOlustur(asan.istemci, { ...GIRDI, miktar: 4 })).toEqual(HATA('gecersiz_girdi'))
    expect(bul(asan.cagrilar, 'venthub_returns', 'insert')).toBeUndefined()
    const esit = sahteVeritabani({ yanit: TAM_YANIT() })
    expect(await iadeTalebiOlustur(esit.istemci, { ...GIRDI, miktar: 3 })).toEqual({ tur: 'tamam', iade: IADE })
    expect(yukDegeri(bul(esit.cagrilar, 'venthub_returns', 'insert'), 'description')).toContain('× 3')
  })

  it.each([
    ['sıfır', 0],
    ['negatif', -1],
    ['kesirli', 1.5],
    ['NaN', Number.NaN],
    ['sonsuz', Number.POSITIVE_INFINITY],
  ])('miktar %s: gecersiz_girdi; ağa ve oturuma çıkılmaz', async (_ad, miktar) => {
    const db = sahteVeritabani()
    expect(await iadeTalebiOlustur(db.istemci, { ...GIRDI, miktar })).toEqual(HATA('gecersiz_girdi'))
    expect(db.cagrilar).toHaveLength(0)
    expect(db.oturum.cagri).toBe(0)
  })

  it('başkasının siparişi (sahiplik okuması boş) ya da siparişe ait olmayan kalem: gecersiz_girdi ve INSERT yok; sahiplik user_id süzgeciyle sorulur', async () => {
    const baskasi = sahteVeritabani({ yanit: sirali(basari(null)) })
    expect(await iadeTalebiOlustur(baskasi.istemci, GIRDI)).toEqual(HATA('gecersiz_girdi'))
    expect(bul(baskasi.cagrilar, 'venthub_returns', 'insert')).toBeUndefined()
    expect(bul(baskasi.cagrilar, 'venthub_orders', 'select')?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'id', deger: 'o-1' },
      { tur: 'eq', kolon: 'user_id', deger: KULLANICI },
    ])
    const yabanciKalem = sahteVeritabani({ yanit: sirali(basari(SIPARIS_SATIRI), basari(null)) })
    expect(await iadeTalebiOlustur(yabanciKalem.istemci, GIRDI)).toEqual(HATA('gecersiz_girdi'))
    expect(bul(yabanciKalem.cagrilar, 'venthub_returns', 'insert')).toBeUndefined()
    expect(bul(yabanciKalem.cagrilar, 'venthub_order_items', 'select')?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'id', deger: 'k-1' },
      { tur: 'eq', kolon: 'order_id', deger: 'o-1' },
    ])
  })

  describe('aynı sipariş ve aynı ürün için AÇIK talep varken ikinci talep açılmaz (ALT-409)', () => {
    const MEVCUT = { id: 'aaaaaaaa-0000-4000-8000-0000000000a1', order_id: 'o-1', reason: 'hasarli', description: 'Ürün: Fan × 1', created_at: '2026-12-10T09:00:00Z' }
    const denemeDurumu = async (status: string, ek: Partial<typeof MEVCUT> = {}) => {
      const db = sahteVeritabani({ yanit: sirali(basari(SIPARIS_SATIRI), basari(KALEM), basari([{ ...MEVCUT, ...ek, status }]), basari(IADE)) })
      return { db, sonuc: await iadeTalebiOlustur(db.istemci, GIRDI) }
    }

    it.each(['requested', 'approved', 'in_transit', 'received', 'yeni_durum'])('mevcut talep %s (Açık): ayrı sonuç `acik_talep_var` (gecersiz_girdi DEĞİL), mevcut talebin numarasıyla; INSERT yok', async (durum) => {
      const { db, sonuc } = await denemeDurumu(durum)
      expect(sonuc).toEqual({ tur: 'acik_talep_var', no: 'TL20260000A1' })
      expect(bul(db.cagrilar, 'venthub_returns', 'insert')).toBeUndefined()
    })

    it.each(['refunded', 'rejected', 'cancelled'])('mevcut talep %s (sonuçlanmış): yeniden açılabilir, INSERT yapılır', async (durum) => {
      const { db, sonuc } = await denemeDurumu(durum)
      expect(sonuc).toEqual({ tur: 'tamam', iade: IADE })
      expect(bul(db.cagrilar, 'venthub_returns', 'insert')).toBeDefined()
    })

    it('başka ürünün açık talebi engellemez; ürün satırı olmayan eski kayıt engellemez; aynı ürün adı satır sonu ve boşluktan bağımsız eşleşir', async () => {
      expect((await denemeDurumu('requested', { description: 'Ürün: Kanal × 1' })).sonuc).toEqual({ tur: 'tamam', iade: IADE })
      expect((await denemeDurumu('requested', { description: 'Fan kanadı kırık' })).sonuc).toEqual({ tur: 'tamam', iade: IADE })
      const bosluklu = sahteVeritabani({ yanit: sirali(basari(SIPARIS_SATIRI), basari({ ...KALEM, product_name: 'Fan\n  ' }), basari([{ ...MEVCUT, status: 'approved' }]), basari(IADE)) })
      expect(await iadeTalebiOlustur(bosluklu.istemci, GIRDI)).toMatchObject({ tur: 'acik_talep_var' })
    })

    it('eşleme KALEM KİMLİĞİYLE yapılır (STS-161): aynı kalem, açıklamadaki ad farklı olsa da engeller; başka kalemin aynı adlı talebi engellemez; kalemsiz eski kayıt ad ile engeller', async () => {
      expect((await denemeDurumu('requested', { description: 'Ürün: Başka ad × 1', order_item_id: 'k-1' } as never)).sonuc).toEqual({ tur: 'acik_talep_var', no: 'TL20260000A1' })
      expect((await denemeDurumu('requested', { order_item_id: 'k-9' } as never)).sonuc).toEqual({ tur: 'tamam', iade: IADE })
      expect((await denemeDurumu('requested', { order_item_id: null } as never)).sonuc).toEqual({ tur: 'acik_talep_var', no: 'TL20260000A1' })
    })

    it('açık talep okuması yalnız eşleme kolonlarını seçer (order_item_id dahil; admin_notes, refund_amount yok)', async () => {
      const { db } = await denemeDurumu('refunded')
      const okuma = db.cagrilar.find((k) => k.tablo === 'venthub_returns' && k.islem === 'select')
      expect(anahtarFarki(secilenKolonlar(okuma), HESAP_IADE_KALEM_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    })

    it('denetim yalnız oturum kullanıcısının kayıtlarını ve yalnız bu siparişi sorar (user_id ve order_id süzgeci)', async () => {
      const { db } = await denemeDurumu('refunded')
      const okuma = db.cagrilar.find((k) => k.tablo === 'venthub_returns' && k.islem === 'select')
      expect(okuma?.suzgecler).toEqual([
        { tur: 'eq', kolon: 'user_id', deger: KULLANICI },
        { tur: 'eq', kolon: 'order_id', deger: 'o-1' },
      ])
      expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
    })

    it('denetim okuması başarısız olursa (ağ) talep açılmaz', async () => {
      const db = sahteVeritabani({ yanit: sirali(basari(SIPARIS_SATIRI), basari(KALEM), agYaniti()) })
      expect(await iadeTalebiOlustur(db.istemci, GIRDI)).toEqual(HATA('ag_hatasi'))
      expect(bul(db.cagrilar, 'venthub_returns', 'insert')).toBeUndefined()
    })
  })

  it('kalem okuması sözleşmedeki kalem kolonlarının alt kümesidir; kullanıcı açıklaması sınırı aşarsa ağa çıkılmaz', async () => {
    const db = sahteVeritabani({ yanit: TAM_YANIT() })
    await iadeTalebiOlustur(db.istemci, GIRDI)
    expect(secilenKolonlar(bul(db.cagrilar, 'venthub_order_items', 'select')).filter((k) => !(SIPARIS_KALEM_OKUNAN_KOLONLAR as readonly string[]).includes(k))).toEqual([])
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
    const uzun = sahteVeritabani()
    expect(await iadeTalebiOlustur(uzun.istemci, { ...GIRDI, description: 'a'.repeat(1001) })).toEqual(HATA('gecersiz_girdi'))
    expect(uzun.cagrilar).toHaveLength(0)
  })

  it.each([
    ['sipariş kimliği boş', { order_id: ' ' }],
    ['kalem kimliği boş', { kalem_id: '' }],
    ['neden boş', { reason: '' }],
    ['neden yalnız boşluk', { reason: '  ' }],
  ])('zorunlu alan (%s): gecersiz_girdi; ağa ve oturuma çıkılmaz', async (_ad, ek) => {
    const db = sahteVeritabani()
    expect(await iadeTalebiOlustur(db.istemci, { ...GIRDI, ...ek })).toEqual(HATA('gecersiz_girdi'))
    expect(db.cagrilar).toHaveLength(0)
    expect(db.oturum.cagri).toBe(0)
  })

  describe('veritabanı sınırları (ALT-410 tetiği ve indeksi) INSERT yanıtından eşlenir', () => {
    const ONCESI = () => [basari(SIPARIS_SATIRI), basari(KALEM), basari([])]
    const MEVCUT_ACIK = { id: 'aaaaaaaa-0000-4000-8000-0000000000a1', order_id: 'o-1', reason: 'hasarli', description: 'Ürün: Fan × 1', status: 'requested', created_at: '2026-12-10T09:00:00Z' }

    it('23505 (kalem başına tek açık talep, eşzamanlı ikinci istek): ağ hatası değil, mevcut talebin numarasıyla acik_talep_var', async () => {
      const db = sahteVeritabani({ yanit: sirali(...ONCESI(), dbHatasi('23505', 409), basari([MEVCUT_ACIK])) })
      expect(await iadeTalebiOlustur(db.istemci, GIRDI)).toEqual({ tur: 'acik_talep_var', no: 'TL20260000A1' })
    })

    it('23505 ama mevcut açık talep okunamıyor ya da bulunamıyor: veri_hatasi (sessiz başarı yok)', async () => {
      expect(await iadeTalebiOlustur(sahteVeritabani({ yanit: sirali(...ONCESI(), dbHatasi('23505', 409), basari([])) }).istemci, GIRDI)).toEqual(HATA('veri_hatasi'))
      expect(await iadeTalebiOlustur(sahteVeritabani({ yanit: sirali(...ONCESI(), dbHatasi('23505', 409), agYaniti()) }).istemci, GIRDI)).toEqual(HATA('ag_hatasi'))
    })

    it.each([
      ['IADE_ACIK_TAVAN: kullanici basina acik iade talebi siniri asildi', { tur: 'sinir', kod: 'acik_tavan' }],
      ['IADE_KALEM_MIKTAR: kalem adedi asiliyor', { tur: 'sinir', kod: 'kalem_miktar' }],
    ])('23514 %s → ayrı sinir sonucu (sayı ve ham ileti taşımaz)', async (mesaj, beklenen) => {
      const db = sahteVeritabani({ yanit: sirali(...ONCESI(), dbHatasi('23514', 400, mesaj)) })
      expect(await iadeTalebiOlustur(db.istemci, GIRDI)).toEqual(beklenen)
    })

    it('23514 IADE_KALEM_SIPARIS (kalem bu siparişe ait değil) → gecersiz_girdi; bilinmeyen 23514 ve diğer kodlar eski eşlemeyle; ham ileti sızmaz', async () => {
      expect(await iadeTalebiOlustur(sahteVeritabani({ yanit: sirali(...ONCESI(), dbHatasi('23514', 400, 'IADE_KALEM_SIPARIS: kalem bu siparise ait degil')) }).istemci, GIRDI)).toEqual(HATA('gecersiz_girdi'))
      const bilinmeyen = await iadeTalebiOlustur(sahteVeritabani({ yanit: sirali(...ONCESI(), dbHatasi('23514', 400, 'baska bir kisit ihlali')) }).istemci, GIRDI)
      expect(bilinmeyen).toEqual(HATA('gecersiz_girdi'))
      expect(JSON.stringify(bilinmeyen)).not.toContain('baska bir kisit')
      expect(await iadeTalebiOlustur(sahteVeritabani({ yanit: sirali(...ONCESI(), dbHatasi('XX000', 500)) }).istemci, GIRDI)).toEqual(HATA('veri_hatasi'))
    })

    it('sahte önek: iletinin ortasında geçen IADE_ACIK_TAVAN sınır sayılmaz (yalnız başındaki önek)', async () => {
      const sonuc = await iadeTalebiOlustur(sahteVeritabani({ yanit: sirali(...ONCESI(), dbHatasi('23514', 400, 'x IADE_ACIK_TAVAN')) }).istemci, GIRDI)
      expect(sonuc).toEqual(HATA('gecersiz_girdi'))
    })
  })

  it('oturum yok → oturum_yok; INSERT reddi (RLS ya da istemci bekçisi 42501) → yetki_yok; satır dönmedi → veri_hatasi; ağ → ag_hatasi', async () => {
    const a = sahteVeritabani({ kullanici: null })
    expect(await iadeTalebiOlustur(a.istemci, GIRDI)).toEqual(HATA('oturum_yok'))
    expect(a.cagrilar).toHaveLength(0)
    const oncesi = [basari(SIPARIS_SATIRI), basari(KALEM), basari([])]
    expect(await iadeTalebiOlustur(sahteVeritabani({ yanit: sirali(...oncesi, dbHatasi('42501', 403)) }).istemci, GIRDI)).toEqual(HATA('yetki_yok'))
    expect(await iadeTalebiOlustur(sahteVeritabani({ yanit: sirali(...oncesi, basari(null)) }).istemci, GIRDI)).toEqual(HATA('veri_hatasi'))
    expect(await iadeTalebiOlustur(sahteVeritabani({ yanit: sirali(...oncesi, agYaniti()) }).istemci, GIRDI)).toEqual(HATA('ag_hatasi'))
    // Doğrulama okumalarındaki ağ ve yetki hataları da hata olarak döner (iade yazılmaz).
    expect(await iadeTalebiOlustur(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci, GIRDI)).toEqual(HATA('ag_hatasi'))
    expect(await iadeTalebiOlustur(sahteVeritabani({ yanit: sirali(basari(SIPARIS_SATIRI), dbHatasi('42501', 403)) }).istemci, GIRDI)).toEqual(HATA('yetki_yok'))
  })
})

describe('iade.ts · durum istemcide yazılmaz: yüzey yalnız okuma ve talep açma', () => {
  it('modül yalnız iki işlevi ve iki kolon listesini dışa aktarır: güncelleme, silme ya da durum işlevi YOK', () => {
    expect(Object.keys(iadeModulu).sort()).toEqual(['IADE_OKUNAN_KOLONLAR', 'IADE_YAZILAN_KOLONLAR', 'iadeTalebiOlustur', 'iadeleriListele'])
  })

  it('her işlevi koştuktan sonra kayıtlı çağrılar yalnız select ve insert: UPDATE/DELETE yok', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([IADE]), basari(SIPARIS_SATIRI), basari(KALEM), basari([]), basari(IADE)) })
    await iadeleriListele(db.istemci)
    await iadeTalebiOlustur(db.istemci, GIRDI)
    expect([...new Set(db.cagrilar.map((k) => k.islem))].sort()).toEqual(['insert', 'select'])
  })

  it('sabotaj: iadeye UPDATE (durum), DELETE ya da status yazan INSERT denetçide KIRMIZI', () => {
    const kayit = (ek: Partial<CagriKaydi>): CagriKaydi => ({
      tablo: 'venthub_returns',
      islem: 'select',
      secim: 'id',
      yuk: undefined,
      suzgecler: [{ tur: 'eq', kolon: 'user_id', deger: KULLANICI }],
      siralar: [],
      tekil: undefined,
      ...ek,
    })
    expect(semaIhlalleri([kayit({ islem: 'update', secim: undefined, yuk: { status: 'approved' } })], YUZEYLER, KULLANICI)).toEqual([
      'venthub_returns.update: bu tablo güncellenmez',
      'venthub_returns.update: güncellenen dışı kolon status',
    ])
    expect(semaIhlalleri([kayit({ islem: 'delete', secim: undefined })], YUZEYLER, KULLANICI)).toEqual(['venthub_returns.delete: bu tablodan silinmez'])
    expect(semaIhlalleri([kayit({ islem: 'insert', secim: undefined, yuk: { user_id: 'u-1', status: 'refunded' } })], YUZEYLER, KULLANICI)).toEqual([
      'venthub_returns.insert: yazılan dışı kolon status',
    ])
  })
})

describe('iade.ts · mimari karar: üretim kodu kök src\'yi içe aktarmaz', () => {
  const yol = fileURLToPath(new URL('./iade.ts', import.meta.url))

  it('gerçek dosyada kök src içe aktarması yok; sabotajla KIRMIZI', () => {
    const kaynak = fs.readFileSync(yol, 'utf8')
    expect(kokIcAktarmalar(kaynak, yol)).toEqual([])
    expect(kokIcAktarmalar(`${kaynak}\nconst m = await import(\`../../../../src/lib/\${ad}\`)\n`, yol)).toEqual(['../../../../src/lib/${ad}'])
  })
})
