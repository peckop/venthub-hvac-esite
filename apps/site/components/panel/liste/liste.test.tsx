import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { sozluk } from '@/i18n'

import { gruplariDuzenle, IstemciListe } from './istemci-liste'
import { LISTE_ANAHTARLARI } from './metin'
import { SunucuListe } from './sunucu-liste'
import type { ListeSutunu } from './tipler'

const yonlendir = vi.hoisted(() => ({ replace: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: yonlendir.replace }),
  usePathname: () => '/tr/panel/deneme',
}))

/** Yeni anahtarlar (liste.*) site-ek'e girene kadar testte sabit; öteki metinler gerçek sözlükten. */
const metin = {
  ...(sozluk('tr') as Record<string, string>),
  'liste.excel': 'Excel indir', 'liste.excel-secili': 'Excel (seçili)', 'liste.ozet-tablo': 'Özet tablo', 'ia.hl-satir': 'Satır', 'liste.ozet-sutun': 'Sütun',
  'liste.ozet-n': 'Kayıt sayısı', 'liste.bos-deger': 'Boş', 'liste.ozet-yok': 'Özet yok', 'liste.yukleniyor': 'Liste yükleniyor…', 'liste.okunamadi': 'Liste okunamadı.',
  'liste.yetkisiz': 'Bu listeyi görme yetkiniz yok.', 'liste.toplu-kismen': 'Başarılı {ok}, hatalı {hata}.', 'tk.h-hedef': 'İşlem tamamlanamadı.',
}

interface Satir {
  id: string
  ad: string
  tur: string
  tutar: string
}

const sutunlar: ListeSutunu<Satir>[] = [
  { id: 'ad', ad: 'Ad', metin: (k) => k.ad, hucre: (k) => k.ad, esnek: true },
  { id: 'tur', ad: 'Tür', metin: (k) => k.tur, hucre: (k) => k.tur, suzgec: { baslik: 'Türler' } },
  { id: 'tutar', ad: 'Tutar', hiza: 'sag', metin: (k) => k.tutar, hucre: (k) => k.tutar },
]

const uret = (n: number): Satir[] => Array.from({ length: n }, (_, i) => ({ id: `id${i}`, ad: `Kayıt ${String(i).padStart(3, '0')}`, tur: i % 2 === 0 ? 'Fan' : 'Klima', tutar: `${i + 1} ₺` }))

const ortak = { ad: 'deneme', etiket: 'Deneme listesi', sutunlar, kimlik: (k: Satir) => k.id, secimKurali: 'kal' as const, metin, dil: 'tr' as const, bos: 'Kayıt yok', bosSuzgec: 'Süzgece uyan kayıt yok.' }

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  yonlendir.replace.mockReset()
  window.history.replaceState(null, '', '/tr/panel/deneme')
})
afterEach(() => cleanup())

describe('metin anahtarları', () => {
  it('kalıbın kullandığı mevcut sözlük anahtarlarının hepsi iki dilde dolu (liste.* hariç: site-ek bekliyor)', () => {
    for (const dil of ['tr', 'en'] as const) {
      const s = sozluk(dil) as Record<string, string>
      for (const a of LISTE_ANAHTARLARI.filter((x) => !x.startsWith('liste.'))) expect(s[a]?.trim(), `${dil} ${a}`).toBeTruthy()
    }
  })
})

describe('durumIzle (yalnız IstemciListe)', () => {
  it('ilk çizimde TAM bir kez, ilk değerlerle çağrılır; aynı durumla yeniden çizim yeniden çağırmaz', () => {
    const izle = vi.fn()
    const { rerender } = render(<IstemciListe {...ortak} kayitlar={uret(10)} sorgu="lk-s-tur=Klima" durumIzle={izle} />)
    expect(izle).toHaveBeenCalledTimes(1)
    expect(izle).toHaveBeenCalledWith({ arama: '', suzgec: { tur: 'Klima' }, aramaAlan: '' })
    rerender(<IstemciListe {...ortak} kayitlar={uret(10)} sorgu="lk-s-tur=Klima" durumIzle={izle} />)
    expect(izle).toHaveBeenCalledTimes(1)
  })

  it('arama ve süzgeç değişince yeni { arama, suzgec, aramaAlan } ile çağrılır', async () => {
    const izle = vi.fn()
    render(<IstemciListe {...ortak} kayitlar={uret(10)} aramaAdreste={false} durumIzle={izle} />)
    expect(izle).toHaveBeenLastCalledWith({ arama: '', suzgec: {}, aramaAlan: '' })
    fireEvent.click(within(screen.getByRole('complementary', { name: /Süzgeç/ })).getByRole('button', { name: /Klima/ }))
    await waitFor(() => expect(izle).toHaveBeenLastCalledWith({ arama: '', suzgec: { tur: 'Klima' }, aramaAlan: '' }))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Kayıt 001' } })
    await waitFor(() => expect(izle).toHaveBeenLastCalledWith({ arama: 'Kayıt 001', suzgec: { tur: 'Klima' }, aramaAlan: '' }))
  })
})

describe('istemci kipi', () => {
  it('satırları, süzgeç bloğunu (sayılarla) ve sayıyı çizer; 50\'şer sayfalar', () => {
    render(<IstemciListe {...ortak} kayitlar={uret(120)} />)
    const tablo = screen.getByRole('table')
    expect(within(tablo).getByText('Kayıt 000')).toBeTruthy()
    expect(within(tablo).queryByText('Kayıt 050')).toBeNull()
    const rail = screen.getByRole('complementary', { name: /Süzgeç/ })
    expect(within(rail).getByRole('button', { name: /Fan/ }).textContent).toContain('60')
  })

  it('süzgeç değerine basınca süzer, adrese yazar; tekrar basınca kalkar', () => {
    render(<IstemciListe {...ortak} kayitlar={uret(10)} />)
    const rail = screen.getByRole('complementary', { name: /Süzgeç/ })
    fireEvent.click(within(rail).getByRole('button', { name: /Klima/ }))
    expect(screen.queryByText('Kayıt 000')).toBeNull()
    expect(screen.getByText('Kayıt 001')).toBeTruthy()
    expect(window.location.search).toContain('lk-s-tur=Klima')
    fireEvent.click(within(screen.getByRole('complementary', { name: /Süzgeç/ })).getByRole('button', { name: /Klima/ }))
    expect(screen.getByText('Kayıt 000')).toBeTruthy()
    expect(window.location.search).not.toContain('lk-s-tur')
  })

  it('başlangıç sorgusundan durumu kurar (süzgeç, sıra)', () => {
    render(<IstemciListe {...ortak} kayitlar={uret(10)} sorgu="lk-s-tur=Klima&lk-o=ad:azalan" />)
    const hucreler = within(screen.getByRole('table')).getAllByText(/^Kayıt \d+$/).map((h) => h.textContent)
    expect(hucreler).toEqual(['Kayıt 009', 'Kayıt 007', 'Kayıt 005', 'Kayıt 003', 'Kayıt 001'])
  })

  it('aramaAdreste=false: arama metni adrese yazılmaz ve başlangıç sorgusundaki lk-q yok sayılır (kişisel veri URL\'e sızmaz)', async () => {
    render(<IstemciListe {...ortak} kayitlar={uret(10)} sorgu="lk-q=gizli" aramaAdreste={false} />)
    expect(screen.getByText('Kayıt 000')).toBeTruthy()
    fireEvent.click(within(screen.getByRole('complementary', { name: /Süzgeç/ })).getByRole('button', { name: /Klima/ }))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Kayıt 001' } })
    await waitFor(() => expect(screen.queryByText('Kayıt 003')).toBeNull())
    expect(window.location.search).toContain('lk-s-tur=Klima')
    expect(window.location.search).not.toContain('lk-q')
    expect(window.location.search).not.toContain('001')
  })

  it('aramaAdreste=false: popstate (geri/ileri) adresteki lk-q\'yu arama alanına OKUMAZ', async () => {
    render(<IstemciListe {...ortak} kayitlar={uret(10)} aramaAdreste={false} />)
    window.history.replaceState(null, '', '/tr/panel/deneme?lk-q=gizli')
    fireEvent(window, new PopStateEvent('popstate'))
    await waitFor(() => expect(screen.getByText('Kayıt 000')).toBeTruthy())
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('')
    expect(screen.queryByText('Süzgece uyan kayıt yok.')).toBeNull()
  })

  it('aramaAdreste varsayılan (true): popstate adresteki lk-q\'yu okur', async () => {
    render(<IstemciListe {...ortak} kayitlar={uret(10)} />)
    window.history.replaceState(null, '', '/tr/panel/deneme?lk-q=yokboylebirsey')
    fireEvent(window, new PopStateEvent('popstate'))
    await waitFor(() => expect(screen.getByText('Süzgece uyan kayıt yok.')).toBeTruthy())
  })

  it('başlığa basınca sıralar ve adrese yazar', () => {
    render(<IstemciListe {...ortak} kayitlar={uret(3)} varsayilanSira={{ id: 'ad', yon: 'artan' }} />)
    fireEvent.click(within(screen.getByRole('table')).getByRole('columnheader', { name: /Ad/ }).querySelector('button') ?? within(screen.getByRole('table')).getByText('Ad'))
    expect(window.location.search).toContain('lk-o=ad%3Aazalan')
  })

  it('süzgeç sonucu boşken bosSuzgec metni ve "Süzgeci temizle" düğmesi', () => {
    render(<IstemciListe {...ortak} kayitlar={uret(4)} sorgu="lk-q=yokboylebirsey" />)
    expect(screen.getByText('Süzgece uyan kayıt yok.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Süzgeci temizle' }))
    expect(screen.getByText('Kayıt 000')).toBeTruthy()
  })

  it('yükleniyor, hata (yeniden dene), yetkisiz hâlleri', () => {
    const yeniden = vi.fn()
    const { rerender } = render(<IstemciListe {...ortak} kayitlar={[]} yuklenme="hata" onYenidenDene={yeniden} />)
    expect(screen.getByRole('alert').textContent).toContain('Liste okunamadı.')
    fireEvent.click(screen.getByRole('button', { name: 'Yeniden dene' }))
    expect(yeniden).toHaveBeenCalledTimes(1)
    rerender(<IstemciListe {...ortak} kayitlar={[]} yuklenme="yetkisiz" />)
    expect(screen.getByRole('alert').textContent).toContain('yetkiniz yok')
    expect(screen.queryByRole('table')).toBeNull()
    rerender(<IstemciListe {...ortak} kayitlar={[]} yuklenme="yukleniyor" />)
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('kapat: seçim ve dışa aktarma gerekçeyle kapatılınca onay kutusu ve dışa aktar yok', () => {
    render(<IstemciListe {...ortak} kayitlar={uret(3)} kapat={{ secim: 'gerekçe', disaAktar: 'gerekçe', gruplama: 'g', ozet: 'g', gorunum: 'g' }} />)
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    expect(screen.queryByRole('button', { name: /Dışa aktar|Excel|CSV/ })).toBeNull()
  })

  it('kayıtlı süzgeç kodu tarayıcı deposundan gelir ve değişince yazılır (yalnız kod)', () => {
    const duzenli = { ...ortak, kayitlar: uret(10), suzgecTercihi: { sutun: 'tur', anahtar: 'vh-deneme-tur' } }
    const klima = (s: ListeSutunu<Satir>): ListeSutunu<Satir> => (s.id === 'tur' ? { ...s, suzgec: { baslik: 'Türler', degerler: ['Fan', 'Klima'] } } : s)
    localStorage.setItem('vh-deneme-tur', 'Klima')
    render(<IstemciListe {...duzenli} sutunlar={sutunlar.map(klima)} />)
    expect(screen.queryByText('Kayıt 000')).toBeNull()
    fireEvent.click(within(screen.getByRole('complementary', { name: /Süzgeç/ })).getByRole('button', { name: /Fan/ }))
    expect(localStorage.getItem('vh-deneme-tur')).toBe('Fan')
  })
})

describe('seçim kuralı DÜŞÜR (prototip urunler/teklifler/cariler-mantik, panel-fiyatlar `yaz`: secili: []) bileşende', () => {
  const sec = (): void => {
    fireEvent.click(screen.getAllByRole('checkbox')[1]!)
  }
  const seciliYazisi = (): HTMLElement | null => screen.queryByText(/1 seçili/)
  const goster = () => render(<IstemciListe {...ortak} secimKurali="dusur" kayitlar={uret(120)} />)

  it('sayfa değişince seçim DÜŞER', () => {
    goster()
    sec()
    expect(seciliYazisi()).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Sonraki sayfa/ }))
    expect(screen.getByText('Kayıt 050')).toBeTruthy()
    expect(screen.queryByText(/\d+ seçili/)).toBeNull()
  })

  it('süzgeç değişince seçim DÜŞER', () => {
    goster()
    sec()
    fireEvent.click(within(screen.getByRole('complementary', { name: /Süzgeç/ })).getByRole('button', { name: /Klima/ }))
    expect(screen.queryByText('Kayıt 000')).toBeNull()
    expect(screen.queryByText(/\d+ seçili/)).toBeNull()
  })

  it('arama değişince seçim DÜŞER', async () => {
    goster()
    sec()
    expect(seciliYazisi()).toBeTruthy()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Kayıt 07' } })
    await waitFor(() => expect(screen.queryByText('Kayıt 000')).toBeNull())
    expect(screen.queryByText(/\d+ seçili/)).toBeNull()
  })

  it('SIRALAMA seçimi düşürmez (sıralama sayfayı 1\'e döndürse bile)', () => {
    goster()
    fireEvent.click(screen.getByRole('button', { name: /Sonraki sayfa/ }))
    sec()
    expect(seciliYazisi()).toBeTruthy()
    fireEvent.click(within(screen.getAllByRole('columnheader')[1]!.closest('table') as HTMLElement).getAllByRole('button', { name: /Ad/ })[0]!)
    expect(screen.getByText(/1 seçili/)).toBeTruthy()
  })

  it('× temizler; "hepsini seç" çalışır ama sonrasında süzgeç değişirse seçim düşer; toplu iş (başarılı) temizler', async () => {
    const islem = vi.fn(() => ({ basarili: ['id0', 'id1'], hatali: [] }))
    render(<IstemciListe {...ortak} secimKurali="dusur" kayitlar={uret(120)} topluEylemler={[{ ad: 'İşle', onClick: islem }]} />)
    sec()
    fireEvent.click(screen.getByRole('button', { name: /Seçimi kaldır/ }))
    expect(screen.queryByText(/\d+ seçili/)).toBeNull()
    sec()
    fireEvent.click(screen.getByRole('button', { name: /Süzgece uyan 120 satırın hepsini seç/ }))
    expect(screen.getByText(/120 seçili/)).toBeTruthy()
    fireEvent.click(within(screen.getByRole('complementary', { name: /Süzgeç/ })).getByRole('button', { name: /Klima/ }))
    expect(screen.queryByText(/\d+ seçili/)).toBeNull()
    fireEvent.click(screen.getAllByRole('checkbox')[0]!)
    fireEvent.click(screen.getByRole('button', { name: 'İşle' }))
    await waitFor(() => expect(islem).toHaveBeenCalledTimes(1))
    expect(screen.queryByText(/\d+ seçili/)).toBeNull()
  })
})

describe('seçim kuralı KAL (prototip ortak liste-kalip.js: İlişkiler, Talepler; LK-10, D-6) bileşende', () => {
  const sec = (): void => {
    const kutular = screen.getAllByRole('checkbox')
    fireEvent.click(kutular[1]!)
  }
  const seciliYazisi = (): HTMLElement | null => screen.queryByText(/1 seçili/)

  it('sayfa değişince seçim KALIR', () => {
    render(<IstemciListe {...ortak} kayitlar={uret(120)} />)
    sec()
    expect(seciliYazisi()).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Sonraki sayfa/ }))
    expect(screen.getByText('Kayıt 050')).toBeTruthy()
    expect(seciliYazisi()).toBeTruthy()
  })

  it('süzgeç değişince seçim KALIR; gizli (süzgeç dışı) satır da sayılır', () => {
    render(<IstemciListe {...ortak} kayitlar={uret(120)} />)
    // İlk satır (id0, Fan) seçilir; süzgeç Klima'ya geçince id0 görünmez ama seçili sayılır.
    sec()
    expect(seciliYazisi()).toBeTruthy()
    fireEvent.click(within(screen.getByRole('complementary', { name: /Süzgeç/ })).getByRole('button', { name: /Klima/ }))
    expect(screen.queryByText('Kayıt 000')).toBeNull()
    expect(seciliYazisi()).toBeTruthy()
  })

  it('arama değişince seçim KALIR', async () => {
    render(<IstemciListe {...ortak} kayitlar={uret(120)} />)
    sec()
    expect(seciliYazisi()).toBeTruthy()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Kayıt 07' } })
    await waitFor(() => expect(screen.queryByText('Kayıt 000')).toBeNull())
    expect(seciliYazisi()).toBeTruthy()
  })

  it('× (seçimi kaldır) seçimi temizler', () => {
    render(<IstemciListe {...ortak} kayitlar={uret(120)} />)
    sec()
    fireEvent.click(screen.getByRole('button', { name: /Seçimi kaldır/ }))
    expect(seciliYazisi()).toBeNull()
  })

  it('"hepsini seç" mevcut seçimin üstüne ekler ve süzgeçte gizli seçili satırlar sayıya girer', () => {
    render(<IstemciListe {...ortak} kayitlar={uret(120)} />)
    sec()
    fireEvent.click(within(screen.getByRole('complementary', { name: /Süzgeç/ })).getByRole('button', { name: /Klima/ }))
    // Klima: 60 satır; id0 (Fan) gizli seçili → 61 seçili.
    fireEvent.click(screen.getByRole('button', { name: /Süzgece uyan 60 satırın hepsini seç/ }))
    expect(screen.getByText(/61 seçili/)).toBeTruthy()
  })

  it('"Süzgece uyan N satırın hepsini seç" tek sayfaya sığan kümede de çıkar (prototip), hepsi seçilince kaybolur', () => {
    render(<IstemciListe {...ortak} kayitlar={uret(12)} />)
    expect(screen.queryByText(/Süzgece uyan 12 satırın hepsini seç/)).toBeNull()
    sec()
    fireEvent.click(screen.getByRole('button', { name: /Süzgece uyan 12 satırın hepsini seç/ }))
    expect(screen.getByText(/12 seçili/)).toBeTruthy()
    expect(screen.queryByText(/Süzgece uyan 12 satırın hepsini seç/)).toBeNull()
  })

  it('toplu eylem kısmen başarısızsa tek bildirim, seçim hatalı satırlarla kalır (LK-19)', async () => {
    const topluEylem = vi.fn(() => ({ basarili: ['id0'], hatali: ['id1'] }))
    render(<IstemciListe {...ortak} kayitlar={uret(3)} topluEylemler={[{ ad: 'İşle', onClick: topluEylem }]} />)
    fireEvent.click(screen.getAllByRole('checkbox')[0]!)
    fireEvent.click(screen.getByRole('button', { name: 'İşle' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Başarılı 1, hatalı 1.'))
    expect(topluEylem).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(/3 seçili/)).toBeNull()
    expect(screen.getByText(/1 seçili/)).toBeTruthy()
  })
})

describe('sunucu kipi', () => {
  const sayfa = { satirlar: uret(50), toplam: 120, sayfa: 1, boyut: 50 }
  const secenek = { tur: [{ deger: 'Fan', n: 60 }, { deger: 'Klima', n: 60 }] }

  it('verilen sayfa satırlarını ve toplamı çizer; süzgeç sunucudan gelen seçeneklerle', () => {
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" suzgecSecenekleri={secenek} />)
    expect(within(screen.getByRole('table')).getByText('Kayıt 000')).toBeTruthy()
    expect(screen.getByText(/120/)).toBeTruthy()
  })

  it('süzgeç, sayfa ve sıralama adrese yazılır (router.replace); durum adresten türetilir; bellekte süzmez', () => {
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="x=1" suzgecSecenekleri={secenek} />)
    fireEvent.click(within(screen.getByRole('complementary', { name: /Süzgeç/ })).getByRole('button', { name: /Klima/ }))
    expect(yonlendir.replace).toHaveBeenLastCalledWith('/tr/panel/deneme?x=1&lk-s-tur=Klima', { scroll: false })
    // Bellekte süzülmedi: sunucu yeni sayfa verene kadar aynı satırlar durur.
    expect(screen.getByText('Kayıt 000')).toBeTruthy()
    // Yanıt (yeni `sorgu`) gelmeden ikinci değişiklik: ilk değişiklik silinmez, ikincisi onun ÜSTÜNE uygulanır (TSR-258 okuma düzeltmesi).
    fireEvent.click(screen.getByRole('button', { name: /Sonraki sayfa/ }))
    expect(yonlendir.replace).toHaveBeenLastCalledWith('/tr/panel/deneme?x=1&lk-s-tur=Klima&lk-p=2', { scroll: false })
  })

  it('yanıt gelmeden art arda değişiklikler (arama, süzgeç, sıralama) birikir; yanıt gelince bekleyen düşer', () => {
    const { rerender } = render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="x=1" suzgecSecenekleri={secenek} />)
    fireEvent.click(within(screen.getByRole('complementary', { name: /Süzgeç/ })).getByRole('button', { name: /Klima/ }))
    fireEvent.click(within(screen.getByRole('table')).getByRole('columnheader', { name: /Ad/ }).querySelector('button') ?? within(screen.getByRole('table')).getByText('Ad'))
    const son = yonlendir.replace.mock.calls.at(-1)?.[0] as string
    expect(son).toContain('lk-s-tur=Klima')
    expect(son).toContain('lk-o=')
    expect(son).toContain('x=1')
    // Sunucu yanıtı: yeni sorgu gelir, bekleyen düşer ve durum yanıttan okunur (Klima yanıtta yok → sonraki değişiklikte yok).
    rerender(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="x=1&lk-p=3" suzgecSecenekleri={secenek} />)
    fireEvent.click(screen.getByRole('button', { name: /Sonraki sayfa/ }))
    expect(yonlendir.replace).toHaveBeenLastCalledWith('/tr/panel/deneme?x=1&lk-p=2', { scroll: false })
  })

  it('S0 → A → S0: yanıtla düşen bekleyen sonradan aynı eski sorguya dönüşte DİRİLMEZ', () => {
    const { rerender } = render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" suzgecSecenekleri={secenek} />)
    fireEvent.click(within(screen.getByRole('complementary', { name: /Süzgeç/ })).getByRole('button', { name: /Klima/ }))
    expect(yonlendir.replace.mock.calls.at(-1)?.[0]).toContain('lk-s-tur=Klima')
    // Yanıt: sorgu A olarak gelir (bekleyen düşer).
    rerender(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="lk-s-tur=Klima" suzgecSecenekleri={secenek} />)
    // Menüden aynı listeye süzgeçsiz dönüş: sorgu yine S0.
    rerender(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" suzgecSecenekleri={secenek} />)
    const rail = screen.getByRole('complementary', { name: /Süzgeç/ })
    expect(within(rail).getByRole('button', { name: /Klima/ }).getAttribute('aria-pressed')).not.toBe('true')
    fireEvent.click(screen.getByRole('button', { name: /Sonraki sayfa/ }))
    expect(yonlendir.replace.mock.calls.at(-1)?.[0]).not.toContain('lk-s-tur')
  })

  it('yanıt hiç gelmezse (başarısız istek) bekleyen süre dolunca düşer ve durum sunucu sorgusuna döner', () => {
    vi.useFakeTimers()
    try {
      render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" suzgecSecenekleri={secenek} />)
      fireEvent.click(within(screen.getByRole('complementary', { name: /Süzgeç/ })).getByRole('button', { name: /Klima/ }))
      act(() => {
        vi.advanceTimersByTime(9000)
      })
      fireEvent.click(screen.getByRole('button', { name: /Sonraki sayfa/ }))
      expect(yonlendir.replace.mock.calls.at(-1)?.[0]).not.toContain('lk-s-tur')
    } finally {
      vi.useRealTimers()
    }
  })

  it('sorgudaki süzgeç seçili görünür; gruplama ve özet bloğu yok', () => {
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="lk-s-tur=Fan" suzgecSecenekleri={secenek} />)
    const rail = screen.getByRole('complementary', { name: /Süzgeç/ })
    expect(within(rail).queryByRole('button', { name: /Grupla|Özet tablo/ })).toBeNull()
  })

  it('hata hâli', () => {
    render(<SunucuListe {...ortak} sayfaVerisi={{ satirlar: [], toplam: 0, sayfa: 1, boyut: 50 }} sorgu="" yuklenme="hata" />)
    expect(screen.getByRole('alert').textContent).toContain('okunamadı')
  })

  it('suzgecYeri="arac": süzgeç düğmesi araç çubuğunda, sol blokta değil; seçince adrese yazılır', () => {
    render(<SunucuListe {...ortak} suzgecYeri="arac" suzgecBasliklari={{ tur: 'Türler' }} sayfaVerisi={sayfa} sorgu="" suzgecSecenekleri={secenek} />)
    const dugme = screen.getByRole('button', { name: /^Türler/ })
    expect(screen.queryByRole('button', { name: /Klima/ })).toBeNull()
    fireEvent.click(dugme)
    fireEvent.click(screen.getByRole('menuitem', { name: /Klima/ }))
    expect(yonlendir.replace).toHaveBeenLastCalledWith('/tr/panel/deneme?lk-s-tur=Klima', { scroll: false })
  })

  it('suzgecHepsiYeri son: araç çubuğu süzgecinde "Hepsi" sonda; verilmeyen sütunda bugünkü gibi başta (TSR-281)', () => {
    const { unmount } = render(<SunucuListe {...ortak} suzgecYeri="arac" suzgecBasliklari={{ tur: 'Türler' }} sayfaVerisi={sayfa} sorgu="" suzgecSecenekleri={secenek} suzgecHepsiYeri={{ tur: 'son' }} />)
    fireEvent.click(screen.getByRole('button', { name: /^Türler/ }))
    expect(screen.getAllByRole('menuitem').map((m) => (m.textContent ?? '').replace(/^✓\s*/, ''))).toEqual(['Fan', 'Klima', 'Hepsi'])
    unmount()
    render(<SunucuListe {...ortak} suzgecYeri="arac" suzgecBasliklari={{ tur: 'Türler' }} sayfaVerisi={sayfa} sorgu="" suzgecSecenekleri={secenek} />)
    fireEvent.click(screen.getByRole('button', { name: /^Türler/ }))
    expect(screen.getAllByRole('menuitem').map((m) => (m.textContent ?? '').replace(/^✓\s*/, ''))).toEqual(['Hepsi', 'Fan', 'Klima'])
  })

  it('suzgecYeri varsayılanı sol: süzgeç düğmesi araç çubuğunda çizilmez (talepler kalıbı bozulmaz)', () => {
    render(<SunucuListe {...ortak} suzgecBasliklari={{ tur: 'Türler' }} sayfaVerisi={sayfa} sorgu="" suzgecSecenekleri={secenek} />)
    expect(screen.queryByRole('button', { name: /^Türler/, expanded: undefined })?.getAttribute('aria-haspopup')).not.toBe('menu')
  })
})

describe('gruplama, özet ve dışa aktarma (istemci)', () => {
  it('Grupla bloğu gruplar: grup başlıkları değere göre; sayfalama yok', () => {
    render(<IstemciListe {...ortak} kayitlar={uret(60)} sorgu="lk-g=tur" />)
    expect(screen.getAllByRole('button', { expanded: true }).length).toBeGreaterThanOrEqual(2)
    expect(screen.queryByRole('button', { name: /Sonraki sayfa/ })).toBeNull()
    // Gruplu listede bütün süzülmüş kayıtlar (50'den çok) görünür.
    expect(screen.getByText('Kayıt 059')).toBeTruthy()
  })

  it('Özet tablo: satır değerleri, kayıt sayıları ve genel toplam', () => {
    render(<IstemciListe {...ortak} kayitlar={uret(10)} sorgu="lk-z=1&lk-g=tur" />)
    const tablo = screen.getByRole('table')
    expect(within(tablo).getByText('Fan')).toBeTruthy()
    expect(within(tablo).getByText('Klima')).toBeTruthy()
    expect(within(tablo).getAllByText('5').length).toBeGreaterThanOrEqual(2)
    expect(within(tablo).getByText('10')).toBeTruthy()
  })

  it('İndir bloğu (CSV, Excel) açık listede var, kapatılınca yok', () => {
    const { unmount } = render(<IstemciListe {...ortak} kayitlar={uret(10)} />)
    const rail = screen.getByRole('complementary', { name: /Süzgeç/ })
    expect(within(rail).getByRole('button', { name: 'CSV indir' })).toBeTruthy()
    expect(within(rail).getByRole('button', { name: 'Excel indir' })).toBeTruthy()
    unmount()
    render(<IstemciListe {...ortak} kayitlar={uret(10)} kapat={{ disaAktar: 'gerekçe' }} />)
    expect(screen.queryByRole('button', { name: 'CSV indir' })).toBeNull()
  })
})

describe('üst satır, görünüm anahtarı ve durum şeridi (URN-392)', () => {
  const sayfa = { satirlar: uret(5), toplam: 120, sayfa: 1, boyut: 50 }
  const ustSatir = (): HTMLElement => document.querySelector('[data-liste-ust-satir]') as HTMLElement

  it('alt yapışkan durum şeridi kayıt sayısını yazar; sayı araç çubuğunda yinelenmez', () => {
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" />)
    const serit = document.querySelector('[data-liste-durum]') as HTMLElement
    expect(serit.textContent).toBe('120 kayıt')
    expect(serit.style.position).toBe('sticky')
    expect(serit.style.bottom).toBe('0px')
    expect(screen.getAllByText('120 kayıt')).toHaveLength(1)
  })

  it('durumMetni verilirse şerit onu yazar', () => {
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" durumMetni="120 model · 3 gizli · süzgeçte 120" />)
    expect((document.querySelector('[data-liste-durum]') as HTMLElement).textContent).toBe('120 model · 3 gizli · süzgeçte 120')
  })

  it('aracOnu araç çubuğuyla AYNI satırda ve çubuğun önünde çizilir', () => {
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" aracOnu={<span data-deneme-on="">ÖN</span>} />)
    const satir = ustSatir()
    const on = satir.querySelector('[data-deneme-on]') as HTMLElement
    const arama = satir.querySelector('input[type="search"]') as HTMLElement
    expect(on).toBeTruthy()
    expect(arama).toBeTruthy()
    expect(on.compareDocumentPosition(arama) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('Tablo · Kart anahtarı etiketlidir; Kart seçimi tercihi saklar ve seçili görünür', () => {
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" />)
    expect(within(ustSatir()).getByRole('tab', { name: 'Tablo' }).getAttribute('aria-selected')).toBe('true')
    fireEvent.click(within(ustSatir()).getByRole('tab', { name: 'Kart' }))
    expect(localStorage.getItem('vh-liste-gor-deneme')).toBe('kart')
    expect(within(ustSatir()).getByRole('tab', { name: 'Kart' }).getAttribute('aria-selected')).toBe('true')
  })

  it('tabloYerine (boş hâl başlangıç kartları) verilince de Tablo · Kart anahtarı araç satırında kalır (prototip boş hâli)', () => {
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" tabloYerine={<p>Başlangıç</p>} />)
    expect(screen.getByText('Başlangıç')).toBeTruthy()
    expect(within(ustSatir()).getByRole('tab', { name: 'Tablo' })).toBeTruthy()
    expect(within(ustSatir()).getByRole('tab', { name: 'Kart' })).toBeTruthy()
  })

  it('gorunumSimgeleri verilince Tablo · Kart seçenekleri 18 px simgeyle çizilir (prototip), verilmezse simgesizdir', () => {
    const { rerender } = render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" gorunumSimgeleri={{ tablo: '/t.svg', kart: '/k.svg' }} />)
    const tablo = within(ustSatir()).getByRole('tab', { name: 'Tablo' })
    expect(tablo.querySelector('img')?.getAttribute('src')).toBe('/t.svg')
    expect(within(ustSatir()).getByRole('tab', { name: 'Kart' }).querySelector('img')?.getAttribute('src')).toBe('/k.svg')
    rerender(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" />)
    expect(within(ustSatir()).getByRole('tab', { name: 'Tablo' }).querySelector('img')).toBeNull()
  })

  it('Alt durum şeridi varsayılan açıktır; altDurum:false ile hiç çizilmez', () => {
    const { container, rerender } = render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" />)
    expect(container.querySelector('[data-liste-durum]')).not.toBeNull()
    rerender(<SunucuListe {...ortak} altDurum={false} sayfaVerisi={sayfa} sorgu="" />)
    expect(container.querySelector('[data-liste-durum]')).toBeNull()
  })

  it('numaraMenusu: numara hücresine basınca satırın eylem menüsü açılır; kapalıyken hücre menü açmaz', () => {
    const eylemler = (k: Satir) => [{ ad: `Aç ${k.id}`, onClick: () => undefined }]
    const onSatir = vi.fn()
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" satirEylemleri={eylemler} onSatir={onSatir} numaraMenusu />)
    fireEvent.click(within(screen.getByRole('table')).getAllByRole('button', { name: /Kayıt/ })[0] as HTMLElement)
    expect(screen.getByRole('menuitem', { name: /Aç id0/ })).toBeTruthy()
    expect(onSatir).not.toHaveBeenCalled()
    cleanup()
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" satirEylemleri={eylemler} onSatir={onSatir} />)
    fireEvent.click(within(screen.getByRole('table')).getAllByRole('button', { name: /Kayıt/ })[0] as HTMLElement)
    expect(screen.queryByRole('menuitem', { name: /Aç id0/ })).toBeNull()
  })

  it('numaraEylemleri: numara menüsü kendi maddeleriyle açılır, satır ⋯ menüsü ayrı kalır', () => {
    const eylemler = (k: Satir) => [{ ad: `Satır ${k.id}`, onClick: () => undefined }]
    const numara = (k: Satir) => [{ ad: `Numara ${k.id}`, onClick: () => undefined }]
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" satirEylemleri={eylemler} numaraEylemleri={numara} onSatir={vi.fn()} numaraMenusu />)
    fireEvent.click(within(screen.getByRole('table')).getAllByRole('button', { name: /Kayıt/ })[0] as HTMLElement)
    expect(screen.getByRole('menuitem', { name: /Numara id0/ })).toBeTruthy()
    expect(screen.queryByRole('menuitem', { name: /Satır id0/ })).toBeNull()
  })

  it('Ek görünümler Tablo · Kart ile aynı hapta çizilir; kapalı ek görünüm seçilemez, açık olan govdeYerine ile gövdeyi değiştirir', () => {
    render(
      <SunucuListe
        {...ortak}
        sayfaVerisi={sayfa}
        sorgu=""
        ekGorunumler={[{ id: 'pano', ad: 'Pano' }, { id: 'takvim', ad: 'Takvim', kapali: true }]}
        govdeYerine={(kip) => <p>{`gövde:${kip}`}</p>}
      />,
    )
    fireEvent.click(within(ustSatir()).getByRole('tab', { name: 'Takvim' }))
    expect(screen.queryByText('gövde:takvim')).toBeNull()
    fireEvent.click(within(ustSatir()).getByRole('tab', { name: 'Pano' }))
    expect(screen.getByText('gövde:pano')).toBeTruthy()
    fireEvent.click(within(ustSatir()).getByRole('tab', { name: 'Tablo' }))
    expect(screen.queryByText('gövde:pano')).toBeNull()
  })

  it('suzgecBlokDuzeni ray bloklarını ekler ve sıralar', () => {
    render(
      <SunucuListe
        {...ortak}
        sayfaVerisi={sayfa}
        sorgu=""
        suzgecBlokDuzeni={(v) => [{ id: 'kayitli', baslik: 'Kayıtlı görünümler', ogeler: [{ ad: 'Benim' }] }, ...v]}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Kayıtlı görünümler' })).toBeTruthy()
  })

  it('"Süzgeçleri temizle" bağlantısı ayrı satıra düşmez: üst satırın içindedir ve basınca adresi temizler', () => {
    render(<SunucuListe {...ortak} temizleAd="Süzgeçleri temizle" sayfaVerisi={sayfa} sorgu="lk-q=Kay" />)
    fireEvent.click(within(ustSatir()).getByRole('button', { name: 'Süzgeçleri temizle' }))
    expect(yonlendir.replace).toHaveBeenLastCalledWith('/tr/panel/deneme', { scroll: false })
  })

  it('aracSuzgecDuzeni: üretilen süzgeç kimliğiyle gelir; ekran kendi süzgecini ekler ve sırayı belirler', () => {
    const ek = { baslik: 'Önce', secenekler: [{ deger: 'x', ad: 'Henüz açık değil' }], secili: '' }
    render(
      <SunucuListe
        {...ortak}
        suzgecYeri="arac"
        suzgecBasliklari={{ tur: 'Türler' }}
        sayfaVerisi={sayfa}
        sorgu=""
        suzgecSecenekleri={{ tur: [{ deger: 'Fan' }, { deger: 'Klima' }] }}
        aracSuzgecDuzeni={(uretilen) => {
          const tur = uretilen.get('tur')
          return tur === undefined ? [ek] : [ek, tur]
        }}
      />,
    )
    const adlar = within(ustSatir())
      .getAllByRole('button')
      .map((b) => b.textContent ?? '')
      .filter((t) => /Önce|Türler/.test(t))
    expect(adlar[0]).toMatch(/Önce/)
    expect(adlar[1]).toMatch(/Türler/)
  })
})

describe('araç süzgeci Hepsi yeri ve süzgece göre boş metin (TSR-281)', () => {
  const arac = (hepsiYeri?: 'bas' | 'son') => [{ sutun: 'tur', baslik: 'Türler', hepsi: (n: number) => `Hepsi ${n}`, oge: (ad: string, n: number) => `${ad} ${n}`, ...(hepsiYeri === undefined ? {} : { hepsiYeri }) }]

  it('istemci: Hepsi varsayılan başta, hepsiYeri son ise sonda; sayıları korunur', () => {
    const { unmount } = render(<IstemciListe {...ortak} kayitlar={uret(4)} aracSuzgecAyarlari={arac()} />)
    fireEvent.click(screen.getByRole('button', { name: /^Türler/ }))
    expect(screen.getAllByRole('menuitem').map((m) => (m.textContent ?? '').replace(/^✓\s*/, ''))).toEqual(['Hepsi 4', 'Fan 2', 'Klima 2'])
    unmount()
    render(<IstemciListe {...ortak} kayitlar={uret(4)} aracSuzgecAyarlari={arac('son')} />)
    fireEvent.click(screen.getByRole('button', { name: /^Türler/ }))
    expect(screen.getAllByRole('menuitem').map((m) => (m.textContent ?? '').replace(/^✓\s*/, ''))).toEqual(['Fan 2', 'Klima 2', 'Hepsi 4'])
  })

  it('tohum: sayısı 0 olan değer araç açılırında kalır; kayıtlarda bulunanların sırası ve sayıları değişmez', () => {
    render(<IstemciListe {...ortak} kayitlar={uret(4)} aracSuzgecAyarlari={[{ ...arac()[0]!, tohum: ['Fan', 'Klima', 'Boru'] }]} />)
    fireEvent.click(screen.getByRole('button', { name: /^Türler/ }))
    expect(screen.getAllByRole('menuitem').map((m) => (m.textContent ?? '').replace(/^✓\s*/, ''))).toEqual(['Hepsi 4', 'Fan 2', 'Klima 2', 'Boru 0'])
  })

  it('bosSecimli metin verirse bos ve bosSuzgec yerine o çizilir; undefined dönerse bugünkü kural sürer', () => {
    const { unmount } = render(<IstemciListe {...ortak} kayitlar={uret(4)} sorgu="lk-s-tur=Yok" bosSecimli={({ suzgec }) => (suzgec.tur === 'Yok' ? 'Seçime özel boş metin.' : undefined)} />)
    expect(screen.getByText('Seçime özel boş metin.')).toBeTruthy()
    expect(screen.queryByText('Süzgece uyan kayıt yok.')).toBeNull()
    unmount()
    render(<IstemciListe {...ortak} kayitlar={uret(4)} sorgu="lk-s-tur=Yok" bosSecimli={() => undefined} />)
    expect(screen.getByText('Süzgece uyan kayıt yok.')).toBeTruthy()
  })

  it('bosSecimli verilmezse süzgeçsiz boş liste bos metnini, süzgeçli boş liste bosSuzgec metnini yazar (bugünkü kural)', () => {
    const { unmount } = render(<IstemciListe {...ortak} kayitlar={[]} />)
    expect(screen.getByText('Kayıt yok')).toBeTruthy()
    unmount()
    render(<IstemciListe {...ortak} kayitlar={uret(4)} sorgu="lk-s-tur=Yok" />)
    expect(screen.getByText('Süzgece uyan kayıt yok.')).toBeTruthy()
  })
})

describe('gruplariDuzenle: boş değer her zaman sonda', () => {
  const g = (deger: string) => ({ deger, kayitlar: [] as Satir[], toplamlar: {} })
  const sirali = (girdi: string[]): string[] => {
    const tur = sutunlar.find((s) => s.id === 'tur')
    const grupSutunlari: ListeSutunu<Satir>[] = tur === undefined ? [] : [{ ...tur, suzgec: { baslik: 'Türler', degerler: ['Klima', 'Fan'] } }]
    return gruplariDuzenle(girdi.map(g), grupSutunlari, 'tur').map((x: { deger: string }) => x.deger)
  }

  it('boş değer, giriş sırası ne olursa olsun en sona atılır (karşılaştırıcı tutarlı)', () => {
    expect(sirali(['', 'Fan', 'Klima'])).toEqual(['Klima', 'Fan', ''])
    expect(sirali(['Fan', '', 'Klima'])).toEqual(['Klima', 'Fan', ''])
    expect(sirali(['Klima', 'Fan', ''])).toEqual(['Klima', 'Fan', ''])
  })

  it('listede olmayan değer bildirilenlerden sonra, boş en sonda', () => {
    expect(sirali(['', 'Isıtıcı', 'Fan'])).toEqual(['Fan', 'Isıtıcı', ''])
  })

  it('süzgeç kodu biliniyorsa grup kimliği o kod olur (grup başlığı noktası durum rengiyle boyanır), bilinmiyorsa boş kalır', () => {
    const tur = sutunlar.find((s) => s.id === 'tur')
    const grupSutunlari: ListeSutunu<Satir>[] = tur === undefined ? [] : [{ ...tur, suzgec: { baslik: 'Türler', degerler: ['klima', 'fan'], etiket: (k: string) => (k === 'klima' ? 'Klima' : 'Fan') } }]
    const sonuc = gruplariDuzenle(['Fan', 'Isıtıcı', ''].map(g), grupSutunlari, 'tur')
    expect(sonuc.map((x) => x.kimlik)).toEqual(['fan', undefined, undefined])
  })
})

describe('sunucu kipi: "Süzgece uyan N satırın hepsini seç" (URN-435)', () => {
  const sayfa = { satirlar: uret(50), toplam: 120, sayfa: 1, boyut: 50 }
  const hepsi = Array.from({ length: 120 }, (_, i) => `id${i}`)
  const sec = (): void => {
    fireEvent.click(screen.getAllByRole('checkbox')[1]!)
  }
  const dugme = (): HTMLElement => screen.getByRole('button', { name: /Süzgece uyan 120 satırın hepsini seç/ })

  it('tumKimlikler verilmezse düğme çıkmaz', () => {
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" />)
    sec()
    expect(screen.queryByRole('button', { name: /hepsini seç/ })).toBeNull()
  })

  it('tıklayınca o anki sorguyla kimlikler yüklenir, seçime eklenir; çubuk sayısı = kimlik sayısı', async () => {
    const tumKimlikler = vi.fn(async () => ({ ok: true as const, kimlikler: hepsi }))
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="lk-s-tur=Fan" tumKimlikler={tumKimlikler} />)
    sec()
    fireEvent.click(dugme())
    await waitFor(() => expect(screen.getByText(/120 seçili/)).toBeTruthy())
    expect(tumKimlikler).toHaveBeenCalledTimes(1)
    expect(tumKimlikler).toHaveBeenCalledWith({ sorgu: 'lk-s-tur=Fan' })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('çift tıklama ikinci istek açmaz', async () => {
    let bitir: (v: { ok: true; kimlikler: string[] }) => void = () => undefined
    const tumKimlikler = vi.fn(() => new Promise<{ ok: true; kimlikler: string[] }>((coz) => { bitir = coz }))
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" tumKimlikler={tumKimlikler} />)
    sec()
    const d = dugme()
    fireEvent.click(d)
    fireEvent.click(d)
    expect(tumKimlikler).toHaveBeenCalledTimes(1)
    await act(async () => bitir({ ok: true, kimlikler: hepsi }))
    await waitFor(() => expect(screen.getByText(/120 seçili/)).toBeTruthy())
  })

  it('yetkisiz: yetki iletisi, seçim değişmez', async () => {
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" tumKimlikler={async () => ({ ok: false, hata: 'yetkisiz' })} />)
    sec()
    fireEvent.click(dugme())
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Bu listeyi görme yetkiniz yok.'))
    expect(screen.getByText(/1 seçili/)).toBeTruthy()
  })

  it('cok-istek (URN-437): sınır/kilit iletisi görünür, "seçilemedi" değil; seçim değişmez', async () => {
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" tumKimlikler={async () => ({ ok: false, hata: 'cok-istek' })} />)
    sec()
    fireEvent.click(dugme())
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(sozluk('tr')['liste.cok-istek']))
    expect(sozluk('tr')['liste.cok-istek']).not.toBe(sozluk('tr')['liste.tumu-okunamadi'])
    expect(sozluk('en')['liste.cok-istek']).toBeTruthy()
    expect(screen.getByText(/1 seçili/)).toBeTruthy()
  })

  it('okunamadı, fırlatma ve boş sonuç: "seçilemedi" iletisi, seçim değişmez', async () => {
    const durumlar: Array<() => Promise<{ ok: boolean; hata?: string; kimlikler?: string[] }>> = [
      async () => ({ ok: false, hata: 'okunamadi' }),
      async () => { throw new Error('ağ yok') },
      async () => ({ ok: true, kimlikler: [] }),
    ]
    for (const yukle of durumlar) {
      cleanup()
      render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" tumKimlikler={yukle as never} />)
      sec()
      fireEvent.click(dugme())
      await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(sozluk('tr')['liste.tumu-okunamadi']))
      expect(screen.getByText(/1 seçili/)).toBeTruthy()
    }
  })

  it('kesildi: ilk N satır seçilir ve ileti bunu açıkça söyler', async () => {
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" tumKimlikler={async () => ({ ok: true, kimlikler: hepsi.slice(0, 100), kesildi: true })} />)
    sec()
    fireEvent.click(dugme())
    await waitFor(() => expect(screen.getByText(/100 seçili/)).toBeTruthy())
    expect(screen.getByRole('alert').textContent).toContain('ilk 100 satır seçildi')
  })

  it('yanıt beklenirken sorgu değişirse eski sorgunun kimlikleri EKLENMEZ', async () => {
    let bitir: (v: { ok: true; kimlikler: string[] }) => void = () => undefined
    const tumKimlikler = vi.fn(() => new Promise<{ ok: true; kimlikler: string[] }>((coz) => { bitir = coz }))
    const { rerender } = render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" tumKimlikler={tumKimlikler} />)
    sec()
    fireEvent.click(dugme())
    rerender(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="lk-q=fan" tumKimlikler={tumKimlikler} />)
    await act(async () => bitir({ ok: true, kimlikler: hepsi }))
    expect(screen.getByText(/1 seçili/)).toBeTruthy()
  })

  it('kaydı yüklenmemiş seçili satır varken toplu iş ÇALIŞMAZ (fail-closed) ve ekran söyler', async () => {
    const islem = vi.fn()
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" tumKimlikler={async () => ({ ok: true, kimlikler: hepsi })} topluEylemler={[{ ad: 'İşle', onClick: islem }]} />)
    sec()
    fireEvent.click(dugme())
    await waitFor(() => expect(screen.getByText(/120 seçili/)).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'İşle' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(sozluk('tr')['liste.toplu-eksik']))
    expect(islem).not.toHaveBeenCalled()
    expect(screen.getByText(/120 seçili/)).toBeTruthy()
  })
})

describe('sunucu kipi seçim kuralı (URN-435)', () => {
  const sayfa = { satirlar: uret(50), toplam: 120, sayfa: 1, boyut: 50 }
  const sec = (): void => {
    fireEvent.click(screen.getAllByRole('checkbox')[1]!)
  }

  it("'dusur': adres sorgusu arama, süzgeç ya da sayfa değiştirince seçim düşer; sıralama (sayfa 1'e döner) kalır", () => {
    const { rerender } = render(<SunucuListe {...ortak} secimKurali="dusur" sayfaVerisi={{ ...sayfa, sayfa: 2 }} sorgu="lk-p=2" />)
    sec()
    expect(screen.getByText(/1 seçili/)).toBeTruthy()
    rerender(<SunucuListe {...ortak} secimKurali="dusur" sayfaVerisi={sayfa} sorgu="lk-o=ad%3Aartan" />)
    expect(screen.getByText(/1 seçili/)).toBeTruthy()
    rerender(<SunucuListe {...ortak} secimKurali="dusur" sayfaVerisi={sayfa} sorgu="lk-o=ad%3Aartan&lk-q=fan" />)
    expect(screen.queryByText(/\d+ seçili/)).toBeNull()
    sec()
    rerender(<SunucuListe {...ortak} secimKurali="dusur" sayfaVerisi={sayfa} sorgu="lk-o=ad%3Aartan&lk-q=fan&lk-s-tur=Fan" />)
    expect(screen.queryByText(/\d+ seçili/)).toBeNull()
    sec()
    rerender(<SunucuListe {...ortak} secimKurali="dusur" sayfaVerisi={{ ...sayfa, sayfa: 2 }} sorgu="lk-o=ad%3Aartan&lk-q=fan&lk-s-tur=Fan&lk-p=2" />)
    expect(screen.queryByText(/\d+ seçili/)).toBeNull()
  })

  it("'kal': aynı adres değişimlerinde seçim kalır", () => {
    const { rerender } = render(<SunucuListe {...ortak} secimKurali="kal" sayfaVerisi={sayfa} sorgu="" />)
    sec()
    rerender(<SunucuListe {...ortak} secimKurali="kal" sayfaVerisi={{ ...sayfa, sayfa: 2 }} sorgu="lk-q=fan&lk-s-tur=Fan&lk-p=2&lk-o=ad%3Aartan" />)
    expect(screen.getByText(/1 seçili/)).toBeTruthy()
  })
})

describe('istemci kipi: "hepsini seç" sonrası toplu iş bütün süzülmüş kayıtlara gider', () => {
  it('sayfada görünmeyen kayıtlar da toplu eyleme verilir', async () => {
    const islem = vi.fn<(kayitlar: Satir[]) => { basarili: string[]; hatali: string[] }>(() => ({ basarili: [], hatali: [] }))
    render(<IstemciListe {...ortak} kayitlar={uret(120)} topluEylemler={[{ ad: 'İşle', onClick: islem }]} />)
    fireEvent.click(screen.getAllByRole('checkbox')[1]!)
    fireEvent.click(screen.getByRole('button', { name: /Süzgece uyan 120 satırın hepsini seç/ }))
    fireEvent.click(screen.getByRole('button', { name: 'İşle' }))
    await waitFor(() => expect(islem).toHaveBeenCalledTimes(1))
    expect(islem.mock.calls[0]?.[0]).toHaveLength(120)
  })
})

describe('onAc: satırı açma (STS-178; prototip teklifler-kalip.js 115-116)', () => {
  const sayfa = { satirlar: uret(5), toplam: 5, sayfa: 1, boyut: 50 }
  const satir0 = (): HTMLElement => within(screen.getByRole('table')).getAllByRole('row').find((r) => /Kayıt/.test(r.textContent ?? '')) as HTMLElement

  it('onAc VERİLMEYEN listede davranış eskisiyle aynı: çift tık ve Enter onSatir çağırır, tek tık çağırmaz (bakış açılır)', () => {
    const onSatir = vi.fn()
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" onSatir={onSatir} />)
    fireEvent.click(satir0())
    expect(onSatir).not.toHaveBeenCalled()
    fireEvent.doubleClick(satir0())
    expect(onSatir).toHaveBeenCalledTimes(1)
    expect(onSatir.mock.calls[0]?.[0]).toMatchObject({ id: 'id0' })
    fireEvent.keyDown(satir0(), { key: 'Enter' })
    expect(onSatir).toHaveBeenCalledTimes(2)
  })

  it('onAc VERİLİRSE: çift tık ve Enter onAc çağırır (onSatir çağrılmaz), tek tık hiçbirini çağırmaz', () => {
    const onSatir = vi.fn()
    const onAc = vi.fn()
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" onSatir={onSatir} onAc={onAc} />)
    fireEvent.click(satir0())
    expect(onAc).not.toHaveBeenCalled()
    fireEvent.doubleClick(satir0())
    expect(onAc).toHaveBeenCalledTimes(1)
    expect(onAc.mock.calls[0]?.[0]).toMatchObject({ id: 'id0' })
    fireEvent.keyDown(satir0(), { key: 'Enter' })
    expect(onAc).toHaveBeenCalledTimes(2)
    expect(onSatir).not.toHaveBeenCalled()
  })

  it('onAc yalnız (onSatir yok) çalışır: çift tık açar', () => {
    const onAc = vi.fn()
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" onAc={onAc} />)
    fireEvent.doubleClick(satir0())
    expect(onAc).toHaveBeenCalledTimes(1)
  })
})
