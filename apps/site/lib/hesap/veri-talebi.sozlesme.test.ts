// @vitest-environment node
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it, vi } from 'vitest'

import {
  anahtarFarki,
  HESAP_VERI_TALEBI_DURUMLARI,
  HESAP_VERI_TALEBI_OKUNAN_KOLONLAR,
  HESAP_VERI_TALEBI_TURLERI,
  HESAP_VERI_TALEBI_YAZILAN_KOLONLAR,
} from '../../../../src/lib/sozlesme/edgeSozlesmeleri'
import { kokIcAktarmalar } from './mimari-bekci'
import { HESAP_HATA_ANAHTARLARI } from './ortak'
import {
  agYaniti,
  basari,
  bul,
  dbHatasi,
  SIZINTI_METNI,
  sahteVeritabani,
  secilenKolonlar,
  semaIhlalleri,
  sirali,
  tipKolonlari,
  yukAnahtarlari,
  type TabloYuzeyi,
} from './test-destek'
import {
  VERI_TALEBI_DURUMLARI,
  VERI_TALEBI_OKUNAN_KOLONLAR,
  VERI_TALEBI_TURLERI,
  VERI_TALEBI_YAZILAN_KOLONLAR,
  veriTalebiOlustur,
  veriTalepleriniListele,
  type VeriTalebiTuru,
} from './veri-talebi'

/**
 * INV-SOZLESME-HESABIM-2 (yeni site) · KVKK veri talebi servisi, YENİ AYAK (STS-7 PR-2, sözleşme 9).
 *
 * Eski ayak: src/__tests__/conformance/sozlesme-hesabim.test.ts. Müşteri KENDİ talebini açar ve izler: INSERT yalnız üç kolon
 * yazar (`applicant_email`, `request_type`, `user_id`); süreç alanlarını (durum, son tarih, sonuç, kimlik doğrulama damgası...)
 * `p_dsr_insert` politikası DB varsayılanına sabitler ve istemci yazamaz. `applicant_email` JWT e-postasına eşit olmak zorundadır:
 * servis e-postayı ÇAĞIRANDAN değil oturumdan alır (başkası adına talep açılamaz).
 *
 * KİŞİSEL VERİ: bu yüzeyde e-posta ve kimlik dolaşır. Hata sonuçları yalnız `{ tur, kod, sozlukAnahtari }` taşır; veritabanı mesajı,
 * ayrıntısı, e-posta ve kimlik sonuca ve konsola ASLA girmez (testte sızıntı metni mesaja ve ayrıntıya gömülür ve sonuçta aranır).
 */

const KULLANICI = 'u-1'
const EPOSTA = 'ayse@example.com'
const TEMIZ = { eksik: [], fazla: [] }
const YUZEYLER: Record<string, TabloYuzeyi> = {
  // Müşteri yüzeyi: yalnız okuma ve INSERT; güncelleme/silme YOK (talebi yalnız yönetici ilerletir).
  data_subject_requests: { okunan: HESAP_VERI_TALEBI_OKUNAN_KOLONLAR, yazilan: HESAP_VERI_TALEBI_YAZILAN_KOLONLAR, kullaniciSuzgeci: true },
}

const TALEP = {
  id: 'd-1',
  request_type: 'access',
  status: 'received',
  received_at: '2026-12-01T09:00:00Z',
  due_at: '2026-12-31T09:00:00Z',
  completed_at: null,
  outcome: null,
  retained_data_note: null,
}
const HATA = (kod: keyof typeof HESAP_HATA_ANAHTARLARI) => ({ tur: 'hata', kod, sozlukAnahtari: HESAP_HATA_ANAHTARLARI[kod] })

describe('INV-SOZLESME-HESABIM-2 (yeni site) · veri talebi: listeler ortak şemaya birebir uyar', () => {
  it('okunan, yazılan, tür ve durum listeleri = HESAP_VERI_TALEBI_* (iki yönde atanabilirlik dahil)', () => {
    expect(anahtarFarki(VERI_TALEBI_OKUNAN_KOLONLAR, HESAP_VERI_TALEBI_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(anahtarFarki(VERI_TALEBI_YAZILAN_KOLONLAR, HESAP_VERI_TALEBI_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
    expect(anahtarFarki(VERI_TALEBI_TURLERI, HESAP_VERI_TALEBI_TURLERI)).toEqual(TEMIZ)
    expect(anahtarFarki(VERI_TALEBI_DURUMLARI, HESAP_VERI_TALEBI_DURUMLARI)).toEqual(TEMIZ)
    const ileri: VeriTalebiTuru[] = [...HESAP_VERI_TALEBI_TURLERI]
    const geri: (typeof HESAP_VERI_TALEBI_TURLERI)[number][] = [...VERI_TALEBI_TURLERI]
    expect(ileri).toEqual(geri)
  })

  it('okunan listede kişisel/yönetici kolon yok: applicant_email, user_id, handled_by, tenant_id, identity_verified_at', () => {
    expect(VERI_TALEBI_OKUNAN_KOLONLAR.filter((k) => ['applicant_email', 'user_id', 'handled_by', 'tenant_id', 'identity_verified_at'].includes(k))).toEqual([])
  })

  it('sabotaj: süreç alanı yazılan listeye girerse ya da tür düşerse ölçüt KIRMIZI', () => {
    expect(anahtarFarki([...VERI_TALEBI_YAZILAN_KOLONLAR, 'status'], HESAP_VERI_TALEBI_YAZILAN_KOLONLAR).fazla).toEqual(['status'])
    expect(anahtarFarki(VERI_TALEBI_TURLERI.filter((t) => t !== 'erasure'), HESAP_VERI_TALEBI_TURLERI).eksik).toEqual(['erasure'])
  })
})

describe('veriTalepleriniListele', () => {
  it('yalnız şemadaki kolonları seçer, kullanıcı süzgeci koyar, son tarihe göre sıralar; yazma yok', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari([TALEP])) })
    expect(await veriTalepleriniListele(db.istemci)).toEqual({ tur: 'tamam', talepler: [TALEP] })
    const cagri = db.cagrilar[0]
    expect(db.cagrilar).toHaveLength(1)
    expect(cagri?.tablo).toBe('data_subject_requests')
    expect(anahtarFarki(secilenKolonlar(cagri), HESAP_VERI_TALEBI_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(cagri?.suzgecler).toEqual([{ tur: 'eq', kolon: 'user_id', deger: KULLANICI }])
    expect(cagri?.siralar).toEqual([{ kolon: 'due_at', artan: true }])
    for (const sira of cagri?.siralar ?? []) expect(tipKolonlari('data_subject_requests', 'Row')).toContain(sira.kolon)
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('boş veri hata DEĞİL: boş liste ("talebim yok" geçerli bir durumdur)', async () => {
    expect(await veriTalepleriniListele(sahteVeritabani({ yanit: sirali(basari([])) }).istemci)).toEqual({ tur: 'tamam', talepler: [] })
    expect(await veriTalepleriniListele(sahteVeritabani({ yanit: sirali(basari(null)) }).istemci)).toEqual({ tur: 'tamam', talepler: [] })
  })

  it('oturum yok: oturum_yok ve tabloya dokunulmaz; yetki ve ağ hataları', async () => {
    const db = sahteVeritabani({ kullanici: null })
    expect(await veriTalepleriniListele(db.istemci)).toEqual(HATA('oturum_yok'))
    expect(db.cagrilar).toHaveLength(0)
    expect(await veriTalepleriniListele(sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) }).istemci)).toEqual(HATA('yetki_yok'))
    expect(await veriTalepleriniListele(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci)).toEqual(HATA('ag_hatasi'))
  })
})

describe('veriTalebiOlustur', () => {
  it('INSERT yükü yalnız üç kolon: e-posta ve kimlik OTURUMDAN, tür çağırandan; elle çözülmüş örnekle aynı', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(TALEP)) })
    expect(await veriTalebiOlustur(db.istemci, 'access')).toEqual({ tur: 'tamam', talep: TALEP })
    const insert = bul(db.cagrilar, 'data_subject_requests', 'insert')
    expect(anahtarFarki(yukAnahtarlari(insert), HESAP_VERI_TALEBI_YAZILAN_KOLONLAR)).toEqual(TEMIZ)
    expect(insert?.yuk).toEqual({ applicant_email: EPOSTA, request_type: 'access', user_id: KULLANICI })
    expect(anahtarFarki(secilenKolonlar(insert), HESAP_VERI_TALEBI_OKUNAN_KOLONLAR)).toEqual(TEMIZ)
    expect(insert?.tekil).toBe('single')
    expect(semaIhlalleri(db.cagrilar, YUZEYLER, KULLANICI)).toEqual([])
  })

  it('başarı sonucu başvuranın e-postasını ve kullanıcı kimliğini TAŞIMAZ', async () => {
    const sonuc = await veriTalebiOlustur(sahteVeritabani({ yanit: sirali(basari(TALEP)) }).istemci, 'erasure')
    expect(JSON.stringify(sonuc)).not.toContain(EPOSTA)
    expect(JSON.stringify(sonuc)).not.toContain('user_id')
  })

  it.each(VERI_TALEBI_TURLERI)('her sözlük türü kabul edilir ve aynen yazılır: %s', async (tur) => {
    const db = sahteVeritabani({ yanit: sirali(basari({ ...TALEP, request_type: tur })) })
    expect((await veriTalebiOlustur(db.istemci, tur)).tur).toBe('tamam')
    expect(Reflect.get(bul(db.cagrilar, 'data_subject_requests', 'insert')?.yuk ?? {}, 'request_type')).toBe(tur)
  })

  it.each([['sözlükte olmayan tür', 'sil-hepsini'], ['boş', ''], ['büyük harf', 'ACCESS']])('%s: gecersiz_girdi; ağa ve oturuma çıkılmaz', async (_ad, tur) => {
    const db = sahteVeritabani()
    expect(await veriTalebiOlustur(db.istemci, tur as VeriTalebiTuru)).toEqual(HATA('gecersiz_girdi'))
    expect(db.cagrilar).toHaveLength(0)
    expect(db.oturum.cagri).toBe(0)
  })

  it('süreç alanları (durum, son tarih, sonuç, kimlik damgası...) hiçbir yolda yüke girmez; ekstra argüman yok sayılır', async () => {
    const db = sahteVeritabani({ yanit: sirali(basari(TALEP)) })
    // Çağıran fazladan alan vermeye çalışsa da imza yalnız `tur` alır; yük sabit üç anahtardır.
    await (veriTalebiOlustur as (s: typeof db.istemci, t: VeriTalebiTuru, ek: unknown) => Promise<unknown>)(db.istemci, 'access', {
      status: 'completed',
      applicant_email: 'baskasi@example.com',
      user_id: 'baska',
    })
    const insert = bul(db.cagrilar, 'data_subject_requests', 'insert')
    expect(insert?.yuk).toEqual({ applicant_email: EPOSTA, request_type: 'access', user_id: KULLANICI })
  })

  it('oturumdaki kullanıcının e-postası yoksa (telefonla girişli hesap) yetki_yok: DB e-posta eşitliği şart koşar, yazma denenmez', async () => {
    const db = sahteVeritabani({ kullanici: { id: 'u-9' } })
    expect(await veriTalebiOlustur(db.istemci, 'access')).toEqual(HATA('yetki_yok'))
    expect(db.cagrilar).toHaveLength(0)
  })

  it('oturum yok → oturum_yok; INSERT reddi (RLS 42501) → yetki_yok; satır dönmedi → veri_hatasi; ağ → ag_hatasi', async () => {
    const a = sahteVeritabani({ kullanici: null })
    expect(await veriTalebiOlustur(a.istemci, 'access')).toEqual(HATA('oturum_yok'))
    expect(a.cagrilar).toHaveLength(0)
    expect(await veriTalebiOlustur(sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) }).istemci, 'access')).toEqual(HATA('yetki_yok'))
    expect(await veriTalebiOlustur(sahteVeritabani({ yanit: sirali(basari(null)) }).istemci, 'access')).toEqual(HATA('veri_hatasi'))
    expect(await veriTalebiOlustur(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci, 'access')).toEqual(HATA('ag_hatasi'))
  })
})

describe('KVKK: kişisel veri hata metnine ve günlüğe sızmaz', () => {

  const SENARYOLAR: Array<[string, () => Promise<unknown>]> = [
    ['liste: DB hatası', () => veriTalepleriniListele(sahteVeritabani({ yanit: sirali(dbHatasi('XX000', 500)) }).istemci)],
    ['liste: RLS reddi', () => veriTalepleriniListele(sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) }).istemci)],
    ['liste: ağ hatası', () => veriTalepleriniListele(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci)],
    [
      'liste: sorgu fırlatır',
      () =>
        veriTalepleriniListele(
          sahteVeritabani({
            yanit: () => {
              throw new Error(SIZINTI_METNI)
            },
          }).istemci,
        ),
    ],
    ['oluştur: DB hatası (tekillik)', () => veriTalebiOlustur(sahteVeritabani({ yanit: sirali(dbHatasi('23505', 409)) }).istemci, 'access')],
    ['oluştur: RLS reddi', () => veriTalebiOlustur(sahteVeritabani({ yanit: sirali(dbHatasi('42501', 403)) }).istemci, 'access')],
    ['oluştur: ağ hatası', () => veriTalebiOlustur(sahteVeritabani({ yanit: sirali(agYaniti()) }).istemci, 'access')],
    ['oluştur: oturum sunucusu hatası', () => veriTalebiOlustur(sahteVeritabani({ oturumHatasi: { name: 'AuthRetryableFetchError', message: SIZINTI_METNI } }).istemci, 'access')],
    ['oluştur: oturum sorgusu fırlatır', () => veriTalebiOlustur(sahteVeritabani({ oturumFirlat: true }).istemci, 'access')],
  ]

  it.each(SENARYOLAR)('%s: sonuç yalnız tur/kod/sozlukAnahtari taşır; e-posta, kimlik, ham mesaj ve ayrıntı YOK; konsola yazılmaz', async (_ad, calistir) => {
    const yuzeyler = (['log', 'info', 'warn', 'error', 'debug'] as const).map((ad) => vi.spyOn(console, ad).mockImplementation(() => undefined))
    try {
      const sonuc = await calistir()
      expect(sonuc).toMatchObject({ tur: 'hata' })
      expect(Object.keys(sonuc as object).sort()).toEqual(['kod', 'sozlukAnahtari', 'tur'])
      const metin = JSON.stringify(sonuc)
      for (const yasak of [EPOSTA, 'ayse', KULLANICI, 'ECONNREFUSED', '10.0.0.5', 'Failed to fetch']) expect(metin).not.toContain(yasak)
      for (const y of yuzeyler) expect(y).not.toHaveBeenCalled()
    } finally {
      for (const y of yuzeyler) y.mockRestore()
    }
  })

  it('sabotaj: hata sonucuna ham mesaj eklenirse sızıntı denetimi KIRMIZI görür', () => {
    const sizdiran = { tur: 'hata', kod: 'veri_hatasi', sozlukAnahtari: 'hesap.hata.genel', mesaj: SIZINTI_METNI }
    expect(Object.keys(sizdiran).sort()).not.toEqual(['kod', 'sozlukAnahtari', 'tur'])
    expect(JSON.stringify(sizdiran)).toContain(EPOSTA)
  })
})

describe('veri-talebi.ts · mimari karar: üretim kodu kök src\'yi içe aktarmaz', () => {
  const yol = fileURLToPath(new URL('./veri-talebi.ts', import.meta.url))

  it('gerçek dosyada kök src içe aktarması yok; sabotajla KIRMIZI', () => {
    const kaynak = fs.readFileSync(yol, 'utf8')
    expect(kokIcAktarmalar(kaynak, yol)).toEqual([])
    expect(kokIcAktarmalar(`${kaynak}\nimport type { T } from '../../../../src/types/database.types'\n`, yol)).toEqual(['../../../../src/types/database.types'])
  })
})
