import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { DepoKapsamiBaglam } from '@/components/ds/listing/DepoKapsami'
import { DurumCubuguBaglam } from '@/components/ds/shell/KiyasBaglam'
import { sozluk } from '@/i18n'

import { IstemciListe } from './istemci-liste'
import { ListeSayfasi } from './liste-sayfasi'
import { SunucuListe } from './sunucu-liste'
import type { ListeSutunu, SunucuDisaAktarSonucu } from './tipler'

/**
 * Ortak liste kalıbı eksikleri (ALT-476): sunucu kipi ray blokları + fail-closed dışa aktarma yuvası, telefonda durum satırı ve ray, arama kapatma, boş ray, depo kapsamı (TSR-299).
 * Düzen ölçümü tarayıcıdadır (PR gövdesindeki öncesi/sonrası tablosu); burada davranış ve yapı sözleşmesi sınanır.
 */
const yonlendir = vi.hoisted(() => ({ replace: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: yonlendir.replace, push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/tr/panel/deneme',
}))

const metin = sozluk('tr') as Record<string, string>

interface Satir {
  id: string
  ad: string
  tur: string
}
const sutunlar: ListeSutunu<Satir>[] = [
  { id: 'ad', ad: 'Ad', metin: (k) => k.ad, hucre: (k) => k.ad, esnek: true },
  { id: 'tur', ad: 'Tür', metin: (k) => k.tur, hucre: (k) => k.tur, suzgec: { baslik: 'Türler' } },
]
const uret = (n: number): Satir[] => Array.from({ length: n }, (_, i) => ({ id: `id${i}`, ad: `Kayıt ${i}`, tur: i % 2 === 0 ? 'Fan' : 'Klima' }))
const ortak = { ad: 'deneme', etiket: 'Deneme listesi', sutunlar, kimlik: (k: Satir) => k.id, secimKurali: 'kal' as const, metin, dil: 'tr' as const, bos: 'Kayıt yok' }
const sayfa = (n: number) => ({ satirlar: uret(n), toplam: n, sayfa: 1, boyut: 50 })

/** Yuvanın sözleşme dışı yanıtlarını (eksik iz, yanlış tür) tipli sonuca çevirmeden sınamak için tek dar dönüşüm. */
const bozukSonuc = (deger: unknown): SunucuDisaAktarSonucu<Satir> => deger as SunucuDisaAktarSonucu<Satir>

const genislik = (w: number): void => {
  Object.defineProperty(window, 'innerWidth', { value: w, configurable: true, writable: true })
}
const tumDepo = (): string[] => {
  const hepsi: string[] = []
  for (const d of [localStorage, sessionStorage]) for (let i = 0; i < d.length; i++) hepsi.push(`${d.key(i)}=${d.getItem(d.key(i) ?? '')}`)
  return hepsi
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  yonlendir.replace.mockReset()
  window.history.replaceState(null, '', '/tr/panel/deneme')
  genislik(1366)
  URL.createObjectURL = vi.fn(() => 'blob:deneme')
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => {
  cleanup()
  genislik(1024)
})

const ray = (): HTMLElement => screen.getByRole('complementary', { name: /Süzgeç/ })
const baslikler = (): string[] => within(ray()).getAllByRole('heading', { level: 3 }).map((h) => h.textContent ?? '')

describe('sunucu kipi ray blokları (ALT-476, madde 1)', () => {
  it('ray verilince Görünüm, Grupla ve İndir blokları çizilir; Özet tablo ve gruplama öğeleri devre dışı', () => {
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa(3)} sorgu="" ray={{ henuzAcik: 'Henüz açık değil', grupAdaylari: [{ id: 'tur', ad: 'Tür' }] }} />)
    expect(baslikler()).toEqual(['Görünüm', 'Grupla', 'İndir'])
    expect((within(ray()).getByRole('button', { name: 'Özet tablo' }) as HTMLButtonElement).disabled).toBe(true)
    expect((within(ray()).getByRole('button', { name: 'Tür' }) as HTMLButtonElement).disabled).toBe(true)
    // Dışa aktarma yuvası yoksa İndir de devre dışı (uydurma dosya verilmez).
    expect((within(ray()).getByRole('button', { name: /Excel/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('ray verilmezse kalıp bu blokları üretmez (ekran kendi ekBloklar\'ını verir)', () => {
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa(3)} sorgu="" ekBloklar={[{ baslik: 'Kendi blok', ogeler: [{ ad: 'x' }] }]} />)
    expect(baslikler()).toEqual(['Kendi blok'])
  })

  it('kayıt yoksa İndir devre dışı', () => {
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa(0)} sorgu="" ray={{ henuzAcik: 'Henüz açık değil', disaAktar: vi.fn() }} />)
    expect((within(ray()).getByRole('button', { name: /Excel/ }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('sunucu kipi dışa aktarma yuvası: iz yazılamazsa dosya VERİLMEZ (ALT-476, madde 1)', () => {
  const kur = (disaAktar: (i: { sorgu: string }) => Promise<SunucuDisaAktarSonucu<Satir>>, sorgu = 'lk-s-tur=Fan') =>
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa(3)} sorgu={sorgu} ray={{ henuzAcik: 'Henüz açık değil', disaAktar }} />)
  const bas = (): void => {
    fireEvent.click(within(ray()).getByRole('button', { name: /Excel/ }))
  }

  it('iz yazıldı: dosya üretilir ve yuva o anki sorguyla çağrılır', async () => {
    const yuva = vi.fn(async (): Promise<SunucuDisaAktarSonucu<Satir>> => ({ ok: true, iz: 'yazildi', kayitlar: uret(3) }))
    kur(yuva)
    bas()
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalledTimes(1))
    expect(yuva).toHaveBeenCalledWith({ sorgu: 'lk-s-tur=Fan' })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('iz yazılamadı: dosya yok, açıklayıcı ileti var', async () => {
    kur(async () => ({ ok: false, hata: 'iz-yazilamadi' }))
    bas()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(metin['liste.indir-iz-yazilamadi']))
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('yetkisiz ya da okunamadı: dosya yok', async () => {
    for (const hata of ['yetkisiz', 'okunamadi'] as const) {
      cleanup()
      kur(async () => ({ ok: false, hata }))
      bas()
      await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy())
    }
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('yuva hata fırlatırsa dosya yok', async () => {
    kur(async () => {
      throw new Error('ag')
    })
    bas()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(metin['liste.indir-yapilamadi']))
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('ok:true ama iz kanıtı eksik ya da başka: dosya yok (yalnız iz:"yazildi" kapıyı açar)', async () => {
    const bozuklar = [{ ok: true, kayitlar: uret(1) }, { ok: true, iz: 'atlandi', kayitlar: uret(1) }, { ok: true, iz: 'yazildi' }, { ok: true, iz: 'yazildi', kayitlar: 'x' }, null, undefined]
    for (const sonuc of bozuklar) {
      cleanup()
      kur(async () => bozukSonuc(sonuc))
      bas()
      await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy())
    }
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('beklerken ikinci basış ikinci istek açmaz', async () => {
    let bitir: (s: SunucuDisaAktarSonucu<Satir>) => void = () => undefined
    const yuva = vi.fn(() => new Promise<SunucuDisaAktarSonucu<Satir>>((ok) => (bitir = ok)))
    kur(yuva)
    bas()
    bas()
    expect(yuva).toHaveBeenCalledTimes(1)
    await act(async () => bitir({ ok: true, iz: 'yazildi', kayitlar: uret(2) }))
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalledTimes(1))
  })
})

describe('arama kapatma (ALT-476, madde 5)', () => {
  it('kapat.arama verilince araç çubuğunda arama kutusu yoktur; verilmezse vardır', () => {
    render(<IstemciListe {...ortak} kayitlar={uret(4)} kapat={{ arama: 'Prototipte arama yok' }} />)
    expect(screen.queryByRole('searchbox')).toBeNull()
    cleanup()
    render(<IstemciListe {...ortak} kayitlar={uret(4)} />)
    expect(screen.getByRole('searchbox')).toBeTruthy()
  })
})

describe('telefonda durum satırı ve ray (ALT-476, madde 2)', () => {
  const sayfaIci = (ic: React.ReactNode) => render(<ListeSayfasi depoKapsami={null} baslik="Liste" alt="Alt yazı">{ic}</ListeSayfasi>)
  const baslikDurumu = (kap: HTMLElement): string | null => kap.querySelector('[data-liste-durum-baslik]')?.textContent ?? null

  it('durumYeri="baslik": telefonda sayı alt yazının altındadır, araç çubuğunda yinelenmez', () => {
    genislik(375)
    const { container } = sayfaIci(<IstemciListe {...ortak} kayitlar={uret(4)} durumYeri="baslik" durumMetni="4 etkin · 1 davet" />)
    expect(baslikDurumu(container)).toBe('4 etkin · 1 davet')
    expect(screen.getAllByText('4 etkin · 1 davet')).toHaveLength(1)
    const alt = screen.getByText('Alt yazı')
    expect(alt.compareDocumentPosition(container.querySelector('[data-liste-durum-baslik]') as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('varsayılan (arac): telefonda sayı araç çubuğundadır, başlık altında satır yoktur (Ürünler bugünkü gibi)', () => {
    genislik(375)
    const { container } = sayfaIci(<IstemciListe {...ortak} kayitlar={uret(4)} durumMetni="4 etkin · 1 davet" />)
    expect(baslikDurumu(container)).toBeNull()
    expect(screen.getAllByText('4 etkin · 1 davet')).toHaveLength(1)
  })

  it('sayfa kabuğu yoksa durumYeri="baslik" araç çubuğuna düşer (sayı kaybolmaz)', () => {
    genislik(375)
    render(<IstemciListe {...ortak} kayitlar={uret(4)} durumYeri="baslik" durumMetni="4 etkin · 1 davet" />)
    expect(screen.getAllByText('4 etkin · 1 davet')).toHaveLength(1)
  })

  it('masaüstünde başlık altı satır yoktur', () => {
    const { container } = sayfaIci(<IstemciListe {...ortak} kayitlar={uret(4)} durumYeri="baslik" durumMetni="4 etkin · 1 davet" />)
    expect(baslikDurumu(container)).toBeNull()
    expect(screen.getAllByText('4 etkin · 1 davet')).toHaveLength(1)
  })

  it('telefonda ray yalnız süzgeç bloklarını taşır; masaüstünde Görünüm ve İndir de vardır', () => {
    genislik(375)
    render(<IstemciListe {...ortak} kayitlar={uret(6)} />)
    expect(baslikler()).toEqual(['Türler'])
    cleanup()
    genislik(1366)
    render(<IstemciListe {...ortak} kayitlar={uret(6)} />)
    expect(baslikler()).toEqual(expect.arrayContaining(['Türler', 'İndir']))
  })

  it('süzgeç sonucu boşken (prototip Talepler) ray Görünüm ve Gruplama bloklarını çizmez, süzgeç bloğu kalır', async () => {
    genislik(1366)
    const dolu = render(<IstemciListe {...ortak} kayitlar={uret(6)} />)
    const doluBasliklar = baslikler()
    expect(doluBasliklar.length).toBeGreaterThan(2)
    dolu.unmount()
    render(<IstemciListe {...ortak} kayitlar={uret(6)} />)
    window.history.replaceState(null, '', '/tr/panel/deneme?lk-s-tur=Yok')
    fireEvent(window, new PopStateEvent('popstate'))
    await waitFor(() => expect(baslikler().length).toBeLessThan(doluBasliklar.length))
    expect(baslikler()).toContain('Türler')
    window.history.replaceState(null, '', '/tr/panel/deneme')
  })
})

describe('boş ray (ALT-476, madde 4)', () => {
  it('sunucu kipinde ray, süzgeç ve ek blok yoksa sarmalayıcı kurulmaz', () => {
    const { container } = render(<SunucuListe {...ortak} sayfaVerisi={sayfa(3)} sorgu="" />)
    expect(container.querySelector('.vh-liste-yan')).toBeNull()
    expect(container.querySelector('table')).not.toBeNull()
  })
})

describe('Kullanıcılar kalıbı seçenekleri (TSR-304b): panelYerlesimi, gorunumKaydet, telefonSayi', () => {
  const ust = (c: HTMLElement): HTMLElement => c.querySelector('[data-liste-ust-satir]') as HTMLElement
  const kaydetDugmesi = (): HTMLElement | undefined => screen.queryAllByRole('button').find((b) => b.getAttribute('title') === metin['liste.gorunum-kaydet-ipucu'])

  it('varsayılan (ust-arac): araç satırı ızgaranın ÜSTÜNDE, ızgaranın dışında; ray ızgaranın doğrudan çocuğu değil display:contents sarmalayıcıda', () => {
    const { container } = render(<IstemciListe {...ortak} kayitlar={uret(4)} />)
    const yan = container.querySelector('.vh-liste-yan') as HTMLElement
    expect(yan.contains(ust(container))).toBe(false)
    const sarmal = yan.querySelector(':scope > [data-yan-ray]') as HTMLElement
    expect(sarmal.style.display).toBe('contents')
    expect(sarmal.querySelector(':scope > aside.vh-rail')).not.toBeNull()
    expect(yan.querySelector(':scope > aside.vh-rail')).toBeNull()
  })

  it('panelYerlesimi="rail-yanda": araç satırı tablo sütununda (.vh-liste-yan-ic), tablodan hemen önce, rail ile aynı ızgarada; araç → tablo aralığı 0', () => {
    const { container } = render(<IstemciListe {...ortak} kayitlar={uret(4)} panelYerlesimi="rail-yanda" />)
    const yan = container.querySelector('.vh-liste-yan') as HTMLElement
    const ic = yan.querySelector(':scope > .vh-liste-yan-ic') as HTMLElement
    expect(ic.firstElementChild).toBe(ust(container))
    expect(ust(container).nextElementSibling?.querySelector('table')).not.toBeNull()
    expect(ust(container).style.marginBottom).toBe('')
    expect(container.querySelectorAll('[data-liste-ust-satir]')).toHaveLength(1)
  })

  it('panelYerlesimi="rail-yanda" telefonda etkisizdir (araç satırı üstte kalır)', () => {
    genislik(375)
    const { container } = render(<IstemciListe {...ortak} kayitlar={uret(4)} panelYerlesimi="rail-yanda" />)
    const yan = container.querySelector('.vh-liste-yan')
    expect(yan === null || !yan.contains(ust(container))).toBe(true)
  })

  it('gorunumKaydet={false}: "Görünümü kaydet" düğmesi çizilmez; verilmeyince çizilir', () => {
    document.documentElement.dataset.gorsel = '2'
    render(<IstemciListe {...ortak} kayitlar={uret(3)} />)
    expect(kaydetDugmesi()).toBeTruthy()
    cleanup()
    render(<IstemciListe {...ortak} kayitlar={uret(3)} gorunumKaydet={false} />)
    delete document.documentElement.dataset.gorsel
    expect(kaydetDugmesi()).toBeUndefined()
  })

  it('gorunumKaydet={false} telefonda tek öğeli Diğer menüsünü de çizmez', () => {
    genislik(375)
    document.documentElement.dataset.gorsel = '2'
    const { container } = render(<IstemciListe {...ortak} kayitlar={uret(3)} />)
    expect(container.querySelector('[data-lt-diger]')).not.toBeNull()
    cleanup()
    const yok = render(<IstemciListe {...ortak} kayitlar={uret(3)} gorunumKaydet={false} />)
    delete document.documentElement.dataset.gorsel
    expect(yok.container.querySelector('[data-lt-diger]')).toBeNull()
  })

  it('sutunTelefonda: telefonda "Sütunlar" düğmesi DataTable şeridinde (araç satırında değil); verilmeyince hiç çizilmez (varsayılan değişmez)', () => {
    genislik(375)
    document.documentElement.dataset.gorsel = '2'
    const dortSutun: ListeSutunu<Satir>[] = [
      ...sutunlar,
      { id: 'a', ad: 'A', metin: (k) => k.ad, hucre: (k) => k.ad },
      { id: 'b', ad: 'B', metin: (k) => k.ad, hucre: (k) => k.ad },
    ]
    const yok = render(<IstemciListe {...ortak} sutunlar={dortSutun} kayitlar={uret(3)} />)
    expect(yok.container.querySelector('[data-lt-sutun]')).toBeNull()
    expect(yok.container.querySelector('[data-dt-tablo] button[aria-haspopup="dialog"]')).toBeNull()
    cleanup()
    const var1 = render(<IstemciListe {...ortak} sutunlar={dortSutun} kayitlar={uret(3)} sutunTelefonda />)
    delete document.documentElement.dataset.gorsel
    expect(var1.container.querySelector('[data-lt-sutun]')).toBeNull()
    expect(var1.container.querySelector('[data-dt-tablo] button[aria-haspopup="dialog"]')).not.toBeNull()
  })

  it('ek görünüm: kapalı seçenek aria-disabled + ipucu başlıkta, ad kısa kalır ve seçilemez; simge adresi verilirse 18 px simge çizilir', () => {
    genislik(1366)
    const { container } = render(
      <IstemciListe
        {...ortak}
        kayitlar={uret(3)}
        ekGorunumler={[{ id: 'pano', ad: 'Pano', simge: '/pano.svg' }, { id: 'takvim', ad: 'Takvim', kapali: true, ipucu: 'Henüz açık değil' }]}
        govdeYerine={(kip) => <p>{`gövde:${kip}`}</p>}
      />,
    )
    const takvim = screen.getByRole('tab', { name: 'Takvim' })
    expect(takvim.getAttribute('aria-disabled')).toBe('true')
    expect(takvim.getAttribute('title')).toBe('Henüz açık değil')
    fireEvent.click(takvim)
    expect(screen.queryByText('gövde:takvim')).toBeNull()
    expect(container.querySelector('img[src="/pano.svg"]')).not.toBeNull()
  })

  it('aramaAlanlari: yazınca "Nerede aransın" menüsü; alan seçilince arama kutusunda çip olur', async () => {
    genislik(1366)
    const alanMetni = (k: Satir, alan: string): string => (alan === 'tur' ? k.tur : k.ad)
    const { container } = render(
      <IstemciListe
        {...ortak}
        kayitlar={uret(4)}
        aramaAlanlari={[{ id: 'ad', ad: 'Ad' }, { id: 'tur', ad: 'Tür' }]}
        aramaAlanMetni={alanMetni}
      />,
    )
    const kutu = screen.getByRole('combobox')
    fireEvent.change(kutu, { target: { value: 'Fan' } })
    await waitFor(() => {
      expect(screen.queryByRole('listbox', { name: 'Nerede aransın' })).not.toBeNull()
    })
    fireEvent.click(screen.getByRole('option', { name: /Tür/ }))
    expect(container.querySelector('[data-vh-ara-alan]')?.textContent).toContain('Tür')
  })

  it('sutunKartta (TSR-307): masaüstünde "Sütunlar" düğmesi DataTable şeridinde (kartın içinde), araç satırında değil; verilmeyince araç satırında kalır', () => {
    genislik(1366)
    document.documentElement.dataset.gorsel = '2'
    const dortSutun: ListeSutunu<Satir>[] = [
      ...sutunlar,
      { id: 'a', ad: 'A', metin: (k) => k.ad, hucre: (k) => k.ad },
      { id: 'b', ad: 'B', metin: (k) => k.ad, hucre: (k) => k.ad },
    ]
    const yok = render(<IstemciListe {...ortak} sutunlar={dortSutun} kayitlar={uret(3)} />)
    expect(yok.container.querySelector('[data-lt-sutun]')).not.toBeNull()
    cleanup()
    const var1 = render(<IstemciListe {...ortak} sutunlar={dortSutun} kayitlar={uret(3)} sutunKartta />)
    delete document.documentElement.dataset.gorsel
    expect(var1.container.querySelector('[data-lt-sutun]')).toBeNull()
    expect(var1.container.querySelector('[data-dt-tablo] button[aria-haspopup="dialog"]')).not.toBeNull()
  })

  it('telefonda gösterecek öğe yoksa (arama, görünüm kapalı, sütun kartta, süzgeç ve sayı yok) araç satırı çizilmez; arama açıkken çizilir (TSR-307)', () => {
    genislik(375)
    const bos = render(<IstemciListe {...ortak} kayitlar={uret(3)} kapat={{ arama: 'kapalı', gorunum: 'kapalı' }} sutunKartta telefonSayi="yok" />)
    expect(bos.container.querySelector('[data-liste-ust-satir]')).toBeNull()
    cleanup()
    const dolu = render(<IstemciListe {...ortak} kayitlar={uret(3)} kapat={{ gorunum: 'kapalı' }} sutunKartta telefonSayi="yok" />)
    expect(dolu.container.querySelector('[data-liste-ust-satir]')).not.toBeNull()
  })

  it('durumSagda: masaüstü alt durum yazısı şeridin sağ kenarına yaslanır; verilmeyince solda kalır', () => {
    genislik(1366)
    const sol = render(<IstemciListe {...ortak} kayitlar={uret(3)} />)
    expect((sol.container.querySelector('[data-liste-durum]') as HTMLElement).style.justifyContent).toBe('')
    cleanup()
    const sag = render(<IstemciListe {...ortak} kayitlar={uret(3)} durumSagda />)
    expect((sag.container.querySelector('[data-liste-durum]') as HTMLElement).style.justifyContent).toBe('flex-end')
  })

  it('telefonSayi="yok": telefonda "N kayıt" ne araç çubuğuna ne başlığa yazılır; varsayılan "goster" yazar; masaüstü alt çubuğu etkilenmez', () => {
    genislik(375)
    render(<IstemciListe {...ortak} kayitlar={uret(4)} />)
    expect(screen.queryByText('4 kayıt')).not.toBeNull()
    cleanup()
    const baslikta = render(
      <ListeSayfasi depoKapsami={null} baslik="Liste">
        <IstemciListe {...ortak} kayitlar={uret(4)} durumYeri="baslik" telefonSayi="yok" />
      </ListeSayfasi>,
    )
    expect(screen.queryByText('4 kayıt')).toBeNull()
    expect(baslikta.container.querySelector('[data-liste-durum-baslik]')).toBeNull()
    cleanup()
    render(<IstemciListe {...ortak} kayitlar={uret(4)} telefonSayi="yok" />)
    expect(screen.queryByText('4 kayıt')).toBeNull()
    cleanup()
    genislik(1366)
    const masa = render(<IstemciListe {...ortak} kayitlar={uret(4)} telefonSayi="yok" />)
    expect((masa.container.querySelector('[data-liste-durum]') as HTMLElement).textContent).toBe('4 kayıt')
  })
})

describe('Teklifler yuvaları (TSR-304c): ozetBaslik, aracSag, sagPanel, ekGorunumSolPanel, toplam, durumMetni', () => {
  const ust = (c: HTMLElement): HTMLElement => c.querySelector('[data-liste-ust-satir]') as HTMLElement

  it('yuva 1 ozetBaslik: masaüstünde başlık satırında eylemden önce; telefonda ve verilmeyince çizilmez', () => {
    const sayfa2 = (ozet?: React.ReactNode) => (
      <ListeSayfasi depoKapsami={null} baslik="Teklifler" ozetBaslik={ozet} baslikEylem={<button type="button">Yeni</button>}>
        {null}
      </ListeSayfasi>
    )
    const { container, rerender } = render(sayfa2(<span>Pay özeti</span>))
    const satir = container.querySelector('[data-liste-baslik]') as HTMLElement
    const ozet = satir.querySelector('[data-baslik-ozet]') as HTMLElement
    expect(ozet.textContent).toBe('Pay özeti')
    expect(ozet.compareDocumentPosition(satir.querySelector('[data-baslik-eylem]') as HTMLElement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    rerender(sayfa2(undefined))
    expect(container.querySelector('[data-baslik-ozet]')).toBeNull()
    cleanup()
    genislik(375)
    const tel = render(sayfa2(<span>Pay özeti</span>))
    expect(tel.container.querySelector('[data-baslik-ozet]')).toBeNull()
  })

  it('yuva 2 aracSag: araç satırının sağında, Sütunlar düğmesinden sonra; verilmeyince yok; telefonda yok', () => {
    document.documentElement.dataset.gorsel = '2'
    const { container } = render(<IstemciListe {...ortak} kayitlar={uret(4)} aracSag={<button type="button">Grupla</button>} />)
    delete document.documentElement.dataset.gorsel
    const grupla = within(ust(container)).getByRole('button', { name: 'Grupla' })
    const sutun = ust(container).querySelector('[data-lt-sutun]') as HTMLElement
    expect(sutun.compareDocumentPosition(grupla) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    cleanup()
    const yok = render(<IstemciListe {...ortak} kayitlar={uret(4)} />)
    expect(within(ust(yok.container)).queryByRole('button', { name: 'Grupla' })).toBeNull()
    cleanup()
    genislik(375)
    const tel = render(<IstemciListe {...ortak} kayitlar={uret(4)} aracSag={<button type="button">Grupla</button>} />)
    expect(within(ust(tel.container)).queryByRole('button', { name: 'Grupla' })).toBeNull()
  })

  it('yuva 3 sagPanel: tablonun sağında (doldur kabı), verilmeyince çizilmez; telefonda çizilmez', () => {
    const { container } = render(<IstemciListe {...ortak} kayitlar={uret(4)} sagPanel={<aside aria-label="Önizleme">önizleme</aside>} />)
    const alan = container.querySelector('.vh-tablo-alan') as HTMLElement
    expect(alan.hasAttribute('data-sag')).toBe(true)
    expect(within(alan).getByLabelText('Önizleme')).toBeTruthy()
    const tablo = alan.querySelector('table') as HTMLElement
    expect(tablo.compareDocumentPosition(within(alan).getByLabelText('Önizleme')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    cleanup()
    const yok = render(<IstemciListe {...ortak} kayitlar={uret(4)} />)
    expect(yok.container.querySelector('.vh-tablo-alan')).toBeNull()
    cleanup()
    genislik(375)
    render(<IstemciListe {...ortak} kayitlar={uret(4)} sagPanel={<aside aria-label="Önizleme">önizleme</aside>} />)
    expect(screen.queryByLabelText('Önizleme')).toBeNull()
  })

  it('yuva 7 ekGorunumSolPanel: ek görünüm gövdesi sol panelle aynı ızgarada sağ sütunda; verilmeyince tam genişlik; telefonda yok', () => {
    const ek = { ekGorunumler: [{ id: 'pano', ad: 'Pano' }], govdeYerine: (kip: string) => <p>{`gövde:${kip}`}</p> }
    const sec = (): void => { fireEvent.click(within(ust(document.body)).getByRole('tab', { name: 'Pano' })) }
    const { container } = render(<IstemciListe {...ortak} kayitlar={uret(4)} {...ek} ekGorunumSolPanel={<aside aria-label="Sol süzgeç">sol</aside>} />)
    sec()
    const yan = container.querySelector('.vh-liste-yan') as HTMLElement
    expect(within(yan.querySelector(':scope > [data-yan-ray]') as HTMLElement).getByLabelText('Sol süzgeç')).toBeTruthy()
    expect(within(yan.querySelector(':scope > .vh-liste-yan-ic') as HTMLElement).getByText('gövde:pano')).toBeTruthy()
    cleanup()
    const yok = render(<IstemciListe {...ortak} kayitlar={uret(4)} {...ek} />)
    sec()
    expect(screen.getByText('gövde:pano')).toBeTruthy()
    expect(yok.container.querySelector('[data-yan-ray]')).toBeNull()
  })

  it('yuva 4 toplam ve yuva 5 durumMetni (yeni prop yok, Satış verir): tablo altı toplam satırı ve alt çubuk metni çizilir', () => {
    const { container } = render(<IstemciListe {...ortak} kayitlar={uret(4)} tabloKalip={{ toplam: { ad: '₺10' } }} durumMetni="4 teklif · 2 açık · süzgece uyan 3" />)
    expect(container.querySelector('[data-dt-toplam]')?.textContent).toContain('₺10')
    expect((container.querySelector('[data-liste-durum]') as HTMLElement).textContent).toBe('4 teklif · 2 açık · süzgece uyan 3')
  })
})

describe('Kullanıcılar ve Talepler kalıp seçenekleri (TSR-304d)', () => {
  const ust = (c: HTMLElement): HTMLElement => c.querySelector('[data-liste-ust-satir]') as HTMLElement

  it('sutunSagda: Sütunlar düğmesi yeni görünümde de sağa yaslanır; verilmeyince yaslanmaz (varsayılan değişmez)', () => {
    document.documentElement.dataset.gorsel = '2'
    const a = render(<IstemciListe {...ortak} kayitlar={uret(4)} sutunSagda gorunumKaydet={false} />)
    expect((ust(a.container).querySelector('[data-lt-sutun]') as HTMLElement).style.marginLeft).toBe('auto')
    cleanup()
    const b = render(<IstemciListe {...ortak} kayitlar={uret(4)} />)
    delete document.documentElement.dataset.gorsel
    expect((ust(b.container).querySelector('[data-lt-sutun]') as HTMLElement).style.marginLeft).toBe('')
  })

  it('sutunSagda üç yerleşimde de (ust-arac, rail-yanda, eski görünüm): Sütunlar sağ uca yaslanır, araç satırı tam genişlik kalır (arama kabı max 300)', () => {
    const sutun = (c: HTMLElement): HTMLElement => ust(c).querySelector('[data-lt-sutun]') as HTMLElement
    for (const gorsel of ['2', undefined]) {
      for (const yer of ['ust-arac', 'rail-yanda'] as const) {
        if (gorsel === undefined) delete document.documentElement.dataset.gorsel
        else document.documentElement.dataset.gorsel = gorsel
        const r = render(<IstemciListe {...ortak} kayitlar={uret(4)} sutunSagda panelYerlesimi={yer} gorunumKaydet={false} />)
        expect(sutun(r.container).style.marginLeft).toBe('auto')
        // Araç satırı ile Sütunlar arasında genişlemeyi engelleyen sabit genişlik yok: araç kabı esner, arama kabı tavanı kolon-kart.
        const arac = ust(r.container).querySelector('[data-liste-arac]') as HTMLElement
        expect((arac.firstElementChild as HTMLElement).contains(sutun(r.container))).toBe(true)
        expect(arac.querySelector('input')?.closest('label')?.style.maxWidth ?? 'var(--kolon-kart)').toBe('var(--kolon-kart)')
        r.unmount()
      }
    }
    delete document.documentElement.dataset.gorsel
  })

  it('sutunSagda + Görünümü kaydet açık (yeni görünüm): sağa yaslanan yalnız Görünümü kaydet; Sütunlar ona bitişik kalır, düğme ortada kalmaz (Talepler 1366: prototip 1101,5)', () => {
    document.documentElement.dataset.gorsel = '2'
    const r = render(<IstemciListe {...ortak} kayitlar={uret(4)} sutunSagda />)
    const arac = ust(r.container)
    const sutun = arac.querySelector('[data-lt-sutun]') as HTMLElement
    const kaydet = Array.from(arac.querySelectorAll('button')).find((b) => b.getAttribute('data-ds-ozel') === 'ozel') as HTMLElement
    expect(kaydet.style.marginLeft).toBe('auto')
    expect(sutun.style.marginLeft).not.toBe('auto')
    r.unmount()
    delete document.documentElement.dataset.gorsel
  })

  it('durumKabukta: kabuk durum çubuğu varsa metin oraya yazılır ve liste şeridi çizmez; kabuk yoksa ya da seçenek yoksa şerit listede kalır', () => {
    const yaz = vi.fn()
    const kabuk = (ic: React.ReactNode) => render(<DurumCubuguBaglam.Provider value={{ yaz }}>{ic}</DurumCubuguBaglam.Provider>)
    const a = kabuk(<IstemciListe {...ortak} kayitlar={uret(4)} durumKabukta />)
    expect(yaz).toHaveBeenCalledWith('4 kayıt')
    expect(a.container.querySelector('[data-liste-durum]')).toBeNull()
    a.unmount()
    expect(yaz).toHaveBeenLastCalledWith('')
    yaz.mockClear()
    const b = kabuk(<IstemciListe {...ortak} kayitlar={uret(4)} />)
    expect(yaz).not.toHaveBeenCalledWith('4 kayıt')
    expect(b.container.querySelector('[data-liste-durum]')).not.toBeNull()
    b.unmount()
    const c = render(<IstemciListe {...ortak} kayitlar={uret(4)} durumKabukta />)
    expect(c.container.querySelector('[data-liste-durum]')?.textContent).toBe('4 kayıt')
  })

  it('durumSonda: telefonda sayı satırı eylem düğmesinin ALTINA iner; varsayılan alt yazının altında (eylemden önce)', () => {
    genislik(375)
    const sayfa2 = (sonda?: boolean) => (
      <ListeSayfasi depoKapsami={null} baslik="Kullanıcılar" alt="Alt" durumSonda={sonda} baslikEylem={<button type="button">Davet et</button>}>
        <IstemciListe {...ortak} kayitlar={uret(4)} durumYeri="baslik" />
      </ListeSayfasi>
    )
    const sira = (c: HTMLElement): number => {
      const sayi = c.querySelector('[data-liste-durum-baslik]') as HTMLElement
      return sayi.compareDocumentPosition(c.querySelector('[data-baslik-eylem]') as HTMLElement)
    }
    const a = render(sayfa2(true))
    expect(sira(a.container) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy()
    cleanup()
    const b = render(sayfa2())
    expect(sira(b.container) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('bosTemizle={false}: süzgeçli boş durumda "Süzgeçleri temizle" eylemi eklenmez; varsayılan eklenir', async () => {
    const adrese = async (sorgu: string): Promise<void> => {
      window.history.replaceState(null, '', `/tr/panel/deneme?${sorgu}`)
      fireEvent(window, new PopStateEvent('popstate'))
      await waitFor(() => expect(screen.getByText('Kayıt yok')).toBeTruthy())
    }
    const temizle = (): HTMLElement[] => screen.queryAllByRole('button', { name: metin['bl.suzgec-temizle'] })
    const a = render(<IstemciListe {...ortak} kayitlar={uret(4)} />)
    await adrese('lk-q=yokboylebirsey')
    expect(temizle().length).toBeGreaterThan(0)
    a.unmount()
    window.history.replaceState(null, '', '/tr/panel/deneme')
    render(<IstemciListe {...ortak} kayitlar={uret(4)} bosTemizle={false} />)
    await adrese('lk-q=yokboylebirsey')
    expect(temizle()).toHaveLength(0)
  })

  it('sayilarSabit: başka süzgeç seçiliyken blok sayıları düşmez; varsayılan düşer', async () => {
    const iki: ListeSutunu<Satir>[] = [
      ...sutunlar,
      { id: 'bolge', ad: 'Bölge', metin: (k) => (Number(k.id.slice(2)) < 2 ? 'A' : 'B'), hucre: (k) => k.id, suzgec: { baslik: 'Bölgeler' } },
    ]
    const fan = (): string => within(screen.getByRole('complementary', { name: /Süzgeç/ })).getByRole('button', { name: /Fan/ }).textContent ?? ''
    const bolgeA = async (): Promise<void> => {
      window.history.replaceState(null, '', '/tr/panel/deneme?lk-s-bolge=A')
      fireEvent(window, new PopStateEvent('popstate'))
      await waitFor(() => expect(window.location.search).toContain('lk-s-bolge'))
    }
    const a = render(<IstemciListe {...ortak} sutunlar={iki} kayitlar={uret(4)} />)
    expect(fan()).toContain('2')
    await bolgeA()
    await waitFor(() => expect(fan()).not.toContain('2'))
    a.unmount()
    window.history.replaceState(null, '', '/tr/panel/deneme')
    render(<IstemciListe {...ortak} sutunlar={iki} kayitlar={uret(4)} sayilarSabit />)
    await bolgeA()
    await waitFor(() => expect(within(screen.getByRole('complementary', { name: /Süzgeç/ })).getAllByRole('button').length).toBeGreaterThan(0))
    expect(fan()).toContain('2')
  })

  it('sayilarSabit sütun listesi: yalnız listedeki sütunun sayıları sabit kalır, ötekiler seçili süzgeci izler', async () => {
    const iki: ListeSutunu<Satir>[] = [
      ...sutunlar,
      { id: 'bolge', ad: 'Bölge', metin: (k) => (Number(k.id.slice(2)) < 2 ? 'A' : 'B'), hucre: (k) => k.id, suzgec: { baslik: 'Bölgeler' } },
    ]
    const fan = (): string => within(screen.getByRole('complementary', { name: /Süzgeç/ })).getByRole('button', { name: /Fan/ }).textContent ?? ''
    const bolgeA = async (): Promise<void> => {
      window.history.replaceState(null, '', '/tr/panel/deneme?lk-s-bolge=A')
      fireEvent(window, new PopStateEvent('popstate'))
      await waitFor(() => expect(window.location.search).toContain('lk-s-bolge'))
    }
    // Liste yalnız Bölge'yi sabitler: Tür bloğu (Fan) Bölge süzgecini izleyip düşer.
    const a = render(<IstemciListe {...ortak} sutunlar={iki} kayitlar={uret(4)} sayilarSabit={['bolge']} />)
    await bolgeA()
    await waitFor(() => expect(fan()).not.toContain('2'))
    a.unmount()
    window.history.replaceState(null, '', '/tr/panel/deneme')
    // Liste Tür'ü sabitler: Fan sayısı Bölge süzgecinde de 2 kalır.
    render(<IstemciListe {...ortak} sutunlar={iki} kayitlar={uret(4)} sayilarSabit={['tur']} />)
    await bolgeA()
    await waitFor(() => expect(within(screen.getByRole('complementary', { name: /Süzgeç/ })).getAllByRole('button').length).toBeGreaterThan(0))
    expect(fan()).toContain('2')
  })
})

describe('depo kapsamı ve arama gizliliği (ALT-476, madde 7 / TSR-299)', () => {
  const kapsamli = (ic: React.ReactNode) => render(<DepoKapsamiBaglam.Provider value="kiraci1.kullanici1">{ic}</DepoKapsamiBaglam.Provider>)
  const kartSekmesi = (): HTMLElement => within(document.querySelector('[data-liste-ust-satir]') as HTMLElement).getByRole('tab', { name: 'Kart' })

  it('görünüm tercihi kullanıcı+kiracı kapsamlı anahtara yazılır; eski anahtar yazılmaz', () => {
    kapsamli(<IstemciListe {...ortak} kayitlar={uret(4)} />)
    fireEvent.click(kartSekmesi())
    expect(localStorage.getItem('vh-liste-gor-deneme@kiraci1.kullanici1')).toBe('kart')
    expect(localStorage.getItem('vh-liste-gor-deneme')).toBeNull()
  })

  it('başka kullanıcının kapsamındaki tercih okunmaz', () => {
    localStorage.setItem('vh-liste-gor-deneme@kiraci1.baskasi', 'kart')
    kapsamli(<IstemciListe {...ortak} kayitlar={uret(4)} />)
    expect(kartSekmesi().getAttribute('aria-selected')).toBe('false')
  })

  it('arama metni hiçbir depoya ve hiçbir anahtara yazılmaz (kapsamlı ya da kapsamsız)', async () => {
    for (const sar of [(x: React.ReactNode) => render(<>{x}</>), kapsamli]) {
      cleanup()
      localStorage.clear()
      sessionStorage.clear()
      window.history.replaceState(null, '', '/tr/panel/deneme')
      sar(<IstemciListe {...ortak} kayitlar={uret(8)} />)
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'gizlibirarama' } })
      // Süzme gerçekten uygulandı (eşleşen kayıt yok) ve sonrasında depolar bakılır.
      await waitFor(() => expect(screen.queryByText('Kayıt 3')).toBeNull())
      expect(tumDepo().filter((s) => s.includes('gizlibirarama'))).toEqual([])
    }
  })

  it('ListeSayfasi depoKapsami prop\'u bağlamı kurar (çocuk liste kapsamlı yazar)', () => {
    render(
      <ListeSayfasi baslik="Liste" depoKapsami="k2.u2">
        <IstemciListe {...ortak} kayitlar={uret(3)} />
      </ListeSayfasi>,
    )
    fireEvent.click(kartSekmesi())
    expect(localStorage.getItem('vh-liste-gor-deneme@k2.u2')).toBe('kart')
  })
})

describe('toplu dışa aktarma ve eski depo bakımı (ALT-476 B1, B4, B5)', () => {
  const secBirSatir = (): void => {
    fireEvent.click(screen.getAllByRole('checkbox')[1] as HTMLElement)
  }
  const kurSunucu = (disaAktar?: (i: { sorgu: string }) => Promise<SunucuDisaAktarSonucu<Satir>>) =>
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa(3)} sorgu="" ray={{ henuzAcik: 'Henüz açık değil', disaAktar }} />)

  it('B1: istemci listede seçili satırların toplu CSV/Excel düğmeleri vardır (kontrol: test düğmeyi görebiliyor)', () => {
    render(<IstemciListe {...ortak} kayitlar={uret(3)} />)
    secBirSatir()
    expect(screen.getByRole('button', { name: metin['liste.excel-secili'] as string })).toBeTruthy()
  })

  it('B1: ray.disaAktar varken (iz yazılamasa da) seçili satırlardan toplu dosya üretilemez; düğmeler yoktur', async () => {
    kurSunucu(async () => ({ ok: false, hata: 'iz-yazilamadi' }))
    secBirSatir()
    expect(screen.queryByRole('button', { name: metin['liste.excel-secili'] as string })).toBeNull()
    expect(screen.queryByRole('button', { name: metin['dt.disa-aktar'] as string })).toBeNull()
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('B1: ray yuvasız (İndir devre dışı) iken de toplu düğmeler yoktur', () => {
    kurSunucu(undefined)
    secBirSatir()
    expect(screen.queryByRole('button', { name: metin['liste.excel-secili'] as string })).toBeNull()
  })

  it('B5: aynı çizim içinde iki hızlı tıklama tek istek açar', async () => {
    let bitir: (s: SunucuDisaAktarSonucu<Satir>) => void = () => undefined
    const yuva = vi.fn(() => new Promise<SunucuDisaAktarSonucu<Satir>>((ok) => (bitir = ok)))
    kurSunucu(yuva)
    const dugme = within(ray()).getByRole('button', { name: /Excel/ })
    act(() => {
      dugme.click()
      dugme.click()
    })
    expect(yuva).toHaveBeenCalledTimes(1)
    await act(async () => bitir({ ok: true, iz: 'yazildi', kayitlar: uret(1) }))
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalledTimes(1))
  })

  const GORUNUM = 'vh-gorunum:/tr/panel/deneme'
  const eskiKayit = JSON.stringify([{ id: '1', ad: 'Benim', q: '?lk-q=ali%40ornek.test&lk-s-tur=Fan', sutun: null }])

  it('B4: kapsam yokken eski anahtardaki arama parametresi yeniden yazımda ayıklanır, süzgeç kalır', async () => {
    localStorage.setItem(GORUNUM, eskiKayit)
    render(<IstemciListe {...ortak} kayitlar={uret(3)} />)
    await waitFor(() => expect(localStorage.getItem(GORUNUM) ?? '').not.toContain('lk-q'))
    expect(localStorage.getItem(GORUNUM)).toContain('lk-s-tur=Fan')
    expect(tumDepo().filter((s) => s.includes('ali%40ornek'))).toEqual([])
  })

  it('B4: kapsam gelince kapsamsız eski anahtar silinir, kapsamlı kayıt dokunulmaz', async () => {
    localStorage.setItem(GORUNUM, eskiKayit)
    localStorage.setItem(`${GORUNUM}@k.u`, '[]')
    render(
      <DepoKapsamiBaglam.Provider value="k.u">
        <IstemciListe {...ortak} kayitlar={uret(3)} />
      </DepoKapsamiBaglam.Provider>,
    )
    await waitFor(() => expect(localStorage.getItem(GORUNUM)).toBeNull())
    expect(localStorage.getItem(`${GORUNUM}@k.u`)).toBe('[]')
  })

  it('B4: "Görünümü kaydet" ipucu arama kaydedildiğini söylemez', () => {
    expect(metin['liste.gorunum-kaydet-ipucu']).toBeTruthy()
    expect(metin['liste.gorunum-kaydet-ipucu']).not.toMatch(/aramayı|aramasını/i)
    // Düğme "yeni görünüm" (data-gorsel=2) araç çubuğunda çizilir.
    document.documentElement.dataset.gorsel = '2'
    render(<IstemciListe {...ortak} kayitlar={uret(3)} />)
    delete document.documentElement.dataset.gorsel
    const dugme = screen.getAllByRole('button').find((b) => b.getAttribute('title') === metin['liste.gorunum-kaydet-ipucu'])
    expect(dugme).toBeTruthy()
  })
})

describe('başlık satırı: kırıntı, alt yazı yeri, telefon başlık iki hâli (ALT-476, STS-133)', () => {
  const kirinti = { ad: 'Ana sayfa', adres: '/tr/panel', geriAd: 'Geri: Ana sayfa', digerAd: 'Diğer işlemler' }
  const sayfa2 = (telefonUst?: 'geri' | 'uygulama') =>
    render(
      <ListeSayfasi depoKapsami={null} kirinti={kirinti} telefonUst={telefonUst} baslik="Talepler" alt="Alt yazı" baslikEylem={<button type="button">Talep ekle</button>}>
        {null}
      </ListeSayfasi>,
    )

  it('masaüstünde "Ana sayfa /" kırıntısı başlığın solunda, alt yazı aynı sol sütunda (eylemle birlikte satırın tabanına hizalanır)', () => {
    const { container } = sayfa2()
    const satir = container.querySelector('[data-liste-baslik]') as HTMLElement
    expect(within(satir).getByRole('link', { name: /Ana sayfa/ }).getAttribute('href')).toBe('/tr/panel')
    const baslik = within(satir).getByRole('heading', { level: 1 })
    const alt = within(satir).getByText('Alt yazı')
    // Alt yazı H1 ile aynı sol sütundadır (eylem düğmesi sütunun dışında, satırın sağında).
    expect(alt.parentElement?.contains(baslik)).toBe(true)
    expect(satir.querySelector('[data-baslik-eylem]')?.contains(alt)).toBe(false)
    expect(container.querySelector('[data-liste-uygulama-cubugu]')).toBeNull()
  })

  it('masaüstünde telefonUst="uygulama" fark yaratmaz (koyu çubuk yok)', () => {
    const { container } = sayfa2('uygulama')
    expect(container.querySelector('[data-liste-uygulama-cubugu]')).toBeNull()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })

  it('telefon varsayılan hâl ("geri"): açık zeminli ‹ oku ve içerikte H1; koyu çubuk yok', () => {
    genislik(375)
    const { container } = sayfa2()
    expect(container.querySelector('[data-liste-uygulama-cubugu]')).toBeNull()
    expect(screen.getByRole('link', { name: 'Geri: Ana sayfa' })).toBeTruthy()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Talep ekle' })).toBeTruthy()
  })

  it('telefon "uygulama" hâli: lacivert çubukta ‹, başlık (tek H1) ve ⋮; eylem düğmeleri ⋮ ile açılır', () => {
    genislik(375)
    const { container } = sayfa2('uygulama')
    const cubuk = container.querySelector('[data-liste-uygulama-cubugu] .vh-tel-ust') as HTMLElement
    expect(cubuk).not.toBeNull()
    expect(within(cubuk).getByRole('link', { name: 'Geri: Ana sayfa' })).toBeTruthy()
    expect(within(cubuk).getByRole('heading', { level: 1 }).textContent).toBe('Talepler')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Talep ekle' })).toBeNull()
    const diger = within(cubuk).getByRole('button', { name: 'Diğer işlemler' })
    expect(diger.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(diger)
    expect(diger.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('button', { name: 'Talep ekle' })).toBeTruthy()
  })

  it('telefon "uygulama" hâli: alt yazı üstü ve altı prototipin tek 24 aralığına iner (4+4 fazlalık yok); "geri" hâli aynı kalır', () => {
    genislik(375)
    const { container, unmount } = sayfa2('uygulama')
    const blok = () => container.querySelector('[data-liste-baslik]') as HTMLElement
    expect((blok().parentElement as HTMLElement).style.marginBottom).toBe('var(--bosluk-8)')
    expect((screen.getByText('Alt yazı').parentElement as HTMLElement).style.paddingTop).toBe('')
    unmount()
    const geri = sayfa2('geri')
    const blokGeri = geri.container.querySelector('[data-liste-baslik]') as HTMLElement
    expect((blokGeri.parentElement as HTMLElement).style.marginBottom).toBe('var(--bosluk-12)')
    expect((screen.getByText('Alt yazı').parentElement as HTMLElement).style.paddingTop).toBe('var(--bosluk-4)')
  })

  it('"uygulama" hâlinde eylem yoksa ⋮ çizilmez', () => {
    genislik(375)
    render(
      <ListeSayfasi depoKapsami={null} kirinti={kirinti} telefonUst="uygulama" baslik="Talepler">
        {null}
      </ListeSayfasi>,
    )
    expect(screen.queryByRole('button', { name: 'Diğer işlemler' })).toBeNull()
  })
})

describe('başlık boyu: sayfa türüne göre 22 ya da 20 (TSR-304)', () => {
  const kirinti = { ad: 'Ana sayfa', adres: '/tr/panel', geriAd: 'Geri: Ana sayfa' }
  const kur = (p: { telefonUst?: 'geri' | 'uygulama'; baslikBoyu?: 'sayfa' | 'kucuk' } = {}) =>
    render(
      <ListeSayfasi depoKapsami={null} kirinti={kirinti} baslik="Ortak listeler" alt="Alt yazı" {...p}>
        <p>gövde</p>
      </ListeSayfasi>,
    )
  const baslikSatiri = (): { h1: HTMLElement; kirinti: HTMLElement; ana: HTMLElement; blok: HTMLElement } => ({
    h1: screen.getByRole('heading', { level: 1 }),
    kirinti: screen.getByRole('link', { name: /Ana sayfa/ }),
    ana: screen.getByRole('main'),
    blok: screen.getByRole('main').firstElementChild as HTMLElement,
  })

  it('varsayılan (Ürünler, Talepler: desen defter/kuyruk): başlık ve kırıntı --sayfa-baslik-boy (22), satır --sayfa-baslik-satir, gövdeye aralık 8 + 16 (DEĞİŞMEDİ)', () => {
    kur()
    const { h1, kirinti: k, ana, blok } = baslikSatiri()
    expect(h1.style.fontSize).toBe('var(--sayfa-baslik-boy, var(--size-h1))')
    expect(h1.style.lineHeight).toBe('var(--sayfa-baslik-satir, 1.1)')
    expect(k.style.fontSize).toBe('var(--sayfa-baslik-boy, var(--size-h1))')
    expect(k.style.lineHeight).toBe('var(--sayfa-baslik-satir, 1.1)')
    expect(ana.style.gap).toBe('var(--bosluk-16)')
    expect(blok.style.marginBottom).toBe('var(--bosluk-8)')
  })

  it('telefonUst="geri" açıkça verilse de 22 kalır', () => {
    kur({ telefonUst: 'geri' })
    expect(baslikSatiri().h1.style.fontSize).toBe('var(--sayfa-baslik-boy, var(--size-h1))')
  })

  it('baslikBoyu="kucuk" (Ortak listeler: desen detay): başlık ve kırıntı --size-h2 (20), satır 1,2; başlık bloğu → gövde 12 (8+16 değil)', () => {
    kur({ baslikBoyu: 'kucuk' })
    const { h1, kirinti: k, ana, blok } = baslikSatiri()
    expect(h1.style.fontSize).toBe('var(--size-h2)')
    expect(h1.style.lineHeight).toBe('1.2')
    expect(k.style.fontSize).toBe('var(--size-h2)')
    expect(k.style.lineHeight).toBe('1.2')
    expect(h1.style.fontWeight).toBe('var(--sayfa-baslik-agirlik, var(--weight-h1))')
    expect(ana.style.gap).toBe('var(--bosluk-12)')
    expect(blok.style.marginBottom).toBe('0px')
  })

  it('telefonUst="uygulama" (aynı desen detay) başlığı kendiliğinden küçültür; baslikBoyu="sayfa" bunu geri alır', () => {
    kur({ telefonUst: 'uygulama' })
    expect(baslikSatiri().h1.style.fontSize).toBe('var(--size-h2)')
    cleanup()
    kur({ telefonUst: 'uygulama', baslikBoyu: 'sayfa' })
    expect(baslikSatiri().h1.style.fontSize).toBe('var(--sayfa-baslik-boy, var(--size-h1))')
  })

  it('telefonda baslikBoyu etkisizdir (kabuk `data-gf-kabuk` yalnız masaüstüdür): başlık mobil boyda, aralık 12', () => {
    genislik(375)
    kur({ baslikBoyu: 'kucuk' })
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1.style.fontSize).toBe('var(--size-h1-mobil)')
    expect(screen.getByRole('main').style.gap).toBe('var(--bosluk-16)')
  })
})

describe('Talepler kalıbı: dar araç aralığı ve yazı durumu (TSR-304)', () => {
  const ust = (c: HTMLElement) => c.querySelector('[data-liste-ust-satir]') as HTMLElement
  const serit = (c: HTMLElement) => c.querySelector('[data-liste-durum]') as HTMLElement

  it('varsayılan (Ürünler): araç satırı → tablo 20 (kenar boşluğu yok), durum şeridi yapışkan, zeminli, üst çizgili', () => {
    const { container } = render(<IstemciListe {...ortak} kayitlar={uret(4)} />)
    expect(ust(container).style.marginBottom).toBe('')
    expect(serit(container).style.position).toBe('sticky')
    expect(serit(container).style.background).toBe('hsl(var(--surface-card))')
    expect(serit(container).style.borderTop).toContain('--border-hairline')
  })

  it('aracAraligi="dar": araç satırı alt kenar boşluğu −4 (20 → 16)', () => {
    const { container } = render(<IstemciListe {...ortak} kayitlar={uret(4)} aracAraligi="dar" />)
    expect(ust(container).style.marginBottom).toBe('calc(-1 * var(--bosluk-4))')
  })

  it('durumGorunumu="yazi": aynı yazı, yan boşluk ve YAPIŞKAN konum (serit ile aynı); çizgi yok, zemin sayfa zemini', () => {
    const { container } = render(<IstemciListe {...ortak} kayitlar={uret(4)} durumGorunumu="yazi" />)
    const s = serit(container)
    const varsayilan = serit(render(<IstemciListe {...ortak} kayitlar={uret(4)} />).container)
    expect(s.textContent).toBe('4 kayıt')
    expect(s.style.position).toBe('sticky')
    expect(s.style.position).toBe(varsayilan.style.position)
    expect(s.style.bottom).toBe(varsayilan.style.bottom)
    expect(s.style.minHeight).toBe(varsayilan.style.minHeight)
    expect(s.style.background).toBe('hsl(var(--surface-page))')
    expect(s.style.borderTop).toBe('0px')
    expect(s.style.padding).toBe('0 var(--bosluk-24)')
  })
})

describe('telefonda kayıt sayısı: ‹ okunun ve başlık bloğunun altında, sayfa soluna yaslı (TSR-304)', () => {
  it('sayı sol sütunun alt satırıdır (tam genişlik, satır 1,5); alt yazı bloğunun içinde değil', () => {
    genislik(375)
    const { container } = render(
      <ListeSayfasi depoKapsami={null} kirinti={{ ad: 'Ana sayfa', adres: '/tr/panel', geriAd: 'Geri: Ana sayfa' }} baslik="Liste" alt="Alt yazı">
        <IstemciListe {...ortak} kayitlar={uret(4)} durumYeri="baslik" durumMetni="4 etkin · 1 davet" />
      </ListeSayfasi>,
    )
    const sayi = container.querySelector('[data-liste-durum-baslik]') as HTMLElement
    expect(sayi.textContent).toBe('4 etkin · 1 davet')
    const sol = sayi.parentElement as HTMLElement
    expect(sol.style.flexWrap).toBe('wrap')
    expect(sayi.style.flex).toBe('1 1 100%')
    expect(sayi.style.lineHeight).toBe('1.5')
    const alt = screen.getByText('Alt yazı')
    expect(alt.parentElement?.contains(sayi)).toBe(false)
    expect(sol.contains(screen.getByRole('link', { name: 'Geri: Ana sayfa' }))).toBe(true)
    expect(alt.compareDocumentPosition(sayi) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('Talepler kalıp eksikleri: çekmece alt eylem çubuğu, hücrede bağlantı, oransal sütun (ALT-476, STS-133)', () => {
  const baglantili: ListeSutunu<Satir>[] = [
    { id: 'ad', ad: 'Ad', oran: 40, metin: (k) => k.ad, hucre: (k, ac) => ({ baglanti: { ad: k.ad, alt: `${k.id} · ${k.tur}`, onClick: ac } }) },
    { id: 'tur', ad: 'Tür', oran: 60, metin: (k) => k.tur, hucre: (k) => k.tur },
  ]
  const kur = (bakis?: boolean) =>
    render(
      <IstemciListe
        {...ortak}
        sutunlar={baglantili}
        kayitlar={uret(3)}
        bakis={
          bakis === false
            ? undefined
            : (k) => ({ baslik: k.ad, altEylemler: { ana: { ad: 'Teklife çevir' }, ikincil: { ad: 'Vazgeç' } }, eylemler: [{ ad: 'Gövde eylemi' }] })
        }
      />,
    )

  it('adı bağlantı olan hücre: ikinci satır yazılır, bağlantıya basınca satırın hızlı bakışı açılır', () => {
    kur()
    const link = screen.getByRole('button', { name: 'Kayıt 1' })
    expect(document.querySelector('[data-dt-baglanti-alt]')?.textContent).toBe('id0 · Fan')
    fireEvent.click(link)
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('çekmecenin altında sabit eylem çubuğu yuvası: ikincil (Vazgeç) ve ana düğme, gövdedeki eylemlerden ayrı', () => {
    kur()
    fireEvent.click(screen.getByRole('button', { name: 'Kayıt 1' }))
    const kutu = screen.getByRole('dialog')
    const ana = within(kutu).getByRole('button', { name: 'Teklife çevir' })
    const iptal = within(kutu).getByRole('button', { name: 'Vazgeç' })
    const govde = kutu.querySelector('[data-record-peek]') as HTMLElement
    expect(govde.contains(ana)).toBe(false)
    expect(govde.contains(iptal)).toBe(false)
    expect(within(govde).getByRole('button', { name: 'Gövde eylemi' })).toBeTruthy()
  })

  it('oransal sütun: pay yüzde olarak başlığa yazılır ve tablo sabit düzene geçer', () => {
    kur()
    const ths = Array.from(document.querySelectorAll('thead th')) as HTMLElement[]
    expect(ths.some((t) => t.style.width === '40%')).toBe(true)
    expect(ths.some((t) => t.style.width === '60%')).toBe(true)
    expect((document.querySelector('table') as HTMLElement).style.tableLayout).toBe('fixed')
  })

  it('oran verilmeyen tabloda sabit düzene geçilmez (Ürünler gibi)', () => {
    render(<IstemciListe {...ortak} kayitlar={uret(3)} />)
    expect((document.querySelector('table') as HTMLElement).style.tableLayout).toBe('auto')
  })

  it('panoKart (TSR-307, OPS-979): her satıra kart içeriği verilirse telefon kartı cari başlıklı Teklif kartı olur; verilmezse etiket-değer kartı kalır (varsayılan değişmez)', () => {
    genislik(375)
    document.documentElement.dataset.gorsel = '2'
    const yok = render(<IstemciListe {...ortak} kayitlar={uret(2)} />)
    expect(yok.container.querySelector('.vh-tel-kartlar')).toBeNull()
    cleanup()
    const var1 = render(
      <IstemciListe
        {...ortak}
        kayitlar={uret(2)}
        panoKart={(k) => ({ no: `TKL-${k.id}`, musteri: `Müşteri ${k.ad}`, durum: { ad: 'Taslak', sinif: 'nesnel' }, tutar: '1.000 ₺' })}
      />,
    )
    delete document.documentElement.dataset.gorsel
    expect(var1.container.querySelector('.vh-tel-kartlar')).not.toBeNull()
    expect(var1.container.textContent).toContain('Müşteri Kayıt 0')
  })

  it('telefonAraGenis (TSR-307): telefonda ⋯ düğmesi sağa itilmez, arama kabından 8 px (gap ile 16) ayrılır; verilmeyince bugünkü sağa itme kalır', () => {
    genislik(375)
    document.documentElement.dataset.gorsel = '2'
    const yok = render(<IstemciListe {...ortak} kayitlar={uret(3)} />)
    expect((yok.container.querySelector('[data-lt-diger]') as HTMLElement).style.marginLeft).toBe('auto')
    cleanup()
    const var1 = render(<IstemciListe {...ortak} kayitlar={uret(3)} telefonAraGenis />)
    delete document.documentElement.dataset.gorsel
    expect((var1.container.querySelector('[data-lt-diger]') as HTMLElement).style.marginLeft).toBe('var(--bosluk-8)')
  })

  it('durumYerTutmaz (TSR-307): şerit görünümünde de şeridin alt kenar payı 12 px azalır (akışa yükseklik katmaz); verilmeyince değişmez', () => {
    genislik(1366)
    document.documentElement.dataset.gorsel = '2'
    const yok = render(<IstemciListe {...ortak} kayitlar={uret(3)} />)
    const serit = (k: HTMLElement): string => (k.querySelector('[data-liste-durum]') as HTMLElement).getAttribute('style') ?? ''
    const yokMargin = serit(yok.container)
    cleanup()
    const var1 = render(<IstemciListe {...ortak} kayitlar={uret(3)} durumYerTutmaz />)
    delete document.documentElement.dataset.gorsel
    expect(yokMargin).not.toContain('var(--bosluk-12)')
    expect(serit(var1.container)).toContain('var(--bosluk-12)')
  })
})
