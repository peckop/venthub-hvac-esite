import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { sozluk } from '@/i18n'
import { FIRMA_VARSAYILAN, type FirmaAyari } from '@/lib/panel/ayar/firma-okuma'

import { AyarKabugu } from './ayar-kabugu'
import { ayAdi, FirmaFormu } from './firma-formu'
import { FIRMA_ANAHTARLARI, FIRMA_YENI_METIN } from './firma-metin'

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
const ac = (ayar: FirmaAyari, dil: 'tr' | 'en' = 'tr') => render(<FirmaFormu ayar={ayar} dil={dil} metin={metinDe(dil)} />)

/** Etiketin sonuna gizli ":" parçası eklenir; etiket adı başa bağlı aranır. */
const desen = (ad: string): RegExp => new RegExp(`^${ad.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)
const etiketle = (ad: string): HTMLElement => screen.getByLabelText(desen(ad))
const etiketsiz = (ad: string): HTMLElement | null => screen.queryByLabelText(desen(ad))

afterEach(() => cleanup())

describe('Firma bilgileri formu', () => {
  it('altı bölüm kimliği ve scroll-margin-top (MA-2)', () => {
    const { container } = ac(dolu)
    for (const id of ['kimlik', 'iletisim', 'yasal-bilgi', 'ebelge', 'banka-belge', 'para-donem']) {
      const bolum = container.querySelector(`section#${id}`)
      expect(bolum, id).not.toBeNull()
      expect((bolum as HTMLElement).style.scrollMarginTop).not.toBe('')
    }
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

  it('alanlar salt okunur: hepsi disabled ve değer gösterir (kaydetme yok)', () => {
    ac(dolu)
    const ad = etiketle('Firma adı') as HTMLInputElement
    expect(ad.value).toBe('Örnek')
    expect(ad.disabled).toBe(true)
    const acik = Array.from(document.querySelectorAll('input, textarea')).filter((e) => !(e as HTMLInputElement).disabled)
    expect(acik).toHaveLength(0)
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
    expect((etiketle('Mükellefiyet') as HTMLInputElement).value).toBe('Kâğıt')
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

  it('para ve dönem: para birimi adı ve mali yıl başı ay adı (MA-8)', () => {
    ac({ ...dolu, paraBirimi: 'EUR', maliYilBasi: 4 })
    expect((etiketle('Firma para birimi') as HTMLInputElement).value).toBe('EUR')
    expect((etiketle('Mali yıl başı') as HTMLInputElement).value).toBe('Nisan')
    cleanup()
    ac(FIRMA_VARSAYILAN)
    expect((etiketle('Firma para birimi') as HTMLInputElement).value).toBe('TL')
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

describe('Ayar kabuğu', () => {
  it('başlık, alt satır, "Kayıtlı" durumu; Kaydet ve Vazgeç devre dışı ve "Henüz açık değil" (MA-1)', () => {
    render(
      <AyarKabugu baslik={TR['pn.firma'] ?? ''} alt={TR['ma.alt-firma'] ?? ''} sayfa="ayar-firma" metin={TR}>
        <p>gövde</p>
      </AyarKabugu>,
    )
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Firma bilgileri')
    expect(screen.getByRole('status').textContent).toBe('Kayıtlı')
    for (const ad of ['Kaydet', 'Değişiklikleri geri al']) {
      const d = screen.getByRole('button', { name: ad }) as HTMLButtonElement
      expect(d.disabled).toBe(true)
      expect(d.getAttribute('title')).toBe('Henüz açık değil')
    }
    expect(screen.getByText('gövde')).toBeTruthy()
  })
})
