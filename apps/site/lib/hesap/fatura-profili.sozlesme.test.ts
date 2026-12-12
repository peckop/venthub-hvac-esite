// @vitest-environment node
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import {
  anahtarFarki,
  HESAP_FATURA_PROFILI_GUNCELLENEN_KOLONLAR,
  HESAP_FATURA_PROFILI_OKUNAN_KOLONLAR,
  HESAP_FATURA_PROFILI_YAZILAN_KOLONLAR,
} from '../../../../src/lib/sozlesme/edgeSozlesmeleri'
import {
  FATURA_PROFILI_GUNCELLENEN_KOLONLAR,
  FATURA_PROFILI_OKUNAN_KOLONLAR,
  FATURA_PROFILI_YAZILAN_KOLONLAR,
  faturaProfiliGuncelle,
  faturaProfiliOlustur,
  faturaProfiliSil,
  faturaProfilleriniListele,
  varsayilanFaturaProfiliniGetir,
  varsayilanFaturaProfiliYap,
  type FaturaProfiliGirdisi,
} from './fatura-profili'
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
  type TabloYuzeyi,
} from './test-destek'

/**
 * INV-SOZLESME-HESABIM-2 (yeni site) · fatura bilgi profili servisi, YENİ AYAK (STS-7 PR-2, sözleşme 9).
 *
 * Eski ayak: src/__tests__/conformance/sozlesme-hesabim.test.ts. Bu dosya `fatura-profili.ts` çağrılarını çağrı izleyicisiyle
 * ORTAK ŞEMAYA bağlar (yüzey üretim sabitlerinden değil şemadan gelir). Profil, gerçek fatura belgesi (order_invoices) değildir.
 * Beklenen DEĞERLER elle çözülmüş örneklerdir; sözlük anahtarları ortak testte elle sabittir.
 */

const KULLANICI = 'u-1'
const TEMIZ = { eksik: [], fazla: [] }

const YUZEYLER: Record<string, TabloYuzeyi> = {
  user_invoice_profiles: {
    okunan: HESAP_FATURA_PROFILI_OKUNAN_KOLONLAR,
    yazilan: HESAP_FATURA_PROFILI_YAZILAN_KOLONLAR,
    guncellenen: HESAP_FATURA_PROFILI_GUNCELLENEN_KOLONLAR,
    silinebilir: true,
    kullaniciSuzgeci: true,
  },
}

const BIREYSEL = {
  id: 'p-1',
  profile_type: 'individual',
  first_name: 'Ayşe',
  last_name: 'Kaya',
  company_name: null,
  tax_number: '11111111111',
  tax_office: null,
  city: 'İstanbul',
  district: 'Kadıköy',
  address_line: 'Gül Sk. 1',
  is_default: false,
}

const KURUMSAL = {
  ...BIREYSEL,
  id: 'p-2',
  profile_type: 'corporate',
  first_name: null,
  last_name: null,
  company_name: 'Acme Ltd.',
  tax_number: '1234567890',
  tax_office: 'Kadıköy VD',
}

const GIRDI_BIREYSEL: FaturaProfiliGirdisi = {
  profile_type: 'individual',
  first_name: 'Ayşe',
  last_name: 'Kaya',
  tax_number: '11111111111',
  city: 'İstanbul',
  district: 'Kadıköy',
  address_line: 'Gül Sk. 1',
}

const GIRDI_KURUMSAL: FaturaProfiliGirdisi = {
  profile_type: 'corporate',
  company_name: 'Acme Ltd.',
  tax_number: '1234567890',
  tax_office: 'Kadıköy VD',
  city: 'İstanbul',
  district: 'Kadıköy',
  address_line: 'Gül Sk. 1',
}

const HATA = (kod: keyof typeof HESAP_HATA_ANAHTARLARI) => ({ tur: 'hata', kod, sozlukAnahtari: HESAP_HATA_ANAHTARLARI[kod] })

describe('INV-SOZLESME-HESABIM-2 (yeni site) · fatura profili: kolon listeleri ortak şemaya birebir uyar', () => {
  it('okunan, yazılan ve güncellenen listeler = HESAP_FATURA_PROFILI_* (iki yönde atanabilirlik dahil)', () => {
    expect(anahtarFarki(FATURA_PROFILI_OKUNAN_KOLONLAR, HESAP_FATURA_PROFILI_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(anahtarFarki(FATURA_PROFILI_YAZILAN_KOLONLAR, HESAP_FATURA_PROFILI_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
    expect(anahtarFarki(FATURA_PROFILI_GUNCELLENEN_KOLONLAR, HESAP_FATURA_PROFILI_GUNCELLENEN_KOLONLAR)).toEqual(TEMIZ)
    const ileri: (typeof FATURA_PROFILI_YAZILAN_KOLONLAR)[number][] = [...HESAP_FATURA_PROFILI_YAZILAN_KOLONLAR]
    const geri: (typeof HESAP_FATURA_PROFILI_YAZILAN_KOLONLAR)[number][] = [...FATURA_PROFILI_YAZILAN_KOLONLAR]
    expect(ileri).toEqual(geri)
  })

  it('sabotaj: kolon düşerse ya da tenant_id eklenirse ölçüt KIRMIZI', () => {
    expect(anahtarFarki(FATURA_PROFILI_YAZILAN_KOLONLAR.filter((k) => k !== 'tax_number'), HESAP_FATURA_PROFILI_YAZILAN_KOLONLAR).eksik).toEqual(['tax_number'])
    expect(anahtarFarki([...FATURA_PROFILI_OKUNAN_KOLONLAR, 'tenant_id'], HESAP_FATURA_PROFILI_OKUNAN_KOLONLAR).fazla).toEqual(['tenant_id'])
  })
})

describe('faturaProfilleriniListele', () => {
  it('şemadaki kolonları seçer, kullanıcı süzgeci koyar, varsayılan önce sıralar; yazma yok', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([BIREYSEL, KURUMSAL])) })
    expect(await faturaProfilleriniListele(db.istemci)).toEqual({ tur: 'tamam', profiller: [BIREYSEL, KURUMSAL] })
    const cagri = db.cagrilar[0]
    expect(db.cagrilar).toHaveLength(1)
    expect(cagri?.tablo).toBe('user_invoice_profiles')
    expect(anahtarFarki(secilenKolonlar(cagri), HESAP_FATURA_PROFILI_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(cagri?.suzgecler).toEqual([{ tur: 'eq', kolon: 'user_id', deger: KULLANICI }])
    expect(cagri?.siralar).toEqual([
      { kolon: 'is_default', artan: false },
      { kolon: 'created_at', artan: false },
    ])
    for (const sira of cagri?.siralar ?? []) expect(tipKolonlari('user_invoice_profiles', 'Row')).toContain(sira.kolon)
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('boş veri hata DEĞİL; oturum yok → oturum_yok ve tabloya dokunulmaz', async () => {
    expect(await faturaProfilleriniListele(sahteVeritabani({ yanit: sirali(basari(null)) }).istemci)).toEqual({ tur: 'tamam', profiller: [] })
    const db = sahteVeritabani({ kullanici: null })
    expect(await faturaProfilleriniListele(db.istemci)).toEqual(HATA('oturum_yok'))
    expect(db.cagrilar).toHaveLength(0)
  })

  it('tablo yok hatası (PGRST205) sessizce boş listeye ÇEVRİLMEZ: veri_hatasi (eski servis yutuyordu)', async () => {
    const sonuc = await faturaProfilleriniListele(sahteVeritabani({ yanit: sirali(dbHatasi('PGRST205', 404)) }).istemci)
    expect(sonuc).toEqual(HATA('veri_hatasi'))
  })

  it('hata yolları: ağ, yetki; kişisel veri sızmaz', async () => {
    const ag = await faturaProfilleriniListele(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci)
    const yetki = await faturaProfilleriniListele(sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) }).istemci)
    expect([ag, yetki]).toEqual([HATA('ag_hatasi'), HATA('yetki_yok')])
    expect(JSON.stringify([ag, yetki])).not.toMatch(/ayse|ECONNREFUSED/)
  })
})

describe('varsayilanFaturaProfiliniGetir', () => {
  it('varsayılan satırı süzer (user_id + is_default), en son güncelleneni tek satırla alır; satır yoksa profil null', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([{ ...BIREYSEL, is_default: true }])) })
    expect(await varsayilanFaturaProfiliniGetir(db.istemci)).toEqual({ tur: 'tamam', profil: { ...BIREYSEL, is_default: true } })
    const cagri = db.cagrilar[0]
    expect(cagri?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'user_id', deger: KULLANICI },
      { tur: 'eq', kolon: 'is_default', deger: true },
    ])
    expect(cagri?.siralar).toEqual([{ kolon: 'updated_at', artan: false }])
    expect(cagri?.limit).toBe(1)
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
    expect(await varsayilanFaturaProfiliniGetir(sahteVeritabani({ yanit: sirali(basari([])) }).istemci)).toEqual({ tur: 'tamam', profil: null })
    expect(await varsayilanFaturaProfiliniGetir(sahteVeritabani({ yanit: sirali(basari(null)) }).istemci)).toEqual({ tur: 'tamam', profil: null })
  })

  it('oturum yok ve hata yolları', async () => {
    expect(await varsayilanFaturaProfiliniGetir(sahteVeritabani({ kullanici: null }).istemci)).toEqual(HATA('oturum_yok'))
    expect(await varsayilanFaturaProfiliniGetir(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci)).toEqual(HATA('ag_hatasi'))
    expect(await varsayilanFaturaProfiliniGetir(sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) }).istemci)).toEqual(HATA('yetki_yok'))
  })
})

describe('faturaProfiliOlustur', () => {
  it('bireysel: INSERT yükü şemadaki YAZILAN kolonlarla birebir ve elle çözülmüş örnekle aynı; kurumsal alanlar null', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(BIREYSEL)) })
    expect(await faturaProfiliOlustur(db.istemci, GIRDI_BIREYSEL)).toEqual({ tur: 'tamam', profil: BIREYSEL })
    const insert = bul(db.cagrilar, 'user_invoice_profiles', 'insert')
    expect(anahtarFarki(yukAnahtarlari(insert), HESAP_FATURA_PROFILI_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
    expect(insert?.yuk).toEqual({
      user_id: 'u-1',
      profile_type: 'individual',
      first_name: 'Ayşe',
      last_name: 'Kaya',
      company_name: null,
      tax_number: '11111111111',
      tax_office: null,
      city: 'İstanbul',
      district: 'Kadıköy',
      address_line: 'Gül Sk. 1',
      is_default: false,
      country: 'TR',
    })
    expect(anahtarFarki(secilenKolonlar(insert), HESAP_FATURA_PROFILI_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('kurumsal: ad ve soyad girilmiş olsa da null yazılır (tutarsız profil yazılamaz); firma adı taşınır', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(KURUMSAL)) })
    await faturaProfiliOlustur(db.istemci, { ...GIRDI_KURUMSAL, first_name: 'Sızıntı', last_name: 'Sızıntı' })
    expect(bul(db.cagrilar, 'user_invoice_profiles', 'insert')?.yuk).toMatchObject({
      profile_type: 'corporate',
      first_name: null,
      last_name: null,
      company_name: 'Acme Ltd.',
      tax_office: 'Kadıköy VD',
    })
  })

  it('bireysel: firma adı girilmiş olsa da null yazılır', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(BIREYSEL)) })
    await faturaProfiliOlustur(db.istemci, { ...GIRDI_BIREYSEL, company_name: 'Sızıntı A.Ş.' })
    expect(bul(db.cagrilar, 'user_invoice_profiles', 'insert')?.yuk).toMatchObject({ company_name: null, first_name: 'Ayşe' })
  })

  it('çağıran user_id/tenant_id/id göndermeye çalışsa da yüke girmez (kimlik oturumdan)', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(BIREYSEL)) })
    const kotu = { ...GIRDI_BIREYSEL, user_id: 'baska', tenant_id: 't-9', id: 'x' } as unknown as FaturaProfiliGirdisi
    await faturaProfiliOlustur(db.istemci, kotu)
    const insert = bul(db.cagrilar, 'user_invoice_profiles', 'insert')
    expect(insert?.yuk).toMatchObject({ user_id: 'u-1' })
    expect(yukAnahtarlari(insert)).not.toContain('tenant_id')
    expect(yukAnahtarlari(insert)).not.toContain('id')
  })

  it('varsayılan istenirse INSERT is_default:false yazar; sonra sahiplik, kaldırma, atama sıralıdır ve döndürülen satır güncel', async () => {
    const guncel = { ...BIREYSEL, is_default: true }
    const db = sahteVeritabani({ yanit: sirali(basari(BIREYSEL), basari({ id: 'p-1' }), basari(null), basari(guncel)) })
    expect(await faturaProfiliOlustur(db.istemci, { ...GIRDI_BIREYSEL, is_default: true })).toEqual({ tur: 'tamam', profil: guncel })
    expect(db.cagrilar.map((k) => k.islem)).toEqual(['insert', 'select', 'update', 'update'])
    expect(db.cagrilar[0]?.yuk).toMatchObject({ is_default: false })
    expect(db.cagrilar[2]?.yuk).toEqual({ is_default: false })
    expect(db.cagrilar[2]?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'user_id', deger: KULLANICI },
      { tur: 'eq', kolon: 'is_default', deger: true },
      { tur: 'neq', kolon: 'id', deger: 'p-1' },
    ])
    expect(db.cagrilar[3]?.yuk).toEqual({ is_default: true })
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it.each([
    ['vergi/TC no boş', { tax_number: ' ' }],
    ['şehir boş', { city: '' }],
    ['ilçe boş', { district: ' ' }],
    ['adres satırı boş', { address_line: '' }],
    ['bireyselde ad boş', { first_name: '' }],
    ['bireyselde soyad yok', { last_name: null }],
  ])('bireysel zorunlu alan (%s): gecersiz_girdi; ağa ve oturuma çıkılmaz', async (_ad, ek) => {
    const db = sahteVeritabani()
    expect(await faturaProfiliOlustur(db.istemci, { ...GIRDI_BIREYSEL, ...ek })).toEqual(HATA('gecersiz_girdi'))
    expect(db.cagrilar).toHaveLength(0)
    expect(db.oturum.cagri).toBe(0)
  })

  it('kurumsalda firma adı boş: gecersiz_girdi', async () => {
    expect(await faturaProfiliOlustur(sahteVeritabani().istemci, { ...GIRDI_KURUMSAL, company_name: '  ' })).toEqual(HATA('gecersiz_girdi'))
  })

  it('oturum yok, yetki reddi, satır dönmedi, ağ: hata yolları', async () => {
    expect(await faturaProfiliOlustur(sahteVeritabani({ kullanici: null }).istemci, GIRDI_BIREYSEL)).toEqual(HATA('oturum_yok'))
    expect(await faturaProfiliOlustur(sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) }).istemci, GIRDI_BIREYSEL)).toEqual(HATA('yetki_yok'))
    expect(await faturaProfiliOlustur(sahteVeritabani({ yanit: sirali(basari(null)) }).istemci, GIRDI_BIREYSEL)).toEqual(HATA('veri_hatasi'))
    expect(await faturaProfiliOlustur(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci, GIRDI_BIREYSEL)).toEqual(HATA('ag_hatasi'))
  })
})

describe('faturaProfiliGuncelle', () => {
  it('yama yalnız GUNCELLENEN kolonlardan oluşur; user_id/tenant_id/id yamaya girmez; süzgeç id + user_id', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari({ ...BIREYSEL, city: 'Ankara' })) })
    const kotu = { city: 'Ankara', user_id: 'baska', tenant_id: 't-9', id: 'x' } as unknown as Parameters<typeof faturaProfiliGuncelle>[2]
    expect(await faturaProfiliGuncelle(db.istemci, 'p-1', kotu)).toEqual({ tur: 'tamam', profil: { ...BIREYSEL, city: 'Ankara' } })
    const update = bul(db.cagrilar, 'user_invoice_profiles', 'update')
    expect(update?.yuk).toEqual({ city: 'Ankara' })
    expect(update?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'id', deger: 'p-1' },
      { tur: 'eq', kolon: 'user_id', deger: KULLANICI },
    ])
    expect(update?.tekil).toBe('maybeSingle')
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('tür kurumsala çevrilirse bireysel alanlar null, bireysele çevrilirse firma adı null yazılır (tutarlı profil)', async () => {
    const a = sahteVeritabani({ yanit: sirali(basari(KURUMSAL)) })
    await faturaProfiliGuncelle(a.istemci, 'p-1', { profile_type: 'corporate', company_name: 'Acme Ltd.', first_name: 'x' })
    expect(bul(a.cagrilar, 'user_invoice_profiles', 'update')?.yuk).toEqual({
      profile_type: 'corporate',
      company_name: 'Acme Ltd.',
      first_name: null,
      last_name: null,
    })
    const b = sahteVeritabani({ yanit: sirali(basari(BIREYSEL)) })
    await faturaProfiliGuncelle(b.istemci, 'p-1', { profile_type: 'individual', first_name: 'Ayşe', last_name: 'Kaya', company_name: 'x' })
    expect(bul(b.cagrilar, 'user_invoice_profiles', 'update')?.yuk).toEqual({
      profile_type: 'individual',
      first_name: 'Ayşe',
      last_name: 'Kaya',
      company_name: null,
    })
  })

  it('tüm güncellenebilir alanlar yamaya girer; anahtarlar GUNCELLENEN ile aynı', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(BIREYSEL)) })
    await faturaProfiliGuncelle(db.istemci, 'p-1', {
      profile_type: 'individual',
      first_name: 'Ali',
      last_name: 'Veli',
      tax_number: '22222222222',
      tax_office: 'X VD',
      city: 'Ankara',
      district: 'Çankaya',
      address_line: 'Yeni Sk. 2',
      country: 'TR',
      is_default: false,
    })
    const yama = bul(db.cagrilar, 'user_invoice_profiles', 'update')?.yuk
    expect(anahtarFarki(Object.keys(yama ?? {}), HESAP_FATURA_PROFILI_GUNCELLENEN_KOLONLAR)).toEqual(TEMIZ)
    expect(yama).toMatchObject({ company_name: null, is_default: false })
  })

  it('satır yoksa ya da RLS gizlerse bulunamadi; varsayılan true yamaya girmez, sonra sıralı kaldır-ata', async () => {
    expect(await faturaProfiliGuncelle(sahteVeritabani({ yanit: sirali(basari(null)) }).istemci, 'p-404', { city: 'x' })).toEqual(HATA('bulunamadi'))
    const guncel = { ...BIREYSEL, city: 'Ankara', is_default: true }
    const db = sahteVeritabani({ yanit: sirali(basari({ ...BIREYSEL, city: 'Ankara' }), basari({ id: 'p-1' }), basari(null), basari(guncel)) })
    expect(await faturaProfiliGuncelle(db.istemci, 'p-1', { city: 'Ankara', is_default: true })).toEqual({ tur: 'tamam', profil: guncel })
    expect(db.cagrilar[0]?.yuk).toEqual({ city: 'Ankara' })
    expect(db.cagrilar.map((k) => k.islem)).toEqual(['update', 'select', 'update', 'update'])
  })

  it.each([
    ['boş yama', {}],
    ['vergi no boşaltılıyor', { tax_number: ' ' }],
    ['şehir boşaltılıyor', { city: '' }],
    ['ilçe boşaltılıyor', { district: '' }],
    ['adres satırı boşaltılıyor', { address_line: ' ' }],
  ])('%s: gecersiz_girdi; ağa çıkılmaz', async (_ad, yama) => {
    const db = sahteVeritabani()
    expect(await faturaProfiliGuncelle(db.istemci, 'p-1', yama)).toEqual(HATA('gecersiz_girdi'))
    expect(db.cagrilar).toHaveLength(0)
  })

  it('boş id, oturum yok, ağ ve yetki hataları', async () => {
    expect(await faturaProfiliGuncelle(sahteVeritabani().istemci, '', { city: 'x' })).toEqual(HATA('gecersiz_girdi'))
    expect(await faturaProfiliGuncelle(sahteVeritabani({ kullanici: null }).istemci, 'p-1', { city: 'x' })).toEqual(HATA('oturum_yok'))
    expect(await faturaProfiliGuncelle(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci, 'p-1', { city: 'x' })).toEqual(HATA('ag_hatasi'))
    expect(await faturaProfiliGuncelle(sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) }).istemci, 'p-1', { city: 'x' })).toEqual(HATA('yetki_yok'))
  })
})

describe('faturaProfiliSil', () => {
  it('silinen satır dönerse tamam; süzgeç id + user_id; satır yoksa bulunamadi; boş id / oturum yok / ağ / yetki', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([{ id: 'p-1' }])) })
    expect(await faturaProfiliSil(db.istemci, 'p-1')).toEqual({ tur: 'tamam' })
    expect(bul(db.cagrilar, 'user_invoice_profiles', 'delete')?.suzgecler).toEqual([
      { tur: 'eq', kolon: 'id', deger: 'p-1' },
      { tur: 'eq', kolon: 'user_id', deger: KULLANICI },
    ])
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
    expect(await faturaProfiliSil(sahteVeritabani({ yanit: sirali(basari([])) }).istemci, 'p-1')).toEqual(HATA('bulunamadi'))
    expect(await faturaProfiliSil(sahteVeritabani().istemci, ' ')).toEqual(HATA('gecersiz_girdi'))
    expect(await faturaProfiliSil(sahteVeritabani({ kullanici: null }).istemci, 'p-1')).toEqual(HATA('oturum_yok'))
    expect(await faturaProfiliSil(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci, 'p-1')).toEqual(HATA('ag_hatasi'))
    expect(await faturaProfiliSil(sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) }).istemci, 'p-1')).toEqual(HATA('yetki_yok'))
  })
})

describe('varsayilanFaturaProfiliYap', () => {
  it('önce sahiplik; bulunamazsa varsayılan HİÇ kaldırılmaz', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(null)) })
    expect(await varsayilanFaturaProfiliYap(db.istemci, 'p-404')).toEqual(HATA('bulunamadi'))
    expect(bulHepsi(db.cagrilar, 'user_invoice_profiles', 'update')).toHaveLength(0)
  })

  it('sıra = sahiplik, diğerlerinin is_default bayrağını kaldır, bunu ata; döndürülen satır güncel', async () => {
    const guncel = { ...BIREYSEL, is_default: true }
    const db = sahteVeritabani({ yanit: sirali(basari({ id: 'p-1' }), basari(null), basari(guncel)) })
    expect(await varsayilanFaturaProfiliYap(db.istemci, 'p-1')).toEqual({ tur: 'tamam', profil: guncel })
    expect(db.cagrilar.map((k) => k.islem)).toEqual(['select', 'update', 'update'])
    expect(db.cagrilar[1]?.suzgecler).toContainEqual({ tur: 'neq', kolon: 'id', deger: 'p-1' })
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('kaldırma hata verirse atama yapılmaz; boş id; oturum yok', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari({ id: 'p-1' }), dbHatasi('XX000', 500)) })
    expect(await varsayilanFaturaProfiliYap(db.istemci, 'p-1')).toEqual(HATA('veri_hatasi'))
    expect(bulHepsi(db.cagrilar, 'user_invoice_profiles', 'update')).toHaveLength(1)
    expect(await varsayilanFaturaProfiliYap(sahteVeritabani().istemci, '')).toEqual(HATA('gecersiz_girdi'))
    expect(await varsayilanFaturaProfiliYap(sahteVeritabani({ kullanici: null }).istemci, 'p-1')).toEqual(HATA('oturum_yok'))
  })
})

describe('fatura-profili.ts · mimari karar: üretim kodu kök src\'yi içe aktarmaz', () => {
  const yol = fileURLToPath(new URL('./fatura-profili.ts', import.meta.url))

  it('gerçek dosyada kök src içe aktarması yok; sabotajla KIRMIZI', () => {
    const kaynak = fs.readFileSync(yol, 'utf8')
    expect(kokIcAktarmalar(kaynak, yol)).toEqual([])
    expect(kokIcAktarmalar(`${kaynak}\nconst m = require('../../../../src/lib/sozlesme/edgeSozlesmeleri')\n`, yol)).toEqual([
      '../../../../src/lib/sozlesme/edgeSozlesmeleri',
    ])
  })
})
