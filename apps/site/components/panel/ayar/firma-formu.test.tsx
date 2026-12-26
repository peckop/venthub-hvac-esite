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
    // Panelde --alan-yon: row; sarma kapalıyken etiket (96) + ara (24) + çok satırlı kutunun alt sınırı hücreyi aşıp kutuyu sağa itiyordu.
    expect(kok.style.getPropertyValue('--alan-sar')).toBe('wrap')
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
    expect((etiketle('Mükellefiyet') as HTMLSelectElement).value).toBe('kagit')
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

  it('para ve dönem: seçili para birimi ve mali yıl başı (MA-8)', () => {
    ac({ ...dolu, paraBirimi: 'EUR', maliYilBasi: 4 })
    expect((etiketle('Firma para birimi') as HTMLSelectElement).value).toBe('EUR')
    // 12 seçenekli liste DS'te aranır kutudur (yazılan ay adı seçer); değeri seçili adın kendisidir.
    expect((etiketle('Mali yıl başı') as HTMLInputElement).value).toBe('Nisan')
    cleanup()
    ac(FIRMA_VARSAYILAN)
    expect((etiketle('Firma para birimi') as HTMLSelectElement).value).toBe('TRY')
    expect((etiketle('Mali yıl başı') as HTMLInputElement).value).toBe('Ocak')
  })

  it('logo: yükleme düğmesi devre dışı; yol varsa "Yüklü logo", yoksa yazılmaz (MA-3)', () => {
    ac(dolu)
    expect((screen.getByRole('button', { name: 'Logo yükle' }) as HTMLButtonElement).disabled).toBe(true)
    expect(document.querySelector('[data-logo-var]')).toBeNull()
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
  it('başlangıçta "Kayıtlı"; Kaydet ve Vazgeç kapalı', () => {
    ac(dolu)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Firma bilgileri')
    expect(screen.getAllByRole('status').some((e) => e.textContent === 'Kayıtlı')).toBe(true)
    expect(kaydetDugmesi().disabled).toBe(true)
    expect(vazgecDugmesi().disabled).toBe(true)
  })

  it('değişince durum "Kaydedilmemiş değişiklikler var" ve düğmeler açılır; Vazgeç değeri geri alır', () => {
    ac(dolu)
    yaz('Firma adı', 'Yeni ad')
    expect(screen.getByText('Kaydedilmemiş değişiklik')).toBeTruthy()
    expect(kaydetDugmesi().disabled).toBe(false)
    fireEvent.click(vazgecDugmesi())
    expect((etiketle('Firma adı') as HTMLInputElement).value).toBe('Örnek')
    expect(kaydetDugmesi().disabled).toBe(true)
  })

  it('Kaydet beklenen damga ve tüm değerlerle sunucu eylemini çağırır; başarıda "Kayıtlı" döner ve sayfa tazelenir', async () => {
    ac(dolu)
    yaz('Firma adı', '  Yeni ad ')
    fireEvent.click(kaydetDugmesi())
    await waitFor(() => expect(kaydet).toHaveBeenCalledTimes(1))
    const [beklenen, girdi] = kaydet.mock.calls[0] ?? []
    expect(beklenen).toBe('2026-12-24T10:00:00+00:00')
    expect(girdi).toMatchObject({ firmaAdi: '  Yeni ad ', vkn: '1234567890', paraBirimi: 'TRY', maliYilBasi: 1 })
    await waitFor(() => expect(kaydetDugmesi().disabled).toBe(true))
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
    expect(within(screen.getByRole('alert')).getByRole('button')).toBeTruthy()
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
  it('alanlar devre dışı, Kaydet ve Vazgeç "Henüz açık değil", hiçbir şey gönderilmez', () => {
    const dil = 'tr'
    render(<FirmaEkrani baslik={metinDe(dil)['pn.firma'] ?? ''} alt={metinDe(dil)['ma.alt-firma'] ?? ''} sayfa="ayar-firma" ayar={dolu} damga="2026-12-24T10:00:00+00:00" dil={dil} metin={metinDe(dil)} />)
    expect((etiketle('Firma adı') as HTMLInputElement).closest('fieldset')?.disabled).toBe(true)
    expect(kaydetDugmesi().disabled).toBe(true)
    expect(kaydetDugmesi().getAttribute('title')).toBe('Henüz açık değil')
    expect(vazgecDugmesi().disabled).toBe(true)
    expect(kaydet).not.toHaveBeenCalled()
  })
})

describe('Ayar kabuğu (okuma kipi)', () => {
  it('kayıt bağlantısı yoksa Kaydet ve Vazgeç devre dışı ve "Henüz açık değil"', () => {
    render(
      <AyarKabugu baslik={TR['pn.firma'] ?? ''} alt={TR['ma.alt-firma'] ?? ''} sayfa="ayar-firma" metin={TR}>
        <p>gövde</p>
      </AyarKabugu>,
    )
    expect(screen.getByRole('status').textContent).toBe('Kayıtlı')
    for (const ad of ['Kaydet', 'Değişiklikleri geri al']) {
      const d = screen.getByRole('button', { name: ad }) as HTMLButtonElement
      expect(d.disabled).toBe(true)
      expect(d.getAttribute('title')).toBe('Henüz açık değil')
    }
  })
})
