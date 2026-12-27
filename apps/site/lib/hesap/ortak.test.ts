// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import { hata, HESAP_HATA_ANAHTARLARI, oturumKullanicisi, secim, sorgula, TUR_AD_KISITI, veritabaniHatasi } from './ortak'
import { sahteVeritabani } from './test-destek'

/**
 * Hesabım servislerinin ortak parçaları (STS-7 PR-2): hata birleşimi, oturum çözümü ve veritabanı hatası sınıflaması.
 * Beklenen DEĞERLER elle yazılmıştır (anahtarlar, kod eşlemesi); tablo kendisiyle sınanmaz.
 * Ortak ilke: sonuç birleşimi yalnız `{ tur, kod, sozlukAnahtari }` taşır; hata MESAJI, ayrıntısı ve ham kodu sonuca ASLA girmez
 * (KVKK: mesajda e-posta ya da kimlik bulunabilir).
 */

const SIZINTI = 'ayse@example.com u-1 ECONNREFUSED 10.0.0.5'

describe('HESAP_HATA_ANAHTARLARI · sözlük anahtarları elle sabit (tablo kendisiyle sınanmaz)', () => {
  it('her hata kodunun anahtarı yazılı değerle aynı', () => {
    expect(HESAP_HATA_ANAHTARLARI).toEqual({
      oturum_yok: 'hesap.hata.oturum_yok',
      yetki_yok: 'hesap.hata.yetki_yok',
      ag_hatasi: 'hesap.hata.ag',
      veri_hatasi: 'hesap.hata.genel',
      gecersiz_girdi: 'hesap.hata.gecersiz_girdi',
      bulunamadi: 'hesap.hata.bulunamadi',
    })
  })

  it('hata(): tur, kod ve sözlük anahtarından başka alan taşımaz', () => {
    expect(hata('yetki_yok')).toEqual({ tur: 'hata', kod: 'yetki_yok', sozlukAnahtari: 'hesap.hata.yetki_yok' })
  })
})

describe('secim · kolon listesi PostgREST dizgisine dönüşür', () => {
  it('virgülle birleşir, boşluk yok', () => {
    expect(secim(['id', 'ad', 'sira'] as const)).toBe('id,ad,sira')
  })
})

describe('veritabaniHatasi · sınıflama (ham hata sonuca girmez)', () => {
  it.each([
    ['RLS reddi 42501', { message: SIZINTI, code: '42501' }, undefined, 'yetki_yok'],
    ['JWT geçersiz PGRST301', { message: SIZINTI, code: 'PGRST301' }, undefined, 'yetki_yok'],
    ['anonim erişim kapalı PGRST302', { message: SIZINTI, code: 'PGRST302' }, undefined, 'yetki_yok'],
    ['istek yanıt almadı (durum 0)', { message: `TypeError: ${SIZINTI}`, code: '' }, 0, 'ag_hatasi'],
    ['tekillik ihlali 23505', { message: SIZINTI, code: '23505' }, 409, 'veri_hatasi'],
    // STS-27 / ALT-289: CHECK kısıtı (tür-ad tutarlılığı) kullanıcının düzeltebileceği girdi hatasıdır, "veri okunamadı" değil.
    ['CHECK kısıtı ihlali 23514', { message: SIZINTI, code: '23514' }, 400, 'gecersiz_girdi'],
    ['CHECK ihlali, durum bilinmiyor', { message: SIZINTI, code: '23514' }, undefined, 'gecersiz_girdi'],
    ['NOT NULL ihlali 23502 hâlâ veri hatası (yalnız CHECK girdi hatasına eşlenir)', { message: SIZINTI, code: '23502' }, 400, 'veri_hatasi'],
    ['kodsuz hata', { message: SIZINTI }, 500, 'veri_hatasi'],
    ['boş hata nesnesi', {}, undefined, 'veri_hatasi'],
  ])('%s → %s', (_ad, ham, durum, beklenen) => {
    const sonuc = veritabaniHatasi(ham, durum)
    expect(sonuc).toEqual({ tur: 'hata', kod: beklenen, sozlukAnahtari: HESAP_HATA_ANAHTARLARI[beklenen as keyof typeof HESAP_HATA_ANAHTARLARI] })
    expect(JSON.stringify(sonuc)).not.toContain('ayse')
    expect(JSON.stringify(sonuc)).not.toContain('ECONNREFUSED')
  })
})

describe('veritabaniHatasi · CHECK ihlalinde kısıt ADI (23514; STS-27 güvenlik düzeltmesi d)', () => {
  /** PostgREST'in check_violation iletisi: yalnız tablo ve kısıt adı taşır (satır verisi `details`te olur). */
  const kisitMesaji = (ad: string) => `new row for relation "user_invoice_profiles" violates check constraint "${ad}"`
  const TEMIZ_ANAHTARLAR = ['kod', 'sozlukAnahtari', 'tur']

  it('bilinen tür-ad kısıtı (ALT-289, #2967) iletide geçerse sonuç yalnız allowlist sabitini taşır', () => {
    expect(TUR_AD_KISITI).toBe('user_invoice_profiles_tur_ad_tutarliligi_check')
    const sonuc = veritabaniHatasi({ message: kisitMesaji('user_invoice_profiles_tur_ad_tutarliligi_check'), code: '23514' }, 400)
    expect(sonuc).toEqual({ tur: 'hata', kod: 'gecersiz_girdi', sozlukAnahtari: 'hesap.hata.gecersiz_girdi', kisit: 'user_invoice_profiles_tur_ad_tutarliligi_check' })
  })

  it.each([
    ['bilinmeyen kısıt adı', kisitMesaji('user_addresses_baska_check')],
    ['kısıt adı büyük harfli (dar kalıp)', kisitMesaji('USER_INVOICE_PROFILES_TUR_AD_TUTARLILIGI_CHECK')],
    ['bilinen adın öneki (tam eşleşme şart)', kisitMesaji('user_invoice_profiles_tur_ad_tutarliligi')],
    ['bilinen adın sonuna eklenmiş ad', kisitMesaji('user_invoice_profiles_tur_ad_tutarliligi_check_x')],
    ['kalıp yok, ad iletide geçiyor', 'user_invoice_profiles_tur_ad_tutarliligi_check ihlal edildi'],
    ['63 karakterden uzun ad', kisitMesaji('a'.repeat(64))],
    ['ileti boş', ''],
  ])('%s: kısıt eşlenmez, sonuç yine gecersiz_girdi ve alana bağlı değil', (_ad, mesaj) => {
    const sonuc = veritabaniHatasi({ message: mesaj, code: '23514' }, 400)
    expect(sonuc).toEqual({ tur: 'hata', kod: 'gecersiz_girdi', sozlukAnahtari: 'hesap.hata.gecersiz_girdi' })
    expect(Object.keys(sonuc).sort()).toEqual(TEMIZ_ANAHTARLAR)
  })

  it('kısıt adı `details`te (satır verisinin yanında) geçse de okunmaz: kullanıcı verisi iletiyi taklit edebilir', () => {
    const sonuc = veritabaniHatasi({ message: SIZINTI, details: `Failing row contains (${kisitMesaji(TUR_AD_KISITI)})`, code: '23514' }, 400)
    expect(Object.keys(sonuc).sort()).toEqual(TEMIZ_ANAHTARLAR)
  })

  it('ileti kişisel veriyle başlasa da sonuca yalnız sabit girer; ham ileti ve ayrıntı sızmaz', () => {
    const sonuc = veritabaniHatasi({ message: `${SIZINTI} ${kisitMesaji(TUR_AD_KISITI)}`, details: SIZINTI, code: '23514' }, 400)
    expect(sonuc).toMatchObject({ kod: 'gecersiz_girdi', kisit: TUR_AD_KISITI })
    expect(Object.keys(sonuc).sort()).toEqual(['kisit', 'kod', 'sozlukAnahtari', 'tur'])
    for (const parca of ['ayse', 'ECONNREFUSED', '10.0.0.5', 'new row for relation']) expect(JSON.stringify(sonuc)).not.toContain(parca)
  })

  it('kod 23514 değilse ileti okunmaz (aynı ileti başka kodda kısıt sayılmaz)', () => {
    const sonuc = veritabaniHatasi({ message: kisitMesaji(TUR_AD_KISITI), code: '23505' }, 409)
    expect(sonuc).toEqual({ tur: 'hata', kod: 'veri_hatasi', sozlukAnahtari: 'hesap.hata.genel' })
  })

  it('sorgula üzerinden de taşınır (servislerin kullandığı yol)', async () => {
    const sonuc = await sorgula(Promise.resolve({ data: null, error: { message: kisitMesaji(TUR_AD_KISITI), code: '23514' }, status: 400 }))
    expect(sonuc).toMatchObject({ tur: 'hata', kod: 'gecersiz_girdi', kisit: TUR_AD_KISITI })
  })
})

describe('sorgula · bekleyen sorguyu sonuç birleşimine çevirir', () => {
  it('başarı: veri aynen taşınır; boş veri hata DEĞİL (null kalır, çağıran karar verir)', async () => {
    expect(await sorgula(Promise.resolve({ data: [{ id: 'a' }], error: null, status: 200 }))).toEqual({ tur: 'tamam', data: [{ id: 'a' }] })
    expect(await sorgula(Promise.resolve({ data: null, error: null, status: 200 }))).toEqual({ tur: 'tamam', data: null })
  })

  it('veritabanı hatası: sınıflanır, mesaj sızmaz', async () => {
    const sonuc = await sorgula(Promise.resolve({ data: null, error: { message: SIZINTI, code: '42501' }, status: 403 }))
    expect(sonuc).toEqual({ tur: 'hata', kod: 'yetki_yok', sozlukAnahtari: 'hesap.hata.yetki_yok' })
  })

  it('durum 0 ağ hatasıdır; sorgu FIRLATIRSA da ag_hatasi (istisna dışarı sızmaz, mesajı sonuca girmez)', async () => {
    expect(await sorgula(Promise.resolve({ data: null, error: { message: 'Failed to fetch' }, status: 0 }))).toMatchObject({ kod: 'ag_hatasi' })
    const sonuc = await sorgula(Promise.reject(new Error(SIZINTI)))
    expect(sonuc).toEqual({ tur: 'hata', kod: 'ag_hatasi', sozlukAnahtari: 'hesap.hata.ag' })
  })
})

describe('oturumKullanicisi · kimlik İSTEMCİDEN değil oturumdan gelir', () => {
  it('oturum varsa kimlik ve e-posta döner; e-postasız kullanıcıda eposta null', async () => {
    const a = sahteVeritabani({ kullanici: { id: 'u-7', email: 'ali@example.com' } })
    expect(await oturumKullanicisi(a.istemci)).toEqual({ tur: 'tamam', kullaniciId: 'u-7', eposta: 'ali@example.com', ad: null })
    const b = sahteVeritabani({ kullanici: { id: 'u-8' } })
    expect(await oturumKullanicisi(b.istemci)).toEqual({ tur: 'tamam', kullaniciId: 'u-8', eposta: null, ad: null })
  })

  it('görünen ad user_metadata.full_name (yoksa name) alanından gelir, YALNIZ gösterim içindir; temizlenir', async () => {
    const tam = sahteVeritabani({ kullanici: { id: 'u-9', email: 'ali@example.com', user_metadata: { full_name: 'Ali Veli', name: 'Başka Ad' } } })
    expect(await oturumKullanicisi(tam.istemci)).toMatchObject({ tur: 'tamam', ad: 'Ali Veli' })
    const sadeceName = sahteVeritabani({ kullanici: { id: 'u-9', user_metadata: { name: 'Veli Can' } } })
    expect(await oturumKullanicisi(sadeceName.istemci)).toMatchObject({ ad: 'Veli Can' })
    const kirli = sahteVeritabani({ kullanici: { id: 'u-9', user_metadata: { full_name: '  Ali\u202e\u0007   Veli\n' } } })
    expect(await oturumKullanicisi(kirli.istemci)).toMatchObject({ ad: 'Ali Veli' })
    // full_name boş ya da dize değilse name'e düşülür; ikisi de kullanılamazsa null.
    const bos = sahteVeritabani({ kullanici: { id: 'u-9', user_metadata: { full_name: '\u2060', name: 'Veli Can' } } })
    expect(await oturumKullanicisi(bos.istemci)).toMatchObject({ ad: 'Veli Can' })
    for (const meta of [{ full_name: 5 }, { full_name: { ad: 'x' } }, { full_name: '   ' }, {}]) {
      const s = sahteVeritabani({ kullanici: { id: 'u-9', user_metadata: meta } })
      expect(await oturumKullanicisi(s.istemci), JSON.stringify(meta)).toMatchObject({ tur: 'tamam', ad: null })
    }
  })

  it('ad yetki ya da kiracı kararına girmez: app_metadata ve kimlik alanları adı etkilemez', async () => {
    const s = sahteVeritabani({ kullanici: { id: 'u-9', email: 'ali@example.com', user_metadata: { role: 'super_admin', tenant_id: 't-1' } } })
    const sonuc = await oturumKullanicisi(s.istemci)
    expect(sonuc).toEqual({ tur: 'tamam', kullaniciId: 'u-9', eposta: 'ali@example.com', ad: null })
  })

  it('oturum yoksa (kullanıcısız ya da AuthSessionMissingError) oturum_yok', async () => {
    const yok = sahteVeritabani({ kullanici: null })
    expect(await oturumKullanicisi(yok.istemci)).toEqual({ tur: 'hata', kod: 'oturum_yok', sozlukAnahtari: 'hesap.hata.oturum_yok' })
    const eksik = sahteVeritabani({ oturumHatasi: { name: 'AuthSessionMissingError', message: 'Auth session missing!' } })
    expect(await oturumKullanicisi(eksik.istemci)).toMatchObject({ tur: 'hata', kod: 'oturum_yok' })
  })

  it('oturum sunucusuna ulaşılamazsa (AuthRetryableFetchError ya da fırlatma) ag_hatasi; "giriş yap" denmez', async () => {
    const ag = sahteVeritabani({ oturumHatasi: { name: 'AuthRetryableFetchError', message: SIZINTI } })
    expect(await oturumKullanicisi(ag.istemci)).toEqual({ tur: 'hata', kod: 'ag_hatasi', sozlukAnahtari: 'hesap.hata.ag' })
    const firlat = sahteVeritabani({ oturumFirlat: true })
    expect(await oturumKullanicisi(firlat.istemci)).toMatchObject({ tur: 'hata', kod: 'ag_hatasi' })
  })

  it('istisna yolu (getUser FIRLATIR): sonuç yalnız ag_hatasi; istisna mesajı, ayrıntısı ve nedeni sonuca ve konsola SIZMAZ', async () => {
    const firlatanlar: Array<[string, () => Promise<unknown>]> = [
      ['eşzamansız Error', () => Promise.reject(new Error(SIZINTI))],
      [
        'eşzamanlı Error (nedenli)',
        () => {
          throw new Error(SIZINTI, { cause: SIZINTI })
        },
      ],
      ['düz dizge', () => Promise.reject(SIZINTI)],
      ['kodlu nesne', () => Promise.reject({ name: 'AuthRetryableFetchError', message: SIZINTI, code: 'ECONNREFUSED' })],
    ]
    const yuzeyler = (['log', 'info', 'warn', 'error', 'debug', 'trace'] as const).map((ad) => vi.spyOn(console, ad).mockImplementation(() => undefined))
    try {
      for (const [ad, firlat] of firlatanlar) {
        const db = sahteVeritabani()
        db.ham.auth.getUser = firlat
        const sonuc = await oturumKullanicisi(db.istemci)
        expect({ ad, sonuc }).toEqual({ ad, sonuc: { tur: 'hata', kod: 'ag_hatasi', sozlukAnahtari: 'hesap.hata.ag' } })
        // Alan kümesi de sabit: ileride `ayrinti`/`neden` gibi bir alan eklenirse (ve içine istisna konursa) bu test kırılır.
        expect(Object.keys(sonuc).sort()).toEqual(['kod', 'sozlukAnahtari', 'tur'])
        for (const parca of ['ayse', 'u-1', 'ECONNREFUSED', '10.0.0.5']) expect({ ad, sizdi: JSON.stringify(sonuc).includes(parca) }).toEqual({ ad, sizdi: false })
      }
      for (const y of yuzeyler) expect(y).not.toHaveBeenCalled()
    } finally {
      for (const y of yuzeyler) y.mockRestore()
    }
  })

  it('hiçbir yolda konsola yazmaz (günlük yoluyla kişisel veri sızmasın)', async () => {
    const yuzeyler = (['log', 'info', 'warn', 'error', 'debug'] as const).map((ad) => vi.spyOn(console, ad).mockImplementation(() => undefined))
    try {
      await oturumKullanicisi(sahteVeritabani({ oturumHatasi: { name: 'AuthRetryableFetchError', message: SIZINTI } }).istemci)
      await sorgula(Promise.reject(new Error(SIZINTI)))
      for (const y of yuzeyler) expect(y).not.toHaveBeenCalled()
    } finally {
      for (const y of yuzeyler) y.mockRestore()
    }
  })
})
