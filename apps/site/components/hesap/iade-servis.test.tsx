import { cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'

import type { HesapAdresi } from '@/lib/hesap/adres'
import type { HesapIade } from '@/lib/hesap/iade'
import type { IadeEylemGirdisi, IadeEylemSonucu } from '@/lib/hesap/iade-islemleri'

import { hesapMetniDilden } from './dilden-metin'
import { IadeServis, type IadeServisProps } from './iade-servis'
import { IADE_NEDENLERI, type IadeSiparisi, SERVIS_ZAMANLARI } from './iade-servis-ortak'

/**
 * Hesabım "İade ve servis" (TSR-199; TSR-255 ALT-409): iade tarafı BAĞLI (gruplu liste, aşama çizelgesi, talep bilgileri, iade formu ve sunucu eylemi),
 * servis tarafı ÇİZİLİR ama gönderilmez ("Gönderim henüz açık değil", ağ çağrısı yok). Beklenen DAVRANIŞ şartnameden (IS-1..IS-19, IM-1..IM-8) ve OPS
 * kararından (E0) elle yazılmıştır; adım, grup ve numara değerleri koddaki tablodan türetilmez.
 */

vi.setConfig({ testTimeout: 30_000 })
configure({ asyncUtilTimeout: 30_000 })

const yenile = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: yenile }) }))

const metin = hesapMetniDilden('tr')
const T = (anahtar: string): string => metin[anahtar] ?? `⟦${anahtar}⟧`

const ADRES: HesapAdresi = {
  id: 'a-1',
  label: 'Ev',
  full_name: 'Ayşe Kaya',
  phone: null,
  address_line: 'Gül Sk. 1',
  city: 'İstanbul',
  district: 'Kadıköy',
  postal_code: null,
  country: 'TR',
  is_default_shipping: true,
  is_default_billing: false,
}

/** Kimliğin son 6 hanesi `0000NN` → talep no `TL2026` + `0000NN`. */
const kimlik = (nn: string) => `00000000-0000-4000-8000-0000000000${nn}`
const iade = (nn: string, status: string, ek: Partial<HesapIade> = {}): HesapIade => ({
  id: kimlik(nn),
  order_id: 'o-1',
  reason: 'hasarli',
  description: `Ürün: Fan 200 × ${Number(nn)}`,
  status,
  created_at: '2026-12-20T09:00:00Z',
  ...ek,
})
const NO = (nn: string) => `TL20260000${nn}`

/** Beş kayıt: requested(11) approved(12) refunded(13) rejected(14) cancelled(15). */
const IADELER: HesapIade[] = [iade('11', 'requested'), iade('12', 'approved', { description: 'Ürün: Kanal × 2\n\nKanat kırık', reason: 'arizali' }), iade('13', 'refunded'), iade('14', 'rejected'), iade('15', 'cancelled')]

const SIPARISLER: IadeSiparisi[] = [
  { id: 'o-1', no: 'VH-100', tarih: '2026-12-01T10:00:00Z', kalemler: [{ id: 'k-1', ad: 'Fan 200', adet: 3 }, { id: 'k-2', ad: 'Kanal', adet: 1 }] },
  { id: 'o-2', no: 'VH-200', tarih: '2026-12-05T10:00:00Z', kalemler: [{ id: 'k-3', ad: 'Menfez', adet: 5 }] },
]

function props(ek: Partial<IadeServisProps> = {}): IadeServisProps {
  return { metin, karsilama: 'Merhaba, Ayşe', dil: 'tr', adresler: [ADRES], iadeler: [], siparisler: SIPARISLER, yenileHref: '/tr/hesap?sekme=iade-servis', ...ek }
}

beforeEach(() => {
  yenile.mockReset()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const deger = (ad: string) => (within(screen.getByRole('group', { name: T('isv.ozet-aria') })).getByText(T(ad)).parentElement as HTMLElement).querySelector('strong')?.textContent

describe('IadeServis · ekran (IS-1..IS-5)', () => {
  it('h1 karşılamadır; "İade ve Servis" kart başlığıdır (h2) ve iki başlatma düğmesi onunla aynı satırdadır', () => {
    render(<IadeServis {...props()} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Merhaba, Ayşe')
    const baslik = screen.getByRole('heading', { level: 2, name: T('isv.baslik') })
    const kart = screen.getByRole('region', { name: T('isv.baslik') })
    expect(kart.contains(baslik)).toBe(true)
    expect(baslik.parentElement?.contains(screen.getByRole('button', { name: T('isv.iade-baslat') }))).toBe(true)
    expect(baslik.parentElement?.contains(screen.getByRole('button', { name: T('isv.servis-ac') }))).toBe(true)
  })

  it('dört özet kutusu sırayla: Açık Servis, Bekleyen İade, Garantide Ürün, Toplam Talep', () => {
    render(<IadeServis {...props()} />)
    const ozet = screen.getByRole('group', { name: T('isv.ozet-aria') })
    expect(within(ozet).getAllByText(/./, { selector: 'span' }).map((e) => e.textContent)).toEqual(['isv.o-acik-servis', 'isv.o-bekleyen-iade', 'isv.o-garantide', 'isv.o-toplam'].map(T))
  })

  it('IS-4 boş: dört kutu 0 (prototip: veri yokken de 0; servis ve cihaz kaynağı henüz yok)', () => {
    render(<IadeServis {...props()} />)
    expect(deger('isv.o-bekleyen-iade')).toBe('0')
    expect(deger('isv.o-toplam')).toBe('0')
    expect(deger('isv.o-acik-servis')).toBe('0')
    expect(deger('isv.o-garantide')).toBe('0')
  })

  it('IS-4 dolu: Bekleyen İade = Açık gruptaki iade (2 / 5), Toplam Talep = tüm iade (5); servis ve garanti 0', () => {
    render(<IadeServis {...props({ iadeler: IADELER })} />)
    expect(deger('isv.o-bekleyen-iade')).toBe('2')
    expect(deger('isv.o-toplam')).toBe('5')
    expect(deger('isv.o-acik-servis')).toBe('0')
    expect(deger('isv.o-garantide')).toBe('0')
  })

  it('IS-14 okunamadı: dört kutu "–", liste "okunamadı" ve "Tekrar dene" der, "kayıt yok" demez', () => {
    render(<IadeServis {...props({ iadeler: null })} />)
    for (const ad of ['isv.o-acik-servis', 'isv.o-bekleyen-iade', 'isv.o-garantide', 'isv.o-toplam']) expect(deger(ad)).toBe('–')
    expect(screen.getByRole('alert').textContent).toBe(T('hesap.liste.okunamadi'))
    expect(screen.queryByText(T('isv.bos'))).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.getByRole('link', { name: T('ck.r-tekrar') }).getAttribute('href')).toBe('/tr/hesap?sekme=iade-servis')
  })

  it('IS-5: dört süzgeç sekmesi (tablist), Hepsi seçili; seçim değişir', () => {
    render(<IadeServis {...props()} />)
    const cubuk = screen.getByRole('tablist')
    const sekmeler = within(cubuk).getAllByRole('tab')
    // DS çip: seçili çipin başında görsel ✓ işareti (aria-hidden) vardır; adı etkilemez.
    expect(sekmeler.map((d) => d.textContent?.replace(/^✓/, ''))).toEqual([T('isv.s-hepsi'), T('isv.s-servis'), T('isv.s-iade'), T('isv.s-garanti')])
    expect(sekmeler.map((d) => d.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false', 'false'])
    // Sekme anlamı korunur: çipin düğme kipi `aria-pressed` sekmede geçersizdir, bu yüzden hiçbirinde yoktur.
    expect(sekmeler.every((d) => !d.hasAttribute('aria-pressed') && d.getAttribute('data-etkin') === 'cip')).toBe(true)
    fireEvent.click(sekmeler[2] as HTMLElement)
    expect(within(cubuk).getAllByRole('tab').map((d) => d.getAttribute('aria-selected'))).toEqual(['false', 'false', 'true', 'false'])
  })

  it('IS-13: Garantili ürünlerim sekmesi kart başlığını ve sayacı ("0 cihaz") değiştirir, "bulunamadı" der; satırdaki servis düğmesi yok', () => {
    render(<IadeServis {...props({ iadeler: IADELER })} />)
    fireEvent.click(within(screen.getByRole('tablist')).getByRole('tab', { name: T('isv.s-garanti') }))
    expect(screen.getByText(T('isv.gr-n').replace('{n}', '0'))).toBeTruthy()
    expect(screen.getByText(T('isv.gr-bos'))).toBeTruthy()
    expect(screen.queryByText(T('isv.liste'))).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('complementary')).toBeNull()
    fireEvent.click(within(screen.getByRole('tablist')).getByRole('tab', { name: T('isv.s-hepsi') }))
    expect(screen.getByText(T('isv.liste'))).toBeTruthy()
    expect(screen.getByText(T('isv.kayit-n').replace('{n}', '5'))).toBeTruthy()
  })
})

describe('IadeServis · Garantili ürünlerim (STS-58, IS-13, HT-23; prototip HesapIadeServis GarantiliUrunlerim)', () => {
  const garantiyeGec = () => fireEvent.click(within(screen.getByRole('tablist')).getByRole('tab', { name: T('isv.s-garanti') }))

  it('boş durum üç yazı varyantıdır (prototip grBosYazi): eşleşmedi, eşleşti ama cihaz yok, oturumsuz; her biri tablosuz ve "0 cihaz"', () => {
    const beklenen = [
      ['cari-yok', 'Hesabınız bir müşteri kaydıyla eşleşmedi; cihaz parkı gösterilemiyor.'],
      ['bos', 'Hesabınıza bağlı, sevk edilmiş seri numaralı cihaz bulunamadı.'],
      ['giris-yok', 'Taleplerinizi görmek için giriş yapın.'],
    ] as const
    for (const [durum, yazi] of beklenen) {
      render(<IadeServis {...props({ iadeler: IADELER, garantiBos: durum })} />)
      garantiyeGec()
      expect(screen.getByText(yazi)).toBeTruthy()
      expect(screen.getByText('0 cihaz')).toBeTruthy()
      expect(screen.queryByRole('table')).toBeNull()
      cleanup()
    }
  })

  it('satır verilmezse (bugünkü üretim) varsayılan: "bulunamadı" yazısı, cihaz ya da tarih uydurulmaz', () => {
    render(<IadeServis {...props({ iadeler: IADELER })} />)
    garantiyeGec()
    expect(screen.getByText(T('isv.gr-bos'))).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    // Başlıktaki "Servis talebi aç" dışında satır düğmesi yok (aynı yazı).
    expect(screen.getAllByRole('button', { name: T('isv.gr-servis') })).toHaveLength(1)
  })

  it('dolu yapı: altı sütun, bitişe göre artan; kalan "N gün" / "Doldu"; 60 günden az kırmızı vurgu; seri yoksa "–"; "N cihaz"', () => {
    // Bugün 2026-12-29 (sabit). Bitişler elle hesaplandı: 2027-01-28 = 30 gün (az), 2027-04-29 = 121 gün, 2026-12-01 doldu.
    const satirlar = [
      { id: 'g-1', ad: 'Fan 200', sku: 'FN-200', seri: 'SN-001', sevk: '2025-04-29T09:00:00Z', bitis: '2027-04-29' },
      { id: 'g-2', ad: 'Kanal', sku: 'KN-1', seri: null, sevk: '2024-12-01T09:00:00Z', bitis: '2026-12-01' },
      { id: 'g-3', ad: 'Menfez', sku: 'MN-5', seri: 'SN-009', sevk: '2026-01-28T09:00:00Z', bitis: '2027-01-28' },
    ]
    render(<IadeServis {...props({ iadeler: IADELER, garantiler: satirlar, bugun: '2026-12-29' })} />)
    garantiyeGec()
    expect(screen.getByText('3 cihaz')).toBeTruthy()
    const tablo = screen.getByRole('table')
    expect(within(tablo).getAllByRole('columnheader').map((h) => h.textContent)).toEqual([T('isv.gr-cihaz'), T('isv.gr-seri'), T('isv.gr-sevk'), T('isv.gr-bitis'), T('isv.gr-kalan'), T('isv.gr-servis')])
    const govde = within(tablo).getAllByRole('row').slice(1)
    expect(govde.map((r) => within(r).getAllByRole('cell')[0]?.textContent)).toEqual(['Kanal · KN-1', 'Menfez · MN-5', 'Fan 200 · FN-200'])
    expect(govde.map((r) => within(r).getAllByRole('cell')[1]?.textContent)).toEqual(['–', 'SN-009', 'SN-001'])
    expect(govde.map((r) => within(r).getAllByRole('cell')[2]?.textContent)).toEqual(['01.12.2024', '28.01.2026', '29.04.2025'])
    expect(govde.map((r) => within(r).getAllByRole('cell')[3]?.textContent)).toEqual(['01.12.2026', '28.01.2027', '29.04.2027'])
    expect(govde.map((r) => within(r).getAllByRole('cell')[4]?.textContent)).toEqual(['Doldu', '30 gün', '121 gün'])
    expect(govde.map((r) => within(r).getAllByRole('cell')[4]?.getAttribute('data-garanti-kalan'))).toEqual(['az', 'az', 'tamam'])
    expect(within(tablo).getAllByRole('button', { name: T('isv.gr-servis') })).toHaveLength(3)
    expect(screen.queryByText(T('isv.gr-bos'))).toBeNull()
  })

  it('eşik tam 60 gün: 59 gün kırmızı, 60 gün değil', () => {
    const satirlar = [
      { id: 'g-1', ad: 'A', sku: 'A-1', seri: 'S1', sevk: '2026-01-01T09:00:00Z', bitis: '2027-02-26' },
      { id: 'g-2', ad: 'B', sku: 'B-1', seri: 'S2', sevk: '2026-01-01T09:00:00Z', bitis: '2027-02-27' },
    ]
    render(<IadeServis {...props({ iadeler: IADELER, garantiler: satirlar, bugun: '2026-12-29' })} />)
    garantiyeGec()
    const hucreler = within(screen.getByRole('table')).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[4])
    expect(hucreler.map((h) => h?.textContent)).toEqual(['59 gün', '60 gün'])
    expect(hucreler.map((h) => h?.getAttribute('data-garanti-kalan'))).toEqual(['az', 'tamam'])
  })

  it('"Servis talebi aç" servis panelini açar (gönderim yine kapalıdır, ağ çağrısı yok)', () => {
    const satirlar = [{ id: 'g-1', ad: 'A', sku: 'A-1', seri: 'S1', sevk: '2026-01-01T09:00:00Z', bitis: '2027-06-01' }]
    render(<IadeServis {...props({ iadeler: IADELER, garantiler: satirlar, bugun: '2026-12-29' })} />)
    garantiyeGec()
    fireEvent.click(within(screen.getByRole('table')).getByRole('button', { name: T('isv.gr-servis') }))
    expect(screen.getByRole('dialog')).toBeTruthy()
  })
})

describe('IadeServis · boş hâl (IS-14, hâl "Boş")', () => {
  it('"0 kayıt" her zaman görünür, boş metin başlık şeridinin altındadır; tablo ve panel yok, liste tam genişlik', () => {
    const { container } = render(<IadeServis {...props()} />)
    const baslik = screen.getByText(T('isv.liste'))
    const sayac = screen.getByText(T('isv.kayit-n').replace('{n}', '0'))
    expect(baslik.parentElement).toBe(sayac.parentElement)
    expect(baslik.parentElement?.nextElementSibling).toBe(screen.getByText(T('isv.bos')))
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('complementary')).toBeNull()
    expect(container.querySelector('[data-isv-ikili]')?.getAttribute('data-isv-ikili')).toBe('tek')
  })

  it('Servis süzgeci: servis kaydı kaynağı yok, iade kayıtları gizlenir ve boş metin görünür', () => {
    render(<IadeServis {...props({ iadeler: IADELER })} />)
    fireEvent.click(within(screen.getByRole('tablist')).getByRole('tab', { name: T('isv.s-servis') }))
    expect(screen.getByText(T('isv.kayit-n').replace('{n}', '0'))).toBeTruthy()
    expect(screen.getByText(T('isv.bos'))).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
    fireEvent.click(within(screen.getByRole('tablist')).getByRole('tab', { name: T('isv.s-iade') }))
    expect(screen.getByText(T('isv.kayit-n').replace('{n}', '5'))).toBeTruthy()
  })
})

describe('IadeServis · dolu hâl: gruplu liste (IS-6..IS-8)', () => {
  it('6 sütun başlığı ("Gör." yalnız fotoğraf varsa); "5 kayıt"; üç grup başlığı sayılarıyla ve sırayla: Açık talepler (2), Çözüldü (1), Kapandı (2)', () => {
    const { container } = render(<IadeServis {...props({ iadeler: IADELER })} />)
    expect(within(screen.getByRole('table')).getAllByRole('columnheader').filter((h) => h.getAttribute('scope') === 'col').map((h) => h.textContent)).toEqual(
      ['isv.c-no', 'isv.c-urun', 'isv.c-tur', 'isv.c-acilis', 'isv.c-asama', 'isv.c-durum'].map(T),
    )
    expect(container.querySelector('[data-isv-gorsel]')).toBeNull()
    expect(screen.getByText(T('isv.kayit-n').replace('{n}', '5'))).toBeTruthy()
    const gruplar = [...container.querySelectorAll('tbody')].map((g) => g.querySelector('th')?.textContent)
    expect(gruplar).toEqual(['Açık talepler (2)', 'Çözüldü (1)', 'Kapandı (2)'])
    expect(container.querySelector('[data-isv-ikili]')?.getAttribute('data-isv-ikili')).toBe('detayli')
  })

  it('boş grup yazılmaz: yalnız çözülmüş kayıt varsa tek grup başlığı', () => {
    const { container } = render(<IadeServis {...props({ iadeler: [iade('13', 'refunded')] })} />)
    expect([...container.querySelectorAll('tbody')].map((g) => g.querySelector('th')?.textContent)).toEqual(['Çözüldü (1)'])
  })

  it.each([
    ['11', 'requested', '1/3 Alındı', 'Alındı', ['simdi', 'bos', 'bos']],
    ['12', 'approved', '2/3 İnceleniyor', 'İnceleniyor', ['tamam', 'simdi', 'bos']],
    ['13', 'refunded', '3/3 Sonuçlandı', 'Çözüldü', ['tamam', 'tamam', 'tamam']],
    ['14', 'rejected', '3/3 Sonuçlandı', 'Reddedildi', ['tamam', 'tamam', 'tamam']],
    ['15', 'cancelled', '3/3 Sonuçlandı', 'İptal', ['tamam', 'tamam', 'tamam']],
  ])('durum→adım eşlemesi: %s (%s) aşama "%s", durum "%s", çubuk %j', (nn, _durum, asama, durumMetni, cubuk) => {
    render(<IadeServis {...props({ iadeler: IADELER })} />)
    const satir = screen.getByRole('button', { name: NO(nn) }).closest('tr') as HTMLElement
    expect(within(satir).getByText(asama)).toBeTruthy()
    expect(within(satir).getAllByText(durumMetni).length).toBeGreaterThan(0)
    expect([...satir.querySelectorAll('[data-adim]')].map((e) => e.getAttribute('data-adim'))).toEqual(cubuk)
  })

  it('in_transit ve received de adım 2 İnceleniyor (Açık)', () => {
    render(<IadeServis {...props({ iadeler: [iade('21', 'in_transit'), iade('22', 'received')] })} />)
    for (const nn of ['21', '22']) expect(within(screen.getByRole('button', { name: NO(nn) }).closest('tr') as HTMLElement).getByText('2/3 İnceleniyor')).toBeTruthy()
    expect(deger('isv.o-bekleyen-iade')).toBe('2')
  })

  it('satır: talep no kalın, ürün adı kalın, "İade" rozeti, açılış tarihi (İstanbul saatiyle 20.12.2026)', () => {
    render(<IadeServis {...props({ iadeler: [iade('11', 'requested')] })} />)
    const satir = screen.getByRole('button', { name: NO('11') }).closest('tr') as HTMLElement
    expect(within(satir).getByText('Fan 200').tagName).toBe('STRONG')
    expect(within(satir).getByText(T('isv.t-iade'))).toBeTruthy()
    expect(within(satir).getByText('20.12.2026')).toBeTruthy()
  })

  it('bilinmeyen durum kodu: Açık gruptadır, aşama çubuğu boş, durum "–" (ham DB değeri yazılmaz)', () => {
    const { container } = render(<IadeServis {...props({ iadeler: [iade('31', 'yeni_durum')] })} />)
    expect(container.querySelector('tbody')?.querySelector('th')?.textContent).toBe('Açık talepler (1)')
    const satir = screen.getByRole('button', { name: NO('31') }).closest('tr') as HTMLElement
    expect(satir.textContent).not.toContain('yeni_durum')
    expect([...satir.querySelectorAll('[data-adim]')].map((e) => e.getAttribute('data-adim'))).toEqual(['bos', 'bos', 'bos'])
  })
})

describe('IadeServis · seçili talep paneli (IS-9..IS-12)', () => {
  const panel = () => screen.getByRole('complementary', { name: T('isv.detay-aria') })

  it('seçim yokken listenin İLK kaydı (Açık grubun ilki) seçilidir; ürün kartı, aşama çizelgesi ve talep bilgileri dolu', () => {
    render(<IadeServis {...props({ iadeler: IADELER })} />)
    expect(screen.getByRole('button', { name: NO('11') }).getAttribute('aria-pressed')).toBe('true')
    expect(within(panel()).getByText(`Fan 200 · ${NO('11')}`)).toBeTruthy()
    expect(within(panel()).getByText('İade · 20.12.2026 · Alındı')).toBeTruthy()
    // Çizelge: 1. Alındı = Şimdi; 2. ve 3. bekliyor ("—").
    const adimlar = within(panel()).getAllByRole('listitem').map((li) => li.textContent)
    expect(adimlar).toEqual(['1. Alındı' + T('isv.a-simdi'), '2. İnceleniyor—', '3. Sonuçlandı—'])
    // Talep bilgileri: Sipariş, Ürün, Miktar, Neden.
    const dl = within(panel()).getByRole('region', { name: T('isv.bilgi') })
    expect([...dl.querySelectorAll('dt')].map((e) => e.textContent)).toEqual(['Sipariş', 'Ürün', 'Miktar', 'Neden'])
    expect([...dl.querySelectorAll('dd')].map((e) => e.textContent)).toEqual([T('isv.b-siparis') === '' ? '' : 'VH-100', 'Fan 200', '11', 'Hasarlı geldi'])
  })

  it('başka satıra tıklayınca panel o kaydı gösterir: çizelgede geçmiş adım "Tamam", şimdiki "Şimdi"; neden kod → metin; kullanıcı notu "Siz" kutusunda', () => {
    render(<IadeServis {...props({ iadeler: IADELER })} />)
    fireEvent.click(screen.getByRole('button', { name: NO('12') }))
    expect(screen.getByRole('button', { name: NO('12') }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: NO('11') }).getAttribute('aria-pressed')).toBe('false')
    expect(within(panel()).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['1. Alındı' + T('isv.a-tamam'), '2. İnceleniyor' + T('isv.a-simdi'), '3. Sonuçlandı—'])
    expect(within(panel()).getByText('Arızalı')).toBeTruthy()
    const yazisma = within(panel()).getByRole('region', { name: T('isv.yazisma') })
    expect(within(yazisma).getByText(T('isv.siz'))).toBeTruthy()
    expect(within(yazisma).getByText('Kanat kırık')).toBeTruthy()
  })

  it('satırın kendisine (düğme dışına) tıklamak da seçer', () => {
    render(<IadeServis {...props({ iadeler: IADELER })} />)
    fireEvent.click(screen.getByRole('button', { name: NO('13' ) }).closest('tr') as HTMLElement)
    expect(screen.getByRole('button', { name: NO('13') }).getAttribute('aria-pressed')).toBe('true')
  })

  it('onarım bedeli onayı ve fotoğraflar bölümü ÇİZİLMEZ (kaynak yok, IS-11, IS-12)', () => {
    render(<IadeServis {...props({ iadeler: IADELER })} />)
    for (const ad of ['isv.bo-onayla', 'isv.bo-reddet', 'isv.fotolar']) expect(screen.queryByText(T(ad))).toBeNull()
    expect(screen.queryByText(/Onarım bedeli/)).toBeNull()
  })

  it('IS-10: yazışma çizilir ama gönderilmez: yanıt boşken Gönder pasif; doluyken basınca ağ çağrısı YOK, mesaj eklenmez, "Gönderim henüz açık değil" der', () => {
    const fetchSahte = vi.fn()
    vi.stubGlobal('fetch', fetchSahte)
    render(<IadeServis {...props({ iadeler: IADELER })} />)
    const yazisma = within(panel()).getByRole('region', { name: T('isv.yazisma') })
    const gonder = within(yazisma).getByRole('button', { name: T('isv.gonder') }) as HTMLButtonElement
    expect(gonder.disabled).toBe(true)
    const alan = within(yazisma).getByRole('textbox', { name: T('isv.yanit-yaz') })
    fireEvent.change(alan, { target: { value: 'Merhaba' } })
    expect((within(yazisma).getByRole('button', { name: T('isv.gonder') }) as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(within(yazisma).getByRole('button', { name: T('isv.gonder') }))
    expect(within(yazisma).getByRole('status').textContent).toBe(T('geriarama.kapali'))
    expect(within(yazisma).queryByText('Merhaba', { selector: 'div' })).toBeNull()
    expect(fetchSahte).not.toHaveBeenCalled()
  })

  it('44 px dokunma: satır düğmesi görünmez hedef alanı taşır (hücre kadar, satırın görünen ölçüsü değişmez); yanıt alanı ve Gönder 44 px kalıp düğmesidir (CSS: prototip satır içi min-height)', () => {
    render(<IadeServis {...props({ iadeler: IADELER })} />)
    const dugme = screen.getByRole('button', { name: NO('11') })
    expect(dugme.hasAttribute('data-isv-hedef')).toBe(true)
    expect(dugme.parentElement?.hasAttribute('data-isv-hucre-hedef')).toBe(true)
    expect(dugme.style.minHeight).toBe('')
    // Yanıt alanı DS TextField (kendi sarmalayıcısı `data-vh-metin-girisi`), Gönder DS Button (`data-vh-` ortak düğme, köşe ve ölçü bileşende).
    const alan = within(panel()).getByRole('textbox', { name: T('isv.yanit-yaz') })
    expect(alan.closest('[data-isv-yanit-satir]')?.querySelector('[data-vh-metin-girisi]')).not.toBeNull()
    expect(alan.getAttribute('placeholder')).toBe(T('isv.yanit-yaz'))
    expect(within(panel()).getByRole('button', { name: T('isv.gonder') }).hasAttribute('data-isv-yanit-btn')).toBe(true)
  })
})

describe('IadeServis · iade formu (IS-16, IS-17, IS-19, IM-4..IM-6)', () => {
  const ac = (ek: Partial<IadeServisProps> = {}) => {
    render(<IadeServis {...props(ek)} />)
    fireEvent.click(screen.getByRole('button', { name: T('isv.iade-baslat') }))
    return screen.getByRole('dialog')
  }
  const sec = (panel: HTMLElement, ad: string, deger: string) => fireEvent.change(within(panel).getByRole('combobox', { name: T(ad) }), { target: { value: deger } })
  const yaz = (panel: HTMLElement, ad: string, deger: string) => fireEvent.change(within(panel).getByRole('textbox', { name: new RegExp(T(ad)) }), { target: { value: deger } })
  const doldur = (panel: HTMLElement, miktar = '2') => {
    sec(panel, 'isv.f-siparis', 'o-1')
    sec(panel, 'isv.f-urun', 'k-1')
    yaz(panel, 'isv.f-miktar', miktar)
    sec(panel, 'isv.f-neden', 'hasarli')
  }

  it('sipariş, ürün, miktar, neden, açıklama ve fotoğraf alanları çizilir; sipariş seçenekleri "no · tarih"', () => {
    const panel = ac()
    for (const ad of ['isv.f-siparis', 'isv.f-urun', 'isv.f-miktar', 'isv.f-neden', 'isv.f-aciklama']) expect(within(panel).getAllByText(T(ad)).length).toBeGreaterThan(0)
    expect(within(panel).getByText(T('isv.f-foto').replace('{n}', '6'))).toBeTruthy()
    expect(within(within(panel).getByRole('combobox', { name: T('isv.f-siparis') })).getAllByRole('option').map((o) => o.textContent)).toEqual([T('isv.f-sec'), 'VH-100 · 01.12.2026', 'VH-200 · 05.12.2026'])
  })

  it('ürün seçenekleri YALNIZ seçilen siparişin kalemleridir ("ad (adet)"); sipariş değişince ürün sıfırlanır', () => {
    const panel = ac()
    const urun = () => within(panel).getByRole('combobox', { name: T('isv.f-urun') }) as HTMLSelectElement
    expect(within(urun()).getAllByRole('option')).toHaveLength(1)
    sec(panel, 'isv.f-siparis', 'o-1')
    expect(within(urun()).getAllByRole('option').map((o) => o.textContent)).toEqual([T('isv.f-sec'), 'Fan 200 (3)', 'Kanal (1)'])
    sec(panel, 'isv.f-urun', 'k-2')
    expect(urun().value).toBe('k-2')
    sec(panel, 'isv.f-siparis', 'o-2')
    expect(urun().value).toBe('')
    expect(within(urun()).getAllByRole('option').map((o) => o.textContent)).toEqual([T('isv.f-sec'), 'Menfez (5)'])
  })

  it('neden listesi altı seçenek, şartnamedeki sırayla', () => {
    const panel = ac()
    expect(within(within(panel).getByRole('combobox', { name: T('isv.f-neden') })).getAllByRole('option').map((o) => o.textContent)).toEqual([T('isv.f-sec'), ...IADE_NEDENLERI.map((n) => T(n.anahtar))])
    expect(IADE_NEDENLERI.map((n) => T(n.anahtar))).toEqual(['Hasarlı geldi', 'Yanlış ürün geldi', 'Eksik parça', 'Arızalı', 'Siparişten vazgeçtim', 'Diğer'])
  })

  it('boş Gönder: formun altında TEK satır hata (alan başına yok), eylem ÇAĞRILMAZ, panel açık', () => {
    const eylem = vi.fn()
    const panel = ac({ iadeEylemi: eylem })
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    const hatalar = within(panel).getAllByRole('alert')
    expect(hatalar).toHaveLength(1)
    expect(hatalar[0]?.textContent).toBe('Sipariş, ürün, miktar ve neden gerekli.')
    expect(panel.querySelector('[aria-invalid="true"]')).toBeNull()
    expect(eylem).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it.each([['0'], ['-1'], ['1,5'], ['abc'], ['']])('miktar "%s" geçersiz: tek satır hata, eylem çağrılmaz', (miktar) => {
    const eylem = vi.fn()
    const panel = ac({ iadeEylemi: eylem })
    doldur(panel, miktar)
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    expect(within(panel).getAllByRole('alert')[0]?.textContent).toBe(T('isv.h-iade'))
    expect(eylem).not.toHaveBeenCalled()
  })

  it('IM-8: miktar siparişteki adetten fazlaysa "Miktar siparişteki adetten (3) fazla olamaz." der ve eylem çağrılmaz; adede eşit kabul edilir', async () => {
    const eylem = vi.fn(async (): Promise<IadeEylemSonucu> => ({ tur: 'tamam', id: kimlik('99'), no: NO('99') }))
    const panel = ac({ iadeEylemi: eylem })
    doldur(panel, '4')
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    expect(within(panel).getAllByRole('alert')[0]?.textContent).toBe('Miktar siparişteki adetten (3) fazla olamaz.')
    expect(eylem).not.toHaveBeenCalled()
    yaz(panel, 'isv.f-miktar', '3')
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    await waitFor(() => expect(eylem).toHaveBeenCalledTimes(1))
  })

  it('başarı: eylem YALNIZ sipariş, kalem, miktar, neden (+ açıklama) ile çağrılır (durum, tutar, yönetici notu, kullanıcı YOK); form kapanır, "İade talebiniz alındı: {no}", yeni kayıt seçili, liste yenilenir', async () => {
    const eylem = vi.fn<(g: IadeEylemGirdisi) => Promise<IadeEylemSonucu>>(async () => ({ tur: 'tamam', id: kimlik('12'), no: NO('12') }))
    const panel = ac({ iadeler: IADELER, iadeEylemi: eylem })
    fireEvent.click(within(screen.getByRole('tablist')).getByRole('tab', { name: T('isv.s-garanti') }))
    doldur(panel, '2')
    yaz(panel, 'isv.f-aciklama', '  Kanat kırık  ')
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(eylem).toHaveBeenCalledTimes(1)
    expect(eylem.mock.calls[0]?.[0]).toEqual({ order_id: 'o-1', kalem_id: 'k-1', miktar: 2, reason: 'hasarli', description: 'Kanat kırık' })
    expect(screen.getByRole('status').textContent).toBe(`İade talebiniz alındı: ${NO('12')}`)
    expect(yenile).toHaveBeenCalledTimes(1)
    // Süzgeç "Hepsi" olur ve yeni kayıt seçilidir.
    expect(within(screen.getByRole('tablist')).getByRole('tab', { name: T('isv.s-hepsi') }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('button', { name: NO('12') }).getAttribute('aria-pressed')).toBe('true')
  })

  it('açıklama boşsa yükte description YOK', async () => {
    const eylem = vi.fn<(g: IadeEylemGirdisi) => Promise<IadeEylemSonucu>>(async () => ({ tur: 'tamam', id: kimlik('12'), no: NO('12') }))
    const panel = ac({ iadeEylemi: eylem })
    doldur(panel, '1')
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    await waitFor(() => expect(eylem).toHaveBeenCalledTimes(1))
    expect(Object.keys(eylem.mock.calls[0]?.[0] ?? {}).sort()).toEqual(['kalem_id', 'miktar', 'order_id', 'reason'])
  })

  it('eylem hata dönerse (yetki, geçersiz girdi): panel AÇIK kalır, sözlük metni tek satırda; sahte başarı ve yenileme yok', async () => {
    const eylem = vi.fn(async (): Promise<IadeEylemSonucu> => ({ tur: 'hata', kod: 'yetki_yok', sozlukAnahtari: 'hesap.hata.yetki_yok' }))
    const panel = ac({ iadeEylemi: eylem })
    doldur(panel)
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    await waitFor(() => expect(within(screen.getByRole('dialog')).getAllByRole('alert')[0]?.textContent).toBe(T('hesap.hata.yetki_yok')))
    expect(screen.queryByText(/İade talebiniz alındı/)).toBeNull()
    expect(yenile).not.toHaveBeenCalled()
  })

  it('eylem reddedilirse (ağ koptu): ham hata değil ağ metni; panel açık', async () => {
    const eylem = vi.fn(async (): Promise<IadeEylemSonucu> => {
      throw new Error('ECONNREFUSED 10.0.0.5')
    })
    const panel = ac({ iadeEylemi: eylem })
    doldur(panel)
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    await waitFor(() => expect(within(screen.getByRole('dialog')).getAllByRole('alert')[0]?.textContent).toBe(T('hesap.hata.ag')))
    expect(screen.queryByText(/ECONNREFUSED/)).toBeNull()
  })

  it('eylem tanımsızsa (bağlı değil): Gönder "Gönderim henüz açık değil" der, ağ yok', () => {
    const fetchSahte = vi.fn()
    vi.stubGlobal('fetch', fetchSahte)
    const panel = ac()
    doldur(panel)
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    expect(within(panel).getByRole('status').textContent).toBe(T('geriarama.kapali'))
    expect(fetchSahte).not.toHaveBeenCalled()
  })

  it('sipariş okunamadıysa form "okunamadı" der (sipariş yok demez) ve seçenek çıkmaz', () => {
    const panel = ac({ siparisler: null })
    expect(within(panel).getByRole('alert').textContent).toBe(T('hesap.liste.okunamadi'))
    expect(within(within(panel).getByRole('combobox', { name: T('isv.f-siparis') })).getAllByRole('option')).toHaveLength(1)
  })

  it('fotoğraf girişi prototipteki yerel dosya girişi (image/*, çoklu) ama KAPALI: disabled, etiketli, liste ve ağ çağrısı yok', () => {
    const fetchSahte = vi.fn()
    vi.stubGlobal('fetch', fetchSahte)
    const panel = ac()
    const girdi = panel.querySelector('input[type="file"]') as HTMLInputElement
    expect(girdi.disabled).toBe(true)
    expect(girdi.accept).toBe('image/*')
    expect(girdi.multiple).toBe(true)
    expect(within(panel).getByLabelText(T('isv.f-foto').replace('{n}', '6'))).toBe(girdi)
    expect(within(panel).queryAllByRole('listitem')).toHaveLength(0)
    expect(within(panel).queryByRole('button', { name: new RegExp(T('isv.f-foto-kaldir')) })).toBeNull()
    expect(fetchSahte).not.toHaveBeenCalled()
  })

  it('"Gönderim henüz açık değil" yazısı etiketle AYNI satırın sağında (caption, nowrap) HER ZAMAN durur, altta ayrı satır yok, girişe aria-describedby ile bağlı; fotoğrafsız gönderimde başarı iletisi yalnız "alındı" der', async () => {
    const eylem = vi.fn<(g: IadeEylemGirdisi) => Promise<IadeEylemSonucu>>(async () => ({ tur: 'tamam', id: kimlik('12'), no: NO('12') }))
    const panel = ac({ iadeEylemi: eylem })
    const girdi = panel.querySelector('input[type="file"]') as HTMLInputElement
    const yazi = panel.querySelector('[data-foto-kapali]') as HTMLElement
    expect(yazi.textContent).toBe(T('geriarama.kapali'))
    expect(yazi.parentElement).toBe(within(panel).getByText(T('isv.f-foto').replace('{n}', '6')).parentElement)
    expect(yazi.style.whiteSpace).toBe('nowrap')
    expect((yazi.parentElement as HTMLElement).style.flexWrap).toBe('wrap')
    expect(girdi.nextElementSibling).toBeNull()
    expect(girdi.getAttribute('aria-describedby')).toBe(yazi.id)
    expect(girdi.disabled).toBe(true)
    doldur(panel, '1')
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(`İade talebiniz alındı: ${NO('12')}`))
  })

  it('açıklama 1000 karakteri aşarsa tek satır hata ("Bu alan çok uzun.") ve eylem ÇAĞRILMAZ; tam 1000 kabul edilir', async () => {
    const eylem = vi.fn<(g: IadeEylemGirdisi) => Promise<IadeEylemSonucu>>(async () => ({ tur: 'tamam', id: kimlik('12'), no: NO('12') }))
    const panel = ac({ iadeEylemi: eylem })
    doldur(panel, '1')
    fireEvent.change(within(panel).getByRole('textbox', { name: new RegExp(T('isv.f-aciklama')) }), { target: { value: 'a'.repeat(1001) } })
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    expect(within(panel).getAllByRole('alert')).toHaveLength(1)
    expect(within(panel).getAllByRole('alert')[0]?.textContent).toBe(T('hesap.form.uzun'))
    expect(eylem).not.toHaveBeenCalled()
    fireEvent.change(within(panel).getByRole('textbox', { name: new RegExp(T('isv.f-aciklama')) }), { target: { value: `${'a'.repeat(1000)}  ` } })
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    await waitFor(() => expect(eylem).toHaveBeenCalledTimes(1))
  })

  it('sunucu "açık talep var" derse: panel AÇIK, mevcut talep numarası gösterilir, sahte başarı yok, liste yenilenir; sonra gönderim yeniden denenebilir', async () => {
    const eylem = vi.fn<(g: IadeEylemGirdisi) => Promise<IadeEylemSonucu>>(async () => ({ tur: 'acik_talep_var', no: NO('11') }))
    const panel = ac({ iadeEylemi: eylem })
    doldur(panel)
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    await waitFor(() => expect(within(screen.getByRole('dialog')).getAllByRole('alert')[0]?.textContent).toBe(`${T('isv.g-acik')}: ${NO('11')}`))
    expect(screen.queryByText(/İade talebiniz alındı/)).toBeNull()
    expect(yenile).toHaveBeenCalledTimes(1)
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: T('isv.gonder') }))
    await waitFor(() => expect(eylem).toHaveBeenCalledTimes(2))
  })

  it.each([
    ['acik_tavan', 'hesap.hata.iade_acik_tavan'],
    ['kalem_miktar', 'hesap.hata.iade_kalem_miktar'],
  ] as const)('veritabanı sınırı %s: panel AÇIK, KENDİ metni görünür (genel "bilgiler kabul edilmedi" değil), sahte başarı yok; gönderim yeniden denenebilir (STS-155)', async (kod, anahtar) => {
    const eylem = vi.fn<(g: IadeEylemGirdisi) => Promise<IadeEylemSonucu>>(async () => ({ tur: 'sinir', kod }))
    const panel = ac({ iadeEylemi: eylem })
    doldur(panel)
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    await waitFor(() => expect(within(screen.getByRole('dialog')).getAllByRole('alert')[0]?.textContent).toBe(T(anahtar)))
    expect(T(anahtar)).not.toBe(T('hesap.hata.gecersiz_girdi'))
    expect(T(anahtar)).not.toMatch(/\d/)
    expect(screen.queryByText(/İade talebiniz alındı/)).toBeNull()
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: T('isv.gonder') }))
    await waitFor(() => expect(eylem).toHaveBeenCalledTimes(2))
  })

  it('gönderim sürerken düğme pasif ve ikinci tık eylemi tekrar çağırmaz; başarıdan sonra form kapanır ve yeniden açılınca boş', async () => {
    let bitir: (s: IadeEylemSonucu) => void = () => undefined
    const eylem = vi.fn(() => new Promise<IadeEylemSonucu>((coz) => (bitir = coz)))
    const panel = ac({ iadeEylemi: eylem })
    doldur(panel)
    const dugme = () => within(screen.getByRole('dialog')).getByRole('button', { name: T('isv.gonder') }) as HTMLButtonElement
    fireEvent.click(dugme())
    fireEvent.click(dugme())
    fireEvent.click(dugme())
    expect(eylem).toHaveBeenCalledTimes(1)
    expect(dugme().disabled).toBe(true)
    bitir({ tur: 'tamam', id: kimlik('12'), no: NO('12') })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(eylem).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: T('isv.iade-baslat') }))
    expect((within(screen.getByRole('dialog')).getByRole('combobox', { name: T('isv.f-siparis') }) as HTMLSelectElement).value).toBe('')
  })

  it('Vazgeç paneli kapatır; her açılışta boş form ve temiz ileti', () => {
    const panel = ac({ iadeEylemi: vi.fn() })
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    expect(within(panel).getAllByRole('alert')).toHaveLength(1)
    fireEvent.click(within(panel).getByRole('button', { name: T('t.vazgec') }))
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: T('isv.iade-baslat') }))
    expect(within(screen.getByRole('dialog')).queryByRole('alert')).toBeNull()
  })

  it('axe: açık iade formunda ihlal yok', async () => {
    ac()
    expect((await axe(screen.getByRole('dialog'))).violations).toEqual([])
  })
})

describe('IadeServis · servis formu: çizilir, gönderilmez (IS-18, IS-19 A, IM-8)', () => {
  const ac = (ek: Partial<IadeServisProps> = {}) => {
    render(<IadeServis {...props(ek)} />)
    fireEvent.click(screen.getByRole('button', { name: T('isv.servis-ac') }))
    return screen.getByRole('dialog')
  }

  it('cihaz (siparişlerinizden + elle), seri, sorun, servis adresi, uygun zaman, açıklama ve fotoğraf alanları çizilir', () => {
    const panel = ac()
    for (const ad of ['isv.f-cihaz', 'isv.f-seri', 'isv.f-sorun', 'isv.f-adres', 'isv.f-zaman', 'isv.f-aciklama']) expect(within(panel).getAllByText(T(ad)).length).toBeGreaterThan(0)
    expect(within(panel).getByText(T('isv.f-foto').replace('{n}', '6'))).toBeTruthy()
    expect(within(within(panel).getByRole('combobox', { name: T('isv.f-cihaz') })).getAllByRole('option').map((o) => o.textContent)).toEqual([
      T('isv.f-sec'),
      'Fan 200 · VH-100',
      'Kanal · VH-100',
      'Menfez · VH-200',
      T('isv.f-cihaz-elle'),
    ])
  })

  it('BOŞ gönderimde bile hata YOK: "Gönderim henüz açık değil" der; ağ çağrısı yok, iade eylemi çağrılmaz, kayıt eklenmez', () => {
    const fetchSahte = vi.fn()
    vi.stubGlobal('fetch', fetchSahte)
    const eylem = vi.fn()
    const panel = ac({ iadeler: IADELER, iadeEylemi: eylem })
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    expect(within(panel).queryByRole('alert')).toBeNull()
    expect(within(panel).getByRole('status').textContent).toBe(T('geriarama.kapali'))
    expect(fetchSahte).not.toHaveBeenCalled()
    expect(eylem).not.toHaveBeenCalled()
    expect(yenile).not.toHaveBeenCalled()
    expect(screen.queryByText(/Servis talebiniz alındı/)).toBeNull()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('doldurulmuş formda da gönderim açılmaz: aynı ileti, ağ ve eylem yok', () => {
    const fetchSahte = vi.fn()
    vi.stubGlobal('fetch', fetchSahte)
    const eylem = vi.fn()
    const panel = ac({ iadeEylemi: eylem })
    fireEvent.change(within(panel).getByRole('combobox', { name: T('isv.f-cihaz') }), { target: { value: 'elle' } })
    fireEvent.change(within(panel).getByRole('textbox', { name: T('isv.f-cihaz-ad') }), { target: { value: 'Fan X' } })
    fireEvent.change(within(panel).getByRole('textbox', { name: new RegExp(T('isv.f-sorun')) }), { target: { value: 'Çalışmıyor' } })
    fireEvent.change(within(panel).getByRole('combobox', { name: T('isv.f-adres') }), { target: { value: 'a-1' } })
    fireEvent.change(within(panel).getByRole('combobox', { name: T('isv.f-zaman') }), { target: { value: 'farketmez' } })
    fireEvent.click(within(panel).getByRole('button', { name: T('isv.gonder') }))
    expect(within(panel).getByRole('status').textContent).toBe(T('geriarama.kapali'))
    expect(fetchSahte).not.toHaveBeenCalled()
    expect(eylem).not.toHaveBeenCalled()
  })

  it('iki panel aynı anda açık olmaz: ikinci düğme öncekini kapatır', () => {
    render(<IadeServis {...props()} />)
    fireEvent.click(screen.getByRole('button', { name: T('isv.iade-baslat') }))
    fireEvent.click(screen.getByRole('button', { name: T('isv.servis-ac') }))
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
  })

  it('axe: açık servis formunda ihlal yok', async () => {
    ac()
    expect((await axe(screen.getByRole('dialog'))).violations).toEqual([])
  })
})

describe('IadeServis · erişilebilirlik', () => {
  it('axe: boş ekranda ihlal yok', async () => {
    const { container } = render(<IadeServis {...props()} />)
    expect((await axe(container)).violations).toEqual([])
  })

  it('axe: dolu ekranda (tablo, panel, yazışma) ihlal yok', async () => {
    const { container } = render(<IadeServis {...props({ iadeler: IADELER })} />)
    expect((await axe(container)).violations).toEqual([])
  })

  it('axe: okunamadı hâlinde ihlal yok', async () => {
    const { container } = render(<IadeServis {...props({ iadeler: null })} />)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('seçenek listeleri (şartname HT-25, HT-26)', () => {
  it('servis zamanları: dört seçenek, şartnamedeki sırayla', () => {
    expect(SERVIS_ZAMANLARI.map((n) => T(n.anahtar))).toEqual(['Hafta içi sabah', 'Hafta içi öğleden sonra', 'Cumartesi', 'Fark etmez'])
  })

  it('kodlar benzersiz', () => {
    expect(new Set(IADE_NEDENLERI.map((n) => n.deger)).size).toBe(6)
    expect(new Set(SERVIS_ZAMANLARI.map((n) => n.deger)).size).toBe(4)
  })
})
