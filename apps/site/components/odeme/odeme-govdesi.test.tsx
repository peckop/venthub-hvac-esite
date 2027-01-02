import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import type { QuotePanelUrun } from '@/components/ds/shell/QuotePanel'
import { KabukListeBaglam, ListePaneliBaglam, type KabukListesi } from '@/components/kabuk/liste-saglayici'
import type { Dil } from '@/lib/dil'
import { odemeMetniDilden } from './dilden-metin'
import type { OdemeAyari } from './hesap'
import { VARSAYILAN_AYAR } from './hesap'
import { OdemeGovdesi, type OdemeGovdesiAdresleri } from './odeme-govdesi'
import { SON_ADIM_KILIDI_MS } from './odeme-formu'

/**
 * URN-353 (şartname OD-1..OD-33): ödeme gövdesi gerçek DS bileşenleri ve gerçek sözlükle çizilir. Beklenen metinler düz yazıdır (sözlükten bağımsız):
 * anahtar yanlış bağlanırsa test kırmızı olur. Hiçbir test ağ, depo ya da ödeme ucu çağırmaz: `fetch` casusu sıfır çağrı bekler.
 */
const ADRES: Record<Dil, OdemeGovdesiAdresleri> = {
  tr: { urunler: '/tr/urunler', giris: '/tr/auth/login', onBilgi: '/tr/yasal/on-bilgilendirme', mesafeli: '/tr/yasal/mesafeli-satis', destek: '/tr/destek' },
  en: { urunler: '/en/products', giris: '/en/auth/login', onBilgi: '/en/legal/pre-information', mesafeli: '/en/legal/distance-sales', destek: '/en/support' },
}

const FIYATLI: QuotePanelUrun = { sku: 'NIC-11901', ad: 'Nicotra Radyal Fan', kod: 'NIC-11901', adet: 2, fiyat: 6306.63 }
/** Havale alıcısı ve IBAN dolu ayar: gönderim kapısı (STS-106 K1) havalede ikisini ister. */
const HAVALE_AYAR: OdemeAyari = { ...VARSAYILAN_AYAR, havale: { alici: 'VentHub Ltd.', iban: 'TR000000000000000000000000' } }
const FIYATSIZ: QuotePanelUrun = { sku: 'VRT-30134', ad: 'Vortice Duvar Fanı', kod: 'VRT-30134', adet: 1 }

function listeKur(urunler: QuotePanelUrun[], fazla: Partial<KabukListesi> = {}): KabukListesi {
  return { urunler, ekle: vi.fn(), onAdet: vi.fn(), onSil: vi.fn(), onGeriKoy: vi.fn(), onTemizle: vi.fn(), onAc: vi.fn(), iller: [], ...fazla }
}

interface CizEk {
  teklifSkulari?: ReadonlySet<string>
  ayar?: OdemeAyari
  reddedildi?: boolean
  onGonder?: (durum: unknown) => void | Promise<void>
  panelAyarla?: (acik: boolean) => void
  adresler?: OdemeGovdesiAdresleri
}

function agac(dil: Dil, kip: 'teklif' | 'satis', liste: KabukListesi | null, ek: CizEk = {}) {
  const govde = (
    <OdemeGovdesi
      kip={kip}
      dil={dil}
      metin={odemeMetniDilden(dil)}
      adresler={ek.adresler ?? ADRES[dil]}
      {...(ek.ayar === undefined ? {} : { ayar: ek.ayar })}
      {...(ek.teklifSkulari === undefined ? {} : { teklifSkulari: ek.teklifSkulari })}
      {...(ek.reddedildi === undefined ? {} : { reddedildi: ek.reddedildi })}
      {...(ek.onGonder === undefined ? {} : { onGonder: ek.onGonder })}
    />
  )
  const panel = { acik: false, ayarla: ek.panelAyarla ?? vi.fn() }
  const ic = liste === null ? govde : <KabukListeBaglam.Provider value={liste}>{govde}</KabukListeBaglam.Provider>
  return <ListePaneliBaglam.Provider value={panel}>{ic}</ListePaneliBaglam.Provider>
}

async function ciz(dil: Dil, kip: 'teklif' | 'satis', liste: KabukListesi | null, ek: CizEk = {}) {
  const sonuc = render(agac(dil, kip, liste, ek))
  // Liste tarayıcıda okunur: boş durum bir sonraki görevde çizilir.
  await act(async () => {
    await new Promise((coz) => setTimeout(coz, 5))
  })
  return sonuc
}

/** "İl" etiketi ("İlçe" ile karışmaz). */
const IL = /^İl(?!çe)/
const yaz = (etiket: string | RegExp, deger: string) => fireEvent.change(screen.getByLabelText(etiket), { target: { value: deger } })
const tikla = (ad: string | RegExp) => fireEvent.click(screen.getByRole('button', { name: ad }))

/** 1. adımı geçerli doldurur (kargo tek seçenek: kendiliğinden seçilidir; il listesi boş: serbest yazı). */
function adim1Doldur() {
  yaz(/^E-posta/, 'ayse@firma.com')
  yaz(/^Ad soyad/, 'Ayşe Yılmaz')
  yaz(/^Telefon/, '05320000000')
  yaz(IL, 'Ankara')
  yaz(/^Adres/, 'Atatürk Bulvarı 1')
}

let fetchCasusu: ReturnType<typeof vi.spyOn>
let saatCasusu: ReturnType<typeof vi.spyOn>
let simdi = 0
beforeEach(() => {
  fetchCasusu = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('ağ çağrısı beklenmiyor'))
  // Son adım kilidi (STS-106 Ö1) süreye bakar: varsayılan saat her okumada ileri atlar (kilit geçmiş sayılır); kilidi sınayan test saati dondurur.
  simdi = 0
  saatCasusu = vi.spyOn(Date, 'now').mockImplementation(() => (simdi += SON_ADIM_KILIDI_MS + 1))
  window.scrollTo = vi.fn()
})
afterEach(() => {
  cleanup()
  expect(fetchCasusu).not.toHaveBeenCalled()
  fetchCasusu.mockRestore()
  saatCasusu.mockRestore()
})

describe('ödeme: teklif kipi (bugünkü şalter, OD-1..OD-4)', () => {
  it('TR: yalnız "teklifle çalışıyor" mesajı ve "Ürünlere göz atın"; form, adım, özet ve alan YOK', async () => {
    const { container } = await ciz('tr', 'teklif', listeKur([FIYATLI]))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ödeme')
    expect(screen.getByText('Dört adım: teslimat, fatura, ödeme ve onay.')).toBeTruthy()
    expect(screen.getByText('Bu mağaza şu an teklifle çalışıyor; sipariş verilemez. Ürünleri teklif listesine ekleyip teklif isteyebilirsiniz.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ürünlere göz atın' }).getAttribute('href')).toBe('/tr/urunler')
    expect(container.querySelector('[data-kip="teklif"]')).not.toBeNull()
    expect(container.querySelector('input, select, textarea')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Devam' })).toBeNull()
    expect(screen.queryByText('Sipariş özeti')).toBeNull()
    expect(screen.queryByText('Teslimat')).toBeNull()
  })

  it('EN: mesaj ve düğme İngilizce', async () => {
    await ciz('en', 'teklif', listeKur([FIYATLI]))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Checkout')
    expect(screen.getByRole('link', { name: 'Browse products' }).getAttribute('href')).toBe('/en/products')
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull()
  })

  it('liste boşken de (ya da bağlam yokken) aynı mesaj; boş sepet metni teklif kipinde çizilmez', async () => {
    await ciz('tr', 'teklif', null)
    expect(screen.getByText(/teklifle çalışıyor/)).toBeTruthy()
    expect(screen.queryByText('Sepetiniz boş.')).toBeNull()
  })

  it('konum şeridi (kırıntı) YOK: prototip Odeme.dc.html çizmez (STS-132); "Anasayfa" bağlantısı sayfa gövdesinde çıkmaz', async () => {
    const { container } = await ciz('tr', 'teklif', listeKur([FIYATLI]))
    expect(container.querySelector('nav')).toBeNull()
    expect(screen.queryByRole('link', { name: 'Anasayfa' })).toBeNull()
    expect(container.textContent).not.toContain('›')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ödeme')
  })

  it('axe: teklif kipi', async () => {
    const { container } = await ciz('tr', 'teklif', listeKur([FIYATLI]))
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('ödeme: satış kipi, boş durum (OD-5)', () => {
  it('liste boş: "Sepetiniz boş." ve ürünlere götüren düğme; form yok', async () => {
    const { container } = await ciz('tr', 'satis', listeKur([]))
    expect(screen.getByText('Sepetiniz boş.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ürünlere göz atın' }).getAttribute('href')).toBe('/tr/urunler')
    expect(container.querySelector('input')).toBeNull()
  })

  it('yalnız teklif bayraklı kalem varsa ödeme boştur (VRP-33)', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI]), { teklifSkulari: new Set(['NIC-11901']) })
    expect(screen.getByText('Sepetiniz boş.')).toBeTruthy()
  })

  it('EN: "Your basket is empty."', async () => {
    await ciz('en', 'satis', listeKur([]))
    expect(screen.getByText(/basket is empty|cart is empty/i)).toBeTruthy()
  })
})

describe('ödeme: satış kipi, adım 1 Teslimat (OD-7..OD-11)', () => {
  it('başlık, dört adım, alanlar ve özet; misafir notu ve giriş bağlantısı', async () => {
    const { container } = await ciz('tr', 'satis', listeKur([FIYATLI, FIYATSIZ]))
    expect(container.querySelector('[data-kip="satis"]')).not.toBeNull()
    const adimlar = screen.getByRole('list', { name: 'Ödeme adımları' })
    expect(within(adimlar).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringContaining('Teslimat'),
      expect.stringContaining('Fatura'),
      expect.stringContaining('Ödeme'),
      expect.stringContaining('Onay'),
    ])
    expect(screen.getByLabelText(/^E-posta/)).toBeTruthy()
    expect(screen.getByText('Üye olmanız gerekmez; sipariş onayı ve fatura bu adrese gider.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Hesabınız varsa giriş yapın' }).getAttribute('href')).toBe('/tr/auth/login')
    expect(screen.getByRole('heading', { level: 3, name: 'Teslim şekli' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: 'Teslimat adresi' })).toBeTruthy()
    expect(screen.getByText('Adrese teslim')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Devam' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Geri' })).toBeNull()
  })

  it('özet: ürün satırları, ara toplam, KDV %20, toplam; fiyatsız satır "Fiyat sorulur" ve toplam uyarısı', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI, FIYATSIZ]))
    expect(screen.getByText('Sipariş özeti')).toBeTruthy()
    expect(screen.getByText('NIC-11901 · 2 adet')).toBeTruthy()
    expect(screen.getByText('₺12.613,26')).toBeTruthy()
    expect(screen.getByText('Fiyat sorulur')).toBeTruthy()
    expect(screen.getByText('Ara toplam (KDV hariç) · ₺12.613,26')).toBeTruthy()
    expect(screen.getByText('KDV %20 · ₺2.522,65')).toBeTruthy()
    expect(screen.getByText('Toplam ₺15.135,91')).toBeTruthy()
    expect(screen.getByText('Fiyatsız 1 kalem toplama dahil değildir.')).toBeTruthy()
  })

  it('özet EN: tekil ve çoğul fiyatsız uyarısı ve "Price on request"', async () => {
    const IKINCI: QuotePanelUrun = { sku: 'X-2', ad: 'İkinci', adet: 1 }
    await ciz('en', 'satis', listeKur([FIYATLI, FIYATSIZ, IKINCI]))
    expect(screen.getAllByText('Price on request')).toHaveLength(2)
    expect(screen.getByText('2 items without a price are not included in the total.')).toBeTruthy()
    expect(screen.getByText('Total ₺15,135.91')).toBeTruthy()
  })

  it('"Sepeti düzenle" kabuğun liste panelini açar', async () => {
    const ayarla = vi.fn()
    await ciz('tr', 'satis', listeKur([FIYATLI]), { panelAyarla: ayarla })
    tikla('Sepeti düzenle')
    expect(ayarla).toHaveBeenCalledWith(true)
  })

  it('autocomplete: e-posta email, ad name, telefon tel, ilçe address-level2, adres street-address', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI]))
    const oto = (etiket: RegExp) => screen.getByLabelText(etiket).getAttribute('autocomplete')
    expect(oto(/^E-posta/)).toBe('email')
    expect(oto(/^Ad soyad/)).toBe('name')
    expect(oto(/^Telefon/)).toBe('tel')
    expect(oto(/^İlçe/)).toBe('address-level2')
    expect(oto(/^Adres/)).toBe('street-address')
  })

  it('boş "Devam": adım değişmez, "Eksik bilgi" kutusu eksikleri yazar, düğme yanında "N eksik"', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI]))
    tikla('Devam')
    expect(screen.getByText('Eksik bilgi')).toBeTruthy()
    expect(screen.getByText(/Geçerli bir e-posta yazın\./)).toBeTruthy()
    expect(screen.getByText(/Teslimat adresini seçin ya da ad, telefon, il ve adresi yazın\./)).toBeTruthy()
    expect(screen.getByText('2 eksik')).toBeTruthy()
    expect(screen.getByLabelText(/^E-posta/).getAttribute('aria-invalid')).toBe('true')
    expect(screen.queryByRole('button', { name: 'Geri' })).toBeNull()
  })

  it('il listesi varsa il alanı seçimdir; liste yoksa serbest yazıdır (veri boş)', async () => {
    const { unmount } = await ciz('tr', 'satis', listeKur([FIYATLI], { iller: ['Ankara', 'İzmir'] }))
    expect(screen.getByRole('combobox', { name: IL })).toBeTruthy()
    unmount()
    await ciz('tr', 'satis', listeKur([FIYATLI], { iller: [] }))
    expect(screen.queryByRole('combobox', { name: IL })).toBeNull()
    expect(screen.getByLabelText(IL).tagName).toBe('INPUT')
  })

  it('iller yüklenemezse (işlev reddedilir) il alanı serbest yazıya düşer', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI], { iller: () => Promise.reject(new Error('yok')) }))
    expect(screen.getByLabelText(IL).tagName).toBe('INPUT')
  })

  it('birden çok teslim şekli: seçim istenir, mağazadan teslimde adres alanları kalkar ve teslim yeri yazılır', async () => {
    const ayar: OdemeAyari = { ...VARSAYILAN_AYAR, teslimatlar: ['kargo', 'magaza'], magazaAdresi: 'Ostim, Ankara' }
    await ciz('tr', 'satis', listeKur([FIYATLI]), { ayar })
    tikla('Devam')
    expect(screen.getByText(/Teslim şeklini seçin\./)).toBeTruthy()
    fireEvent.click(screen.getByText('Mağazadan teslim'))
    expect(screen.getByText('Teslim yeri: Ostim, Ankara')).toBeTruthy()
    expect(screen.queryByLabelText(/^Telefon/)).toBeNull()
    expect(screen.queryByRole('heading', { level: 3, name: 'Teslimat adresi' })).toBeNull()
  })

  it('axe: adım 1 (hata kutusu açıkken de)', async () => {
    const { container } = await ciz('tr', 'satis', listeKur([FIYATLI]))
    expect((await axe(container)).violations).toEqual([])
    tikla('Devam')
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('ödeme: dört adımın akışı (OD-11..OD-31)', () => {
  it('1 → 2: adım geçilince özet satırı ve Geri görünür; Fatura adımı bireysel alanları taşır', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI]))
    adim1Doldur()
    tikla('Devam')
    expect(screen.getByLabelText(/^Ad soyad/)).toBeTruthy()
    expect((screen.getByLabelText(/^Ad soyad/) as HTMLInputElement).value).toBe('Ayşe Yılmaz')
    expect(screen.getByLabelText(/^T\.C\. kimlik no/).getAttribute('autocomplete')).toBe('off')
    expect(screen.getByRole('checkbox', { name: /Fatura adresi teslimat adresiyle aynı/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Geri' })).toBeTruthy()
    expect(window.scrollTo).toHaveBeenCalled()
  })

  it('adım 2: yanlış TCKN "11 hane" uyarısı verir; boş bırakılırsa geçer', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI]))
    adim1Doldur()
    tikla('Devam')
    yaz(/^T\.C\. kimlik no/, '123')
    tikla('Devam')
    expect(screen.getAllByText('T.C. kimlik no 11 hane olmalı.').length).toBeGreaterThan(0)
    yaz(/^T\.C\. kimlik no/, '')
    tikla('Devam')
    expect(screen.getByRole('radiogroup', { name: 'Ödeme yolu' })).toBeTruthy()
  })

  it('adım 2 firma: unvan, vergi no ve vergi dairesi istenir; fatura adresi farklıysa adres alanı açılır', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI]))
    adim1Doldur()
    tikla('Devam')
    fireEvent.click(screen.getByRole('tab', { name: 'Firma' }))
    expect(screen.getByLabelText(/^Ticari unvan/).getAttribute('autocomplete')).toBe('organization')
    expect(screen.getByLabelText(/^Vergi no/).getAttribute('autocomplete')).toBe('off')
    tikla('Devam')
    expect(screen.getAllByText(/Unvan, 10 haneli vergi no ve vergi dairesi gerekli\./).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('checkbox', { name: /Fatura adresi teslimat adresiyle aynı/ }))
    expect(screen.getByRole('textbox', { name: /^Fatura adresi/ })).toBeTruthy()
  })

  it('adım 3: yöntem seçilmeden geçilmez; kartta kesikli yer tutucu var, KART ALANI YOK', async () => {
    const { container } = await ciz('tr', 'satis', listeKur([FIYATLI]), { ayar: { ...VARSAYILAN_AYAR, taksit: 6 } })
    adim1Doldur()
    tikla('Devam')
    tikla('Devam')
    tikla('Devam')
    expect(screen.getAllByText(/Ödeme yolunu seçin\./).length).toBeGreaterThan(0)
    expect(screen.getByText(/En çok 6 taksit/)).toBeTruthy()
    fireEvent.click(screen.getByText('Kredi veya banka kartı'))
    expect(screen.getByText('Kart bilgilerinizi bu alanda, ödeme kuruluşunun güvenli formunda girersiniz.')).toBeTruthy()
    // OD-17 / F-2: form henüz bağlı değil; kutuda kalıcı "Henüz açık değil".
    expect(within(container.querySelector('[data-odeme-kart-yeri]') as HTMLElement).getByText('Henüz açık değil')).toBeTruthy()
    // Kart/kimlik alanı yok: bu adımda hiç giriş kutusu çizilmez ve cc-* otomatik doldurma özelliği hiçbir yerde geçmez.
    expect(container.querySelectorAll('input[type="text"], input[type="number"], input[type="password"]')).toHaveLength(0)
    expect(container.querySelector('[autocomplete^="cc-"]')).toBeNull()
  })

  it('havale: IBAN ayar verilmişse değerleriyle, verilmemişse "—" ile çizilir (hata yok)', async () => {
    const ayar: OdemeAyari = { ...VARSAYILAN_AYAR, havale: { alici: 'VentHub Ticaret A.Ş.', iban: 'TR00 0000 0000 0000 0000 0000 00' } }
    const { unmount } = await ciz('tr', 'satis', listeKur([FIYATLI]), { ayar })
    adim1Doldur()
    tikla('Devam')
    tikla('Devam')
    fireEvent.click(screen.getByText('Havale / EFT'))
    expect(screen.getByText('VentHub Ticaret A.Ş.')).toBeTruthy()
    expect(screen.getByText('TR00 0000 0000 0000 0000 0000 00')).toBeTruthy()
    unmount()
    await ciz('tr', 'satis', listeKur([FIYATLI]))
    adim1Doldur()
    tikla('Devam')
    tikla('Devam')
    fireEvent.click(screen.getByText('Havale / EFT'))
    // OD-21 / F-9 (S8): değer yokken de tablo çizilir; değerler "—" (alıcı unvanı ve IBAN uydurulmaz).
    expect(screen.getByText('Alıcı')).toBeTruthy()
    expect(screen.getByText('IBAN')).toBeTruthy()
    expect(screen.getAllByText('—')).toHaveLength(2)
    expect(screen.queryByText(/TR\d{2}/)).toBeNull()
  })

  it('adım 4: kontrol tablosu, iki zorunlu onay, cayma notu; GÖNDERİM KAPALI: düğme PASİF çizilir, yanında "Henüz açık değil" (OD-31)', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI]))
    adim1Doldur()
    tikla('Devam')
    tikla('Devam')
    fireEvent.click(screen.getByText('Kredi veya banka kartı'))
    tikla('Devam')
    expect(screen.getByRole('heading', { level: 3, name: 'Kontrol edin' })).toBeTruthy()
    // Aynı satır iki yerde görünür: geçilen adımın altında ve "Kontrol edin" tablosunda.
    expect(screen.getAllByText(/Kargo · Ayşe Yılmaz · Atatürk Bulvarı 1 · Ankara · 05320000000/)).toHaveLength(2)
    expect(screen.getByText('Ön bilgilendirme formunu okudum, onaylıyorum.')).toBeTruthy()
    expect(screen.getByText('Mesafeli satış sözleşmesini okudum, kabul ediyorum.')).toBeTruthy()
    expect(screen.getByText(/14 gün içinde gerekçe göstermeden cayma hakkınız vardır/)).toBeTruthy()
    expect(screen.getByRole('link', { name: /Oku · Ön bilgilendirme/ }).getAttribute('href')).toBe('/tr/yasal/on-bilgilendirme')
    expect(screen.getByRole('link', { name: /Oku · Ön bilgilendirme/ }).getAttribute('target')).toBe('_blank')
    expect(document.querySelector('[data-odeme-gonderim-kapali]')?.textContent).toBe('Henüz açık değil')
    expect(screen.queryByText('Gönderim henüz açık değil')).toBeNull()
    expect((screen.getByRole('button', { name: 'Ödemeye geç' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.queryByRole('button', { name: 'Siparişi ver' })).toBeNull()
  })

  it('OD-31: havale seçiliyken pasif düğme "Siparişi ver"; tıklamak ağ çağrısı ya da gönderim üretmez', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI]))
    adim1Doldur()
    tikla('Devam')
    tikla('Devam')
    fireEvent.click(screen.getByText('Havale / EFT'))
    tikla('Devam')
    const dugme = screen.getByRole('button', { name: 'Siparişi ver' }) as HTMLButtonElement
    expect(dugme.disabled).toBe(true)
    fireEvent.click(dugme)
    expect(fetchCasusu).not.toHaveBeenCalled()
  })

  it('OD-25 / F-10: kupon alanı HAD yüzeyi: alan ve "Uygula" PASİF, yanında "Henüz açık değil"; kupon istemcide uygulanmaz', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI]), { onGonder: vi.fn() })
    adim1Doldur()
    tikla('Devam')
    tikla('Devam')
    fireEvent.click(screen.getByText('Havale / EFT'))
    tikla('Devam')
    expect((screen.getByLabelText(/^Kupon kodu/) as HTMLInputElement).disabled).toBe(true)
    const uygula = screen.getByRole('button', { name: 'Uygula' }) as HTMLButtonElement
    expect(uygula.disabled).toBe(true)
    fireEvent.click(uygula)
    expect(fetchCasusu).not.toHaveBeenCalled()
    expect(screen.getAllByText('Henüz açık değil').length).toBeGreaterThanOrEqual(1)
    expect(screen.queryByText(/uygulandı/)).toBeNull()
  })

  it('F-12: giriş bağlantısı adres verilince çizilir, verilmezse çizilmez (rota tohumda var: pratikte çizilir)', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI]))
    expect(screen.getByRole('link', { name: 'Hesabınız varsa giriş yapın' }).getAttribute('href')).toBe('/tr/auth/login')
    cleanup()
    await ciz('tr', 'satis', listeKur([FIYATLI]), { adresler: { ...ADRES.tr, giris: null } })
    expect(screen.queryByRole('link', { name: 'Hesabınız varsa giriş yapın' })).toBeNull()
  })

  it('Geri: önceki adım, girilen değerler korunur; geçilen adıma adım şeridinden dönülür', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI]))
    adim1Doldur()
    tikla('Devam')
    tikla('Geri')
    expect((screen.getByLabelText(/^E-posta/) as HTMLInputElement).value).toBe('ayse@firma.com')
    tikla('Devam')
    tikla('Devam')
    fireEvent.click(within(screen.getByRole('list', { name: 'Ödeme adımları' })).getAllByRole('button')[0] as HTMLElement)
    expect((screen.getByLabelText(/^Telefon/) as HTMLInputElement).value).toBe('05320000000')
  })

  it('axe: adım 2, 3 ve 4', async () => {
    const { container } = await ciz('tr', 'satis', listeKur([FIYATLI]))
    adim1Doldur()
    tikla('Devam')
    expect((await axe(container)).violations).toEqual([])
    tikla('Devam')
    fireEvent.click(screen.getByText('Havale / EFT'))
    expect((await axe(container)).violations).toEqual([])
    tikla('Devam')
    expect((await axe(container)).violations).toEqual([])
  })

  it('EN: adım adları, alanlar ve düğmeler İngilizce', async () => {
    await ciz('en', 'satis', listeKur([FIYATLI]))
    expect(screen.getByLabelText(/^E-mail/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: 'Delivery method' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /sign in/i }).getAttribute('href')).toBe('/en/auth/login')
  })
})

describe('ödeme: gönderim ucu (onGonder) ve fiyatsız kalem engeli', () => {
  async function sonAdima(liste: KabukListesi, onGonder: (d: unknown) => void | Promise<void>, ek: CizEk = {}) {
    await ciz('tr', 'satis', liste, { onGonder, ayar: HAVALE_AYAR, ...ek })
    adim1Doldur()
    tikla('Devam')
    tikla('Devam')
    fireEvent.click(screen.getByText('Havale / EFT'))
    tikla('Devam')
  }

  it('uç verilmiş ve tüm kalemler fiyatlıysa: onaysız tıklama ucu ÇAĞIRMAZ, onaylıyken bir kez çağırır; ağ çağrısı yok', async () => {
    const onGonder = vi.fn()
    await sonAdima(listeKur([FIYATLI]), onGonder)
    expect(screen.queryByText('Gönderim henüz açık değil')).toBeNull()
    tikla('Siparişi ver')
    expect(onGonder).not.toHaveBeenCalled()
    expect(screen.getAllByText(/Sözleşme onaylarını işaretleyin\./).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('checkbox', { name: /Ön bilgilendirme/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Mesafeli satış/ }))
    tikla('Siparişi ver')
    expect(onGonder).toHaveBeenCalledTimes(1)
  })

  it('kartta düğme adı "Ödemeye geç"', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI]), { onGonder: vi.fn() })
    adim1Doldur()
    tikla('Devam')
    tikla('Devam')
    fireEvent.click(screen.getByText('Kredi veya banka kartı'))
    tikla('Devam')
    expect(screen.getByRole('button', { name: 'Ödemeye geç' })).toBeTruthy()
  })

  it('fiyatsız kalem varken uç verilse bile gönderim AÇILMAZ (fail-closed)', async () => {
    const onGonder = vi.fn()
    await sonAdima(listeKur([FIYATLI, FIYATSIZ]), onGonder)
    expect(document.querySelector('[data-odeme-gonderim-kapali]')?.textContent).toBe('Henüz açık değil')
    expect((screen.getByRole('button', { name: 'Siparişi ver' }) as HTMLButtonElement).disabled).toBe(true)
    expect(onGonder).not.toHaveBeenCalled()
  })

  it('fiyat ölçütü sonlu ve 0\'dan büyük: 0, negatif ve sonsuz fiyat "fiyatsız" sayılır, gönderim açılmaz', async () => {
    for (const fiyat of [0, -5, Number.POSITIVE_INFINITY, Number.NaN]) {
      const onGonder = vi.fn()
      await sonAdima(listeKur([{ ...FIYATLI, fiyat }]), onGonder)
      expect(document.querySelector('[data-odeme-gonderim-kapali]')?.textContent).toBe('Henüz açık değil')
      expect((screen.getByRole('button', { name: 'Siparişi ver' }) as HTMLButtonElement).disabled).toBe(true)
      expect(onGonder).not.toHaveBeenCalled()
      cleanup()
    }
  })

  it.each([
    ['ön bilgilendirme', { onBilgi: null }],
    ['mesafeli satış', { mesafeli: null }],
  ] as const)('%s adresi yoksa gönderim kapalı kalır (okunamayan metne onay alınmaz)', async (_ad, eksik) => {
    const onGonder = vi.fn()
    await sonAdima(listeKur([FIYATLI]), onGonder, { adresler: { ...ADRES.tr, ...eksik } })
    expect(document.querySelector('[data-odeme-gonderim-kapali]')?.textContent).toBe('Henüz açık değil')
    expect((screen.getByRole('button', { name: 'Siparişi ver' }) as HTMLButtonElement).disabled).toBe(true)
    expect(onGonder).not.toHaveBeenCalled()
  })

  it('gönderilen durumda etkin teslim şekli yazılır (tek seçenekte kendiliğinden seçilen "kargo" boş kalmaz)', async () => {
    const onGonder = vi.fn()
    await sonAdima(listeKur([FIYATLI]), onGonder)
    fireEvent.click(screen.getByRole('checkbox', { name: /Ön bilgilendirme/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Mesafeli satış/ }))
    tikla('Siparişi ver')
    expect(onGonder).toHaveBeenCalledTimes(1)
    expect(onGonder.mock.calls[0]?.[0]).toMatchObject({ yontem: 'kargo', odeme: 'havale', onBilgi: true, mesafeli: true })
  })

  it('ret kartından dönüşte 1-2. adım atlanamaz: gönderimde eksik ilk adıma dönülür ve uç ÇAĞRILMAZ', async () => {
    const onGonder = vi.fn()
    const { container } = await ciz('tr', 'satis', listeKur([FIYATLI]), { reddedildi: true, onGonder, ayar: HAVALE_AYAR })
    tikla('Başka yöntem seç')
    fireEvent.click(screen.getByText('Havale / EFT'))
    tikla('Devam')
    fireEvent.click(screen.getByRole('checkbox', { name: /Ön bilgilendirme/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Mesafeli satış/ }))
    tikla('Siparişi ver')
    expect(onGonder).not.toHaveBeenCalled()
    expect(container.querySelector('[data-odeme-adim]')?.getAttribute('data-odeme-adim')).toBe('1')
    expect(screen.getAllByText(/Eksik bilgi/).length).toBeGreaterThan(0)
  })

  it('onaylar teslim şekli ya da ödeme yolu değişince sıfırlanır', async () => {
    await sonAdima(listeKur([FIYATLI]), vi.fn())
    fireEvent.click(screen.getByRole('checkbox', { name: /Ön bilgilendirme/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Mesafeli satış/ }))
    tikla('Geri')
    fireEvent.click(screen.getByText('Kredi veya banka kartı'))
    tikla('Devam')
    expect((screen.getByRole('checkbox', { name: /Ön bilgilendirme/ }) as HTMLInputElement).checked).toBe(false)
    expect((screen.getByRole('checkbox', { name: /Mesafeli satış/ }) as HTMLInputElement).checked).toBe(false)
  })

  it('onaylar kalem değişince sıfırlanır (panelden sepet düzenlenirse)', async () => {
    const onGonder = vi.fn()
    const sonuc = await ciz('tr', 'satis', listeKur([FIYATLI]), { onGonder })
    adim1Doldur()
    tikla('Devam')
    tikla('Devam')
    fireEvent.click(screen.getByText('Havale / EFT'))
    tikla('Devam')
    fireEvent.click(screen.getByRole('checkbox', { name: /Ön bilgilendirme/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Mesafeli satış/ }))
    sonuc.rerender(agac('tr', 'satis', listeKur([{ ...FIYATLI, adet: 3 }]), { onGonder }))
    await act(async () => {
      await new Promise((coz) => setTimeout(coz, 5))
    })
    expect((screen.getByRole('checkbox', { name: /Ön bilgilendirme/ }) as HTMLInputElement).checked).toBe(false)
    expect((screen.getByRole('checkbox', { name: /Mesafeli satış/ }) as HTMLInputElement).checked).toBe(false)
    tikla('Siparişi ver')
    expect(onGonder).not.toHaveBeenCalled()
  })

  it('Ö1: 4. adıma girer girmez gelen tıklama (basılı Enter, çift tıklama) göndermez; kilit süresi geçince gönderir', async () => {
    const onGonder = vi.fn()
    // Saat dondurulur: 4. adıma girildiği an ile tıklama aynı anda (basılı Enter / hızlı çift tıklama).
    const girisAni = 5_000_000
    saatCasusu.mockImplementation(() => girisAni)
    await sonAdima(listeKur([FIYATLI]), onGonder)
    fireEvent.click(screen.getByRole('checkbox', { name: /Ön bilgilendirme/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Mesafeli satış/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Siparişi ver' }))
    expect(onGonder).not.toHaveBeenCalled()
    // Çift tıklama (detail 2) kilit geçmiş olsa bile yok sayılır.
    saatCasusu.mockImplementation(() => girisAni + SON_ADIM_KILIDI_MS + 1)
    fireEvent.click(screen.getByRole('button', { name: 'Siparişi ver' }), { detail: 2 })
    expect(onGonder).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Siparişi ver' }), { detail: 1 })
    expect(onGonder).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['eşzamanlı fırlatır (istek hiç gitmedi: kesin "alınmadı")', () => { throw new Error('anlık') }, 'Sipariş gönderilemedi', /siparişiniz alınmadı ve ödeme yapılmadı/, false],
    ['reddedilen söz döner (sonuç belirsiz: "alınmadı" DENMEZ)', () => Promise.reject(new Error('ağ')), 'Sipariş sonucu alınamadı', /Siparişinizin sonucunu alamadık\. Girdileriniz korundu; yeniden denemeden önce siparişlerinizi ya da e-postanızı kontrol edin\./, true],
  ] as const)('K2: gönderim %s: görünür hata çıkar, düğme yeniden açılır, tekrar denenebilir', async (_ad, hata, baslik, metin, belirsiz) => {
    const onGonder = vi.fn<(d: unknown) => void | Promise<void>>().mockImplementationOnce(hata)
    await sonAdima(listeKur([FIYATLI]), onGonder)
    fireEvent.click(screen.getByRole('checkbox', { name: /Ön bilgilendirme/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Mesafeli satış/ }))
    await act(async () => {
      tikla('Siparişi ver')
      await new Promise((coz) => setTimeout(coz, 5))
    })
    expect(onGonder).toHaveBeenCalledTimes(1)
    expect(screen.getAllByText(baslik).length).toBeGreaterThan(0)
    expect(screen.getAllByText(metin).length).toBeGreaterThan(0)
    // Belirsiz sonuç: istek sunucuya ulaşmış olabilir, "alınmadı" ve "ödeme yapılmadı" denmez (müşteri ikinci sipariş vermesin).
    if (belirsiz) expect(screen.queryByText(/alınmadı ve ödeme yapılmadı/)).toBeNull()
    expect((screen.getByRole('button', { name: 'Siparişi ver' }) as HTMLButtonElement).disabled).toBe(false)
    await act(async () => {
      tikla('Siparişi ver')
      await new Promise((coz) => setTimeout(coz, 5))
    })
    expect(onGonder).toHaveBeenCalledTimes(2)
    expect(screen.queryByText(baslik)).toBeNull()
  })

  it('K2: hatadan hemen sonraki tıklama (basılı Enter) yeniden göndermez; kilit süresi geçince gönderir', async () => {
    let an = 5_000_000
    saatCasusu.mockImplementation(() => an)
    const onGonder = vi.fn<(d: unknown) => void | Promise<void>>().mockImplementationOnce(() => {
      throw new Error('anlık')
    })
    await sonAdima(listeKur([FIYATLI]), onGonder)
    fireEvent.click(screen.getByRole('checkbox', { name: /Ön bilgilendirme/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Mesafeli satış/ }))
    an += SON_ADIM_KILIDI_MS + 1
    fireEvent.click(screen.getByRole('button', { name: 'Siparişi ver' }), { detail: 0 })
    expect(onGonder).toHaveBeenCalledTimes(1)
    // Aynı anda gelen tuş tekrarı: kilit hatadan itibaren yeniden kuruldu.
    fireEvent.click(screen.getByRole('button', { name: 'Siparişi ver' }), { detail: 0 })
    expect(onGonder).toHaveBeenCalledTimes(1)
    an += SON_ADIM_KILIDI_MS + 1
    fireEvent.click(screen.getByRole('button', { name: 'Siparişi ver' }), { detail: 0 })
    expect(onGonder).toHaveBeenCalledTimes(2)
  })

  it('K1: havale seçili, alıcı ya da IBAN boşsa gönderim AÇILMAZ; ikisi doluysa açılır', async () => {
    for (const havale of [undefined, { alici: '', iban: 'TR000000000000000000000000' }, { alici: 'VentHub Ltd.', iban: '  ' }]) {
      const onGonder = vi.fn()
      await sonAdima(listeKur([FIYATLI]), onGonder, { ayar: { ...VARSAYILAN_AYAR, ...(havale === undefined ? {} : { havale }) } })
      expect((screen.getByRole('button', { name: 'Siparişi ver' }) as HTMLButtonElement).disabled).toBe(true)
      expect(onGonder).not.toHaveBeenCalled()
      cleanup()
    }
    const onGonder = vi.fn()
    await sonAdima(listeKur([FIYATLI]), onGonder, { ayar: { ...VARSAYILAN_AYAR, havale: { alici: 'VentHub Ltd.', iban: 'TR000000000000000000000000' } } })
    expect((screen.getByRole('button', { name: 'Siparişi ver' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('K1: kart seçiliyken kart yeri hazır değilse (bugün) gönderim AÇILMAZ', async () => {
    const onGonder = vi.fn()
    await ciz('tr', 'satis', listeKur([FIYATLI]), { onGonder })
    adim1Doldur()
    tikla('Devam')
    tikla('Devam')
    fireEvent.click(screen.getByText('Kredi veya banka kartı'))
    tikla('Devam')
    fireEvent.click(screen.getByRole('checkbox', { name: /Ön bilgilendirme/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Mesafeli satış/ }))
    expect((screen.getByRole('button', { name: 'Ödemeye geç' }) as HTMLButtonElement).disabled).toBe(true)
    expect(onGonder).not.toHaveBeenCalled()
  })

  it('K3: adım değişince odak yeni adımı adlandıran başlığa gider; kupon düğmesi "Henüz açık değil" yazısına bağlıdır', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI]), { onGonder: vi.fn() })
    adim1Doldur()
    tikla('Devam')
    expect(document.activeElement?.tagName).toBe('H2')
    expect(document.activeElement?.textContent).toBe('Fatura')
    tikla('Devam')
    fireEvent.click(screen.getByText('Havale / EFT'))
    tikla('Devam')
    const kupon = screen.getByRole('button', { name: 'Uygula' })
    const yazi = document.getElementById(kupon.getAttribute('aria-describedby') ?? '')
    expect(yazi?.textContent).toBe('Henüz açık değil')
  })

  it('gönderim sürerken düğme kilitli: ikinci tıklama yok; söz sonuçlanınca açılır', async () => {
    let coz: () => void = () => {}
    const onGonder = vi.fn(() => new Promise<void>((r) => { coz = r }))
    await sonAdima(listeKur([FIYATLI]), onGonder)
    fireEvent.click(screen.getByRole('checkbox', { name: /Ön bilgilendirme/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Mesafeli satış/ }))
    tikla('Siparişi ver')
    expect(onGonder).toHaveBeenCalledTimes(1)
    expect((screen.getByRole('button', { name: 'Siparişi ver' }) as HTMLButtonElement).disabled).toBe(true)
    await act(async () => {
      coz()
      await Promise.resolve()
    })
    expect((screen.getByRole('button', { name: 'Siparişi ver' }) as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('ödeme: ödeme reddedildi (OD-33)', () => {
  it('ret kartı: başlık role="alert", açıklama, "Sepetiniz korunuyor", iki eylem ve destek; form gizlenir; sipariş numarası yok', async () => {
    const { container } = await ciz('tr', 'satis', listeKur([FIYATLI]), { reddedildi: true })
    const uyari = screen.getByRole('alert')
    expect(within(uyari).getByText('Ödeme tamamlanamadı')).toBeTruthy()
    expect(within(uyari).getByText(/sipariş oluşmadı/)).toBeTruthy()
    expect(within(uyari).getByText('Sepetiniz korunuyor. Ürünler ödeme alınınca sizin için ayrılır.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Yeniden dene' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Başka yöntem seç' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Destek' }).getAttribute('href')).toBe('/tr/destek')
    expect(container.querySelector('input')).toBeNull()
    expect(screen.queryByText(/Sipariş no/)).toBeNull()
  })

  it('"Yeniden dene": ret kartı kapanır ve 3. adıma (ödeme yolu) döner', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI]), { reddedildi: true })
    tikla('Yeniden dene')
    expect(screen.getByRole('radiogroup', { name: 'Ödeme yolu' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('button', { name: 'Geri' })).toBeTruthy()
  })

  it('"Başka yöntem seç": 3. adıma döner, hiçbir yöntem seçili değildir; seçilmeden geçilmez', async () => {
    await ciz('tr', 'satis', listeKur([FIYATLI]), { reddedildi: true })
    tikla('Başka yöntem seç')
    expect(screen.getByRole('radiogroup', { name: 'Ödeme yolu' })).toBeTruthy()
    expect(screen.queryByText('Kart bilgilerinizi bu alanda, ödeme kuruluşunun güvenli formunda girersiniz.')).toBeNull()
    tikla('Devam')
    expect(screen.getAllByText(/Ödeme yolunu seçin\./).length).toBeGreaterThan(0)
  })

  it('EN: ret kartı İngilizce', async () => {
    await ciz('en', 'satis', listeKur([FIYATLI]), { reddedildi: true })
    expect(screen.getByText('Payment could not be completed')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Choose another method' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Support' }).getAttribute('href')).toBe('/en/support')
  })

  it('axe: ret kartı', async () => {
    const { container } = await ciz('tr', 'satis', listeKur([FIYATLI]), { reddedildi: true })
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('ödeme gövdesi: sayfa kabı (STS-71, prototip 1366)', () => {
  it('içerik sütunu 1200 px sabitlenmez: kap --icerik-max tokenına bağlıdır (teklif ve satış kipi)', async () => {
    for (const kip of ['teklif', 'satis'] as const) {
      const { container, unmount } = await ciz('tr', kip, listeKur([FIYATLI]))
      const kap = container.querySelector<HTMLElement>('[data-vh-odeme]')
      expect(kap?.style.maxWidth, `${kip} kapı`).toBe('var(--icerik-max)')
      unmount()
    }
  })
})
