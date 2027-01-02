import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import type { HesapFaturaProfili } from '@/lib/hesap/fatura-profili'
import type { FormSonucu } from '@/lib/hesap/form-islemleri'
import { hesapMetniDilden } from './dilden-metin'
import { FaturaProfilleri, type FaturaProfiliEylemleri } from './fatura-profilleri'

/**
 * Hesabım > Bilgilerim "Fatura bilgisi" TEK FORMU (STS-82, prototip `faturaVals`): form her zaman açık; Bireysel/Firma; bireyselde tek
 * "Ad soyad" (zorunlu) ve isteğe bağlı T.C. kimlik no, firmada unvan, vergi no ve vergi dairesi; adres, ülke ve varsayılan alanı yok.
 * Kayıt yoksa oluştur, varsa kimlikle güncelle. Hata yolları: doğrulama (tek hata satırı), sunucu alan hatası, ağ reddi, okunamayan liste.
 * Eylemler sahte işlevdir; ekran metni sözlükten gelir (`T` aynı sözlüğü okur), beklenen DAVRANIŞ elle yazılmıştır.
 */

const { yenile } = vi.hoisted(() => ({ yenile: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: yenile }) }))

// Yük altında (CI'da paralel jsdom + axe, yerelde başka koşular) varsayılan 1 sn bekleme ve 5 sn test süresi dar kalır: sahte flaky olmasın.
configure({ asyncUtilTimeout: 5000 })
vi.setConfig({ testTimeout: 30_000 })

const metin = hesapMetniDilden('tr')
const T = (anahtar: string): string => metin[anahtar] ?? `⟦${anahtar}⟧`

const AYSE: HesapFaturaProfili = {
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
  country: 'TR',
  is_default: true,
}

const FIRMA: HesapFaturaProfili = {
  id: 'p-2',
  profile_type: 'corporate',
  first_name: null,
  last_name: null,
  company_name: 'Örnek Havalandırma A.Ş.',
  tax_number: '1111111111',
  tax_office: 'Bornova',
  city: null,
  district: null,
  address_line: null,
  country: 'TR',
  is_default: false,
}

const TAMAM: FormSonucu = { tur: 'tamam' }
const AD_HATASI = T('hf.h-ad')
const FIRMA_HATASI = T('hf.h-firma')
const TCKN_HATASI = T('hf.h-tckn')

type SahteEylemler = FaturaProfiliEylemleri & {
  kaydet: ReturnType<typeof vi.fn>
  sil: ReturnType<typeof vi.fn>
  varsayilanYap: ReturnType<typeof vi.fn>
}

function eylemler(ek: Partial<FaturaProfiliEylemleri> = {}): SahteEylemler {
  return { kaydet: vi.fn(async () => TAMAM), sil: vi.fn(async () => TAMAM), varsayilanYap: vi.fn(async () => TAMAM), ...ek } as SahteEylemler
}

function ciz(profiller: readonly HesapFaturaProfili[] = [], e = eylemler(), ek: { hataAnahtari?: string } = {}) {
  const sonuc = render(<FaturaProfilleri metin={metin} profiller={profiller} eylemler={e} girisHref="/tr/auth/login" yenileHref="/tr/hesap" {...ek} />)
  return { ...sonuc, e }
}

/** Etiketi `ad` ile başlayan (ek yazı: "· zorunlu", "· isteğe bağlı" sonradan gelebilir) metin kutusu. */
const adIleBaslar = (ad: string) => (erisilebilirAd: string) => erisilebilirAd.startsWith(ad)
const alan = (ad: string) => screen.getByRole('textbox', { name: adIleBaslar(ad) })
const alanVar = (ad: string) => screen.queryByRole('textbox', { name: adIleBaslar(ad) }) !== null
const doldur = (ad: string, deger: string) => fireEvent.change(alan(ad), { target: { value: deger } })
const dugme = (ad: string | RegExp) => screen.getByRole('button', { name: ad })
const tur = (ad: string) => screen.getByRole('radio', { name: ad })
const kaydet = () => fireEvent.click(dugme(T('hf.kaydet')))
/** Prototipteki tek hata satırı: ekranda `role="alert"` taşıyan TEK öğe (alan altı satırı yok). */
const hataSatiri = (): HTMLElement => {
  const uyarilar = screen.getAllByRole('alert')
  expect(uyarilar).toHaveLength(1)
  return uyarilar[0] as HTMLElement
}

beforeEach(() => {
  yenile.mockClear()
  window.scrollTo = vi.fn()
})
afterEach(cleanup)

describe('FaturaProfilleri · tek form her zaman açık', () => {
  it('kayıt yokken form BOŞ ve AÇIK: bölüm başlığı, açıklama, Bireysel seçili, ad soyad ve T.C. kimlik no, tek Kaydet', () => {
    ciz()
    const bolum = screen.getByRole('region', { name: T('hf.fatura-b') })
    expect(within(bolum).getByRole('heading', { level: 2, name: T('hf.fatura-b') })).toBeTruthy()
    expect(within(bolum).getByText(T('hf.fatura-ac'))).toBeTruthy()
    expect(tur(T('hf.bireysel')).getAttribute('aria-checked')).toBe('true')
    expect(tur(T('hf.firma')).getAttribute('aria-checked')).toBe('false')
    expect((alan(T('hf.ad')) as HTMLInputElement).value).toBe('')
    expect((alan(T('hf.tckn')) as HTMLInputElement).value).toBe('')
    expect(screen.getAllByRole('button', { name: T('hf.kaydet') })).toHaveLength(1)
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('T.C. kimlik no alanı "isteğe bağlı" der, ad soyad zorunludur', () => {
    ciz()
    expect(alan(T('hf.tckn')).getAttribute('aria-required')).toBeNull()
    expect(screen.getByText(new RegExp(T('hf.istege')))).toBeTruthy()
    expect(alan(T('hf.ad')).getAttribute('aria-required')).toBe('true')
  })

  it('ÇİZİLMEYENLER: adres, il, ilçe, ülke, varsayılan, ekle, düzenle, sil, liste ve boş durum metni', () => {
    ciz([AYSE, FIRMA])
    for (const anahtar of ['ck.il', 'ck.ilce', 'ck.adres-satir']) expect(alanVar(T(anahtar)), anahtar).toBe(false)
    // Kaldırılan sözlük anahtarlarının eski metinleri (artık sözlükte yok, `T` ile çözülemez): elle yazılı.
    for (const eskiAd of ['Ülke kodu', 'Soyadınız', 'Adınız']) expect(alanVar(eskiAd), eskiAd).toBe(false)
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.queryByText('Varsayılan fatura bilgisi olarak kaydet')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Fatura bilgisi ekle' })).toBeNull()
    expect(screen.queryByRole('button', { name: new RegExp(`^${T('hs.duzenle')}`) })).toBeNull()
    expect(screen.queryByRole('button', { name: new RegExp(`^${T('hs.sil')}`) })).toBeNull()
    expect(screen.queryByRole('button', { name: new RegExp(`^${T('fm.varsayilan-yap')}`) })).toBeNull()
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
    expect(screen.queryByText('Kayıtlı fatura bilginiz yok.')).toBeNull()
    // Adres satırı kayıtlı olsa da ekrana yazılmaz.
    expect(screen.queryByDisplayValue('Gül Sk. 1')).toBeNull()
  })

  it('Bireysel/Firma geçişi: firmada unvan, vergi no, vergi dairesi (ad soyad yok); geri dönünce yazılan ad korunur', () => {
    ciz()
    doldur(T('hf.ad'), 'Ayşe Kaya')
    fireEvent.click(tur(T('hf.firma')))
    expect(tur(T('hf.firma')).getAttribute('aria-checked')).toBe('true')
    expect(alanVar(T('hf.unvan'))).toBe(true)
    expect(alanVar(T('hf.vkn'))).toBe(true)
    expect(alanVar(T('hf.vd'))).toBe(true)
    expect(alanVar(T('hf.ad'))).toBe(false)
    expect(alanVar(T('hf.tckn'))).toBe(false)
    for (const anahtar of ['hf.unvan', 'hf.vkn', 'hf.vd']) expect(alan(T(anahtar)).getAttribute('aria-required'), anahtar).toBe('true')
    fireEvent.click(tur(T('hf.bireysel')))
    expect((alan(T('hf.ad')) as HTMLInputElement).value).toBe('Ayşe Kaya')
  })
})

describe('FaturaProfilleri · kayıtlı profil formu doldurur', () => {
  it('bireysel kayıt: ad soyad TEK alanda "ad soyad", T.C. kimlik no dolu', () => {
    ciz([AYSE])
    expect((alan(T('hf.ad')) as HTMLInputElement).value).toBe('Ayşe Kaya')
    expect((alan(T('hf.tckn')) as HTMLInputElement).value).toBe('11111111111')
  })

  it('kurumsal kayıt: Firma seçili, unvan, vergi no ve vergi dairesi dolu', () => {
    ciz([FIRMA])
    expect(tur(T('hf.firma')).getAttribute('aria-checked')).toBe('true')
    expect((alan(T('hf.unvan')) as HTMLInputElement).value).toBe('Örnek Havalandırma A.Ş.')
    expect((alan(T('hf.vkn')) as HTMLInputElement).value).toBe('1111111111')
    expect((alan(T('hf.vd')) as HTMLInputElement).value).toBe('Bornova')
  })

  it('birden çok kayıt: yalnız VARSAYILAN gösterilir; varsayılan yoksa ilk kayıt', () => {
    const a = ciz([{ ...AYSE, is_default: false }, { ...FIRMA, is_default: true }])
    expect(tur(T('hf.firma')).getAttribute('aria-checked')).toBe('true')
    expect((alan(T('hf.unvan')) as HTMLInputElement).value).toBe('Örnek Havalandırma A.Ş.')
    a.unmount()
    ciz([{ ...AYSE, is_default: false }, { ...FIRMA, is_default: false }])
    expect((alan(T('hf.ad')) as HTMLInputElement).value).toBe('Ayşe Kaya')
  })
})

describe('FaturaProfilleri · doğrulama: gönderimden ÖNCE tek hata satırı, eylem çağrılmaz', () => {
  it('ad soyad boş: hf.h-ad; alan aria-invalid; kaydet çağrılmaz', () => {
    const { e } = ciz()
    kaydet()
    expect(hataSatiri().textContent).toBe(AD_HATASI)
    expect(alan(T('hf.ad')).getAttribute('aria-invalid')).toBe('true')
    expect(e.kaydet).not.toHaveBeenCalled()
  })

  it('ad soyad TEK KELİME: hf.h-ad (soyad yok sayılır, sessizce kabul edilmez)', () => {
    const { e } = ciz()
    doldur(T('hf.ad'), 'Ayşe')
    kaydet()
    expect(hataSatiri().textContent).toBe(AD_HATASI)
    expect(e.kaydet).not.toHaveBeenCalled()
  })

  it.each(['1234567890', '123456789012', '1234567890a'])('T.C. kimlik no %j: hf.h-tckn (girilirse 11 hane)', (deger) => {
    const { e } = ciz()
    doldur(T('hf.ad'), 'Ayşe Kaya')
    doldur(T('hf.tckn'), deger)
    kaydet()
    expect(hataSatiri().textContent).toBe(TCKN_HATASI)
    expect(alan(T('hf.tckn')).getAttribute('aria-invalid')).toBe('true')
    expect(alan(T('hf.ad')).getAttribute('aria-invalid')).toBeNull()
    expect(e.kaydet).not.toHaveBeenCalled()
  })

  it('firma: hepsi boş → hf.h-firma; VKN 9 hane → hf.h-firma; vergi dairesi boş → hf.h-firma', () => {
    const { e } = ciz()
    fireEvent.click(tur(T('hf.firma')))
    kaydet()
    expect(hataSatiri().textContent).toBe(FIRMA_HATASI)
    doldur(T('hf.unvan'), 'Örnek A.Ş.')
    doldur(T('hf.vkn'), '123456789')
    doldur(T('hf.vd'), 'Bornova')
    kaydet()
    expect(hataSatiri().textContent).toBe(FIRMA_HATASI)
    expect(alan(T('hf.vkn')).getAttribute('aria-invalid')).toBe('true')
    expect(alan(T('hf.vd')).getAttribute('aria-invalid')).toBeNull()
    doldur(T('hf.vkn'), '1234567890')
    doldur(T('hf.vd'), '  ')
    kaydet()
    expect(hataSatiri().textContent).toBe(FIRMA_HATASI)
    expect(alan(T('hf.vd')).getAttribute('aria-invalid')).toBe('true')
    expect(e.kaydet).not.toHaveBeenCalled()
  })

  it('alan düzelince o alanın hatası ve hata satırı kalkar; tür değişince eski türün hatası bayat kalmaz', () => {
    ciz()
    kaydet()
    expect(screen.getByRole('alert')).toBeTruthy()
    doldur(T('hf.ad'), 'A')
    expect(screen.queryByRole('alert')).toBeNull()
    kaydet()
    expect(screen.getByRole('alert')).toBeTruthy()
    fireEvent.click(tur(T('hf.firma')))
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('FaturaProfilleri · kayıt: oluştur ya da kimlikle güncelle', () => {
  it('kayıt YOKKEN oluşturur: kimliksiz çağrı; "Ad soyad" SON boşluktan bölünür; adres/ülke/varsayılan yükte yok; role=status hf.oldu; liste yenilenir', async () => {
    const { e } = ciz()
    doldur(T('hf.ad'), '  Ayşe Nur  Kaya ')
    doldur(T('hf.tckn'), '11111111111')
    kaydet()
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
    expect(e.kaydet).toHaveBeenCalledWith({
      alanlar: { profile_type: 'individual', first_name: 'Ayşe Nur', last_name: 'Kaya', company_name: '', tax_number: '11111111111', tax_office: '' },
    })
    const durum = await screen.findByRole('status')
    expect(durum.textContent).toBe(T('hf.oldu'))
    expect(yenile).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('T.C. kimlik no boş bırakılabilir (isteğe bağlı): kayıt gider', async () => {
    const { e } = ciz()
    doldur(T('hf.ad'), 'Ayşe Kaya')
    kaydet()
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
    expect(e.kaydet.mock.calls[0]?.[0]).toMatchObject({ alanlar: { first_name: 'Ayşe', last_name: 'Kaya', tax_number: '' } })
  })

  it('oluşturduktan sonra liste yenilenene dek düğme PASİF: ikinci tıklama yinelenen kayıt açmaz', async () => {
    const { e } = ciz()
    doldur(T('hf.ad'), 'Ayşe Kaya')
    kaydet()
    await screen.findByRole('status')
    expect((dugme(T('hf.kaydet')) as HTMLButtonElement).disabled).toBe(true)
    kaydet()
    expect(e.kaydet).toHaveBeenCalledTimes(1)
  })

  it('kayıt VARKEN güncelleme: kayıt kimliğiyle çağrı; değişen ad soyad yeniden bölünür', async () => {
    const { e } = ciz([AYSE])
    doldur(T('hf.ad'), 'Ayşe Demir')
    kaydet()
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
    expect(e.kaydet).toHaveBeenCalledWith({
      id: 'p-1',
      alanlar: { profile_type: 'individual', first_name: 'Ayşe', last_name: 'Demir', company_name: '', tax_number: '11111111111', tax_office: '' },
    })
    expect((await screen.findByRole('status')).textContent).toBe(T('hf.oldu'))
    // Güncellemede düğme pasif kalmaz (kayıt zaten var, yeniden kaydedilebilir).
    expect((dugme(T('hf.kaydet')) as HTMLButtonElement).disabled).toBe(false)
  })

  it('firma kaydı güncellenir: gizli bireysel alanlar boş gider', async () => {
    const { e } = ciz([FIRMA])
    doldur(T('hf.vd'), 'Konak')
    kaydet()
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
    expect(e.kaydet).toHaveBeenCalledWith({
      id: 'p-2',
      alanlar: { profile_type: 'corporate', first_name: '', last_name: '', company_name: 'Örnek Havalandırma A.Ş.', tax_number: '1111111111', tax_office: 'Konak' },
    })
  })

  it('bireysel kayıtta Firma\'ya geçilip kaydedilirse tür firma gider; eski T.C. kimlik no vergi no yerine sızmaz', async () => {
    const { e } = ciz([AYSE])
    fireEvent.click(tur(T('hf.firma')))
    doldur(T('hf.unvan'), 'Yeni Ltd.')
    doldur(T('hf.vkn'), '2222222222')
    doldur(T('hf.vd'), 'Bornova')
    kaydet()
    await waitFor(() => expect(e.kaydet).toHaveBeenCalledTimes(1))
    expect(e.kaydet).toHaveBeenCalledWith({
      id: 'p-1',
      alanlar: { profile_type: 'corporate', first_name: '', last_name: '', company_name: 'Yeni Ltd.', tax_number: '2222222222', tax_office: 'Bornova' },
    })
  })

  it('başarı iletisi bir alan değişince kalkar', async () => {
    ciz([AYSE])
    kaydet()
    await screen.findByRole('status')
    doldur(T('hf.ad'), 'Ayşe Yılmaz')
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('silme ve varsayılan atama eylemleri bu ekranda HİÇ çağrılmaz', async () => {
    const { e } = ciz([AYSE, FIRMA])
    kaydet()
    await screen.findByRole('status')
    expect(e.sil).not.toHaveBeenCalled()
    expect(e.varsayilanYap).not.toHaveBeenCalled()
  })
})

describe('FaturaProfilleri · hata yolları', () => {
  it('eylem REDDEDİLİRSE (ağ yok): ağ metni görünür, ham hata ekrana gitmez, girdiler korunur, başarı iletisi yok', async () => {
    const kaydetEylemi = vi.fn(async () => {
      throw new Error('fetch failed: ECONNRESET 10.0.0.1')
    })
    const { container } = ciz([], eylemler({ kaydet: kaydetEylemi }))
    doldur(T('hf.ad'), 'Ayşe Kaya')
    kaydet()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(T('hesap.hata.ag')))
    expect(container.textContent).not.toContain('ECONNRESET')
    expect((alan(T('hf.ad')) as HTMLInputElement).value).toBe('Ayşe Kaya')
    expect(screen.queryByRole('status')).toBeNull()
    expect(yenile).not.toHaveBeenCalled()
    expect((dugme(T('hf.kaydet')) as HTMLButtonElement).disabled).toBe(false)
  })

  it('oturum düşmüşse (oturum_yok): oturum metni ve giriş bağlantısı', async () => {
    const { e } = ciz([], eylemler({ kaydet: vi.fn(async () => ({ tur: 'hata', kod: 'oturum_yok', sozlukAnahtari: 'hesap.hata.oturum_yok' }) as FormSonucu) }))
    doldur(T('hf.ad'), 'Ayşe Kaya')
    kaydet()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(T('hesap.hata.oturum_yok')))
    expect(screen.getByRole('link', { name: T('hs.giris') }).getAttribute('href')).toBe('/tr/auth/login')
    expect(e.kaydet).toHaveBeenCalledTimes(1)
  })

  it('sunucu ALAN hatası (tür-ad kısıtı): ad alanı işaretlenir ve hf.h-ad görünür; girdiler korunur', async () => {
    ciz(
      [],
      eylemler({
        kaydet: vi.fn(async () => ({ tur: 'alan_hatasi', alanlar: { first_name: 'hesap.fatura.hata.tur_ad', last_name: 'hesap.fatura.hata.tur_ad' } }) as FormSonucu),
      }),
    )
    doldur(T('hf.ad'), 'Ayşe Kaya')
    kaydet()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(AD_HATASI))
    expect(alan(T('hf.ad')).getAttribute('aria-invalid')).toBe('true')
    expect((alan(T('hf.ad')) as HTMLInputElement).value).toBe('Ayşe Kaya')
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('sunucu ALAN hatası (firma): hf.h-firma görünür', async () => {
    ciz([FIRMA], eylemler({ kaydet: vi.fn(async () => ({ tur: 'alan_hatasi', alanlar: { tax_number: 'hesap.fatura.hata.vkn' } }) as FormSonucu) }))
    kaydet()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(FIRMA_HATASI))
    expect(alan(T('hf.vkn')).getAttribute('aria-invalid')).toBe('true')
  })

  it('liste okunamadı (hataAnahtari): hata kutusu ve tekrar dene bağlantısı; form ve Kaydet çizilmez', () => {
    ciz([], eylemler(), { hataAnahtari: 'hesap.hata.yetki_yok' })
    expect(screen.getByRole('alert').textContent).toBe(T('hesap.hata.yetki_yok'))
    expect(screen.getByRole('link', { name: T('ck.r-tekrar') }).getAttribute('href')).toBe('/tr/hesap')
    expect(screen.queryByRole('button', { name: T('hf.kaydet') })).toBeNull()
    expect(screen.queryByRole('radio')).toBeNull()
    expect(screen.queryByText('Kayıtlı fatura bilginiz yok.')).toBeNull()
  })
})

describe('FaturaProfilleri · erişilebilirlik', () => {
  it('axe: boş form, dolu firma formu ve hata durumunda ihlal yok', async () => {
    const bos = ciz()
    expect((await axe(bos.container)).violations).toEqual([])
    kaydet()
    expect((await axe(bos.container)).violations).toEqual([])
    bos.unmount()
    const firma = ciz([FIRMA])
    expect((await axe(firma.container)).violations).toEqual([])
  })

  it('başarıda durum duyurusu role=status; `act` ile yenileme çağrısı bir kez', async () => {
    ciz([AYSE])
    await act(async () => {
      kaydet()
    })
    expect((await screen.findByRole('status')).textContent).toBe(T('hf.oldu'))
    expect(yenile).toHaveBeenCalledTimes(1)
  })
})
