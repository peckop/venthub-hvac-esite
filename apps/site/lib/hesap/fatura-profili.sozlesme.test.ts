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
  type FaturaProfiliTuru,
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
  yukDegeri,
  type CagriKaydi,
  type SahteYanit,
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

  it('liste ÜST SINIRLIDIR: limit(100) (savunma amaçlı, güvenlik incelemesi #2970 a; STS-28 tavanı 20 profil)', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([])) })
    await faturaProfilleriniListele(db.istemci)
    expect(db.cagrilar[0]?.limit).toBe(100)
  })

  it('ÜLKE okunur: düzenleme formu kayıtlı değeri gösterir, sessizce TR yazmaz (güvenlik incelemesi #2970 b)', async () => {
    expect(FATURA_PROFILI_OKUNAN_KOLONLAR).toContain('country')
    const db = sahteVeritabani({ yanit: sirali(basari([])) })
    await faturaProfilleriniListele(db.istemci)
    expect(secilenKolonlar(db.cagrilar[0])).toContain('country')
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

  it('STS-82: adres alanları İSTEĞE BAĞLIDIR: verilmeyen ya da boş city, district, address_line null yazılır, ülke TR kalır; INSERT anahtarları yine şemayla birebir', async () => {
    for (const adres of [{}, { city: '', district: ' ', address_line: null }]) {
      const db = sahteVeritabani({ yanit: sirali(basari(BIREYSEL)) })
      const girdi = { profile_type: 'individual' as const, first_name: 'Ayşe', last_name: 'Kaya', tax_number: null, ...adres }
      expect(await faturaProfiliOlustur(db.istemci, girdi)).toEqual({ tur: 'tamam', profil: BIREYSEL })
      const insert = bul(db.cagrilar, 'user_invoice_profiles', 'insert')
      expect(insert?.yuk).toMatchObject({ city: null, district: null, address_line: null, country: 'TR', is_default: false, tax_number: null })
      expect(anahtarFarki(yukAnahtarlari(insert), HESAP_FATURA_PROFILI_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
    }
  })

  it('STS-82: verilen adres alanları kırpılarak yazılır', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(BIREYSEL)) })
    await faturaProfiliOlustur(db.istemci, { ...GIRDI_BIREYSEL, city: ' Ankara ', district: ' Çankaya', address_line: 'Yeni Sk. 2 ' })
    expect(bul(db.cagrilar, 'user_invoice_profiles', 'insert')?.yuk).toMatchObject({ city: 'Ankara', district: 'Çankaya', address_line: 'Yeni Sk. 2' })
  })

  it.each([
    ['bireyselde ad boş', { first_name: '' }],
    ['bireyselde soyad yok', { last_name: null }],
  ])('bireysel zorunlu alan (%s): gecersiz_girdi; ağa ve oturuma çıkılmaz', async (_ad, ek) => {
    const db = sahteVeritabani()
    expect(await faturaProfiliOlustur(db.istemci, { ...GIRDI_BIREYSEL, ...ek })).toEqual(HATA('gecersiz_girdi'))
    expect(db.cagrilar).toHaveLength(0)
    expect(db.oturum.cagri).toBe(0)
  })

  it.each([' ', '', null])('HB-44: bireyselde T.C. kimlik no %j boşsa kayıt YAZILIR ve tax_number null gider', async (bos) => {
    const db = sahteVeritabani({ yanit: sirali(basari(BIREYSEL)) })
    const sonuc = await faturaProfiliOlustur(db.istemci, { ...GIRDI_BIREYSEL, tax_number: bos })
    expect(sonuc.tur).toBe('tamam')
    expect(bul(db.cagrilar, 'user_invoice_profiles', 'insert')?.yuk).toMatchObject({ tax_number: null })
  })

  it.each([' ', '', null])('HB-44: kurumsalda vergi no %j boşsa gecersiz_girdi; ağa çıkılmaz', async (bos) => {
    const db = sahteVeritabani()
    expect(await faturaProfiliOlustur(db.istemci, { ...GIRDI_KURUMSAL, tax_number: bos })).toEqual(HATA('gecersiz_girdi'))
    expect(db.cagrilar).toHaveLength(0)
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
  it('HB-44: boş vergi no yalnız bireysel tür AÇIKÇA verilmişse geçer ve null yazılır; kurumsalda ve türsüz yamada reddedilir', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(BIREYSEL)) })
    expect((await faturaProfiliGuncelle(db.istemci, 'p-1', { profile_type: 'individual', tax_number: '' })).tur).toBe('tamam')
    expect(bul(db.cagrilar, 'user_invoice_profiles', 'update')?.yuk).toMatchObject({ tax_number: null })
    for (const yama of [{ profile_type: 'corporate' as const, tax_number: '' }, { tax_number: null }]) {
      const kapali = sahteVeritabani()
      expect(await faturaProfiliGuncelle(kapali.istemci, 'p-1', yama)).toEqual(HATA('gecersiz_girdi'))
      expect(kapali.cagrilar).toHaveLength(0)
    }
  })

  it('tür değiştiren yama vergi no vermezse reddedilir (satırdaki eski numara yeni türde kalmasın); türe uymayan biçim de reddedilir', async () => {
    const yamalar = [
      { profile_type: 'corporate' as const, company_name: 'Acme Ltd.' },
      { profile_type: 'individual' as const, first_name: 'Ayşe', last_name: 'Kaya' },
      { profile_type: 'individual' as const, tax_number: '1234567890' },
      { profile_type: 'corporate' as const, tax_number: '12345' },
    ]
    for (const yama of yamalar) {
      const db = sahteVeritabani()
      expect(await faturaProfiliGuncelle(db.istemci, 'p-1', yama)).toEqual(HATA('gecersiz_girdi'))
      expect(db.cagrilar).toHaveLength(0)
    }
  })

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
    await faturaProfiliGuncelle(a.istemci, 'p-1', { profile_type: 'corporate', tax_number: '1234567890', company_name: 'Acme Ltd.', first_name: 'x' })
    expect(bul(a.cagrilar, 'user_invoice_profiles', 'update')?.yuk).toEqual({
      profile_type: 'corporate',
      tax_number: '1234567890',
      company_name: 'Acme Ltd.',
      first_name: null,
      last_name: null,
    })
    const b = sahteVeritabani({ yanit: sirali(basari(BIREYSEL)) })
    await faturaProfiliGuncelle(b.istemci, 'p-1', { profile_type: 'individual', tax_number: '11111111111', first_name: 'Ayşe', last_name: 'Kaya', company_name: 'x' })
    expect(bul(b.cagrilar, 'user_invoice_profiles', 'update')?.yuk).toEqual({
      profile_type: 'individual',
      tax_number: '11111111111',
      first_name: 'Ayşe',
      last_name: 'Kaya',
      company_name: null,
    })
  })

  describe('tür yamada YOKSA ve ad alanlarından biri yamadaysa satırın mevcut türü okunur (STS-23)', () => {
    it('bireysel satır: firma adı girilse de null yazılır; okuma yalnız profile_type, id + user_id süzgeçli, tek satır', async () => {
      const guncel = { ...BIREYSEL, first_name: 'Ali' }
      const db = sahteVeritabani({ yanit: sirali(basari({ profile_type: 'individual' }), basari(guncel)) })
      expect(await faturaProfiliGuncelle(db.istemci, 'p-1', { first_name: 'Ali', company_name: 'Sızıntı A.Ş.' })).toEqual({ tur: 'tamam', profil: guncel })
      expect(db.cagrilar.map((k) => k.islem)).toEqual(['select', 'update'])
      const okuma = db.cagrilar[0]
      expect(okuma?.tablo).toBe('user_invoice_profiles')
      expect(okuma?.secim).toBe('profile_type')
      expect(okuma?.suzgecler).toEqual([
        { tur: 'eq', kolon: 'id', deger: 'p-1' },
        { tur: 'eq', kolon: 'user_id', deger: KULLANICI },
      ])
      expect(okuma?.tekil).toBe('maybeSingle')
      expect(db.cagrilar[1]?.yuk).toEqual({ first_name: 'Ali', company_name: null })
      expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
    })

    it('kurumsal satır: ad ve soyad girilse de null yazılır; firma adı taşınır', async () => {
      const db = sahteVeritabani({ yanit: sirali(basari({ profile_type: 'corporate' }), basari(KURUMSAL)) })
      await faturaProfiliGuncelle(db.istemci, 'p-2', { company_name: 'Acme Ltd.', first_name: 'Sızıntı', last_name: 'Sızıntı' })
      expect(bul(db.cagrilar, 'user_invoice_profiles', 'update')?.yuk).toEqual({ company_name: 'Acme Ltd.', first_name: null, last_name: null })
    })

    it('yalnız türe aykırı alan yamadaysa yama onu null yapar (bireysel satıra yalnız firma adı)', async () => {
      const db = sahteVeritabani({ yanit: sirali(basari({ profile_type: 'individual' }), basari(BIREYSEL)) })
      await faturaProfiliGuncelle(db.istemci, 'p-1', { company_name: 'Sızıntı A.Ş.' })
      expect(bul(db.cagrilar, 'user_invoice_profiles', 'update')?.yuk).toEqual({ company_name: null })
    })

    // Tek ad alanı bile okumayı tetikler (üç alanın her biri ayrı ölçülür); beklenen yükler elle çözülmüştür.
    const TEK_ALAN: Array<[string, string, Parameters<typeof faturaProfiliGuncelle>[2], Record<string, string | null>]> = [
      ['first_name', 'individual', { first_name: 'X' }, { first_name: 'X', company_name: null }],
      ['last_name', 'individual', { last_name: 'X' }, { last_name: 'X', company_name: null }],
      ['company_name', 'individual', { company_name: 'X' }, { company_name: null }],
      ['first_name', 'corporate', { first_name: 'X' }, { first_name: null, last_name: null }],
      ['last_name', 'corporate', { last_name: 'X' }, { last_name: null, first_name: null }],
      ['company_name', 'corporate', { company_name: 'X' }, { company_name: 'X', first_name: null, last_name: null }],
    ]
    it.each(TEK_ALAN)('yalnız %s yamada, satır %s: okunur ve türe uygun yük yazılır', async (_alan, tur, yama, beklenen) => {
      const db = sahteVeritabani({ yanit: sirali(basari({ profile_type: tur }), basari(BIREYSEL)) })
      await faturaProfiliGuncelle(db.istemci, 'p-1', yama)
      expect(db.cagrilar.map((k) => k.islem)).toEqual(['select', 'update'])
      expect(db.cagrilar[1]?.yuk).toEqual(beklenen)
    })

    const OKUMA_HATALARI: Array<[string, SahteYanit, keyof typeof HESAP_HATA_ANAHTARLARI]> = [
      ['ağ', agYaniti(), 'ag_hatasi'],
      ['yetki', dbHatasi('42501', 403), 'yetki_yok'],
      ['veri', dbHatasi('XX000', 500), 'veri_hatasi'],
    ]
    it.each(OKUMA_HATALARI)('okuma başarısız (%s): hata döner ve YAZMAYA geçilmez', async (_ad, yanit, kod) => {
      const db = sahteVeritabani({ yanit: sirali(yanit) })
      expect(await faturaProfiliGuncelle(db.istemci, 'p-1', { first_name: 'Ali' })).toEqual(HATA(kod))
      expect(db.cagrilar).toHaveLength(1)
      expect(bulHepsi(db.cagrilar, 'user_invoice_profiles', 'update')).toHaveLength(0)
    })

    it('okuma satır dönmezse (yok ya da RLS gizledi) bulunamadi; bilinmeyen tür değeri veri_hatasi; ikisinde de yazılmaz', async () => {
      const yok = sahteVeritabani({ yanit: sirali(basari(null)) })
      expect(await faturaProfiliGuncelle(yok.istemci, 'p-404', { first_name: 'Ali' })).toEqual(HATA('bulunamadi'))
      expect(bulHepsi(yok.cagrilar, 'user_invoice_profiles', 'update')).toHaveLength(0)
      const garip = sahteVeritabani({ yanit: sirali(basari({ profile_type: 'baska' })) })
      expect(await faturaProfiliGuncelle(garip.istemci, 'p-1', { first_name: 'Ali' })).toEqual(HATA('veri_hatasi'))
      expect(bulHepsi(garip.cagrilar, 'user_invoice_profiles', 'update')).toHaveLength(0)
    })

    it('oturum yoksa okumaya da çıkılmaz', async () => {
      const db = sahteVeritabani({ kullanici: null })
      expect(await faturaProfiliGuncelle(db.istemci, 'p-1', { first_name: 'Ali' })).toEqual(HATA('oturum_yok'))
      expect(db.cagrilar).toHaveLength(0)
    })

    it('gereksiz okuma yok: tür yamadaysa ya da ad alanı yamada değilse profile_type okunmaz', async () => {
      const turlu = sahteVeritabani({ yanit: sirali(basari(KURUMSAL)) })
      await faturaProfiliGuncelle(turlu.istemci, 'p-2', { profile_type: 'corporate', tax_number: '1234567890', company_name: 'Acme Ltd.' })
      expect(turlu.cagrilar.map((k) => k.islem)).toEqual(['update'])
      const sehir = sahteVeritabani({ yanit: sirali(basari(BIREYSEL)) })
      await faturaProfiliGuncelle(sehir.istemci, 'p-1', { city: 'Ankara', tax_office: 'X VD' })
      expect(sehir.cagrilar.map((k) => k.islem)).toEqual(['update'])
      const varsayilan = sahteVeritabani({ yanit: sirali(basari({ id: 'p-1' }), basari(null), basari({ ...BIREYSEL, is_default: true })) })
      await faturaProfiliGuncelle(varsayilan.istemci, 'p-1', { is_default: true })
      expect(varsayilan.cagrilar.some((k) => k.secim === 'profile_type')).toBe(false)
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
  ])('%s: gecersiz_girdi; ağa çıkılmaz', async (_ad, yama) => {
    const db = sahteVeritabani()
    expect(await faturaProfiliGuncelle(db.istemci, 'p-1', yama)).toEqual(HATA('gecersiz_girdi'))
    expect(db.cagrilar).toHaveLength(0)
  })

  it('STS-82: adres alanı yamada VERİLMEZSE dokunulmaz (kayıtlı adres korunur); boş ya da null verilirse null yazılır', async () => {
    const adressiz = sahteVeritabani({ yanit: sirali(basari(BIREYSEL)) })
    await faturaProfiliGuncelle(adressiz.istemci, 'p-1', { profile_type: 'individual', first_name: 'Ayşe', last_name: 'Kaya', tax_number: null })
    const yuk = bul(adressiz.cagrilar, 'user_invoice_profiles', 'update')?.yuk ?? {}
    for (const kolon of ['city', 'district', 'address_line', 'country', 'is_default']) expect(Object.keys(yuk), kolon).not.toContain(kolon)

    const bos = sahteVeritabani({ yanit: sirali(basari(BIREYSEL)) })
    await faturaProfiliGuncelle(bos.istemci, 'p-1', { city: '', district: ' ', address_line: null })
    expect(bul(bos.cagrilar, 'user_invoice_profiles', 'update')?.yuk).toEqual({ city: null, district: null, address_line: null })
  })

  it('boş id, oturum yok, ağ ve yetki hataları', async () => {
    expect(await faturaProfiliGuncelle(sahteVeritabani().istemci, '', { city: 'x' })).toEqual(HATA('gecersiz_girdi'))
    expect(await faturaProfiliGuncelle(sahteVeritabani({ kullanici: null }).istemci, 'p-1', { city: 'x' })).toEqual(HATA('oturum_yok'))
    expect(await faturaProfiliGuncelle(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci, 'p-1', { city: 'x' })).toEqual(HATA('ag_hatasi'))
    expect(await faturaProfiliGuncelle(sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) }).istemci, 'p-1', { city: 'x' })).toEqual(HATA('yetki_yok'))
  })
})

describe('TUTARLI PROFİL · dosya başındaki "HER ZAMAN" iddiası: ad alanlarını yazan her yol türe aykırı alanı null yazar (STS-23)', () => {
  // Üç alan da DOLU verilir: tutarsız yük ancak servis türe aykırı alanı kendisi boşaltırsa temiz çıkar.
  const HEPSI = { first_name: 'Ayşe', last_name: 'Kaya', company_name: 'Acme Ltd.' }
  const ORTAK = { tax_number: '1234567890', city: 'İstanbul', district: 'Kadıköy', address_line: 'Gül Sk. 1' }
  const YOLLAR: Array<[string, (tur: FaturaProfiliTuru) => Promise<CagriKaydi | undefined>]> = [
    [
      'oluştur',
      async (tur) => {
        const db = sahteVeritabani({ yanit: sirali(basari(BIREYSEL)) })
        await faturaProfiliOlustur(db.istemci, { profile_type: tur, ...HEPSI, ...ORTAK })
        return bul(db.cagrilar, 'user_invoice_profiles', 'insert')
      },
    ],
    [
      'güncelle, tür yamada',
      async (tur) => {
        const db = sahteVeritabani({ yanit: sirali(basari(BIREYSEL)) })
        await faturaProfiliGuncelle(db.istemci, 'p-1', { profile_type: tur, tax_number: '11111111111', ...HEPSI })
        return bul(db.cagrilar, 'user_invoice_profiles', 'update')
      },
    ],
    [
      'güncelle, tür yamada değil (satırın türü okunur)',
      async (tur) => {
        const db = sahteVeritabani({ yanit: sirali(basari({ profile_type: tur }), basari(BIREYSEL)) })
        await faturaProfiliGuncelle(db.istemci, 'p-1', { ...HEPSI })
        return bul(db.cagrilar, 'user_invoice_profiles', 'update')
      },
    ],
  ]
  const adAlanlari = (kayit: CagriKaydi | undefined) => [yukDegeri(kayit, 'first_name'), yukDegeri(kayit, 'last_name'), yukDegeri(kayit, 'company_name')]

  it.each(YOLLAR)('%s: bireyselde firma adı, kurumsalda ad ve soyad null', async (_ad, calistir) => {
    expect(adAlanlari(await calistir('individual'))).toEqual(['Ayşe', 'Kaya', null])
    expect(adAlanlari(await calistir('corporate'))).toEqual([null, null, 'Acme Ltd.'])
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
