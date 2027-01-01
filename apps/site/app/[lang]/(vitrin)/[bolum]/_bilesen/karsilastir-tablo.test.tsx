import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import type { KarsilastirOlcuBolumu, KarsilastirOlculeri, KarsilastirSatiri } from '@/lib/katalog/sayfa/karsilastir'
import { karsilastirTabloMetni } from './karsilastir-metin'
import { KarsilastirTablosu, type KarsilastirKolonu } from './karsilastir-tablo'

/** URN-447 (şartname OPS-967/1017): karşılaştırma tablosu ve açılır ölçü bölümü; örneğin beş hâli, masaüstü ve telefon. */
const s: Readonly<Record<string, string>> = sozluk('tr')
const metin = karsilastirTabloMetni((k) => s[k] ?? `⟦${k}⟧`)
const baglac = new Intl.ListFormat('tr', { type: 'conjunction' })
const listele = (l: readonly string[]) => baglac.format(l)

const kolon = (sku: string, ad: string, ek: Partial<KarsilastirKolonu> = {}): KarsilastirKolonu => ({ sku, ad, kisa: ad.split(' · ')[0] ?? ad, marka: 'Vortice', egrisiz: false, onKaldir: () => {}, ...ek })
const IKI = [kolon('VRT-1', 'Lineo 100'), kolon('VRT-2', 'Lineo 125')]
const UC = [...IKI, kolon('VRT-3', 'Lineo 150')]
const DORT = [...UC, kolon('VRT-4', 'Lineo 200')]

const ADRES = (ad: string) => `https://medya.venthub.com.tr/olcu/${ad}.png`
const bolum = (ad: string, uye: number[], satirlar: KarsilastirOlcuBolumu['satirlar'], ek: Partial<KarsilastirOlcuBolumu> = {}): KarsilastirOlcuBolumu => ({
  cizimler: [{ src: ADRES(ad), konum: { A: [0.2, 0.3], B: [0.7, 0.98] }, ek: { B: [[0.1, 0.9]] } }],
  seriAdi: 'Vortice Lineo',
  birim: 'mm',
  kaynak: { belge: 'Vortice LINEO', sayfa: '13' },
  uye,
  satirlar,
  ...ek,
})
const olcu = (bolumler: KarsilastirOlcuBolumu[], ek: Partial<KarsilastirOlculeri> = {}): KarsilastirOlculeri => ({ grup: 'Boyut ve ağırlık', sira: 1, bolumler, cizimsiz: [], ...ek })

const satirlar = (n: number): KarsilastirSatiri[] => [
  { grup: 'Performans', ad: 'Debi', birim: 'm³/h', degerler: Array.from({ length: n }, (_, i) => String(300 + i)) },
  { grup: 'Boyut ve ağırlık', ad: 'Kanal çapı', birim: 'mm', degerler: Array.from({ length: n }, () => '100') },
  { grup: 'Boyut ve ağırlık', ad: 'Ağırlık', birim: 'kg', degerler: Array.from({ length: n }, (_, i) => (i === 0 ? null : '4')), olcudenSonra: true },
]
type Ek = Partial<Parameters<typeof KarsilastirTablosu>[0]>
const ciz = (kolonlar: KarsilastirKolonu[], o: KarsilastirOlculeri | undefined, ek: Ek = {}) =>
  render(<KarsilastirTablosu kolonlar={kolonlar} satirlar={satirlar(kolonlar.length)} olcu={o} metin={metin} mobil={false} dil="TR" yalnizFark={false} rozet listele={listele} {...ek} />)

const ac = () => fireEvent.click(screen.getByRole('button', { name: /^Ölçüler/ }))
const harfSatiri = (harf: string): HTMLElement => document.querySelector<HTMLElement>(`tr[data-harf="${harf}"]`)!

/** Çizim kutusunun ölçüsü: jsdom yerleşim hesaplamaz, ölçüyü test verir. */
function olcuGozcusu(en: number, boy: number) {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly bildir: (k: Array<{ contentRect: { width: number; height: number } }>) => void) {}
      observe() {
        this.bildir([{ contentRect: { width: en, height: boy } }])
      }
      disconnect() {}
    },
  )
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('model başlığı', () => {
  it('1-4 numara, marka, ad, SKU, Kaldır ve liste düğmesi; eğrisi olmayan modelin numarası gri', () => {
    const kaldir = vi.fn()
    const ekle = vi.fn()
    const git = vi.fn()
    ciz([kolon('VRT-1', 'Lineo 100', { onAc: git, liste: { ad: 'Teklif listesine ekle', listede: false, onClick: ekle } }), kolon('VRT-2', 'Lineo 125', { egrisiz: true, onKaldir: kaldir, liste: { ad: 'Listede', listede: true, onClick: ekle } })], undefined)
    expect([...document.querySelectorAll('thead .kars-no')].map((e) => [e.textContent, e.getAttribute('data-c')])).toEqual([['1', '0'], ['2', 'yok']])
    expect(screen.getByText('VRT-1')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Kaldır: Lineo 125' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lineo 100' }))
    fireEvent.click(screen.getByRole('button', { name: 'Listede' }))
    expect([kaldir, git, ekle].map((f) => f.mock.calls.length)).toEqual([1, 1, 1])
    expect(screen.getByRole('button', { name: 'Listede' }).textContent).toBe('✓ Listede')
  })

  it('fotoğraf yoksa ya da yüklenemezse boş kutu kalır (kırık görsel çizilmez)', () => {
    ciz([kolon('VRT-1', 'Lineo 100', { foto: 'https://medya.venthub.com.tr/urun/yok.webp' }), kolon('VRT-2', 'Lineo 125')], undefined)
    expect(document.querySelectorAll('.kars-foto[data-bos]')).toHaveLength(1)
    // MedyaImg ilk hatada düz yüklemeye döner, ikincisinde bildirir.
    fireEvent.error(document.querySelector('img.kars-foto')!)
    fireEvent.error(document.querySelector('img.kars-foto')!)
    expect(document.querySelectorAll('.kars-foto[data-bos]')).toHaveLength(2)
    expect(document.querySelector('img.kars-foto')).toBeNull()
  })
})

describe('satırlar ve fark rozeti', () => {
  it('"≠ Fark" yalnız değerleri farklı satırda, yalnız rozet istendiğinde; boş değer "—" ve yazıyla', () => {
    const { rerender } = ciz(IKI, undefined)
    const satir = (ad: string) => screen.getByText(ad).closest('tr')!
    expect(satir('Debi').querySelector('.kars-fark')).not.toBeNull()
    expect(satir('Kanal çapı').querySelector('.kars-fark')).toBeNull()
    expect(within(satir('Ağırlık')).getByText('değer kayıtlı değil')).toBeTruthy()
    rerender(<KarsilastirTablosu kolonlar={IKI} satirlar={satirlar(2)} olcu={undefined} metin={metin} mobil={false} dil="TR" yalnizFark rozet={false} listele={listele} />)
    expect(document.querySelector('.kars-fark')).toBeNull()
    expect(screen.queryByText('Kanal çapı')).toBeNull()
  })

  it('ölçü bölümü Boyut grubunda Ağırlıktan önce durur; grubun bütün satırları gizliyse başlığı yine çizilir', () => {
    const o = olcu([bolum('a', [0, 1], [{ harf: 'A', degerler: ['210', '230'] }])])
    ciz(IKI, o)
    const sira = (e: Element) => [...document.querySelectorAll('tr')].indexOf(e.closest('tr') as HTMLTableRowElement)
    const dugme = screen.getByRole('button', { name: /^Ölçüler/ })
    expect(sira(screen.getByText('Kanal çapı'))).toBeLessThan(sira(dugme))
    expect(sira(dugme)).toBeLessThan(sira(screen.getByText('Ağırlık')))
    cleanup()
    ciz(IKI, o, { satirlar: satirlar(2).slice(0, 1), yalnizFark: true })
    expect(screen.getByText('Boyut ve ağırlık')).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Ölçüler/ })).toBeTruthy()
  })
})

describe('hâl 1: tam harfli, tek çizim', () => {
  const o = olcu([bolum('a', [0, 1], [{ harf: 'A', degerler: ['210', '230'] }, { harf: 'B', degerler: ['294,6', '294,6'] }])])

  it('kapalı açılır ve çizim görseli istenmez; açılınca çizim ve harf harf satırlar modellerin sütununda', () => {
    ciz(IKI, o)
    const dugme = screen.getByRole('button', { name: /^Ölçüler/ })
    expect(dugme.getAttribute('aria-expanded')).toBe('false')
    expect(dugme.textContent).toContain('2 ölçü · 1 farklı · mm')
    expect(document.querySelector('img')).toBeNull()
    ac()
    expect(dugme.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByAltText('Vortice Lineo ölçü çizimi').getAttribute('src')).toBe(ADRES('a'))
    expect([...harfSatiri('A').querySelectorAll('td')].map((e) => e.textContent)).toEqual(['210', '230'])
    expect(harfSatiri('A').querySelector('.kars-fark')).not.toBeNull()
    expect(harfSatiri('B').querySelector('.kars-fark')).toBeNull()
    expect(screen.getByText('Kaynak: Vortice LINEO, s. 13')).toBeTruthy()
  })

  it('harfe listede basınca çizimde, çizimde basınca listede vurgulanır; ikinci basış kaldırır', () => {
    ciz(IKI, o)
    ac()
    const listede = screen.getByRole('button', { name: 'B ölçüsü: çizimde göster' })
    const cizimde = screen.getByRole('button', { name: 'B ölçüsü: listedeki satırı vurgula' })
    fireEvent.click(listede)
    expect(cizimde.hasAttribute('data-on')).toBe(true)
    expect(document.querySelector('.kars-ek[data-on]')).not.toBeNull()
    expect(screen.getByText('Seçili harf B: çizimde 2 yerde')).toBeTruthy()
    fireEvent.click(cizimde)
    expect(harfSatiri('B').hasAttribute('data-on')).toBe(false)
    expect(screen.getByText('Bir harfe basın.')).toBeTruthy()
  })

  it('"Yalnız farklar" görünümünde aynı ölçüler gizlenir ve sayısı söylenir', () => {
    ciz(IKI, o, { yalnizFark: true, rozet: false })
    ac()
    expect(harfSatiri('A')).not.toBeNull()
    expect(harfSatiri('B')).toBeNull()
    expect(screen.getByText('1 ölçü bu modellerde aynı; “Tüm satırlar” görünümünde listelenir.')).toBeTruthy()
  })

  it('görsel yüklenemezse harfler yerinde kalır, bu yazıyla söylenir ve "büyük aç" çizilmez', () => {
    ciz(IKI, o)
    ac()
    const img = () => screen.getByAltText('Vortice Lineo ölçü çizimi')
    fireEvent.error(img())
    fireEvent.error(img())
    expect(screen.getByText('Çizim yüklenemedi; yalnız harflerin yerleri gösteriliyor.')).toBeTruthy()
    expect(document.querySelectorAll('.kars-hr')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Çizimi büyük aç' })).toBeNull()
  })

  it('alt kenardaki harf kutunun içine alınır (Ariett B): merkezi kenardan en az 12 px içeride', () => {
    olcuGozcusu(560, 300)
    ciz(IKI, o)
    ac()
    const b = screen.getByRole('button', { name: 'B ölçüsü: listedeki satırı vurgula' })
    // 0,98 × 300 = 294 → 288
    expect(b.style.getPropertyValue('--dy')).toBe('-6.0px')
  })

  it('"Çizimi büyük aç" yerleşik pencereyi açar, bütün harfler ve yeni sekme bağlantısı vardır; kapatınca kalkar', () => {
    ciz(IKI, o)
    ac()
    fireEvent.click(screen.getByRole('button', { name: 'Çizimi büyük aç' }))
    const pencere = document.querySelector('dialog')!
    expect(pencere.hasAttribute('open')).toBe(true)
    expect(pencere.getAttribute('aria-label')).toBe('Ölçü çizimi: Lineo 100 ve Lineo 125')
    expect(pencere.querySelectorAll('.kars-hr')).toHaveLength(2)
    // taban.css mobil basma alanı kuralı sınıfla verilen konumu ezer (relative !important); yalnız SATIR İÇİ position:absolute muaftır (Tasarım ölçümü F1).
    for (const hr of pencere.querySelectorAll<HTMLElement>('.kars-hr')) expect(hr.style.position).toBe('absolute')
    expect(within(pencere).getByText('Yalnız görseli yeni sekmede aç').getAttribute('target')).toBe('_blank')
    fireEvent.click(within(pencere).getByRole('button', { name: 'Kapat' }))
    act(() => void pencere.dispatchEvent(new Event('close')))
    expect(document.querySelector('dialog')).toBeNull()
  })

  it('büyük çizimde boş alana tıklayıp Esc ya da Tab basmak olayı belgeye taşımaz (kıyas paneli kapanmaz)', () => {
    const belgede = vi.fn()
    document.addEventListener('keydown', belgede)
    try {
      ciz(IKI, o)
      ac()
      fireEvent.click(screen.getByRole('button', { name: 'Çizimi büyük aç' }))
      const pencere = document.querySelector('dialog')!
      const baslik = pencere.querySelector('h2')!
      fireEvent.click(baslik)
      fireEvent.keyDown(baslik, { key: 'Escape' })
      fireEvent.keyDown(pencere, { key: 'Escape' })
      fireEvent.keyDown(pencere, { key: 'Tab' })
      expect(belgede).not.toHaveBeenCalled()
    } finally {
      document.removeEventListener('keydown', belgede)
    }
  })
})

describe('hâl 2: eksik harfli', () => {
  it('kayıtlı olmayan değer "—" yazılır, nedeni ve çizimde yeri olmayan harf bölümde söylenir', () => {
    ciz(
      IKI,
      olcu([bolum('a', [0, 1], [{ harf: 'A', degerler: [null, '230'] }, { harf: 'N', degerler: ['174,5', '280'], cizimdeYok: true }])]),
    )
    ac()
    expect(within(harfSatiri('A')).getByText('değer kayıtlı değil')).toBeTruthy()
    expect(screen.getByText('A değeri Lineo 100 için kayıtlı değil.')).toBeTruthy()
    expect(screen.getByText('“—” kayıtlı değer yok demektir; sıfır demek değildir.')).toBeTruthy()
    expect(within(harfSatiri('N')).getByText('çizimde yok')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'N ölçüsü: çizimde gösterilmiyor' }))
    expect(screen.getByText('Seçili harf N: bu çizimde gösterilmiyor.')).toBeTruthy()
  })
})

describe('hâl 3: çizimsiz seri', () => {
  it('açılır bölüm çizilmez; neden harflerin adıyla yazıldığı söylenir', () => {
    ciz(IKI, olcu([], { cizimYok: 'seri' }), { satirlar: [...satirlar(2), { grup: 'Boyut ve ağırlık', ad: 'Ölçü A', birim: 'mm', degerler: ['400', '500'] }] })
    expect(screen.queryByRole('button', { name: /^Ölçüler/ })).toBeNull()
    expect(screen.getByText(/^Bu serinin ölçü çizimi kayıtlı değil\./)).toBeTruthy()
    expect(screen.getByText('Ölçü A')).toBeTruthy()
  })
})

describe('hâl 4: karışık çizimli', () => {
  const o = olcu([bolum('a', [0, 1], [{ harf: 'A', degerler: ['600', '600'] }]), bolum('b', [2], [{ harf: 'A', degerler: ['735'] }])])

  it('çizimi paylaşanlar ortak panoda, öteki kendi sütununda; harf seçimi yalnız kendi çizimini etkiler', () => {
    ciz(UC, o)
    expect(screen.getByRole('button', { name: /^Ölçüler: 2 ayrı çizim/ })).toBeTruthy()
    ac()
    const panolar = [...document.querySelectorAll<HTMLElement>('.kars-pano')]
    expect(panolar.map((p) => p.getAttribute('aria-label'))).toEqual(['Ölçüler: Lineo 100 ve Lineo 125', 'Ölçüler: Lineo 150'])
    expect(panolar[0]?.style.gridColumn).toBe('span 2')
    fireEvent.click(within(panolar[1]!).getByRole('button', { name: 'A ölçüsü: çizimde göster' }))
    expect(panolar[1]!.querySelector('.kars-hr[data-on]')).not.toBeNull()
    expect(panolar[0]!.querySelector('.kars-hr[data-on]')).toBeNull()
  })

  it('dar tekil çizimde harfler gizlenir, yalnız seçilen görünür; ortak çizim etkilenmez', () => {
    olcuGozcusu(200, 150)
    ciz(UC, o)
    ac()
    const kutular = [...document.querySelectorAll('.kars-ciz')]
    expect(kutular.map((k) => k.hasAttribute('data-dar'))).toEqual([false, true])
  })

  it('çizimi kayıtlı olmayan model kendi sütununda durur ve kayıtlı ölçüsü yazılır', () => {
    ciz(DORT, { ...o, cizimsiz: [{ uye: 3, birim: 'mm', olculer: [{ harf: 'A', deger: '880' }] }] })
    ac()
    const pano = screen.getByRole('region', { name: 'Ölçüler: Lineo 200' })
    expect(pano.textContent).toContain('Bu modelin ölçü çizimi kayıtlı değil. A 880 mm')
  })
})

describe('tek çizim, bir modelin çizimi yok', () => {
  it('o modelin sütununda tek hücre bunu söyler', () => {
    ciz(UC, olcu([bolum('a', [0, 1], [{ harf: 'A', degerler: ['1', '2'] }, { harf: 'B', degerler: ['3', '4'] }])], { cizimsiz: [{ uye: 2, birim: 'mm', olculer: [] }] }))
    ac()
    const hucre = screen.getByText('Bu modelin ölçü çizimi kayıtlı değil.')
    expect(hucre.getAttribute('rowspan')).toBe('2')
    expect(harfSatiri('B').querySelectorAll('td')).toHaveLength(2)
  })
})

describe('hâl 5: farklı seriler', () => {
  it('her modelin kendi çizimi ve listesi yan yana; tek modelin ölçüsünde fark rozeti yok', () => {
    ciz(DORT, olcu(['a', 'b', 'c', 'd'].map((ad, i) => bolum(ad, [i], [{ harf: 'A', degerler: [String(700 + i)] }]))))
    ac()
    expect(document.querySelectorAll('.kars-pano')).toHaveLength(4)
    expect([...document.querySelectorAll('.kars-ciz img')].map((e) => e.getAttribute('src'))).toEqual(['a', 'b', 'c', 'd'].map(ADRES))
    expect(document.querySelector('.kars-panolar .kars-fark')).toBeNull()
  })
})

describe('telefon (375)', () => {
  const o = olcu([bolum('a', [0, 1], [{ harf: 'A', degerler: ['210', '230'] }])])

  it('ad sütunu yok: satır adı üstte, değerler altta; fotoğraf, SKU ve liste düğmesi çizilmez, kısa ad yazılır', () => {
    ciz([kolon('VRT-1', 'JET 20 · 1400 d/dk', { foto: 'https://medya.venthub.com.tr/urun/a.webp', liste: { ad: 'Teklif listesine ekle', listede: false, onClick: () => {} } }), IKI[1]!], undefined, { mobil: true })
    expect(document.querySelector('.kars-kart')?.hasAttribute('data-mobil')).toBe(true)
    expect(document.querySelectorAll('thead th')).toHaveLength(2)
    expect(document.querySelector('.kars-foto')).toBeNull()
    expect(screen.queryByText('VRT-1')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Teklif listesine ekle' })).toBeNull()
    expect(document.querySelector('.kars-madi')?.textContent?.replace(/\u00a0/g, ' ')).toBe('JET 20')
    expect(document.querySelector('.kars-msat-ad th')?.textContent).toContain('Debi · m³/h')
  })

  it('ölçü bölümü tablonun içinde tam genişlik açılır: çizim, altında harf listesi', () => {
    ciz(IKI, o, { mobil: true })
    ac()
    expect(document.querySelector('td.kars-omob')?.getAttribute('colspan')).toBe('2')
    const liste = screen.getByRole('table', { name: 'Ölçüler: Lineo 100 ve Lineo 125' })
    expect([...within(liste).getAllByRole('cell')].map((e) => e.textContent)).toEqual(['210', '230'])
  })
})
