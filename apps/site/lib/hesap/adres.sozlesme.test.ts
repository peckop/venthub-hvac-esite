// @vitest-environment node
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import {
  anahtarFarki,
  HESAP_ADRES_GUNCELLENEN_KOLONLAR,
  HESAP_ADRES_OKUNAN_KOLONLAR,
  HESAP_ADRES_YAZILAN_KOLONLAR,
} from '../../../../src/lib/sozlesme/edgeSozlesmeleri'
import {
  ADRES_GUNCELLENEN_KOLONLAR,
  ADRES_OKUNAN_KOLONLAR,
  ADRES_YAZILAN_KOLONLAR,
  adresGuncelle,
  adresleriListele,
  adresOlustur,
  adresSil,
  varsayilanAdresYap,
  type AdresGirdisi,
} from './adres'
import { kokIcAktarmalar } from './mimari-bekci'
import { HESAP_HATA_ANAHTARLARI } from './ortak'
import {
  agYaniti,
  basari,
  bul,
  bulHepsi,
  dbHatasi,
  sahteVeritabani,
  secilenKolonlar,
  semaIhlalleri,
  sirali,
  tipKolonlari,
  yukAnahtarlari,
  yukDegeri,
  type TabloYuzeyi,
} from './test-destek'

/**
 * INV-SOZLESME-HESABIM-2 (yeni site) · adres servisi, YENİ AYAK (STS-7 PR-2, sözleşme 9).
 *
 * Eski ayak: src/__tests__/conformance/sozlesme-hesabim.test.ts (eski ekran + eski servis = ortak şema). Bu dosya yeni
 * servisin (`adres.ts`) şemadaki kolonlardan başkasını seçmediğini/yazmadığını ÇAĞRI İZLEYİCİYLE ölçer. Yüzey (beklenen
 * kolonlar) üretim kodundan değil ORTAK ŞEMADAN gelir; aksi hâlde servis kendi listesiyle sınanırdı.
 *
 * DİKİŞLER: (1) genel arayüz (DI: ilk parametre supabase); (2) tabloya giden çağrılar; (3) sonuç birleşimi (hata yolları).
 * Beklenen DEĞERLER elle çözülmüş örneklerdir (adres satırı, tel biçimi); sözlük anahtarları ortak testte elle sabittir.
 */

const KULLANICI = 'u-1'
const TEMIZ = { eksik: [], fazla: [] }

/** Sözleşmenin yüzeyi: eski ayakla aynı ortak şema. Üretim sabitleri DEĞİL (tablo kendisiyle sınanmaz). */
const YUZEYLER: Record<string, TabloYuzeyi> = {
  user_addresses: {
    okunan: HESAP_ADRES_OKUNAN_KOLONLAR,
    yazilan: HESAP_ADRES_YAZILAN_KOLONLAR,
    guncellenen: HESAP_ADRES_GUNCELLENEN_KOLONLAR,
    silinebilir: true,
    kullaniciSuzgeci: true,
  },
}

const SATIR = {
  id: 'a-1',
  label: 'Ev',
  full_name: 'Ayşe Kaya',
  phone: '+905000000000',
  address_line: 'Gül Sk. 1',
  city: 'İstanbul',
  district: 'Kadıköy',
  postal_code: '34000',
  country: 'TR',
  is_default_shipping: false,
  is_default_billing: false,
}

const GIRDI: AdresGirdisi = {
  label: 'Ev',
  full_name: 'Ayşe Kaya',
  phone: '+905000000000',
  address_line: 'Gül Sk. 1',
  city: 'İstanbul',
  district: 'Kadıköy',
  postal_code: '34000',
}

const HATA = (kod: keyof typeof HESAP_HATA_ANAHTARLARI) => ({ tur: 'hata', kod, sozlukAnahtari: HESAP_HATA_ANAHTARLARI[kod] })

describe('INV-SOZLESME-HESABIM-2 (yeni site) · adres: kolon listeleri ortak şemaya birebir uyar', () => {
  it('okunan, yazılan ve güncellenen listeler = HESAP_ADRES_* (iki yönde atanabilirlik dahil)', () => {
    expect(anahtarFarki(ADRES_OKUNAN_KOLONLAR, HESAP_ADRES_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(anahtarFarki(ADRES_YAZILAN_KOLONLAR, HESAP_ADRES_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
    expect(anahtarFarki(ADRES_GUNCELLENEN_KOLONLAR, HESAP_ADRES_GUNCELLENEN_KOLONLAR)).toEqual(TEMIZ)
    // Derleme anı bağı, iki yön (tsc ölçer; çalışma anı karşılığı yukarıdaki eşitlik).
    const ileri: (typeof ADRES_OKUNAN_KOLONLAR)[number][] = [...HESAP_ADRES_OKUNAN_KOLONLAR]
    const geri: (typeof HESAP_ADRES_OKUNAN_KOLONLAR)[number][] = [...ADRES_OKUNAN_KOLONLAR]
    expect(ileri).toEqual(geri)
  })

  it('sabotaj: üretim listesinden kolon düşerse ya da tenant_id eklenirse ölçüt KIRMIZI', () => {
    expect(anahtarFarki(ADRES_OKUNAN_KOLONLAR.filter((k) => k !== 'city'), HESAP_ADRES_OKUNAN_KOLONLAR).eksik).toEqual(['city'])
    expect(anahtarFarki([...ADRES_OKUNAN_KOLONLAR, 'tenant_id'], HESAP_ADRES_OKUNAN_KOLONLAR).fazla).toEqual(['tenant_id'])
  })
})

describe('adresleriListele', () => {
  it('yalnız şemadaki kolonları seçer, kullanıcı süzgeci koyar, sıralamayı eski servisle aynı kurar; yazma çağrısı yok', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([SATIR])) })
    const sonuc = await adresleriListele(db.istemci)
    expect(sonuc).toEqual({ tur: 'tamam', adresler: [SATIR] })
    expect(db.cagrilar).toHaveLength(1)
    const cagri = db.cagrilar[0]
    expect(cagri?.tablo).toBe('user_addresses')
    expect(cagri?.islem).toBe('select')
    expect(anahtarFarki(secilenKolonlar(cagri), HESAP_ADRES_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(cagri?.suzgecler).toEqual([{ tur: 'eq', kolon: 'user_id', deger: KULLANICI }])
    expect(cagri?.siralar).toEqual([
      { kolon: 'is_default_shipping', artan: false },
      { kolon: 'created_at', artan: false },
    ])
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('liste ÜST SINIRLIDIR: limit(100) (savunma amaçlı, güvenlik incelemesi #2970 a; STS-28 tavanı 50 adres)', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([])) })
    await adresleriListele(db.istemci)
    expect(db.cagrilar[0]?.limit).toBe(100)
  })

  it('sıralama kolonları tabloda var (typo sessiz kalmaz)', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([])) })
    await adresleriListele(db.istemci)
    const satirKolonlari = tipKolonlari('user_addresses', 'Row')
    for (const sira of db.cagrilar.flatMap((k) => k.siralar)) expect(satirKolonlari).toContain(sira.kolon)
  })

  it('boş veri hata DEĞİL: boş liste (veri yok ile okuyamadım ayrı durumlardır)', async () => {
    expect(await adresleriListele(sahteVeritabani({ yanit: sirali(basari([])) }).istemci)).toEqual({ tur: 'tamam', adresler: [] })
    expect(await adresleriListele(sahteVeritabani({ yanit: sirali(basari(null)) }).istemci)).toEqual({ tur: 'tamam', adresler: [] })
  })

  it('oturum yok: oturum_yok döner ve tabloya HİÇ dokunulmaz', async () => {
    const db = sahteVeritabani({ kullanici: null })
    expect(await adresleriListele(db.istemci)).toEqual(HATA('oturum_yok'))
    expect(db.cagrilar).toHaveLength(0)
  })

  it('hata yolları: ağ (durum 0 ve fırlatma), yetki (RLS 42501), diğer veri hatası; sonuçta kişisel veri YOK', async () => {
    const ag = await adresleriListele(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci)
    expect(ag).toEqual(HATA('ag_hatasi'))
    const firlat = await adresleriListele(
      sahteVeritabani({
        yanit: () => {
          throw new Error('ayse@example.com bağlantı koptu')
        },
      }).istemci,
    )
    expect(firlat).toEqual(HATA('ag_hatasi'))
    const yetki = await adresleriListele(sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) }).istemci)
    expect(yetki).toEqual(HATA('yetki_yok'))
    const veri = await adresleriListele(sahteVeritabani({ yanit: sirali(dbHatasi('XX000', 500)) }).istemci)
    expect(veri).toEqual(HATA('veri_hatasi'))
    expect(JSON.stringify([ag, firlat, yetki, veri])).not.toMatch(/ayse|ECONNREFUSED|10\.0\.0\.5/)
  })
})

describe('adresOlustur', () => {
  it('INSERT yükü şemadaki YAZILAN kolonlarla birebir aynı ve elle çözülmüş örnekle aynı; user_id oturumdan', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(SATIR)) })
    const sonuc = await adresOlustur(db.istemci, GIRDI)
    expect(sonuc).toEqual({ tur: 'tamam', adres: SATIR })
    const insert = bul(db.cagrilar, 'user_addresses', 'insert')
    expect(anahtarFarki(yukAnahtarlari(insert), HESAP_ADRES_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
    expect(insert?.yuk).toEqual({
      user_id: 'u-1',
      address_type: 'billing',
      label: 'Ev',
      full_name: 'Ayşe Kaya',
      phone: '+905000000000',
      address_line: 'Gül Sk. 1',
      street_address: 'Gül Sk. 1',
      city: 'İstanbul',
      district: 'Kadıköy',
      postal_code: '34000',
      country: 'TR',
      is_default_shipping: false,
      is_default_billing: false,
    })
    expect(anahtarFarki(secilenKolonlar(insert), HESAP_ADRES_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(insert?.tekil).toBe('single')
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('isteyen çağıran user_id, tenant_id ya da id göndermeye çalışsa da yüke GİRMEZ (kimlik oturumdan)', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(SATIR)) })
    const kotu = { ...GIRDI, user_id: 'baska-kullanici', tenant_id: 't-9', id: 'x-1' } as unknown as AdresGirdisi
    await adresOlustur(db.istemci, kotu)
    const yuk = bul(db.cagrilar, 'user_addresses', 'insert')?.yuk
    expect(yuk).toMatchObject({ user_id: 'u-1' })
    expect(yukAnahtarlari(bul(db.cagrilar, 'user_addresses', 'insert'))).not.toContain('tenant_id')
    expect(yukAnahtarlari(bul(db.cagrilar, 'user_addresses', 'insert'))).not.toContain('id')
  })

  it.each([
    ['hiçbiri verilmedi', {}, 'billing'],
    ['varsayılan teslimat istendi', { is_default_shipping: true }, 'shipping'],
    ['açık tür kazanır', { is_default_shipping: true, address_type: 'billing' as const }, 'billing'],
    ['yalnız fatura bayrağı', { is_default_billing: true }, 'billing'],
  ])('adres türü (%s) → %s', async (_ad, ek, tur) => {
    const db = sahteVeritabani({ yanit: sirali(basari(SATIR), basari({ id: 'a-1' }), basari(null), basari(SATIR), basari({ id: 'a-1' }), basari(null), basari(SATIR)) })
    await adresOlustur(db.istemci, { ...GIRDI, ...ek })
    expect(yukDegeri(bul(db.cagrilar, 'user_addresses', 'insert'), 'address_type')).toBe(tur)
  })

  it('varsayılan istenirse INSERT bayrakları false yazar; bayrak ARDINDAN sıralı UPDATE ile atanır (kısmi tekil indeks: önce kaldır, sonra ata)', async () => {
    const db = sahteVeritabani({
      yanit: sirali(basari({ ...SATIR, id: 'a-9' }), basari({ id: 'a-9' }), basari(null), basari({ ...SATIR, id: 'a-9', is_default_shipping: true })),
    })
    const sonuc = await adresOlustur(db.istemci, { ...GIRDI, is_default_shipping: true })
    expect(sonuc).toEqual({ tur: 'tamam', adres: { ...SATIR, id: 'a-9', is_default_shipping: true } })
    expect(db.cagrilar.map((k) => k.islem)).toEqual(['insert', 'select', 'update', 'update'])
    expect(db.cagrilar[0]?.yuk).toMatchObject({ is_default_shipping: false, is_default_billing: false })
    // Sahiplik doğrulaması (bayrağı kaldırmadan ÖNCE): satır oturum kullanıcısının mı?
    expect(db.cagrilar[1]?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'id', deger: 'a-9' },
      { tur: 'eq', kolon: 'user_id', deger: KULLANICI },
    ])
    // Kaldırma: yalnız bu kullanıcının, bayrağı true olan ve bu satırdan BAŞKA satırlar.
    expect(db.cagrilar[2]?.yuk).toEqual({ is_default_shipping: false })
    expect(db.cagrilar[2]?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'user_id', deger: KULLANICI },
      { tur: 'eq', kolon: 'is_default_shipping', deger: true },
      { tur: 'neq', kolon: 'id', deger: 'a-9' },
    ])
    // Atama.
    expect(db.cagrilar[3]?.yuk).toEqual({ is_default_shipping: true })
    expect(db.cagrilar[3]?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'id', deger: 'a-9' },
      { tur: 'eq', kolon: 'user_id', deger: KULLANICI },
    ])
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('iki bayrak birlikte: teslimat sonra fatura atanır, son satır iki bayrağı da taşır', async () => {
    const son = { ...SATIR, id: 'a-9', is_default_shipping: true, is_default_billing: true }
    const db = sahteVeritabani({
      yanit: sirali(basari({ ...SATIR, id: 'a-9' }), basari({ id: 'a-9' }), basari(null), basari({ ...SATIR, id: 'a-9', is_default_shipping: true }), basari({ id: 'a-9' }), basari(null), basari(son)),
    })
    expect(await adresOlustur(db.istemci, { ...GIRDI, is_default_shipping: true, is_default_billing: true })).toEqual({ tur: 'tamam', adres: son })
    const yamalar = bulHepsi(db.cagrilar, 'user_addresses', 'update').map((k) => JSON.stringify(k.yuk))
    expect(yamalar).toEqual([
      '{"is_default_shipping":false}',
      '{"is_default_shipping":true}',
      '{"is_default_billing":false}',
      '{"is_default_billing":true}',
    ])
  })

  it.each([
    ['adres satırı boş', { address_line: '   ' }],
    ['şehir boş', { city: '' }],
    ['ilçe boş', { district: '  ' }],
  ])('zorunlu alan (%s): gecersiz_girdi; ağa ve oturuma HİÇ çıkılmaz', async (_ad, ek) => {
    const db = sahteVeritabani()
    expect(await adresOlustur(db.istemci, { ...GIRDI, ...ek })).toEqual(HATA('gecersiz_girdi'))
    expect(db.cagrilar).toHaveLength(0)
    expect(db.oturum.cagri).toBe(0)
  })

  it('oturum yok → oturum_yok, yazma yok; INSERT reddi → yetki_yok; satır dönmezse veri_hatasi (sessiz başarı yok)', async () => {
    const a = sahteVeritabani({ kullanici: null })
    expect(await adresOlustur(a.istemci, GIRDI)).toEqual(HATA('oturum_yok'))
    expect(a.cagrilar).toHaveLength(0)
    const b = sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) })
    expect(await adresOlustur(b.istemci, GIRDI)).toEqual(HATA('yetki_yok'))
    const c = sahteVeritabani({ yanit: sirali(basari(null)) })
    expect(await adresOlustur(c.istemci, GIRDI)).toEqual(HATA('veri_hatasi'))
  })

  it('üst sınır tetiği (PT422, STS-28) INSERT\'i reddederse sinir_asildi döner; yazma denemesi tek INSERT, varsayılan atamaya geçilmez', async () => {
    const db = sahteVeritabani({ yanit: sirali(dbHatasi('PT422', 422)) })
    expect(await adresOlustur(db.istemci, { ...GIRDI, is_default_shipping: true })).toEqual(HATA('sinir_asildi'))
    expect(db.cagrilar).toHaveLength(1)
    expect(db.cagrilar[0]?.islem).toBe('insert')
  })

  it('varsayılan atama yarıda hata verirse hata DÖNER (satır yazılmış olsa da başarı gösterilmez)', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari({ ...SATIR, id: 'a-9' }), basari({ id: 'a-9' }), basari(null), dbHatasi('XX000', 500)) })
    expect(await adresOlustur(db.istemci, { ...GIRDI, is_default_shipping: true })).toEqual(HATA('veri_hatasi'))
  })
})

describe('adresGuncelle', () => {
  it('yama yalnız GUNCELLENEN kolonlardan oluşur; user_id/tenant_id/id yamaya GİRMEZ; süzgeç id + user_id', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari({ ...SATIR, city: 'Ankara' })) })
    const kotu = { city: 'Ankara', user_id: 'baska', tenant_id: 't-9', id: 'x', address_type: 'shipping' } as unknown as Parameters<typeof adresGuncelle>[2]
    const sonuc = await adresGuncelle(db.istemci, 'a-1', kotu)
    expect(sonuc).toEqual({ tur: 'tamam', adres: { ...SATIR, city: 'Ankara' } })
    const update = bul(db.cagrilar, 'user_addresses', 'update')
    expect(update?.yuk).toEqual({ city: 'Ankara' })
    expect(update?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'id', deger: 'a-1' },
      { tur: 'eq', kolon: 'user_id', deger: KULLANICI },
    ])
    expect(anahtarFarki(secilenKolonlar(update), HESAP_ADRES_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(update?.tekil).toBe('maybeSingle')
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('tüm güncellenebilir alanlar yamaya girer; address_line değişince street_address eşlenir (eski davranış)', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(SATIR)) })
    await adresGuncelle(db.istemci, 'a-1', {
      label: 'İş',
      full_name: 'Ali',
      phone: '+90',
      address_line: 'Yeni Sk. 2',
      city: 'Ankara',
      district: 'Çankaya',
      postal_code: '06000',
      country: 'TR',
      is_default_shipping: false,
      is_default_billing: false,
    })
    const yama = bul(db.cagrilar, 'user_addresses', 'update')?.yuk
    expect(yama).toEqual({
      label: 'İş',
      full_name: 'Ali',
      phone: '+90',
      address_line: 'Yeni Sk. 2',
      street_address: 'Yeni Sk. 2',
      city: 'Ankara',
      district: 'Çankaya',
      postal_code: '06000',
      country: 'TR',
      is_default_shipping: false,
      is_default_billing: false,
    })
    expect(anahtarFarki(Object.keys(yama ?? {}), HESAP_ADRES_GUNCELLENEN_KOLONLAR)).toEqual(TEMIZ)
  })

  it('satır bulunamaz ya da RLS gizlerse (null) bulunamadi: sessiz başarı yok', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(null)) })
    expect(await adresGuncelle(db.istemci, 'a-404', { city: 'Ankara' })).toEqual(HATA('bulunamadi'))
  })

  it('varsayılan true yamaya girmez; yama sonrası sıralı kaldır-ata ile işlenir', async () => {
    const guncel = { ...SATIR, city: 'Ankara', is_default_shipping: true }
    const db = sahteVeritabani({ yanit: sirali(basari({ ...SATIR, city: 'Ankara' }), basari({ id: 'a-1' }), basari(null), basari(guncel)) })
    const sonuc = await adresGuncelle(db.istemci, 'a-1', { city: 'Ankara', is_default_shipping: true })
    expect(sonuc).toEqual({ tur: 'tamam', adres: guncel })
    expect(db.cagrilar[0]?.yuk).toEqual({ city: 'Ankara' })
    expect(db.cagrilar.map((k) => k.islem)).toEqual(['update', 'select', 'update', 'update'])
    expect(db.cagrilar[3]?.yuk).toEqual({ is_default_shipping: true })
  })

  it('yalnız varsayılan istenirse yama UPDATE\'i atılmaz, doğrudan kaldır-ata çalışır', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari({ id: 'a-1' }), basari(null), basari(SATIR)) })
    await adresGuncelle(db.istemci, 'a-1', { is_default_billing: true })
    expect(db.cagrilar.map((k) => k.islem)).toEqual(['select', 'update', 'update'])
  })

  it.each([
    ['boş yama', {}],
    ['adres satırı boşaltılıyor', { address_line: ' ' }],
    ['şehir boşaltılıyor', { city: '' }],
    ['ilçe boşaltılıyor', { district: '' }],
  ])('%s: gecersiz_girdi; ağa çıkılmaz', async (_ad, yama) => {
    const db = sahteVeritabani()
    expect(await adresGuncelle(db.istemci, 'a-1', yama)).toEqual(HATA('gecersiz_girdi'))
    expect(db.cagrilar).toHaveLength(0)
  })

  it('boş id: gecersiz_girdi; oturum yok: oturum_yok', async () => {
    expect(await adresGuncelle(sahteVeritabani().istemci, '', { city: 'x' })).toEqual(HATA('gecersiz_girdi'))
    expect(await adresGuncelle(sahteVeritabani({ kullanici: null }).istemci, 'a-1', { city: 'x' })).toEqual(HATA('oturum_yok'))
  })

  it('hata yolları: ağ, yetki', async () => {
    expect(await adresGuncelle(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci, 'a-1', { city: 'x' })).toEqual(HATA('ag_hatasi'))
    expect(await adresGuncelle(sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) }).istemci, 'a-1', { city: 'x' })).toEqual(HATA('yetki_yok'))
  })
})

describe('adresSil', () => {
  it('silinen satır dönerse tamam; süzgeç id + user_id; geri dönüş yalnız id', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([{ id: 'a-1' }])) })
    expect(await adresSil(db.istemci, 'a-1')).toEqual({ tur: 'tamam' })
    const silme = bul(db.cagrilar, 'user_addresses', 'delete')
    expect(silme?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'id', deger: 'a-1' },
      { tur: 'eq', kolon: 'user_id', deger: KULLANICI },
    ])
    expect(secilenKolonlar(silme)).toEqual(['id'])
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('hiçbir satır silinmediyse (yok ya da RLS gizledi) bulunamadi; veri null ise de', async () => {
    expect(await adresSil(sahteVeritabani({ yanit: sirali(basari([])) }).istemci, 'a-1')).toEqual(HATA('bulunamadi'))
    expect(await adresSil(sahteVeritabani({ yanit: sirali(basari(null)) }).istemci, 'a-1')).toEqual(HATA('bulunamadi'))
  })

  it('boş id, oturum yok, ağ ve yetki hataları', async () => {
    expect(await adresSil(sahteVeritabani().istemci, ' ')).toEqual(HATA('gecersiz_girdi'))
    expect(await adresSil(sahteVeritabani({ kullanici: null }).istemci, 'a-1')).toEqual(HATA('oturum_yok'))
    expect(await adresSil(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci, 'a-1')).toEqual(HATA('ag_hatasi'))
    expect(await adresSil(sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) }).istemci, 'a-1')).toEqual(HATA('yetki_yok'))
  })
})

describe('varsayilanAdresYap', () => {
  it('önce sahiplik doğrulanır; satır bulunamazsa bayrak HİÇ kaldırılmaz (kullanıcı varsayılanını yitirmez)', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(null)) })
    expect(await varsayilanAdresYap(db.istemci, 'shipping', 'a-404')).toEqual(HATA('bulunamadi'))
    expect(bulHepsi(db.cagrilar, 'user_addresses', 'update')).toHaveLength(0)
  })

  it.each([
    ['shipping', 'is_default_shipping'],
    ['billing', 'is_default_billing'],
  ] as const)('%s: sıra = sahiplik, diğerlerinin %s bayrağını kaldır, bunu ata; döndürülen satır güncel', async (tur, bayrak) => {
    const guncel = { ...SATIR, [bayrak]: true }
    const db = sahteVeritabani({ yanit: sirali(basari({ id: 'a-1' }), basari(null), basari(guncel)) })
    expect(await varsayilanAdresYap(db.istemci, tur, 'a-1')).toEqual({ tur: 'tamam', adres: guncel })
    expect(db.cagrilar.map((k) => k.islem)).toEqual(['select', 'update', 'update'])
    expect(db.cagrilar[1]?.yuk).toEqual({ [bayrak]: false })
    expect(db.cagrilar[1]?.suzgecler).toContainEqual({ tur: 'neq', kolon: 'id', deger: 'a-1' })
    expect(db.cagrilar[2]?.yuk).toEqual({ [bayrak]: true })
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('kaldırma adımı hata verirse atama YAPILMAZ (iki varsayılan oluşmaz)', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari({ id: 'a-1' }), dbHatasi('XX000', 500)) })
    expect(await varsayilanAdresYap(db.istemci, 'shipping', 'a-1')).toEqual(HATA('veri_hatasi'))
    expect(bulHepsi(db.cagrilar, 'user_addresses', 'update')).toHaveLength(1)
  })

  it('atama satırı dönmezse bulunamadi; boş id ve oturum yok', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari({ id: 'a-1' }), basari(null), basari(null)) })
    expect(await varsayilanAdresYap(db.istemci, 'billing', 'a-1')).toEqual(HATA('bulunamadi'))
    expect(await varsayilanAdresYap(sahteVeritabani().istemci, 'billing', '')).toEqual(HATA('gecersiz_girdi'))
    expect(await varsayilanAdresYap(sahteVeritabani({ kullanici: null }).istemci, 'billing', 'a-1')).toEqual(HATA('oturum_yok'))
  })
})

describe('adres.ts · mimari karar: üretim kodu kök src\'yi içe aktarmaz', () => {
  const yol = fileURLToPath(new URL('./adres.ts', import.meta.url))

  it('gerçek dosyada kök src içe aktarması yok; sabotajla KIRMIZI', () => {
    const kaynak = fs.readFileSync(yol, 'utf8')
    expect(kokIcAktarmalar(kaynak, yol)).toEqual([])
    expect(kokIcAktarmalar(`${kaynak}\nconst m = await import('../../../../src/lib/sozlesme/edgeSozlesmeleri')\n`, yol)).toEqual([
      '../../../../src/lib/sozlesme/edgeSozlesmeleri',
    ])
  })
})
