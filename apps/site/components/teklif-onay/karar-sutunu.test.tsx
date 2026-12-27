import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import type { Dil } from '@/lib/dil'
import type { KabulGirdisi, TeklifOnayEylemleri } from '@/lib/teklif/onay/eylemler'
import type { TeklifOnayGorunumu } from '@/lib/teklif/onay/gorunum'
import { TeklifOnaySayfasi } from './teklif-onay-sayfasi'
import { BUGUN, METIN_EN, METIN_TR, ORNEK } from './teklif-onay.fikstur'

/**
 * STS-148 (TO3-11..TO3-23): karar sütununun ETKİLEŞİMLERİ (kabul formu, kod, tüketici onayları, istek + ret, mesaj, imzalı yükleme, Yazdır).
 * Sayfa gerçek DS bileşenleriyle, gerçek sözlükle çizilir. Sunucu uçları YOKTUR: `ucAcik` kapalıyken hiçbir ağ çağrısı yapılmaz; uçlar açıkken
 * yalnız sahte eylemler çağrılır. Önizleme kodu (mo.kod-onizleme) HİÇBİR koşulda ekrana yazılmaz.
 */
const adresler = { onBilgi: '/tr/yasal/on-bilgilendirme', mesafeli: '/tr/yasal/mesafeli-satis-sozlesmesi', anasayfa: '/tr' }

let fetchSahte: ReturnType<typeof vi.fn>
beforeEach(() => {
  fetchSahte = vi.fn()
  vi.stubGlobal('fetch', fetchSahte)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function eylemSahte(fazla: Partial<TeklifOnayEylemleri> = {}): TeklifOnayEylemleri {
  return {
    kodGonder: async () => ({ tur: 'tamam' }),
    kabulEt: async () => ({ tur: 'tamam' }),
    istekGonder: async () => ({ tur: 'tamam' }),
    reddet: async () => ({ tur: 'tamam' }),
    dosyaYukle: async (dosya) => ({ tur: 'tamam', ad: dosya.name }),
    ...fazla,
  }
}

interface CizSecenegi {
  dil?: Dil
  satisKipiAcik?: boolean
  ucAcik?: boolean
  eylemler?: TeklifOnayEylemleri
}

function ciz(gorunum: Partial<TeklifOnayGorunumu> = {}, secenek: CizSecenegi = {}) {
  const dil = secenek.dil ?? 'tr'
  return render(
    <TeklifOnaySayfasi
      gorunum={{ ...ORNEK, ...gorunum }}
      metin={dil === 'tr' ? METIN_TR : METIN_EN}
      dil={dil}
      bugun={BUGUN}
      satisKipiAcik={secenek.satisKipiAcik ?? false}
      ucAcik={secenek.ucAcik ?? false}
      eylemler={secenek.eylemler}
      adresler={adresler}
    />,
  )
}

const kutu = () => document.querySelector<HTMLElement>('[data-onay-kutu]') as HTMLElement
const mesajKarti = () => document.querySelector<HTMLElement>('[data-mo-mesaj]') as HTMLElement
const istekKarti = () => document.querySelector<HTMLElement>('[data-bolum="istek"]') as HTMLElement
const imzaliKarti = () => document.querySelector<HTMLElement>('[data-bolum="imzali"]') as HTMLElement
const KAPALI_UYARI = 'Gönderim henüz açık değil'
/** Alan altı hata satırları (`data-alan-hata`) hariç, bölüm düzeyindeki hata uyarıları. */
const uyarilar = (kap: HTMLElement) => within(kap).queryAllByRole('alert').filter((a) => !a.hasAttribute('data-alan-hata'))
const kapaliSatiri = (kap: HTMLElement) => kap.querySelector('[data-gonderim-kapali]')
const kabulAc = () => fireEvent.click(within(kutu()).getByRole('button', { name: 'Teklifi kabul et' }))
const adYaz = (ad: string) => fireEvent.change(within(kutu()).getByLabelText(/Adınız soyadınız/), { target: { value: ad } })

describe('TO3-12: kabul düğmesi ve ad alanları', () => {
  it('gönderilmiş ve süresi dolmamış teklifte "Teklifi kabul et" ve notu', () => {
    ciz()
    expect(within(kutu()).getByRole('button', { name: 'Teklifi kabul et' })).toBeTruthy()
    expect(within(kutu()).getByText('Kabulünüz adınız ve tarihle kaydedilir, firmaya hemen iletilir.')).toBeTruthy()
  })

  it('gönderilmemiş ya da süresi dolmuş teklifte kabul düğmesi yok', () => {
    for (const g of [{ durum: 'taslak' as const }, { durum: 'kayip' as const }, { gecerlilik: '2026-12-21' }]) {
      ciz(g)
      expect(within(kutu()).queryByRole('button', { name: 'Teklifi kabul et' }), JSON.stringify(g)).toBeNull()
      cleanup()
    }
  })

  it('kabul formu: "Adınız soyadınız" zorunlu, "Unvanınız" isteğe bağlı; form açılınca kabul düğmesi kalkar', () => {
    ciz()
    kabulAc()
    expect((within(kutu()).getByLabelText(/Adınız soyadınız/) as HTMLInputElement).required).toBe(true)
    expect((within(kutu()).getByLabelText(/Unvanınız/) as HTMLInputElement).required).toBe(false)
    expect(kutu().textContent).toContain('isteğe bağlı')
    expect(within(kutu()).queryByRole('button', { name: 'Teklifi kabul et' })).toBeNull()
  })

  it('ad boşken "Kod gönder" -> "Adınızı yazın." alan hatası, ağ çağrısı yok, kapalı bildirimi yok', () => {
    ciz()
    kabulAc()
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Kod gönder' }))
    expect(within(kutu()).getByText('Adınızı yazın.')).toBeTruthy()
    expect((within(kutu()).getByLabelText(/Adınız soyadınız/) as HTMLInputElement).getAttribute('aria-invalid')).toBe('true')
    expect(kapaliSatiri(kutu())).toBeNull()
    expect(fetchSahte).not.toHaveBeenCalled()
  })

  it('"Vazgeç" formu kapatır ve "Teklifi kabul et" geri gelir; ad, unvan ve onaylar korunur', () => {
    ciz({ tuketiciMi: true }, { satisKipiAcik: true })
    kabulAc()
    adYaz('Ali Veli')
    fireEvent.change(within(kutu()).getByLabelText(/Unvanınız/), { target: { value: 'Müdür' } })
    for (const onay of within(kutu()).getAllByRole('checkbox')) fireEvent.click(onay)
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Vazgeç' }))
    expect(within(kutu()).queryByLabelText(/Adınız soyadınız/)).toBeNull()
    kabulAc()
    expect((within(kutu()).getByLabelText(/Adınız soyadınız/) as HTMLInputElement).value).toBe('Ali Veli')
    expect((within(kutu()).getByLabelText(/Unvanınız/) as HTMLInputElement).value).toBe('Müdür')
    for (const onay of within(kutu()).getAllByRole('checkbox')) expect((onay as HTMLInputElement).checked).toBe(true)
  })
})

describe('TO3-13: tüketici onayları (satış kipine bağlı)', () => {
  it('tüketici ve satış kipi AÇIK: iki onay kutusu, yeni sekmede yasal bağlantılar, cayma notu', () => {
    ciz({ tuketiciMi: true }, { satisKipiAcik: true })
    kabulAc()
    const onay = kutu().querySelector('[data-tuketici-onay]') as HTMLElement
    expect(within(onay).getAllByRole('checkbox')).toHaveLength(2)
    const onBilgi = within(onay).getByRole('link', { name: 'Ön bilgilendirme formunu' })
    expect(onBilgi.getAttribute('href')).toBe(adresler.onBilgi)
    expect(onBilgi.getAttribute('target')).toBe('_blank')
    expect(onBilgi.getAttribute('rel')).toContain('noopener')
    expect(within(onay).getByRole('link', { name: 'Mesafeli satış sözleşmesini' }).getAttribute('href')).toBe(adresler.mesafeli)
    expect(within(onay).getByText(/Teslimden sonra 14 gün içinde gerekçe göstermeden cayma hakkınız vardır/)).toBeTruthy()
  })

  it('satış kipi KAPALI (B2B akışı) ya da alıcı tüketici değilse onaylar çizilmez', () => {
    ciz({ tuketiciMi: true }, { satisKipiAcik: false })
    kabulAc()
    expect(kutu().querySelector('[data-tuketici-onay]')).toBeNull()
    cleanup()
    ciz({ tuketiciMi: false }, { satisKipiAcik: true })
    kabulAc()
    expect(kutu().querySelector('[data-tuketici-onay]')).toBeNull()
  })

  it('iki onay işaretsizken "Kod gönder" -> "Devam etmek için iki metni de onaylayın." (role=alert); işaretlenince hata kalkar', () => {
    ciz({ tuketiciMi: true }, { satisKipiAcik: true })
    kabulAc()
    adYaz('Ali Veli')
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Kod gönder' }))
    expect(uyarilar(kutu()).map((a) => a.textContent)).toContain('Devam etmek için iki metni de onaylayın.')
    expect(kapaliSatiri(kutu())).toBeNull()
    for (const onay of within(kutu()).getAllByRole('checkbox')) fireEvent.click(onay)
    expect(within(kutu()).queryByText('Devam etmek için iki metni de onaylayın.')).toBeNull()
  })
})

describe('TO3-14: kod notu, "Kod gönder"; uçlar kapalı', () => {
  it('kod notu ve iki düğme; ad dolu (B2B) -> "Kod gönder" kapalı bildirimi (role=status) verir, ağ çağrısı yok, kod alanı açılmaz', () => {
    ciz()
    kabulAc()
    expect(within(kutu()).getByText(/tek kullanımlık bir kod göndereceğiz/)).toBeTruthy()
    adYaz('Ali Veli')
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Kod gönder' }))
    const kapali = kapaliSatiri(kutu())
    expect(kapali?.textContent).toBe(KAPALI_UYARI)
    expect(kapali?.getAttribute('role')).toBe('status')
    expect(fetchSahte).not.toHaveBeenCalled()
    expect(within(kutu()).queryByLabelText(/Doğrulama kodu/)).toBeNull()
  })

  it('EN kapalı bildirimi "Sending is not open yet"', () => {
    ciz({}, { dil: 'en' })
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Accept quotation' }))
    fireEvent.change(within(kutu()).getByLabelText(/Your full name/i), { target: { value: 'Ali Veli' } })
    fireEvent.click(within(kutu()).getByRole('button', { name: /Send code/i }))
    expect(kapaliSatiri(kutu())?.textContent).toBe('Sending is not open yet')
  })

  it('uçlar AÇIK bayrağı verilse de eylemler yoksa kapalı sayılır (kapalı bildirim, ağ yok)', () => {
    ciz({}, { ucAcik: true, eylemler: undefined })
    kabulAc()
    adYaz('Ali Veli')
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Kod gönder' }))
    expect(kapaliSatiri(kutu())?.textContent).toBe(KAPALI_UYARI)
    expect(fetchSahte).not.toHaveBeenCalled()
  })
})

describe('TO3-14 / TO3-15: doğrulama kodu (uçlar AÇIKKEN, sahte eylemlerle); önizleme kodu ASLA', () => {
  const kodluSonuc = { tur: 'tamam' as const, kod: '987654' }

  async function kodAsamasi(e: TeklifOnayEylemleri) {
    ciz({}, { ucAcik: true, eylemler: e })
    kabulAc()
    adYaz('Ali Veli')
    await act(async () => {
      fireEvent.click(within(kutu()).getByRole('button', { name: 'Kod gönder' }))
    })
  }
  const kodYaz = (kod: string) => fireEvent.change(within(kutu()).getByLabelText(/Doğrulama kodu/), { target: { value: kod } })
  const onayla = async () => {
    await act(async () => {
      fireEvent.click(within(kutu()).getByRole('button', { name: 'Kabul ediyorum' }))
    })
  }

  it('kod gidince kod alanı (6 hane, yalnız rakam), "Kodu yeniden gönder", "Kabul ediyorum", "Vazgeç"', async () => {
    await kodAsamasi(eylemSahte({ kodGonder: async () => kodluSonuc }))
    const kod = within(kutu()).getByLabelText(/Doğrulama kodu/) as HTMLInputElement
    expect(within(kutu()).getByText('6 haneli kod gönderildi; 10 dakika geçerli.')).toBeTruthy()
    fireEvent.change(kod, { target: { value: '12a34b56789' } })
    expect(kod.value).toBe('123456')
    expect(within(kutu()).getByRole('button', { name: 'Kodu yeniden gönder' })).toBeTruthy()
    expect(within(kutu()).getByRole('button', { name: 'Kabul ediyorum' })).toBeTruthy()
    expect(within(kutu()).getByRole('button', { name: 'Vazgeç' })).toBeTruthy()
  })

  it('sağlayıcı kodu geri verse bile ekranda "Önizleme kodu" ya da kodun kendisi ASLA görünmez, kod alanına doldurulmaz', async () => {
    await kodAsamasi(eylemSahte({ kodGonder: async () => kodluSonuc }))
    expect(document.body.textContent).not.toContain('987654')
    expect(document.body.textContent).not.toMatch(/Önizleme kodu|Preview code/i)
    expect((within(kutu()).getByLabelText(/Doğrulama kodu/) as HTMLInputElement).value).toBe('')
  })

  it('yanlış kod -> "Kod yanlış. Yeniden deneyin."; süre/deneme bitince -> "Kodun süresi doldu ya da deneme hakkı bitti. Yeni kod isteyin."', async () => {
    const sonuclar = [{ tur: 'kod_yanlis' as const }, { tur: 'kod_sure' as const }]
    await kodAsamasi(eylemSahte({ kabulEt: async () => sonuclar.shift() ?? { tur: 'hata' as const } }))
    kodYaz('111111')
    await onayla()
    expect(within(kutu()).getByText('Kod yanlış. Yeniden deneyin.')).toBeTruthy()
    await onayla()
    expect(within(kutu()).getByText('Kodun süresi doldu ya da deneme hakkı bitti. Yeni kod isteyin.')).toBeTruthy()
  })

  it('doğru kodla kabul -> kabul kutusu; kabul, istek ve ret alanları kalkar; çağrı sürüm ve KDV hariç toplamı taşır, alıcı türü istemciden gitmez', async () => {
    const cagrilar: KabulGirdisi[] = []
    const kabulEt = vi.fn(async (girdi: KabulGirdisi) => {
      cagrilar.push(girdi)
      return { tur: 'tamam' as const }
    })
    await kodAsamasi(eylemSahte({ kabulEt }))
    expect(kutu().querySelector('[data-kdv-haric-toplam]')).toBeNull()
    kodYaz('123456')
    await onayla()
    expect(kabulEt).toHaveBeenCalledWith(expect.objectContaining({ ad: 'Ali Veli', kod: '123456', surum: ORNEK.surum, gorulenToplam: ORNEK.toplamlar.araToplam }))
    expect(cagrilar[0]?.gorulenToplam).not.toBe(ORNEK.toplamlar.genel)
    expect(Object.keys(cagrilar[0] ?? {})).not.toContain('tuketici')
    expect(within(kutu()).getByText('Teklifi kabul ettiniz')).toBeTruthy()
    expect(within(kutu()).queryByRole('button', { name: 'Teklifi kabul et' })).toBeNull()
    expect(istekKarti()).toBeNull()
  })

  it('sunucu beklemede derse "kabul ettiniz" YAZILMAZ; bilgi kutusu çıkar, kabul/ret düğmeleri kalkar', async () => {
    await kodAsamasi(eylemSahte({ kabulEt: async () => ({ tur: 'beklemede' as const }) }))
    kodYaz('123456')
    await onayla()
    expect(kutu().querySelector('[data-kabul-beklemede]')?.textContent).toContain('Onayınız alındı. Tutar için satıcı teyidi gerekiyor')
    expect(within(kutu()).queryByText('Teklifi kabul ettiniz')).toBeNull()
    expect(within(kutu()).queryByRole('button', { name: 'Teklifi kabul et' })).toBeNull()
    expect(within(kutu()).queryByRole('button', { name: 'Teklifi reddet' })).toBeNull()
  })

  it('sürüm uyuşmazlığı -> güncel KDV hariç toplam gösterilir, kabul edilmiş SAYILMAZ, form açık kalır', async () => {
    await kodAsamasi(eylemSahte({ kabulEt: async () => ({ tur: 'surum_uyusmadi' as const, guncelToplam: 13000 }) }))
    kodYaz('123456')
    await onayla()
    expect(kutu().querySelector('[data-surum-uyarisi]')?.textContent).toContain('Güncel KDV hariç toplam: 13.000,00 ₺.')
    expect(within(kutu()).queryByText('Teklifi kabul ettiniz')).toBeNull()
    expect(within(kutu()).getByRole('button', { name: 'Kabul ediyorum' })).toBeTruthy()
  })

  it('eski hata sonucu (hata) eski bildirimi verir, yeni bant çıkmaz ve form açık kalır', async () => {
    await kodAsamasi(eylemSahte({ kabulEt: async () => ({ tur: 'hata' as const }) }))
    kodYaz('123456')
    await onayla()
    expect(kutu().querySelector('[data-surum-uyarisi]')).toBeNull()
    expect(kutu().querySelector('[data-kabul-beklemede]')).toBeNull()
    expect(within(kutu()).queryByText('Teklifi kabul ettiniz')).toBeNull()
    expect(within(kutu()).getByRole('button', { name: 'Kabul ediyorum' })).toBeTruthy()
  })

  it('HATA YOLU: ağ/eylem hatası (eylem reddedilir) -> genel hata metni (role=alert), ham hata görünmez', async () => {
    ciz({}, { ucAcik: true, eylemler: eylemSahte({ kodGonder: () => Promise.reject(new Error('ECONNRESET-HAM')) }) })
    kabulAc()
    adYaz('Ali Veli')
    await act(async () => {
      fireEvent.click(within(kutu()).getByRole('button', { name: 'Kod gönder' }))
    })
    expect(uyarilar(kutu())[0]?.textContent).toContain('Bağlantı kurulamadı')
    expect(document.body.textContent).not.toContain('ECONNRESET')
  })

  async function kabulEdildi(tuketiciMi: boolean) {
    ciz({ tuketiciMi }, { satisKipiAcik: true, ucAcik: true, eylemler: eylemSahte() })
    kabulAc()
    adYaz('Ali Veli')
    for (const onay of within(kutu()).queryAllByRole('checkbox')) fireEvent.click(onay)
    await act(async () => {
      fireEvent.click(within(kutu()).getByRole('button', { name: 'Kod gönder' }))
    })
    kodYaz('123456')
    await onayla()
  }

  it('tüketici kabulünde kopya cümlesi ön bilgilendirme ve sözleşmeyi de anar; tüketici değilse yalnız kabul özeti', async () => {
    await kabulEdildi(true)
    expect(kutu().textContent).toContain('Kabul özeti, ön bilgilendirme formu ve sözleşme e-posta adresinize gönderildi.')
    cleanup()
    await kabulEdildi(false)
    expect(kutu().textContent).toContain('Kabul özeti e-posta adresinize gönderildi.')
    expect(kutu().textContent).not.toContain('ön bilgilendirme formu ve sözleşme e-posta')
  })
})

describe('TO3-16: Yazdır / PDF', () => {
  it('her durumda görünür ve window.print çağırır', () => {
    const yazdir = vi.fn()
    vi.stubGlobal('print', yazdir)
    for (const g of [{}, { durum: 'taslak' as const }, { durum: 'kabul' as const }, { durum: 'iptal' as const }]) {
      ciz(g)
      expect(within(kutu()).getByRole('button', { name: 'Yazdır / PDF' })).toBeTruthy()
      cleanup()
    }
    ciz()
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Yazdır / PDF' }))
    expect(yazdir).toHaveBeenCalledTimes(1)
  })

  it('beforeprint olayında adresten k (bağlantı belirteci) düşer, afterprint olayında geri gelir; başka sorgu ve parça korunur', () => {
    window.history.replaceState(null, '', '/tr/teklif/TK20260002?k=gizli-belirtec&dil=tr#ust')
    ciz()
    window.dispatchEvent(new Event('beforeprint'))
    expect(window.location.pathname + window.location.search + window.location.hash).toBe('/tr/teklif/TK20260002?dil=tr#ust')
    expect(window.location.href).not.toContain('gizli-belirtec')
    window.dispatchEvent(new Event('afterprint'))
    expect(window.location.search).toBe('?k=gizli-belirtec&dil=tr')
    expect(window.location.hash).toBe('#ust')
    window.history.replaceState(null, '', '/')
  })

  it('Ctrl+P yolu: düğmeye basılmadan yalnız olaylarla da düşer ve geri gelir; ikinci beforeprint adresi bozmaz', () => {
    window.history.replaceState(null, '', '/tr/teklif/TK20260002?k=gizli')
    ciz()
    window.dispatchEvent(new Event('beforeprint'))
    window.dispatchEvent(new Event('beforeprint'))
    expect(window.location.search).toBe('')
    window.dispatchEvent(new Event('afterprint'))
    expect(window.location.search).toBe('?k=gizli')
    window.history.replaceState(null, '', '/')
  })

  it('print() dönüşüne güvenilmez: print hiç dönmese de adres yalnız afterprint ile geri gelir; bileşen kalkarsa adres geri konur, dinleyiciler çıkar', () => {
    window.history.replaceState(null, '', '/tr/teklif/TK20260002?k=gizli')
    vi.stubGlobal('print', () => window.dispatchEvent(new Event('beforeprint')))
    const { unmount } = ciz()
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Yazdır / PDF' }))
    expect(window.location.search).toBe('')
    unmount()
    expect(window.location.search).toBe('?k=gizli')
    window.dispatchEvent(new Event('beforeprint'))
    expect(window.location.search).toBe('?k=gizli')
    window.history.replaceState(null, '', '/')
  })

  it('adreste k yoksa adres değişmez ve yazdırma yine çalışır', () => {
    window.history.replaceState(null, '', '/tr/teklif/TK20260002')
    const yazdir = vi.fn()
    vi.stubGlobal('print', yazdir)
    ciz()
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Yazdır / PDF' }))
    expect(yazdir).toHaveBeenCalledTimes(1)
    expect(window.location.pathname + window.location.search).toBe('/tr/teklif/TK20260002')
    window.history.replaceState(null, '', '/')
  })
})

describe('TO3-23: mesajlar (uç YOK: sahte başarı yok)', () => {
  const alan = () => within(mesajKarti()).getByLabelText(/Mesajınız/) as HTMLTextAreaElement

  it('"Gönder" -> kapalı bildirimi (role=status); mesaj korunur; ağ çağrısı yok; geçmişe satır EKLENMEZ', () => {
    ciz()
    fireEvent.change(alan(), { target: { value: 'Merhaba, teslim süresi nedir?' } })
    fireEvent.click(within(mesajKarti()).getByRole('button', { name: 'Gönder' }))
    expect(kapaliSatiri(mesajKarti())?.textContent).toBe(KAPALI_UYARI)
    expect(alan().value).toBe('Merhaba, teslim süresi nedir?')
    expect(mesajKarti().querySelectorAll('[data-mesaj-satiri]')).toHaveLength(0)
    expect(fetchSahte).not.toHaveBeenCalled()
  })

  it('boş mesajda da sahte başarı yok: kapalı bildirimi ya da alan hatası; "gönderildi" denmez', () => {
    ciz()
    fireEvent.click(within(mesajKarti()).getByRole('button', { name: 'Gönder' }))
    expect(mesajKarti().textContent).not.toMatch(/iletildi|gönderildi/i)
    expect(fetchSahte).not.toHaveBeenCalled()
  })

  it('2000 karakterden uzun mesaj 2000\'e kırpılır', () => {
    ciz()
    fireEvent.change(alan(), { target: { value: 'a'.repeat(2500) } })
    expect(alan().value.length).toBeLessThanOrEqual(2000)
  })

  it('kapalı teklifte de mesaj kartı çalışır (kapalı bildirimi)', () => {
    ciz({ durum: 'iptal' })
    fireEvent.change(alan(), { target: { value: 'Soru' } })
    fireEvent.click(within(mesajKarti()).getByRole('button', { name: 'Gönder' }))
    expect(kapaliSatiri(mesajKarti())?.textContent).toBe(KAPALI_UYARI)
  })
})

describe('TO3-19 / TO3-20: değişiklik isteği ve ret TEK kartta (uçlar kapalı)', () => {
  const istekAlani = () => within(istekKarti()).getByPlaceholderText('Ör. 2. kattaki fanların adedi 6 olsun') as HTMLTextAreaElement
  const gonder = () => within(istekKarti()).getByRole('button', { name: 'Gönder' })

  it('başlık, açıklama, alan, "Gönder"; istek boşken "İsteğinizi kutuya yazın." (role=alert), ağ yok', () => {
    ciz()
    expect(within(istekKarti()).getByRole('heading', { level: 3, name: 'Değişiklik iste' })).toBeTruthy()
    expect(within(istekKarti()).getByText('Adet, ürün ya da koşul değişikliğini yazın; firma yeni sürüm gönderir.')).toBeTruthy()
    fireEvent.click(gonder())
    expect(uyarilar(istekKarti()).map((a) => a.textContent)).toContain('İsteğinizi kutuya yazın.')
    expect(fetchSahte).not.toHaveBeenCalled()
  })

  it('yazılı istek -> kapalı bildirimi; ağ çağrısı yok; yazı korunur', () => {
    ciz()
    fireEvent.change(istekAlani(), { target: { value: 'Adedi 6 yapın' } })
    fireEvent.click(gonder())
    expect(kapaliSatiri(istekKarti())?.textContent).toBe(KAPALI_UYARI)
    expect(istekAlani().value).toBe('Adedi 6 yapın')
    expect(fetchSahte).not.toHaveBeenCalled()
  })

  it('uçlar AÇIK (sahte eylemle) -> "İsteğiniz firmaya iletildi." (role=status), alan kalkar, ret alanı da kalkar', async () => {
    const istekGonder = vi.fn(async () => ({ tur: 'tamam' as const }))
    ciz({}, { ucAcik: true, eylemler: eylemSahte({ istekGonder }) })
    fireEvent.change(istekAlani(), { target: { value: 'Adedi 6 yapın' } })
    await act(async () => {
      fireEvent.click(gonder())
    })
    expect(istekGonder).toHaveBeenCalledWith({ metin: 'Adedi 6 yapın', surum: ORNEK.surum, gorulenToplam: ORNEK.toplamlar.araToplam })
    expect(within(istekKarti()).getByText('İsteğiniz firmaya iletildi.').getAttribute('role')).toBe('status')
    expect(within(istekKarti()).queryByPlaceholderText('Ör. 2. kattaki fanların adedi 6 olsun')).toBeNull()
    expect(within(istekKarti()).queryByLabelText(/Ret nedeni/)).toBeNull()
  })

  it('istek sürüm uyuşmazlığında güncel KDV hariç toplamı gösterir ve "iletildi" DEMEZ', async () => {
    ciz({}, { ucAcik: true, eylemler: eylemSahte({ istekGonder: async () => ({ tur: 'surum_uyusmadi' as const, guncelToplam: 13000 }) }) })
    fireEvent.change(istekAlani(), { target: { value: 'Adedi 6 yapın' } })
    await act(async () => {
      fireEvent.click(gonder())
    })
    expect(kutu().querySelector('[data-surum-uyarisi]')?.textContent).toContain('13.000,00 ₺')
    expect(within(istekKarti()).queryByText('İsteğiniz firmaya iletildi.')).toBeNull()
  })

  it('ret nedeni boşken "Reddetmek için nedeni kutuya yazın."; yazılıysa kapalı bildirimi ve ağ yok', () => {
    ciz()
    fireEvent.click(within(istekKarti()).getByRole('button', { name: 'Teklifi reddet' }))
    expect(uyarilar(istekKarti()).map((a) => a.textContent)).toContain('Reddetmek için nedeni kutuya yazın.')
    fireEvent.change(within(istekKarti()).getByLabelText(/Ret nedeni/), { target: { value: 'Bütçe uygun değil' } })
    fireEvent.click(within(istekKarti()).getByRole('button', { name: 'Teklifi reddet' }))
    expect(kapaliSatiri(istekKarti())?.textContent).toBe(KAPALI_UYARI)
    expect(fetchSahte).not.toHaveBeenCalled()
  })

  it('uçlar AÇIK -> ret çağrılır, neden iletilir; ret kapanışı "Teklif reddedildi" kutusuna döner', async () => {
    const reddet = vi.fn(async () => ({ tur: 'tamam' as const }))
    ciz({}, { ucAcik: true, eylemler: eylemSahte({ reddet }) })
    fireEvent.change(within(istekKarti()).getByLabelText(/Ret nedeni/), { target: { value: 'Bütçe uygun değil' } })
    await act(async () => {
      fireEvent.click(within(istekKarti()).getByRole('button', { name: 'Teklifi reddet' }))
    })
    expect(reddet).toHaveBeenCalledWith({ neden: 'Bütçe uygun değil', surum: ORNEK.surum, gorulenToplam: ORNEK.toplamlar.araToplam })
    expect(within(kutu()).queryByRole('button', { name: 'Teklifi kabul et' })).toBeNull()
  })

  it('ret sürüm uyuşmazlığında güncel KDV hariç toplam gösterilir ve ret kapanışı çizilmez', async () => {
    ciz({}, { ucAcik: true, eylemler: eylemSahte({ reddet: async () => ({ tur: 'surum_uyusmadi' as const, guncelToplam: 13000 }) }) })
    fireEvent.change(within(istekKarti()).getByLabelText(/Ret nedeni/), { target: { value: 'Bütçe uygun değil' } })
    await act(async () => {
      fireEvent.click(within(istekKarti()).getByRole('button', { name: 'Teklifi reddet' }))
    })
    expect(kutu().querySelector('[data-surum-uyarisi]')?.textContent).toContain('13.000,00 ₺')
    expect(within(istekKarti()).getByRole('button', { name: 'Teklifi reddet' })).toBeTruthy()
  })

  it('kabul edilmiş, kapalı ve süresi dolmuş teklifte istek ve ret kartı yok', () => {
    for (const g of [{ durum: 'kabul' as const }, { durum: 'taslak' as const }, { durum: 'kismi_siparis' as const }, { gecerlilik: '2026-12-20' }]) {
      ciz(g)
      expect(istekKarti(), JSON.stringify(g)).toBeNull()
      expect(within(kutu()).queryByText('Değişiklik iste')).toBeNull()
      cleanup()
    }
  })
})

describe('TO3-21: imzalı teklif yükleme', () => {
  it('başlık, "Dosya seç" ve not; gönderim açık değilken seçilen dosya alınmaz, kapalı bildirimi görünür, ağ yok', () => {
    ciz()
    expect(within(imzaliKarti()).getByText('İmzalı teklifi yükle')).toBeTruthy()
    expect(within(imzaliKarti()).getByText('Kaşeli ve imzalı PDF ya da fotoğraf.')).toBeTruthy()
    expect(within(imzaliKarti()).getByText('Dosya seç')).toBeTruthy()
    const girdi = imzaliKarti().querySelector('input[type="file"]') as HTMLInputElement
    expect(girdi.multiple).toBe(false)
    fireEvent.change(girdi, { target: { files: [new File(['x'], 'teklif-imzali.pdf', { type: 'application/pdf' })] } })
    expect(kapaliSatiri(imzaliKarti())?.textContent).toBe(KAPALI_UYARI)
    expect(within(imzaliKarti()).queryByText('Yüklendi: teklif-imzali.pdf')).toBeNull()
    expect(fetchSahte).not.toHaveBeenCalled()
  })

  it('kabulden sonra da görünür; yüklenmiş dosya "Yüklendi: {ad}" der', () => {
    ciz({ durum: 'kabul', imzaliDosyaAdi: 'imzali-teklif.pdf', kabul: { ad: 'Ali', unvan: null, tarih: '2026-12-22', tuketici: false } })
    expect(within(imzaliKarti()).getByText('İmzalı teklifi yükle')).toBeTruthy()
    expect(within(imzaliKarti()).getByText('Yüklendi: imzali-teklif.pdf')).toBeTruthy()
  })

  it('uçlar AÇIK (sahte eylemle) -> seçilen dosya yüklenir ve adı yazılır', async () => {
    const dosyaYukle = vi.fn(async (d: File) => ({ tur: 'tamam' as const, ad: d.name }))
    ciz({}, { ucAcik: true, eylemler: eylemSahte({ dosyaYukle }) })
    const girdi = imzaliKarti().querySelector('input[type="file"]') as HTMLInputElement
    const dosya = new File(['x'], 'teklif-imzali.pdf', { type: 'application/pdf' })
    await act(async () => {
      fireEvent.change(girdi, { target: { files: [dosya] } })
    })
    await waitFor(() => expect(dosyaYukle).toHaveBeenCalledWith(dosya))
    expect(within(imzaliKarti()).getAllByText('Yüklendi: teklif-imzali.pdf').length).toBeGreaterThan(0)
  })

  it('HATA YOLU: yükleme eylemi reddedilirse genel hata (role=alert), ham hata görünmez', async () => {
    const dosyaYukle = vi.fn(() => Promise.reject(new Error('DOSYA-HAM-HATA')))
    ciz({}, { ucAcik: true, eylemler: eylemSahte({ dosyaYukle }) })
    const girdi = imzaliKarti().querySelector('input[type="file"]') as HTMLInputElement
    await act(async () => {
      fireEvent.change(girdi, { target: { files: [new File(['x'], 'a.pdf', { type: 'application/pdf' })] } })
    })
    expect(uyarilar(imzaliKarti()).length).toBeGreaterThan(0)
    expect(document.body.textContent).not.toContain('DOSYA-HAM-HATA')
  })
})

describe('karar sütunu erişilebilirlik (axe)', () => {
  it('kabul formu açık (tüketici, hata satırlarıyla) ve istek hata satırı açıkken ihlal yok', async () => {
    const { container } = ciz({ tuketiciMi: true }, { satisKipiAcik: true })
    kabulAc()
    fireEvent.click(within(kutu()).getByRole('button', { name: 'Kod gönder' }))
    fireEvent.click(within(istekKarti()).getByRole('button', { name: 'Gönder' }))
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0)
    expect((await axe(container, { rules: { 'heading-order': { enabled: false } } })).violations).toEqual([])
  })
})
