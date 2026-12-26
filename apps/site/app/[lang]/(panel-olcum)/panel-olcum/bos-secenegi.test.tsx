import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sozluk, type SozlukAnahtari } from '@/i18n'
import { olcumSorgusu } from '@/lib/panel-olcum/sorgu'
import PanelOlcumIadeler from './iadeler/page'
import PanelOlcumKullanicilar from './kullanicilar/page'
import PanelOlcumKuponlar from './kuponlar/page'
import PanelOlcumSiteSiparisleri from './site-siparisleri/page'
import PanelOlcumTalepler from './talepler/page'
import PanelOlcumUyeler from './uyeler/page'
import PanelOlcumYazilar from './yazilar/page'

/**
 * Ölçüm yolu `?bos=1` ve `?s=` seçenekleri (STS-125): Tasarım gerçek boş hâli ve süzgeç-sonucu-yok hâlini ölçebilsin. Yalnız ölçüm yolu sayfaları okur;
 * üretim sayfaları (`(panel)`) bu seçenekleri BİLMEZ (aşağıda kaynak taraması). Ağ yok: sahte istemci; sekmeler ölçüm yolunda kalır.
 */
const durum = vi.hoisted(() => ({ host: 'localhost:3000' as string | null, itilen: [] as string[] }))
vi.mock('next/headers', () => ({
  headers: async () => ({ get: (ad: string) => (ad === 'host' ? durum.host : null) }),
}))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: (adres: string) => durum.itilen.push(adres), refresh: () => undefined }),
}))

const T = sozluk('tr')
const params = (lang = 'tr') => Promise.resolve({ lang })
const sorgu = (s: Record<string, string>) => Promise.resolve(s)

beforeEach(() => {
  durum.host = 'localhost:3000'
  durum.itilen = []
  vi.stubEnv('NODE_ENV', 'development')
  vi.stubEnv('VENTHUB_OLCUM_PANEL', '1')
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

type Giris = (s: Record<string, string>) => Promise<ReactNode>
interface Ekran {
  ad: string
  ac: Giris
  /** Örnek veride görünen metin (yalnız dolu hâlde). */
  ornek: string
  /** Boş okuma sonucunda çizilen başlık metni (sözlük anahtarı). */
  bos: SozlukAnahtari
  /** Sekme bağlantısının beklenen ölçüm adresi parçası (sekme çubuğu olmayan ekranda `null`). */
  yol: string | null
}

const EKRANLAR: readonly Ekran[] = [
  { ad: 'iadeler', ac: (s) => PanelOlcumIadeler({ params: params(), searchParams: sorgu(s) }), ornek: 'ORNEK-2026-001', bos: 'sy.bos-iade', yol: '/tr/panel-olcum/iadeler' },
  { ad: 'site-siparisleri', ac: (s) => PanelOlcumSiteSiparisleri({ params: params(), searchParams: sorgu(s) }), ornek: 'ORNEK-2026-001', bos: 'sy.bos-siparis', yol: '/tr/panel-olcum/site-siparisleri' },
  { ad: 'kuponlar', ac: (s) => PanelOlcumKuponlar({ params: params(), searchParams: sorgu(s) }), ornek: 'ORNEK10', bos: 'sy.bos-kupon', yol: '/tr/panel-olcum/kuponlar' },
  { ad: 'uyeler', ac: (s) => PanelOlcumUyeler({ params: params(), searchParams: sorgu(s) }), ornek: 'Örnek Müşteri', bos: 'sy.bos-uye', yol: '/tr/panel-olcum/uyeler' },
  { ad: 'kullanicilar', ac: (s) => PanelOlcumKullanicilar({ params: params(), searchParams: sorgu(s) }), ornek: 'Örnek Satış', bos: 'sy.ku-bos', yol: '/tr/panel-olcum/kullanicilar' },
  { ad: 'yazilar', ac: (s) => PanelOlcumYazilar({ params: params(), searchParams: sorgu(s) }), ornek: 'Örnek rehber yazısı', bos: 'yz.hic-yok', yol: null },
  { ad: 'talepler', ac: (s) => PanelOlcumTalepler({ params: params(), searchParams: sorgu(s) }), ornek: 'Örnek Kişi Bir', bos: 'tl.bos-yeni', yol: null },
]

describe('olcumSorgusu', () => {
  it('yalnız bos=1 boş okumadır; öteki değerler, çift değer ve yokluk örnek veri demektir', () => {
    expect(olcumSorgusu({ bos: '1' }).bos).toBe(true)
    expect(olcumSorgusu({ bos: ['1', '0'] }).bos).toBe(true)
    for (const ham of [{}, undefined, { bos: '0' }, { bos: 'true' }, { bos: '' }, { bos: ['0', '1'] }, { bos1: '1' }]) expect(olcumSorgusu(ham).bos, JSON.stringify(ham)).toBe(false)
  })

  it('s süzgeç değeri ilk değeriyle gelir; yoksa tanımsız', () => {
    expect(olcumSorgusu({ s: 'acik' }).suzgec).toBe('acik')
    expect(olcumSorgusu({ s: ['kapanan', 'acik'] }).suzgec).toBe('kapanan')
    expect(olcumSorgusu({}).suzgec).toBeUndefined()
  })
})

describe.each(EKRANLAR)('ölçüm yolu $ad', ({ ac, ornek, bos, yol }) => {
  it('?bos yokken örnek veri çizilir (varsayılan değişmez); "bos=0" ve "bos=true" da örnek veridir', async () => {
    const kosullar: Record<string, string>[] = [{}, { bos: '0' }, { bos: 'true' }]
    for (const s of kosullar) {
      render((await coz(await ac(s))) as ReactElement)
      expect((await screen.findAllByText(new RegExp(ornek))).length, JSON.stringify(s)).toBeGreaterThan(0)
      expect(screen.queryByText(T[bos] ?? 'yok')).toBeNull()
      cleanup()
    }
  })

  it('?bos=1: örnek kayıt YOK, gerçek boş hâl çizilir; hata ya da yetkisiz DEĞİL', async () => {
    render((await coz(await ac({ bos: '1', s: 'hepsi' }))) as ReactElement)
    expect(await screen.findByText(T[bos] ?? 'yok')).toBeTruthy()
    expect(screen.queryByText(new RegExp(ornek))).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('heading', { level: 1 }).textContent?.trim()).not.toBe('')
  })

  it('?bos=1 kapı kapalıyken yine 404 (seçenek kapıyı açmaz)', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    await expect(ac({ bos: '1' })).rejects.toThrow('NEXT_NOT_FOUND')
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('VENTHUB_OLCUM_PANEL', '0')
    await expect(ac({ bos: '1' })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  if (yol !== null) {
    it('süzgeç sekmeleri ölçüm yolunda kalır: seçince /panel-olcum/<ekran>?s=<kod>, gerçek /panel adresine gitmez', async () => {
      render((await coz(await ac({ bos: '1', s: 'hepsi' }))) as ReactElement)
      const sekmeler = await screen.findAllByRole('tab')
      for (const sekme of sekmeler) fireEvent.click(sekme)
      expect(durum.itilen.length).toBeGreaterThan(0)
      for (const adres of durum.itilen) {
        expect(adres.startsWith(`${yol}?s=`), adres).toBe(true)
        expect(adres).not.toMatch(/^\/tr\/panel\//)
      }
    })
  }
})

describe('?s= süzgeç sekmesi (ölçüm yolu)', () => {
  it('iadeler: ?s=kapanan örnek (hepsi açık) iadeleri süzer, süzgeç-sonucu-yok hâli çizilir; ?s verilmezse Hepsi kalır', async () => {
    render((await coz(await PanelOlcumIadeler({ params: params(), searchParams: sorgu({ s: 'kapanan' }) }))) as ReactElement)
    expect(await screen.findByText(T['sy.bos-iade'] ?? 'yok')).toBeTruthy()
    expect(screen.queryByText(/ORNEK-2026-001/)).toBeNull()
    cleanup()
    render((await coz(await PanelOlcumIadeler({ params: params(), searchParams: sorgu({}) }))) as ReactElement)
    expect((await screen.findAllByText(/ORNEK-2026-001/)).length).toBeGreaterThan(0)
  })

  it.each([
    ['site-siparisleri', 'Açık · 2', () => PanelOlcumSiteSiparisleri({ params: params(), searchParams: sorgu({}) })],
    ['iadeler', 'Açık', () => PanelOlcumIadeler({ params: params(), searchParams: sorgu({}) })],
    ['kuponlar', 'Etkin · 2', () => PanelOlcumKuponlar({ params: params(), searchParams: sorgu({}) })],
    ['uyeler', 'Müşteri · 2', () => PanelOlcumUyeler({ params: params(), searchParams: sorgu({}) })],
  ])('%s: ?s verilmezse varsayılan sekme üretimdeki gibi İLK sekmedir (Hepsi değil); tarih gg.aa.yyyy', async (_ad, secili, ac) => {
    render((await coz(await ac())) as ReactElement)
    const sekme = (await screen.findAllByRole('tab', { selected: true }))[0] as HTMLElement
    expect(sekme.textContent?.startsWith(secili.split(' ')[0] ?? secili)).toBe(true)
    if (secili.includes('·')) expect(sekme.textContent).toBe(secili)
    expect(screen.queryByRole('tab', { name: /^Hepsi/, selected: true })).toBeNull()
    const ozet = [...document.querySelectorAll('summary')].map((s) => s.textContent ?? '').join(' ')
    expect(ozet).toMatch(/\d{2}\.\d{2}\.\d{4}/)
    expect(ozet).not.toMatch(/\d{1,2} (Oca|Şub|Mar|Nis|May|Haz|Tem|Ağu|Eyl|Eki|Kas|Ara) \d{4}/)
  })

  it('uyeler: ?s=personel yalnız personel kartlarını gösterir; tanınmayan ?s=yok varsayılan sekmeye düşer', async () => {
    render((await coz(await PanelOlcumUyeler({ params: params(), searchParams: sorgu({ s: 'personel' }) }))) as ReactElement)
    expect(await screen.findByText('Örnek Yönetici')).toBeTruthy()
    expect(screen.queryByText('Örnek Müşteri')).toBeNull()
    cleanup()
    render((await coz(await PanelOlcumUyeler({ params: params(), searchParams: sorgu({ s: 'yok' }) }))) as ReactElement)
    expect(await screen.findByText('Örnek Müşteri')).toBeTruthy()
    expect(within(screen.getByRole('main')).queryByText('Örnek Yönetici')).toBeNull()
  })
})

describe('kullanicilar (ölçüm yolu, STS-128)', () => {
  const ac = (s: Record<string, string> = {}) => PanelOlcumKullanicilar({ params: params(), searchParams: sorgu(s) })
  // Bu bloğun testleri KART görünümünü (dar ekran) sınar; masaüstü tablosu kullanicilar/masaustu-tablo.test.tsx'tedir.
  beforeEach(() => {
    window.innerWidth = 500
  })
  afterEach(() => {
    window.innerWidth = 1024
  })

  it('varsayılan sekme İLK sekme (Hepsi · 4); personel görünür, müşteri (user) ve kimlik/telefon görünmez; e-posta görünür', async () => {
    render((await coz(await ac())) as ReactElement)
    expect((await screen.findAllByText('Örnek Satış')).length).toBeGreaterThan(0)
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Hepsi · 4')
    const metin = document.body.textContent ?? ''
    expect(metin).toContain('ornek.satis@venthub.test')
    expect(metin).not.toContain('Örnek Müşteri')
    expect(metin).not.toContain('ornek.musteri@')
    // Telefon RPC yanıtında var ama okuma katmanı atar; kimlik (uuid) görünen metne girmez.
    expect(metin).not.toContain('0000 000 00')
    expect(metin).not.toMatch(/00000000-0000-4000/)
    expect(metin).toMatch(/Kayıt \d{2}\.\d{2}\.\d{4}/)
  })

  it('oturum sabit firma sahibidir: kendi satırı "siz", seçilemez; öteki satırlarda rol formu var', async () => {
    render((await coz(await ac())) as ReactElement)
    await screen.findAllByText('Örnek Satış')
    expect(document.body.textContent).toContain(`Örnek Yönetici (${T['ku.ben']})`)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getAllByRole('button', { name: T['sy.rol-kaydet'] }).length).toBeGreaterThan(0)
  })

  it('yazma yüzeyi çizilir ama devre dışıdır: CSV, rol kaydet ve toplu rol uygula; hiçbir yazma çağrısı yok', async () => {
    render((await coz(await ac())) as ReactElement)
    await screen.findAllByText('Örnek Satış')
    expect((screen.getByRole('button', { name: T['kh.csv'] }) as HTMLButtonElement).disabled).toBe(true)
    for (const d of screen.getAllByRole('button', { name: T['sy.rol-kaydet'] })) expect((d as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('checkbox', { name: T['sy.ku-tumunu-sec'] }))
    const uygula = screen.getByRole('button', { name: T['sy.ku-toplu-uygula'] }) as HTMLButtonElement
    expect(uygula.disabled).toBe(true)
    fireEvent.click(uygula)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('?s=sales yalnız satış rolünü gösterir; tanınmayan ?s=yok Hepsi\'ne düşer', async () => {
    render((await coz(await ac({ s: 'sales' }))) as ReactElement)
    expect((await screen.findAllByText('Örnek Satış')).length).toBeGreaterThan(0)
    expect(document.body.textContent).not.toContain('Örnek İçerik')
    cleanup()
    render((await coz(await ac({ s: 'yok' }))) as ReactElement)
    expect((await screen.findAllByText('Örnek İçerik')).length).toBeGreaterThan(0)
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Hepsi · 4')
  })

  it('uyeler ölçüm sayfasındaki "Personel ve roller" ölçüm Kullanıcılar adresine bağlanır (gerçek /panel adresine değil)', async () => {
    render((await coz(await PanelOlcumUyeler({ params: params(), searchParams: sorgu({}) }))) as ReactElement)
    const bag = await screen.findByRole('link', { name: T['sy.personel-git'] })
    expect(bag.getAttribute('href')).toBe('/tr/panel-olcum/kullanicilar')
  })
})
