import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { sozluk } from '@/i18n'
import { FIRMA_VARSAYILAN, type FirmaAyari } from '@/lib/panel/ayar/firma-okuma'
import type { FirmaKaydetEylemi, FirmaYazmaSonucu } from '@/lib/panel/ayar/firma-yazma'

import { AyarKabugu } from './ayar-kabugu'
import { FirmaEkrani } from './firma-ekrani'
import { ayAdi } from './firma-formu'
import { FIRMA_ANAHTARLARI, FIRMA_YENI_METIN } from './firma-metin'

const yenile = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: yenile, push: vi.fn(), replace: vi.fn() }), usePathname: () => '/tr/panel/ayarlar/firma' }))

const metinDe = (dil: 'tr' | 'en'): Record<string, string> => {
  const s: Readonly<Record<string, string | undefined>> = sozluk(dil)
  const m: Record<string, string> = {}
  for (const k of FIRMA_ANAHTARLARI) m[k] = s[k] ?? ''
  for (const [k, v] of Object.entries(FIRMA_YENI_METIN[dil])) m[k] = s[k] ?? v
  return m
}
const TR = metinDe('tr')

const dolu: FirmaAyari = {
  ...FIRMA_VARSAYILAN,
  firmaAdi: 'Örnek',
  ticaretUnvani: 'Örnek Ltd.',
  adres: 'İstanbul',
  vkn: '1234567890',
  tckn: '12345678901',
  vergiDairesi: 'Kadıköy',
  mersisNo: '0123456789012345',
}

const tamam: FirmaYazmaSonucu = { ok: true, guncelleme: '2026-12-25T10:00:00+00:00' }
let kaydet: ReturnType<typeof vi.fn<FirmaKaydetEylemi>>

const ac = (ayar: FirmaAyari, dil: 'tr' | 'en' = 'tr', damga: string | null = '2026-12-24T10:00:00+00:00') =>
  render(<FirmaEkrani baslik={metinDe(dil)['pn.firma'] ?? ''} alt={metinDe(dil)['ma.alt-firma'] ?? ''} sayfa="ayar-firma" ayar={ayar} damga={damga} dil={dil} metin={metinDe(dil)} kaydet={kaydet} />)

/** Etiketin sonuna gizli ":" parçası eklenir; etiket adı başa bağlı aranır. */
const desen = (ad: string): RegExp => new RegExp(`^${ad.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)
const etiketle = (ad: string): HTMLElement => screen.getByLabelText(desen(ad))
const etiketsiz = (ad: string): HTMLElement | null => screen.queryByLabelText(desen(ad))
const yaz = (ad: string, deger: string): void => void fireEvent.change(etiketle(ad), { target: { value: deger } })
const kaydetDugmesi = (): HTMLButtonElement => screen.getByRole('button', { name: 'Kaydet' }) as HTMLButtonElement
const vazgecDugmesi = (): HTMLButtonElement => screen.getByRole('button', { name: 'Değişiklikleri geri al' }) as HTMLButtonElement

beforeEach(() => {
  kaydet = vi.fn<FirmaKaydetEylemi>(() => Promise.resolve(tamam))
  yenile.mockClear()
})
afterEach(() => cleanup())

describe('Firma bilgileri formu: çizim', () => {
  it('altı bölüm kimliği ve scroll-margin-top (MA-2)', () => {
    const { container } = ac(dolu)
    for (const id of ['kimlik', 'iletisim', 'yasal-bilgi', 'ebelge', 'banka-belge', 'para-donem']) {
      const bolum = container.querySelector(`section#${id}`)
      expect(bolum, id).not.toBeNull()
      expect((bolum as HTMLElement).style.scrollMarginTop).not.toBe('')
    }
  })

  it('TSR-288: form ayar sayfası genişliğiyle sınırlı (prototip --ayar-sayfa 880) ve alan satırı sığmayınca sarar (yatay taşma yok)', () => {
    const { container } = ac(dolu)
    const kok = container.querySelector('[data-firma-formu]') as HTMLElement
    // Eski değer --kolon-okunur hiçbir yerde tanımlı değildi: sınır 'none' çözülüyordu, kart 1521 px'e yayılıp Adres hücresi 285 px kalıyordu.
    expect(kok.style.maxWidth).toBe('var(--ayar-sayfa, none)')
    // Alan satırı düzeni (etiket 240 + denetim ≤ 420, sığmayınca sarar) prototipteki gibi `data-kalip="ayar"` seçicisinden gelir; yerel `--alan-sar` yok.
    expect(kok.getAttribute('data-kalip')).toBe('ayar')
    expect(kok.style.getPropertyValue('--alan-sar')).toBe('')
    // Prototip içerik kutusu satır üst çizgisini sıfırlar (MagazaAyar `--alan-satir-cizgi:0`).
    expect(kok.style.getPropertyValue('--alan-satir-cizgi')).toBe('0')
  })

  it('TSR-288: e-Belge ve para birimi görünür etiketli seçim kutularıdır; "Seçilmedi" seçeneği yok, boşken hiçbiri seçili değil', () => {
    ac(FIRMA_VARSAYILAN)
    const eb = screen.getByRole('radiogroup', { name: 'Mükellefiyet' })
    expect(within(eb).getAllByRole('radio').map((r) => r.textContent)).toHaveLength(3)
    expect(within(eb).queryByText('Seçilmedi')).toBeNull()
    expect(within(eb).getAllByRole('radio').some((r) => r.getAttribute('aria-checked') === 'true')).toBe(false)
    // Görünür etiket (aria-label değil): yalnız etiketli alan prototipteki "Mükellefiyet:" satırını çizer.
    expect(screen.getAllByText('Mükellefiyet').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Firma para birimi').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Mali yıl başı').length).toBeGreaterThan(0)
  })

  it('künye eksik uyarısı role=status ve eksik adlarını sayar (MA-5, MM-4)', () => {
    ac(FIRMA_VARSAYILAN)
    const uyari = document.querySelector('[data-kunye-eksik]') as HTMLElement
    expect(uyari.getAttribute('role')).toBe('status')
    expect(uyari.textContent).toContain('Belge künyesi eksik')
    for (const ad of ['Ticaret unvanı', 'Adres', 'Vergi kimlik no (VKN)', 'Vergi dairesi', 'MERSİS no']) expect(uyari.textContent).toContain(ad)
    expect(uyari.textContent).not.toContain('{a}')
  })

  it('künye tamsa uyarı yok; MERSİS boş ama sicil no dolu da uyarı çıkarmaz', () => {
    ac({ ...dolu, mersisNo: '', ticaretSicilNo: '99' })
    expect(document.querySelector('[data-kunye-eksik]')).toBeNull()
  })

  it('şahısta etiket T.C. kimlik no ve uyarıda da öyle; tüzelde VKN', () => {
    ac({ ...FIRMA_VARSAYILAN, firmaTuru: 'sahis' })
    expect(etiketle('T.C. kimlik no')).toBeTruthy()
    expect(etiketsiz('Vergi kimlik no (VKN)')).toBeNull()
    expect(document.querySelector('[data-kunye-eksik]')?.textContent).toContain('T.C. kimlik no')
    cleanup()
    ac(dolu)
    expect((etiketle('Vergi kimlik no (VKN)') as HTMLInputElement).value).toBe('1234567890')
    expect(etiketsiz('T.C. kimlik no')).toBeNull()
  })

  it('alanlar düzenlenebilir ve kayıtlı değeri gösterir; yalnız logo ve banka düğmeleri devre dışıdır', () => {
    ac(dolu)
    const ad = etiketle('Firma adı') as HTMLInputElement
    expect(ad.value).toBe('Örnek')
    expect(ad.disabled).toBe(false)
    const kapali = Array.from(document.querySelectorAll('input, textarea, select')).filter((e) => (e as HTMLInputElement).disabled)
    expect(kapali).toHaveLength(0)
  })

  it('e-belge: seçilmemişken koşullu alan yok; e-Arşiv entegratör; e-Fatura entegratör + GB + PK', () => {
    ac(FIRMA_VARSAYILAN)
    expect(etiketsiz('Özel entegratör')).toBeNull()
    cleanup()
    ac({ ...FIRMA_VARSAYILAN, eBelgeMukellefiyet: 'earsiv' })
    expect(etiketle('Özel entegratör')).toBeTruthy()
    expect(etiketsiz('Gönderici birim etiketi (GB)')).toBeNull()
    cleanup()
    ac({ ...FIRMA_VARSAYILAN, eBelgeMukellefiyet: 'efatura', gbEtiketi: 'urn:mail:a@b.com' })
    expect(etiketle('Özel entegratör')).toBeTruthy()
    expect((etiketle('Gönderici birim etiketi (GB)') as HTMLInputElement).value).toBe('urn:mail:a@b.com')
    expect(etiketle('Posta kutusu etiketi (PK)')).toBeTruthy()
    cleanup()
    ac({ ...FIRMA_VARSAYILAN, eBelgeMukellefiyet: 'kagit' })
    expect(etiketsiz('Özel entegratör')).toBeNull()
    const kagit = within(screen.getByRole('radiogroup', { name: 'Mükellefiyet' })).getAllByRole('radio')[2] as HTMLElement
    expect(kagit.getAttribute('aria-checked')).toBe('true')
  })

  it('banka: boş hâl yazısı ve "Banka hesabı ekle" bağlantısı HER ZAMAN çizilir, hedef yokken devre dışı (MA-7)', () => {
    for (const hesaplar of [[], ['b1', 'b2']]) {
      ac({ ...dolu, belgeBankaHesaplari: hesaplar })
      const bolum = document.querySelector('section#banka-belge') as HTMLElement
      expect(within(bolum).getByText('Henüz banka hesabı yok.')).toBeTruthy()
      const baglanti = within(bolum).getByRole('button', { name: 'Banka hesabı ekle' }) as HTMLButtonElement
      expect(baglanti.disabled).toBe(true)
      expect(baglanti.getAttribute('title')).toBe('Henüz açık değil')
      cleanup()
    }
  })

  it('banka bağlantısı telefonda 44 dokunma hedefi (dolgusuz, kenarsız); masaüstünde varsayılan boy kalır', () => {
    const genislik = (px: number): void => void Object.defineProperty(window, 'innerWidth', { configurable: true, value: px })
    genislik(375)
    ac(dolu)
    const dar = within(document.querySelector('section#banka-belge') as HTMLElement).getByRole('button', { name: 'Banka hesabı ekle' })
    expect(dar.style.minHeight).toBe('var(--hedef-min)')
    cleanup()
    genislik(1366)
    ac(dolu)
    const genis = within(document.querySelector('section#banka-belge') as HTMLElement).getByRole('button', { name: 'Banka hesabı ekle' })
    expect(genis.style.minHeight).not.toBe('var(--hedef-min)')
    for (const d of [dar, genis]) {
      expect(d.style.padding).toBe('0px')
      expect(d.style.borderWidth).toBe('0px')
      expect(d.style.background).toBe('transparent')
      expect(d.getAttribute('title')).toBe('Henüz açık değil')
    }
    genislik(1024)
  })

  it('para ve dönem: seçili para birimi ve mali yıl başı (MA-8)', () => {
    ac({ ...dolu, paraBirimi: 'EUR', maliYilBasi: 4 })
    expect(within(screen.getByRole('radiogroup', { name: 'Firma para birimi' })).getByRole('radio', { checked: true }).textContent).toContain('EUR')
    // 12 seçenekli liste DS'te aranır kutudur (yazılan ay adı seçer); değeri seçili adın kendisidir.
    expect((etiketle('Mali yıl başı') as HTMLInputElement).value).toBe('Nisan')
    cleanup()
    ac(FIRMA_VARSAYILAN)
    expect(within(screen.getByRole('radiogroup', { name: 'Firma para birimi' })).getByRole('radio', { checked: true }).textContent).toContain('TL')
    expect((etiketle('Mali yıl başı') as HTMLInputElement).value).toBe('Ocak')
  })

  it('logo: prototipteki yükle öğesi çizilir ama devre dışıdır ve "Henüz açık değil" yazar; yol varsa "Yüklü logo", yoksa yazılmaz (MA-3)', () => {
    ac(dolu)
    const logo = document.querySelector('[data-logo]') as HTMLFieldSetElement
    expect(logo.disabled).toBe(true)
    expect((logo.querySelector('input[type="file"]') as HTMLInputElement).matches(':disabled')).toBe(true)
    expect(within(logo).getByText('Logo yükle')).toBeTruthy()
    const acikDegil = within(logo).getByText('Henüz açık değil')
    // Bölüm yüksekliğini değiştirmez (akış dışı) ve denetime bağlıdır: Kimlik bölümü prototiple aynı yükseklikte kalır.
    expect(acikDegil.style.position).toBe('absolute')
    expect(logo.getAttribute('aria-describedby')).toBe(acikDegil.id)
    expect(logo.getAttribute('title')).toBe('Henüz açık değil')
    // İkon geri açılır (118x36 geometri) ve girdi olay almaz; kural yalnız Logo kapsamındadır.
    const css = logo.querySelector('style')?.textContent ?? ''
    expect(css).toContain('[data-logo] input:disabled ~ svg{display:inline}')
    expect(css).toContain('[data-logo] input{pointer-events:none}')
    expect(within(logo).queryByText('Yüklü logo')).toBeNull()
    cleanup()
    ac({ ...dolu, logoYolu: 'logo/a.svg' })
    expect(screen.getByText('Yüklü logo')).toBeTruthy()
  })

  it('ay adları iki dilde', () => {
    expect(ayAdi(1, 'tr')).toBe('Ocak')
    expect(ayAdi(12, 'tr')).toBe('Aralık')
    expect(ayAdi(1, 'en')).toBe('January')
  })
})

describe('Firma bilgileri: düzenleme ve kayıt (MA-1, MM-2, MM-3)', () => {
  it('TSR-288: boştayken başlıkta Kaydet, Vazgeç ve durum yok, kayıt çubuğu çizilmez; kırıntı yok (prototipte de yok)', () => {
    ac(dolu)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Firma bilgileri')
    expect(screen.queryByRole('button', { name: 'Kaydet' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Değişiklikleri geri al' })).toBeNull()
    expect(document.querySelector('[data-panel-kayit]')).toBeNull()
    expect(screen.queryByRole('navigation')).toBeNull()
  })

  it('değişince altta yapışık kayıt çubuğu çıkar: "Kaydedilmemiş değişiklik" durumu, Vazgeç ve Kaydet; Vazgeç değeri geri alır ve çubuk kalkar', () => {
    ac(dolu)
    yaz('Firma adı', 'Yeni ad')
    const cubuk = document.querySelector('[data-panel-kayit]') as HTMLElement
    expect(cubuk.getAttribute('role')).toBe('region')
    expect(within(cubuk).getByRole('status').textContent).toBe('Kaydedilmemiş değişiklik')
    expect(cubuk.style.position).toBe('sticky')
    expect(cubuk.style.bottom).toContain('--bosluk-16')
    expect(kaydetDugmesi().disabled).toBe(false)
    // K5: çubukta tek dolu düğme Kaydet; Vazgeç sade.
    fireEvent.click(vazgecDugmesi())
    expect((etiketle('Firma adı') as HTMLInputElement).value).toBe('Örnek')
    expect(document.querySelector('[data-panel-kayit]')).toBeNull()
  })

  it('değer sonra eski haline dönerse çubuk kalkar (kirli değil)', () => {
    ac(dolu)
    yaz('Firma adı', 'Yeni ad')
    expect(document.querySelector('[data-panel-kayit]')).not.toBeNull()
    yaz('Firma adı', 'Örnek')
    expect(document.querySelector('[data-panel-kayit]')).toBeNull()
  })

  it('Kaydet beklenen damga ve tüm değerlerle sunucu eylemini çağırır; başarıda "Kayıtlı" döner ve sayfa tazelenir', async () => {
    ac(dolu)
    yaz('Firma adı', '  Yeni ad ')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(kaydet).toHaveBeenCalledTimes(1))
    const [beklenen, girdi] = kaydet.mock.calls[0] ?? []
    expect(beklenen).toBe('2026-12-24T10:00:00+00:00')
    expect(girdi).toMatchObject({ firmaAdi: '  Yeni ad ', vkn: '1234567890', paraBirimi: 'TRY', maliYilBasi: 1 })
    await waitFor(() => expect(document.querySelector('[data-panel-kayit]')).toBeNull())
    expect(yenile).toHaveBeenCalled()
    // İkinci kayıt yeni damgayı bekler.
    yaz('Firma adı', 'Başka')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(kaydet).toHaveBeenCalledTimes(2))
    expect(kaydet.mock.calls[1]?.[0]).toBe('2026-12-25T10:00:00+00:00')
  })

  it('biçim hatası sunucuya gitmeden alan altında gösterilir ve düzeltilince kalkar (MM-2)', async () => {
    ac(dolu)
    yaz('Vergi kimlik no (VKN)', '123')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(screen.getByText('VKN 10 hanedir.')).toBeTruthy())
    expect(kaydet).not.toHaveBeenCalled()
    expect(screen.getByText('Kaydedilmedi: kırmızı alanları düzeltin.')).toBeTruthy()
    yaz('Vergi kimlik no (VKN)', '1234567890')
    expect(screen.queryByText('VKN 10 hanedir.')).toBeNull()
  })

  it('PK etiketi GB ile aynıysa "aynı olamaz" hatası (MM-3)', async () => {
    ac({ ...dolu, eBelgeMukellefiyet: 'efatura', gbEtiketi: 'urn:mail:a@b.com', pkEtiketi: 'urn:mail:c@d.com' })
    yaz('Posta kutusu etiketi (PK)', 'urn:mail:A@b.com')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(screen.getByText('Posta kutusu etiketi gönderici birimle aynı olamaz.')).toBeTruthy())
    expect(kaydet).not.toHaveBeenCalled()
  })

  it('eski sürüm: girdi korunur, "Yenile" yalnız kullanıcı isteyince; sessiz üzerine yazma yok', async () => {
    kaydet.mockResolvedValueOnce({ ok: false, hata: { kod: 'eski' } })
    ac(dolu)
    yaz('Firma adı', 'Yeni ad')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('siz çalışırken değişti'))
    expect((etiketle('Firma adı') as HTMLInputElement).value).toBe('Yeni ad')
    expect(within(document.querySelector('[data-panel-kayit]') as HTMLElement).getByRole('button', { name: TR['pn.sag-yenile'] ?? '' })).toBeTruthy()
  })

  it('TSR-288: kayıt başarısızken değer ve çubuk kalır (hata alanın yanında, değer kaybolmaz); sonra düzelince kaydedilir', async () => {
    kaydet.mockResolvedValueOnce({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
    ac(dolu)
    yaz('Firma adı', 'Yeni ad')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy())
    expect((etiketle('Firma adı') as HTMLInputElement).value).toBe('Yeni ad')
    expect(document.querySelector('[data-panel-kayit]')).not.toBeNull()
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(kaydet).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(document.querySelector('[data-panel-kayit]')).toBeNull())
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('TSR-288: iki alan arka arkaya değişince tek kayıt ikisini birlikte gönderir', async () => {
    ac(dolu)
    yaz('Firma adı', 'A')
    yaz('Vergi dairesi', 'B')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(kaydet).toHaveBeenCalledTimes(1))
    expect(kaydet.mock.calls[0]?.[1]).toMatchObject({ firmaAdi: 'A', vergiDairesi: 'B' })
  })

  it('TSR-288: kayıt sürerken çubuk görünür, durum "Kaydediliyor", Kaydet ve Vazgeç kapalı (çift gönderim yok)', async () => {
    let bitir: (s: FirmaYazmaSonucu) => void = () => {}
    kaydet.mockReturnValueOnce(new Promise<FirmaYazmaSonucu>((coz) => { bitir = coz }))
    ac(dolu)
    yaz('Firma adı', 'Yeni ad')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(within(document.querySelector('[data-panel-kayit]') as HTMLElement).getByRole('status').textContent).toBe(TR['pk.kaydediliyor']))
    expect(kaydetDugmesi().disabled).toBe(true)
    expect(vazgecDugmesi().disabled).toBe(true)
    fireEvent.click(kaydetDugmesi())
    expect(kaydet).toHaveBeenCalledTimes(1)
    await act(async () => bitir(tamam))
    await waitFor(() => expect(document.querySelector('[data-panel-kayit]')).toBeNull())
  })

  it('ağ hatası: girdi korunur, aynı damgayla yeniden denenir', async () => {
    kaydet.mockRejectedValueOnce(new Error('ag'))
    ac(dolu)
    yaz('Firma adı', 'Yeni ad')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('bağlantıyı kontrol edin'))
    expect((etiketle('Firma adı') as HTMLInputElement).value).toBe('Yeni ad')
    await act(async () => {
      fireEvent.click(kaydetDugmesi())
    })
    await waitFor(() => expect(kaydet).toHaveBeenCalledTimes(2))
    expect(kaydet.mock.calls[1]?.[0]).toBe('2026-12-24T10:00:00+00:00')
  })

  it('kısmi yazma: sonuçtaki yeni damga bir sonraki kaydın beklenen damgası olur', async () => {
    kaydet.mockResolvedValueOnce({ ok: false, hata: { kod: 'ag' }, guncelleme: '2026-12-25T11:00:00+00:00' })
    ac(dolu)
    yaz('Firma adı', 'Yeni ad')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy())
    yaz('Firma adı', 'Yeni ad 2')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(kaydet).toHaveBeenCalledTimes(2))
    expect(kaydet.mock.calls[1]?.[0]).toBe('2026-12-25T11:00:00+00:00')
  })

  it('kayıt yokken (damga null) ilk kayıt null beklenenle gider', async () => {
    ac(FIRMA_VARSAYILAN, 'tr', null)
    yaz('Firma adı', 'Yeni ad')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(kaydet).toHaveBeenCalledTimes(1))
    expect(kaydet.mock.calls[0]?.[0]).toBeNull()
  })
})

describe('Firma ekranı kayıt kapalıyken (kaydet verilmez)', () => {
  it('alanlar devre dışı, kayıt çubuğu yok (Kaydet ve Vazgeç çizilmez), hiçbir şey gönderilmez', () => {
    const dil = 'tr'
    render(<FirmaEkrani baslik={metinDe(dil)['pn.firma'] ?? ''} alt={metinDe(dil)['ma.alt-firma'] ?? ''} sayfa="ayar-firma" ayar={dolu} damga="2026-12-24T10:00:00+00:00" dil={dil} metin={metinDe(dil)} />)
    expect((etiketle('Firma adı') as HTMLInputElement).closest('fieldset')?.disabled).toBe(true)
    expect(screen.queryByRole('button', { name: 'Kaydet' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Değişiklikleri geri al' })).toBeNull()
    expect(document.querySelector('[data-panel-kayit]')).toBeNull()
    expect(kaydet).not.toHaveBeenCalled()
  })
})

describe('Ayar kabuğu (okuma kipi)', () => {
  it('kayıt bağlantısı yoksa kayıt çubuğu, Kaydet, Vazgeç ve durum çizilmez; başlık PageTitle h1 (jeton: --sayfa-baslik-boy) ve alt satırdır', () => {
    render(
      <AyarKabugu baslik={TR['pn.firma'] ?? ''} alt={TR['ma.alt-firma'] ?? ''} sayfa="ayar-firma" metin={TR}>
        <p>gövde</p>
      </AyarKabugu>,
    )
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('navigation')).toBeNull()
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1.style.fontSize).toContain('--sayfa-baslik-boy')
    expect(h1.style.fontWeight).toContain('--sayfa-baslik-agirlik')
    expect(screen.getByText(TR['ma.alt-firma'] ?? '')).toBeTruthy()
    // `data-gf-kabuk` YOK: `tokens/panel.css` 107 o işaretle başlığı 20 px'e indirir, prototipte ayar başlığı 22/28,6 (jeton `--sayfa-baslik-boy`/`-satir`).
    expect(document.querySelector('[data-gf-kabuk]')).toBeNull()
    expect(h1.style.lineHeight).toContain('--sayfa-baslik-satir')
  })

  describe('başlık satırı (prototip PanelShell kırıntılı başlık, Ürünler ile aynı kalıp)', () => {
    const kirinti = { ad: TR['pn.anasayfa'] ?? '', adres: '/tr/panel', geriAd: `${TR['pn.geri'] ?? ''}: ${TR['pn.anasayfa'] ?? ''}` }
    const genislik = (px: number): void => void Object.defineProperty(window, 'innerWidth', { configurable: true, value: px })
    afterEach(() => genislik(1024))

    it('masaüstü: "Ana sayfa /" bağlantısı başlıkla AYNI satırda ve başlıktan önce; geri oku yok; alt satır başlık satırının altında', () => {
      genislik(1366)
      render(
        <AyarKabugu baslik="Firma bilgileri" alt="Alt yazı" kirinti={kirinti} sayfa="ayar-firma" metin={TR}>
          <p>gövde</p>
        </AyarKabugu>,
      )
      const satir = document.querySelector('[data-ayar-baslik]') as HTMLElement
      const baglanti = within(satir).getByRole('link')
      expect(baglanti.getAttribute('href')).toBe('/tr/panel')
      expect(baglanti.textContent).toBe('Ana sayfa /')
      expect(baglanti.getAttribute('aria-label')).toBe('Geri: Ana sayfa')
      const h1 = within(satir).getByRole('heading', { level: 1 })
      expect(baglanti.compareDocumentPosition(h1) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(within(satir).queryByText('‹')).toBeNull()
      expect(satir.contains(screen.getByText('Alt yazı'))).toBe(false)
      expect(satir.parentElement?.contains(screen.getByText('Alt yazı'))).toBe(true)
    })

    it('telefon (< 768): kırıntı yazısı yerine ‹ geri oku ("Geri: Ana sayfa"), başlıktan önce', () => {
      genislik(375)
      render(
        <AyarKabugu baslik="Firma bilgileri" alt="Alt yazı" kirinti={kirinti} sayfa="ayar-firma" metin={TR}>
          <p>gövde</p>
        </AyarKabugu>,
      )
      const geri = screen.getByRole('link', { name: 'Geri: Ana sayfa' })
      expect(geri.getAttribute('href')).toBe('/tr/panel')
      expect(geri.textContent).toBe('‹')
      expect(screen.queryByText('Ana sayfa /')).toBeNull()
      expect(geri.compareDocumentPosition(screen.getByRole('heading', { level: 1 })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      // Prototip: alt yazı okla yan yana TEK blokta, başlığın altında (başlık satırının içinde).
      const satir = document.querySelector('[data-ayar-baslik]') as HTMLElement
      expect(satir.contains(screen.getByText('Alt yazı'))).toBe(true)
      const blok = satir.children[1] as HTMLElement
      expect(blok.contains(screen.getByRole('heading', { level: 1 }))).toBe(true)
      expect(blok.contains(screen.getByText('Alt yazı'))).toBe(true)
    })

    it('kırıntı verilmezse bağlantı çizilmez (başlık tek başına)', () => {
      render(
        <AyarKabugu baslik="B" alt="A" sayfa="ayar-firma" metin={TR}>
          <p>gövde</p>
        </AyarKabugu>,
      )
      expect(screen.queryByRole('link')).toBeNull()
    })
  })

  it('kayıt bağlantısı olsa da boştayken (kirli değil, hata yok) çubuk çizilmez; hata varsa kirli olmasa da çizilir', () => {
    const baglanti = { kirli: false, kaydediliyor: false, durum: 'ma.kayitli', hata: null, onKaydet: vi.fn(), onVazgec: vi.fn() }
    const { rerender } = render(
      <AyarKabugu baslik="B" alt="A" sayfa="ayar-firma" metin={TR} kayit={baglanti}>
        <p>gövde</p>
      </AyarKabugu>,
    )
    expect(document.querySelector('[data-panel-kayit]')).toBeNull()
    rerender(
      <AyarKabugu baslik="B" alt="A" sayfa="ayar-firma" metin={TR} kayit={{ ...baglanti, hata: { anahtar: 'fb.kayit-hata' } }}>
        <p>gövde</p>
      </AyarKabugu>,
    )
    expect(screen.getByRole('alert').textContent).toBe(TR['fb.kayit-hata'])
  })
})
