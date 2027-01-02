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
  { ad: 'kullanicilar', ac: (s) => PanelOlcumKullanicilar({ params: params(), searchParams: sorgu(s) }), ornek: 'Örnek satış', bos: 'sy.ku-bos', yol: null /* süzgeç sol rayda (STS-135): sekme çubuğu yok */ },
  { ad: 'yazilar', ac: (s) => PanelOlcumYazilar({ params: params(), searchParams: sorgu(s) }), ornek: 'Örnek rehber yazısı', bos: 'yz.hic-yok', yol: null },
  { ad: 'talepler', ac: (s) => PanelOlcumTalepler({ params: params(), searchParams: sorgu(s) }), ornek: 'Örnek Kişi Bir', bos: 'bk.talep-baslik', yol: null },
]

describe('olcumSorgusu', () => {
  it('yalnız bos=1 boş okumadır; öteki değerler, çift değer ve yokluk örnek veri demektir', () => {
    expect(olcumSorgusu({ bos: '1' }).bos).toBe(true)
    expect(olcumSorgusu({ bos: ['1', '0'] }).bos).toBe(true)
    for (const ham of [{}, undefined, { bos: '0' }, { bos: 'true' }, { bos: '' }, { bos: ['0', '1'] }, { bos1: '1' }]) expect(olcumSorgusu(ham).bos, JSON.stringify(ham)).toBe(false)
  })

  it('yeniseri (URN-409): yalnız yeniseri=1 yeni seri bloğunu açılabilir yapar; öteki değerler, çift değer ve yokluk kapalı demektir', () => {
    expect(olcumSorgusu({ yeniseri: '1' }).yeniSeri).toBe(true)
    expect(olcumSorgusu({ yeniseri: ['1', '0'] }).yeniSeri).toBe(true)
    for (const ham of [{}, undefined, { yeniseri: '0' }, { yeniseri: 'true' }, { yeniseri: '' }, { yeniseri: ['0', '1'] }, { yeni: '1' }]) expect(olcumSorgusu(ham).yeniSeri, JSON.stringify(ham)).toBe(false)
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
  // Liste masaüstü genişliğinde tablo (ortak liste kalıbı); telefon kartı kalıbın DataTable kartıdır.
  beforeEach(() => {
    window.innerWidth = 1366
  })
  afterEach(() => {
    window.innerWidth = 1024
  })

  it('personel görünür, müşteri (user) ve kimlik/telefon görünmez; e-posta görünür; yatay sekme yok', async () => {
    render((await coz(await ac())) as ReactElement)
    expect((await screen.findAllByText('Örnek satış')).length).toBeGreaterThan(0)
    expect(screen.queryAllByRole('tab')).toHaveLength(0)
    const metin = document.body.textContent ?? ''
    expect(metin).toContain('satis@ornek-firma.com.tr')
    expect(metin).not.toContain('Örnek Müşteri')
    expect(metin).not.toContain('ornek.musteri@')
    // Telefon RPC yanıtında var ama okuma katmanı atar; kimlik (uuid) görünen metne girmez.
    expect(metin).not.toContain('0000 000 00')
    expect(metin).not.toMatch(/00000000-0000-4000/)
  })

  it('oturum sabit firma sahibidir: kendi satırı "siz"; yazma yüzeyi (Kullanıcı davet et, rol kaydet) çizilir ama devre dışıdır; hiçbir yazma çağrısı yok', async () => {
    render((await coz(await ac())) as ReactElement)
    await screen.findAllByText('Örnek satış')
    // Prototip biçimi: ana satır `ad · siz`; adı olmayan kullanıcıda e-posta ana satırdır.
    expect(document.body.textContent).toContain(`sahip@ornek-firma.com.tr · ${T['ku.ben']}`)
    expect(screen.queryByRole('alert')).toBeNull()
    // "Kullanıcı davet et" turuncu ana düğmedir (Talepler'deki gibi): etkin görünür, basılınca "Henüz açık değil" der, hiçbir şey yazmaz.
    fireEvent.click(screen.getByRole('button', { name: T['ku.davet'] }))
    expect(screen.getByRole('status').textContent).toBe(T['pu.henuz-acik-degil'])
    // Rayda İndir bloğu çizilir ama eylem verilmediğinden (ölçüm yolu) "Listeyi Excel'e indir" devre dışıdır; CSV öğesi yok.
    expect((screen.getByRole('button', { name: T['liste.excel'] }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.queryByRole('button', { name: T['kh.csv'] })).toBeNull()
    // Ad bağlantısı "Rolü değiştir" çekmecesini açar (prototip); eylem verilmediğinden (ölçüm yolu) Kaydet çizilir ama devre dışıdır.
    fireEvent.click(screen.getByText('Örnek satış'))
    const cekmece = within(await screen.findByRole('dialog', { name: T['ku.e-rol'] }))
    expect((cekmece.getByRole('button', { name: T['ku.rol-kaydet2'] }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('örnek personel prototipin dört kaydıdır (aynı e-posta ve roller); adsız satırda e-posta ana satırdır; ?bos=1\'de personel yok', async () => {
    render((await coz(await ac())) as ReactElement)
    await screen.findAllByText('Örnek satış')
    const liste = document.querySelector('table[aria-label="' + T['ku.kullanicilar'] + '"]') as HTMLElement
    const satirlar = [...liste.querySelectorAll('tbody tr')].map((tr) => tr.textContent ?? '')
    expect(satirlar).toHaveLength(4)
    for (const e of ['sahip@ornek-firma.com.tr', 'satis@ornek-firma.com.tr', 'depo@ornek-firma.com.tr', 'muhasebe@ornek-firma.com.tr']) expect(satirlar.filter((s) => s.includes(e))).toHaveLength(1)
    const adsiz = satirlar.find((s) => s.includes('muhasebe@ornek-firma.com.tr')) ?? ''
    expect(adsiz.match(/muhasebe@ornek-firma\.com\.tr/g)).toHaveLength(1)
    expect(adsiz).toContain(T['pn.rol-viewer'])
    // Prototip (PanelKullanicilar.dc.html, `ku.durum`): davet yokken de "{n} etkin · 0 davet bekliyor" yazar (375 ölçümü "3 etkin · 0 davet bekliyor"); kod prototipi izler.
    // Dördüncü kayıt (muhasebe) prototipte süresi dolmuş davettir (u4): etkin sayı 3, tablo ve özet kartı da aynı sayıyı verir.
    expect(document.querySelector('[data-liste-durum]')?.textContent).toBe('3 etkin · 0 davet bekliyor')
    expect(document.querySelector('[data-kullanici-ozet]')?.textContent).toContain(`${T['ku.oz-etkin']}3`)
    expect(document.querySelector('[data-panel-durum]')).toBeNull()
    cleanup()
    render((await coz(await ac({ bos: '1' }))) as ReactElement)
    await screen.findByText(T['sy.ku-bos'])
    // Personel yokken liste çizilmez, alt durum şeridi de yoktur (boş kart).
    expect(document.querySelector('[data-liste-durum]')).toBeNull()
    expect(document.querySelector('[data-davetler]')).toBeNull()
  })

  it('Durum süzgeci prototipin üç öğesidir (Hepsi 4, Etkin 3, Süresi doldu 1): süresi dolmuş davetin e-postasıyla eşleşen personel satırı "Süresi doldu" rozeti taşır; öteki satırlar Etkin', async () => {
    render((await coz(await ac())) as ReactElement)
    await screen.findAllByText('Örnek satış')
    const durumBlogu = document.querySelector('[data-filter-rail], aside') as HTMLElement
    const dugmeler = [...within(durumBlogu).getAllByRole('button')].map((b) => b.textContent ?? '').filter((x) => x.includes(T['ku.d-etkin']) || x.includes(T['ku.d-bitti']) || x.startsWith(T['pf.g-hepsi']))
    expect(dugmeler).toEqual([`${T['pf.g-hepsi']}4`, `${T['ku.d-etkin']}3`, `${T['ku.d-bitti']}1`])
    const liste = document.querySelector('table[aria-label="' + T['ku.kullanicilar'] + '"]') as HTMLElement
    const satirlar = [...liste.querySelectorAll('tbody tr')]
    const durumlar = (e: string): string => (satirlar.find((tr) => tr.textContent?.includes(e))?.querySelectorAll('td')[3]?.textContent ?? '')
    expect(durumlar('muhasebe@ornek-firma.com.tr')).toBe(T['ku.d-bitti'])
    for (const e of ['sahip@ornek-firma.com.tr', 'satis@ornek-firma.com.tr', 'depo@ornek-firma.com.tr']) expect(durumlar(e)).toBe(T['ku.d-etkin'])
    // Öğeye basınca yalnız o durumdaki satırlar kalır.
    fireEvent.click(within(durumBlogu).getByRole('button', { name: new RegExp(`^${T['ku.d-bitti']}`) }))
    expect([...liste.querySelectorAll('tbody tr')]).toHaveLength(1)
    cleanup()
    // Davet örneği olmayan (üretim) yol: tek durum, Etkin.
    render((await coz(await ac({ bos: '1' }))) as ReactElement)
    await screen.findByText(T['sy.ku-bos'])
    expect(document.body.textContent).not.toContain(T['ku.d-bitti'])
  })

  it('prototipin tek bekleyen daveti yalnız ölçüm örneğinde çizilir: e-posta, İzleyici, 05.11.2026, "Süresi doldu"; üç satır eylemi kapalı; ?bos=1\'de çizilmez', async () => {
    render((await coz(await ac())) as ReactElement)
    await screen.findAllByText('Örnek satış')
    const bolum = document.querySelector('[data-davetler]') as HTMLElement
    expect(bolum).toBeTruthy()
    expect(bolum.querySelector('h2')?.textContent).toBe(T['ku.davetler-n'].replace('{n}', '1'))
    const satirlar = [...bolum.querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent ?? ''))
    expect(satirlar).toHaveLength(1)
    expect(satirlar[0]?.slice(0, 4)).toEqual(['muhasebe@ornek-firma.com.tr', T['pn.rol-viewer'], '05.11.2026', T['ku.d-bitti']])
    // Süresi dolmuş davetin rozeti soluktur (prototip mantik:36); bekleyen davet nesnel olurdu.
    const rozet = [...bolum.querySelectorAll('tbody span')].find((x) => x.textContent === T['ku.d-bitti']) as HTMLElement
    expect(rozet.outerHTML).toContain('--border-hairline')
    // Şubeler bölümü boşken de çizilir (prototip).
    expect(document.querySelector('[data-subeler]')?.textContent).toContain(T['sb.bos'])
    cleanup()
    render((await coz(await ac({ bos: '1' }))) as ReactElement)
    await screen.findByText(T['sy.ku-bos'])
    expect(document.querySelector('[data-davetler]')).toBeNull()
  })

  it('?s=sales yalnız satış rolünü gösterir; tanınmayan ?s=yok Hepsi\'ne düşer', async () => {
    render((await coz(await ac({ s: 'sales' }))) as ReactElement)
    expect((await screen.findAllByText('Örnek satış')).length).toBeGreaterThan(0)
    expect(document.body.textContent).not.toContain('Örnek depo')
    cleanup()
    render((await coz(await ac({ s: 'yok' }))) as ReactElement)
    expect((await screen.findAllByText('Örnek depo')).length).toBeGreaterThan(0)
  })

  it('rol, yetki tablosu ve işlem günlüğü prototipin örneğiyle dolar ("okunamadı" yok): 7 rol prototip sırasıyla, 6 sütunlu matris (17 satır, değerler prototipinki), günlükte prototipin tek satırı', async () => {
    render((await coz(await ac())) as ReactElement)
    await screen.findAllByText('Örnek satış')
    expect(document.body.textContent).not.toContain(T['sy.ku-roller-olculemedi'])
    expect(document.body.textContent).not.toContain(T['sy.ku-gunluk-olculemedi'])
    expect(document.body.textContent).not.toContain(T['sy.ku-izin-okunamadi'])
    // Roller: prototip sırası (firma sahibi ilk), kişi sayıları sahip 1, yönetici 0, içerik 0, depo 1, satış 1, izleyici 1, site müşterisi sayılmaz.
    const roller = [...document.querySelectorAll('[data-roller] tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent ?? ''))
    expect(roller.map((r) => r[0])).toEqual([T['pn.rol-super_admin'], T['pn.rol-admin'], `${T['pn.rol-moderator']} *`, T['pn.rol-warehouse'], T['pn.rol-sales'], `${T['pn.rol-viewer']} *`, T['pn.rol-user']])
    expect(roller.map((r) => r[3])).toEqual(['1', '0', '0', '1', '1', '1', ''])
    expect(document.body.textContent).not.toContain('Örnek Teknisyen')
    // Özet: Rol 7.
    expect(document.querySelector('[data-kullanici-ozet]')?.textContent).toContain(`${T['ku.oz-rol']}7`)
    // Yetki tablosu: prototipin altı sütunu ve hücre değerleri; son üç satır da değerli (Henüz açık değil yok).
    const basliklar = [...document.querySelectorAll('[data-matris] thead th')].map((h) => h.textContent ?? '')
    expect(basliklar).toEqual([T['ku.s-modul'], T['pn.rol-super_admin'], T['pn.rol-admin'], `${T['pn.rol-moderator']} *`, T['pn.rol-warehouse'], T['pn.rol-sales'], `${T['pn.rol-viewer']} *`])
    const satirlar = [...document.querySelectorAll('[data-matris] tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent ?? ''))
    expect(satirlar).toHaveLength(17)
    const hucre = (modul: string): string[] => (satirlar.find((r) => r[0] === modul) ?? []).slice(1)
    const Y = T['ku.yazar']
    const O = T['ku.okur']
    expect(hucre(T['ku.m-siparis'])).toEqual([Y, Y, '', '', Y, ''])
    expect(hucre(T['ku.m-kupon'])).toEqual([Y, Y, O, '', Y, ''])
    expect(hucre(T['ku.m-stok-ayar'])).toEqual([Y, Y, O, Y, '', ''])
    expect(hucre(T['ku.m-icerik'])).toEqual([Y, Y, Y, '', '', ''])
    expect(hucre(T['ku.m-kullanici'])).toEqual([Y, '', '', '', '', ''])
    expect(hucre(T['ku.m-denetim'])).toEqual([O, O, '', '', '', ''])
    expect(document.querySelector('[data-matris]')?.textContent).not.toContain(T['pu.henuz-acik-degil'])
    // Günlük: prototipin tek satırı (OPS 28 Aralık: 17 satır tarayıcı deposunda birikmişti, örnek değil); Kim e-posta, Kayıt "—" altında "depo", İşlem Oluşturdu.
    const gunluk = [...document.querySelectorAll('[data-islem-gunlugu] tbody tr')]
    expect(gunluk).toHaveLength(1)
    expect(gunluk[0]?.textContent).toContain('sahip@ornek-firma.com.tr')
    // Satır kimliği UUID değilse ham yazılmaz (kişisel veri süzgeci): prototipin 'D0001' kodu ekranda '—' olur, tablo adı altta kalır.
    expect(gunluk[0]?.textContent).not.toContain('D0001')
    expect(gunluk[0]?.textContent).toContain('depo')
    expect(gunluk[0]?.textContent).toContain(T['ku.g-t-olustu'])
  })

  it('?bos=1: yedi sistem rolü kalır (tohum), firma rolü ve yetki satırı yok; matris hücreleri hazır değer almaz (Henüz açık değil); günlük "Kayıt yok"; "okunamadı" ya da yetkisiz DEĞİL', async () => {
    render((await coz(await ac({ bos: '1' }))) as ReactElement)
    await screen.findByText(T['sy.ku-bos'])
    expect(document.querySelectorAll('[data-roller] tbody tr')).toHaveLength(7)
    expect(document.body.textContent).not.toContain('Örnek Teknisyen')
    // Veride karşılığı olmayan üç satırın hücreleri boş (prototip: yazı yok), "Henüz açık değil" yazılmaz.
    expect(document.querySelector('[data-matris]')?.textContent).not.toContain(T['pu.henuz-acik-degil'])
    for (const kapali of [T['ku.m-icerik'], T['ku.m-kullanici'], T['ku.m-denetim']]) {
      const tr = [...document.querySelectorAll('[data-matris] tbody tr')].find((r) => r.querySelector('td')?.textContent === kapali)
      expect([...(tr?.querySelectorAll('td') ?? [])].slice(1).map((td) => td.textContent ?? '')).toEqual(Array(6).fill(''))
    }
    expect(document.querySelector('[data-islem-gunlugu]')?.textContent).toContain(T['ku.g-bos'])
    expect(document.body.textContent).not.toContain(T['sy.ku-gunluk-olculemedi'])
    expect(document.body.textContent).not.toContain(T['sy.ku-roller-yetkisiz'])
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('?kismi=1 (STS-135): kısmi yetkili örnek firma rolü yetki tablosuna eklenir ("Okur" + "ekler, değiştirir", yalnız Okur, Yazar karışık); varsayılan örnek değişmez; ?bos=1 ile etkisiz', async () => {
    const matris = () => [...document.querySelectorAll('[data-matris] tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent ?? ''))
    render((await coz(await ac())) as ReactElement)
    await screen.findAllByText('Örnek satış')
    expect(document.body.textContent).not.toContain('Örnek servis')
    expect(document.querySelectorAll('[data-matris] thead th')).toHaveLength(7)
    cleanup()
    render((await coz(await ac({ kismi: '1' }))) as ReactElement)
    await screen.findAllByText('Örnek satış')
    const basliklar = [...document.querySelectorAll('[data-matris] thead th')].map((h) => h.textContent ?? '')
    expect(basliklar).toHaveLength(8)
    expect(basliklar.at(-1)).toBe('Örnek servis')
    const satir = (modul: string): string[] => matris().find((r) => r[0] === modul) ?? []
    const O = T['ku.okur']
    expect(satir(T['ku.m-lojistik']).at(-1)).toBe(`${O}ekler, değiştirir`)
    expect(satir(T['ku.m-fiyat']).at(-1)).toBe(`${O}ekler`)
    expect(satir(T['ku.m-satinalma']).at(-1)).toBe(`${O}ekler, siler`)
    expect(satir(T['ku.m-siparis']).at(-1)).toBe(O)
    expect(satir(T['ku.m-stok']).at(-1)).toBe(T['ku.yazar'])
    // Kısmi hücrede "Yazar" yazılmaz; ilk yedi sütun (prototip) varsayılanla aynı kalır.
    expect(satir(T['ku.m-lojistik']).at(-1)).not.toContain(T['ku.yazar'])
    expect(satir(T['ku.m-siparis']).slice(1, 7)).toEqual([T['ku.yazar'], T['ku.yazar'], '', '', T['ku.yazar'], ''])
    cleanup()
    render((await coz(await ac({ kismi: '1', bos: '1' }))) as ReactElement)
    await screen.findByText(T['sy.ku-bos'])
    expect(document.body.textContent).not.toContain('Örnek servis')
  })

  it('uyeler ölçüm sayfasındaki "Personel ve roller" ölçüm Kullanıcılar adresine bağlanır (gerçek /panel adresine değil)', async () => {
    render((await coz(await PanelOlcumUyeler({ params: params(), searchParams: sorgu({}) }))) as ReactElement)
    const bag = await screen.findByRole('link', { name: T['sy.personel-git'] })
    expect(bag.getAttribute('href')).toBe('/tr/panel-olcum/kullanicilar')
  })
})
