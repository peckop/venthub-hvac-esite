import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { egriGeometrisi } from './karsilastir-egri'
import { KarsilastirGovdesi, type KarsilastirGovdesiProps, type KarsilastirMetin } from './karsilastir-govdesi'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

/** TSR-165: KS-2…KS-17 ve KS-23 sunum gövdesi. Metinler sözlükten değil prop'tan gelir; burada sahte metin kullanılır. */
const metin: KarsilastirMetin = {
  baslikN: '{n} model karşılaştırılıyor',
  baslik: 'Karşılaştırma',
  alt: 'En çok 4 model, aynı kategoriden',
  geriDon: 'Geri dön',
  secimiTemizle: 'Seçimi temizle',
  yalnizFark: 'Yalnız farklar ({n})',
  tumSatir: 'Tüm satırlar ({n})',
  farkYok: 'Seçilen modellerin kayıtlı değerleri aynı',
  birModelDahaSecin: 'Bir model daha seçin',
  modelSecilmedi: 'Karşılaştırılacak model seçilmedi',
  bosMetin: 'Model satırlarındaki kutuyu işaretleyin',
  egriBaslik: 'Debi–basınç eğrileri',
  egriNot: 'Eğriler üretici verisidir',
  egriXAd: 'Debi (m³/h)',
  egriYAd: 'Basınç (Pa)',
  anasayfa: 'Ana sayfa',
  serit: { 'tx.e_konumN': 'Konum', 'ds.konum-gizli-seviyeler': 'Gizli seviyeler', 'ds.bolumler': 'Bölümler', 'ds.diger-n': 'Diğer ({n})' },
}

const taban: KarsilastirGovdesiProps = {
  dil: 'TR',
  mobil: false,
  modelSayisi: 0,
  anasayfaHref: '/tr',
  metin,
  onGeri: () => {},
  urunlereGit: { etiket: 'Ürün gruplarına göz atın →', href: '/tr/urunler' },
}

const tablo = {
  kolonlar: [
    { marka: 'Vortice', kisa: 'Lineo A', kod: 'A-1' },
    { marka: 'Vortice', kisa: 'Lineo B', kod: 'B-1' },
  ],
  satirlar: [{ ad: 'Debi', birim: 'm³/h', degerler: ['260', '310'] }],
}

afterEach(cleanup)

describe('karşılaştır gövdesi: Yalnız farklar / Tüm satırlar seçicisi (KS-12)', () => {
  const karisik = {
    kolonlar: tablo.kolonlar,
    satirlar: [
      { ad: 'Debi', birim: 'm³/h', degerler: ['260', '310'] },
      { ad: 'Faz', degerler: ['Mono', 'Mono'] },
      { ad: 'Ses', birim: 'dB(A)', degerler: ['30', '34'] },
    ],
  }

  it('bazı satırlar farklıysa seçici çizilir; varsayılan yalnız farklar (2/3), Tüm satırlar hepsini getirir', () => {
    render(<KarsilastirGovdesi {...taban} modelSayisi={2} tablo={karisik} onTemizle={() => {}} />)
    expect(screen.getByText('Yalnız farklar (2)')).toBeTruthy()
    expect(screen.getByText('Tüm satırlar (3)')).toBeTruthy()
    expect(document.body.textContent).toContain('Debi')
    expect(document.body.textContent).toContain('Ses')
    expect(document.body.textContent).not.toContain('Faz')
    fireEvent.click(screen.getByText('Tüm satırlar (3)'))
    expect(document.body.textContent).toContain('Faz')
    fireEvent.click(screen.getByText('Yalnız farklar (2)'))
    expect(document.body.textContent).not.toContain('Faz')
  })

  it('hepsi farklıysa ya da hiçbiri farklı değilse seçici yoktur (prototip farkTikVar)', () => {
    render(<KarsilastirGovdesi {...taban} modelSayisi={2} tablo={tablo} />)
    expect(screen.queryByText(/Yalnız farklar/)).toBeNull()
    cleanup()
    render(<KarsilastirGovdesi {...taban} modelSayisi={2} tablo={{ kolonlar: tablo.kolonlar, satirlar: [{ ad: 'Faz', degerler: ['Mono', 'Mono'] }] }} farkYok />)
    expect(screen.queryByText(/Yalnız farklar/)).toBeNull()
    expect(document.body.textContent).toContain('Faz')
  })
})

describe('karşılaştır gövdesi: durumlar', () => {
  it('0 model: bilgi kutusu ve Ürünlere git; tablo, öneri, Seriye dön, Seçimi temizle yok', () => {
    render(<KarsilastirGovdesi {...taban} seriyeDon={{ etiket: '← Seri', href: '/tr/s' }} onTemizle={() => {}} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Karşılaştırma')
    expect(screen.getByRole('status').textContent).toContain('Karşılaştırılacak model seçilmedi')
    expect(screen.getByRole('link', { name: 'Ürün gruplarına göz atın →' }).getAttribute('href')).toBe('/tr/urunler')
    expect(screen.queryByRole('link', { name: '← Seri' })).toBeNull()
    expect(screen.queryByText('Seçimi temizle')).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('URN-396: "Ürün gruplarına göz atın" kutusu dokunma hedefidir (min yükseklik 44 px, DS Button baglanti), görünmez katman yok', () => {
    render(<KarsilastirGovdesi {...taban} />)
    const baglanti = screen.getByRole('link', { name: 'Ürün gruplarına göz atın →' })
    expect(baglanti.style.minHeight).toBe('var(--hedef-min)')
    expect(baglanti.style.textDecoration).toBe('underline')
    expect(baglanti.querySelector('[data-karsilastir="urunlere-git-dokunma"]')).toBeNull()
    expect(baglanti.parentElement!.style.minHeight).toBe('var(--hedef-min)')
  })

  it('1 model: Bir model daha seçin, öneri düğmesi tıklanınca çağrılır, Seriye dön ve Ürünlere git yan yana', () => {
    const ekle = vi.fn()
    render(
      <KarsilastirGovdesi
        {...taban}
        modelSayisi={1}
        oneri={{ baslik: 'Aynı seriden ekleyin', secenekler: [{ etiket: '+ Lineo B · 310 m³/h', onClick: ekle }] }}
        seriyeDon={{ etiket: '← Lineo', href: '/tr/lineo' }}
      />,
    )
    expect(screen.getByRole('status').textContent).toContain('Bir model daha seçin')
    expect(screen.getByText('Aynı seriden ekleyin')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '+ Lineo B · 310 m³/h' }))
    expect(ekle).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('link', { name: '← Lineo' }).getAttribute('href')).toBe('/tr/lineo')
    expect(screen.getByRole('link', { name: 'Ürün gruplarına göz atın →' })).toBeTruthy()
  })

  it('1 model, öneri boş: öneri başlığı çizilmez', () => {
    render(<KarsilastirGovdesi {...taban} modelSayisi={1} oneri={{ baslik: 'Aynı seriden ekleyin', secenekler: [] }} />)
    expect(screen.queryByText('Aynı seriden ekleyin')).toBeNull()
  })

  it('2+ model: başlık "n model", tablo, Seçimi temizle çağrılır, Geri dön çağrılır, bilgi kutusu yok', () => {
    const geri = vi.fn()
    const temizle = vi.fn()
    render(<KarsilastirGovdesi {...taban} modelSayisi={2} tablo={tablo} onGeri={geri} onTemizle={temizle} grup={{ ad: 'Fanlar', href: '/tr/fanlar' }} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('2 model karşılaştırılıyor')
    expect(screen.getByRole('table')).toBeTruthy()
    expect(screen.queryByText('Karşılaştırılacak model seçilmedi')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Seçimi temizle' }))
    fireEvent.click(screen.getByRole('button', { name: 'Geri dön' }))
    expect(temizle).toHaveBeenCalledTimes(1)
    expect(geri).toHaveBeenCalledTimes(1)
    expect(screen.getAllByText('Fanlar').length).toBeGreaterThan(0)
  })

  it('fark yok: durum iletisi yalnız farkYok iken çizilir', () => {
    const { rerender } = render(<KarsilastirGovdesi {...taban} modelSayisi={2} tablo={tablo} />)
    expect(screen.queryByText('Seçilen modellerin kayıtlı değerleri aynı')).toBeNull()
    rerender(<KarsilastirGovdesi {...taban} modelSayisi={2} tablo={tablo} farkYok />)
    expect(screen.getByText('Seçilen modellerin kayıtlı değerleri aynı').getAttribute('role')).toBe('status')
  })

  it('2+ model ama tablo verisi yok: tablo ve kontrol satırı çizilmez', () => {
    render(<KarsilastirGovdesi {...taban} modelSayisi={2} onTemizle={() => {}} />)
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByText('Seçimi temizle')).toBeNull()
  })

  it('sayfa sonu: sonraki verilirse "Sırada ne var" bandı çizilir, verilmezse yok', () => {
    const { rerender } = render(<KarsilastirGovdesi {...taban} modelSayisi={2} tablo={tablo} />)
    expect(screen.queryByText('Sırada ne var?')).toBeNull()
    rerender(
      <KarsilastirGovdesi
        {...taban}
        modelSayisi={2}
        tablo={tablo}
        sonraki={{ baslik: 'Sırada ne var?', durum: 'Durum', basaDon: 'Başa dön', satirBaslik: 'Satırlar', satirlar: [], eylemler: [{ ad: 'Teklif iste', href: '/tr/teklif-iste' }] }}
      />,
    )
    expect(screen.getByText('Sırada ne var?')).toBeTruthy()
  })
})

describe('karşılaştır gövdesi: eğri bölümü (KS-16)', () => {
  const egri = (ad: string, ...n: Array<[number, number]>) => ({ ad, noktalar: n })
  it('2 modelde 2+ noktalı eğri varsa bölüm, 2 polyline ve 2 ad çizilir', () => {
    render(
      <KarsilastirGovdesi
        {...taban}
        modelSayisi={2}
        tablo={tablo}
        egriler={[egri('Lineo A', [0, 200], [100, 100]), egri('Lineo B', [0, 250], [120, 90])]}
      />,
    )
    expect(screen.getByRole('img', { name: 'Debi–basınç eğrileri' }).querySelectorAll('polyline')).toHaveLength(2)
    expect(screen.getAllByText('Lineo A').length).toBeGreaterThan(1)
    expect(screen.getAllByText('Lineo B').length).toBeGreaterThan(1)
  })

  it('tek modelin eğrisi varsa bölüm çizilmez (uydurma eğri yok)', () => {
    render(<KarsilastirGovdesi {...taban} modelSayisi={2} tablo={tablo} egriler={[egri('Lineo A', [0, 200], [100, 100]), egri('Lineo B', [5, 5])]} />)
    expect(screen.queryByRole('img', { name: 'Debi–basınç eğrileri' })).toBeNull()
  })
})

describe('eğri geometrisi', () => {
  const sayi = (n: number) => String(n)
  it('en az iki eğri ister; 2 noktadan az olanı sayılmaz', () => {
    expect(egriGeometrisi([{ ad: 'A', noktalar: [[0, 1]] }, { ad: 'B', noktalar: [[0, 1], [1, 2]] }], sayi)).toBeNull()
    expect(egriGeometrisi([], sayi)).toBeNull()
  })

  it('x ekseni 56-502, ilk nokta sol kenarda, son nokta sağ kenarda; y üstü 14 + 1/1,08 oranı', () => {
    const g = egriGeometrisi(
      [
        { ad: 'A', noktalar: [[0, 100], [200, 0]] },
        { ad: 'B', noktalar: [[0, 54], [200, 27]] },
      ],
      sayi,
    )
    expect(g).not.toBeNull()
    const a = g!.seriler[0]!
    expect(a.nokta.split(' ')[0]!.split(',')[0]).toBe('56.0')
    expect(a.nokta.split(' ')[1]!.split(',')[0]).toBe('502.0')
    // y1 = 100 * 1,08 = 108; Y(100) = 14 + (1 - 100/108) * 194 = 28.4
    expect(a.nokta.split(' ')[0]!.split(',')[1]).toBe('28.4')
    expect(g!.xIsaretleri.map((t) => t.yazi)).toEqual(['0', '50', '100', '150', '200'])
    expect(g!.yIsaretleri.map((t) => t.yazi)).toEqual(['0', '54', '108'])
    expect(g!.seriler.map((s) => s.cizgi)).toEqual([3, 2])
    expect(g!.seriler.map((s) => s.kesik)).toEqual([undefined, '7 4'])
  })
})

describe('karşılaştır gövdesi: telefonda üst boşluk (kabul turu A, +9 px)', () => {
  const ilkCocuk = (c: HTMLElement) => c.querySelector('main > div > div')?.firstElementChild ?? null

  it('telefonda çizilmeyen şeridin sarmalayıcısı yok: ilk çocuk bölümün kendisi; masaüstünde sarmalayıcı kalır', () => {
    const tel = render(<KarsilastirGovdesi {...taban} mobil />)
    expect(ilkCocuk(tel.container)?.tagName).toBe('SECTION')
    cleanup()
    const masa = render(<KarsilastirGovdesi {...taban} />)
    expect(ilkCocuk(masa.container)?.tagName).toBe('DIV')
  })

  it('KS-17: "Sırada ne var?" 1200 sütununa girmez, sayfa içeriği kadar tam genişliktedir (prototip x=40, 1286 px)', () => {
    const sonraki = { baslik: 'Sırada ne var?', durum: 'Durum', basaDon: 'Başa dön', satirBaslik: 'Satırlar', satirlar: [], eylemler: [{ ad: 'Teklif iste', href: '/tr/teklif-iste' }] }
    const { container } = render(<KarsilastirGovdesi {...taban} sonraki={sonraki} />)
    const sarmal = container.querySelector('main > div > div')?.lastElementChild as HTMLElement | null
    expect(sarmal?.textContent).toContain('Sırada ne var?')
    expect(sarmal?.style.maxWidth).toBe('')
    expect(sarmal?.style.width).toBe('100%')
    const bolum = container.querySelector('main section')
    expect((bolum as HTMLElement | null)?.style.maxWidth).toBe('1200px')
  })
})

describe('karşılaştır gövdesi: ölçü kuralları (URN-410 ek, prototip Karsilastir.dc.html:19)', () => {
  it('1604: kök kutu `--icerik-max` ile ortalanır (1509 yerine 1440, x=74)', () => {
    const { container } = render(<KarsilastirGovdesi {...taban} />)
    const kutu = container.querySelector('main > div')
    expect(kutu?.className).toContain('mx-auto')
    expect(kutu?.className).toContain('max-w-icerik')
  })

  it('masaüstünde şerit sarmalayıcısı sonrası bölüm 20 px (kapak-ust) aşağıdadır: kök boşluk 22, sarmalayıcı alt payı -2', () => {
    const { container } = render(<KarsilastirGovdesi {...taban} />)
    const sarmal = container.querySelector('main > div > div')?.firstElementChild as HTMLElement | null
    expect(sarmal?.style.marginBottom).toBe('calc(var(--kapak-ust) - var(--bosluk-22))')
  })

  it('telefonda kökün alt dolgusu 26 px (altbilgi ↔ prototip 624 ↔ 650), masaüstünde 44', () => {
    const tel = render(<KarsilastirGovdesi {...taban} mobil />)
    expect((tel.container.querySelector('main > div > div') as HTMLElement | null)?.style.paddingBottom).toBe('var(--bosluk-26)')
    cleanup()
    const masa = render(<KarsilastirGovdesi {...taban} />)
    expect((masa.container.querySelector('main > div > div') as HTMLElement | null)?.style.paddingBottom).toBe('var(--bosluk-44)')
  })
})

describe('karşılaştır gövdesi: panel (katman) kipi (URN-327, KP-8, KP-9, KP-14, KP-19)', () => {
  const sonraki = { baslik: 'Sırada ne var?', durum: '', basaDon: 'Başa dön', satirBaslik: '', satirlar: [], eylemler: [{ ad: 'Ürünler', href: '/tr/urunler' }] }
  const karisik = {
    kolonlar: tablo.kolonlar,
    satirlar: [
      { ad: 'Debi', birim: 'm³/h', degerler: ['260', '310'] },
      { ad: 'Faz', degerler: ['Mono', 'Mono'] },
    ],
  }

  it('sayfa kabuğu çizilmez: <main>, konum şeridi, sayfa başlığı ve "Geri dön" yok; tablo ve "Sırada ne var" durur', () => {
    const { container } = render(<KarsilastirGovdesi {...taban} katman modelSayisi={2} tablo={karisik} sonraki={sonraki} onTemizle={() => {}} />)
    expect(container.querySelector('main')).toBeNull()
    expect(container.querySelector('[data-katman]')).not.toBeNull()
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(screen.queryByText('Geri dön')).toBeNull()
    expect(screen.queryByText('Ana sayfa')).toBeNull()
    expect(container.textContent).toContain('Debi')
    expect(container.textContent).toContain('Sırada ne var?')
  })

  it('açılış sekmesi "Yalnız farklar" (KP-10); masaüstünde "Seçimi temizle" gövdede durur', () => {
    render(<KarsilastirGovdesi {...taban} katman modelSayisi={2} tablo={karisik} onTemizle={() => {}} />)
    expect(screen.getByText('Yalnız farklar (1)').closest('[role=tab]')?.getAttribute('aria-selected')).toBe('true')
    expect(document.body.textContent).not.toContain('Faz')
    expect(screen.getByText('Seçimi temizle')).toBeTruthy()
  })

  it('telefonda "Seçimi temizle" gövdede yok (panelin alt çubuğunda "Temizle" vardır, KP-19); sekmeler durur', () => {
    render(<KarsilastirGovdesi {...taban} katman mobil modelSayisi={2} tablo={karisik} onTemizle={() => {}} />)
    expect(screen.queryByText('Seçimi temizle')).toBeNull()
    expect(screen.getByText('Yalnız farklar (1)')).toBeTruthy()
  })

  it('1 modelde "Bir model daha seçin" + öneri + seriye dön çizilir (KP-13)', () => {
    const sec = vi.fn()
    render(
      <KarsilastirGovdesi
        {...taban}
        katman
        modelSayisi={1}
        seriyeDon={{ etiket: '← Lineo serisi', href: '/tr/urunler/lineo' }}
        oneri={{ baslik: 'Lineo A ile aynı seriden bir model seçin:', secenekler: [{ etiket: '+ Lineo B', onClick: sec }] }}
      />,
    )
    expect(screen.getByText('Bir model daha seçin')).toBeTruthy()
    fireEvent.click(screen.getByText('+ Lineo B'))
    expect(sec).toHaveBeenCalledTimes(1)
    expect(screen.getByText('← Lineo serisi').closest('a')?.getAttribute('href')).toBe('/tr/urunler/lineo')
  })
})
