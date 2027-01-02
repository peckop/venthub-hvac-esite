import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import { BOS_IHTIYAC } from './karsilastir-egri-bolumu'
import { KarsilastirGovdesi, type KarsilastirGovdesiProps, type KarsilastirMetin } from './karsilastir-govdesi'
import { karsilastirTabloMetni } from './karsilastir-metin'
import type { KarsilastirKolonu } from './karsilastir-tablo'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

const s: Readonly<Record<string, string>> = sozluk('tr')
/** TSR-165: KS-2…KS-17 ve KS-23 sunum gövdesi. Metinler prop'tan gelir; kabuk metni sahte, tablo metni gerçek sözlüktendir. */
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
  tablo: karsilastirTabloMetni((k) => s[k] ?? `⟦${k}⟧`),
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

const kolon = (sku: string, ad: string): KarsilastirKolonu => ({ sku, ad, kisa: ad, marka: 'Vortice', egrisiz: false, onKaldir: () => {} })
const tablo = {
  kolonlar: [kolon('A-1', 'Lineo A'), kolon('B-1', 'Lineo B')],
  satirlar: [{ grup: 'Performans', ad: 'Debi', birim: 'm³/h', degerler: ['260', '310'] }],
}

afterEach(cleanup)

describe('karşılaştır gövdesi: Yalnız farklar / Tüm satırlar seçicisi (KS-12)', () => {
  const karisik = {
    kolonlar: tablo.kolonlar,
    satirlar: [
      { grup: 'Performans', ad: 'Debi', birim: 'm³/h', degerler: ['260', '310'] },
      { grup: 'Elektrik', ad: 'Faz', degerler: ['Mono', 'Mono'] },
      { grup: 'Performans', ad: 'Ses', birim: 'dB(A)', degerler: ['30', '34'] },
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
    render(<KarsilastirGovdesi {...taban} modelSayisi={2} tablo={{ kolonlar: tablo.kolonlar, satirlar: [{ grup: 'Elektrik', ad: 'Faz', degerler: ['Mono', 'Mono'] }] }} farkYok />)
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

describe('karşılaştır gövdesi: eğri bölümü (KS-16, URN-447)', () => {
  it('2+ modelde tablonun altında çizilir; 1 modelde ve eğri verilmeyince çizilmez', () => {
    const egri = { durum: { durum: 'yukleniyor' as const }, onTekrar: () => {}, ihtiyac: BOS_IHTIYAC, onIhtiyac: () => {} }
    const { container, rerender } = render(<KarsilastirGovdesi {...taban} modelSayisi={2} tablo={tablo} egri={egri} />)
    const bolum = container.querySelector('[data-karsilastir="egri"]')
    expect(bolum).not.toBeNull()
    expect(screen.getByRole('table').compareDocumentPosition(bolum!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    rerender(<KarsilastirGovdesi {...taban} modelSayisi={1} tablo={tablo} egri={egri} />)
    expect(container.querySelector('[data-karsilastir="egri"]')).toBeNull()
    rerender(<KarsilastirGovdesi {...taban} modelSayisi={2} tablo={tablo} />)
    expect(container.querySelector('[data-karsilastir="egri"]')).toBeNull()
  })

  it('ortak çizimin farklı ölçüleri de sayılır: seçici tablo satırı + ölçü satırı toplamını yazar', () => {
    const olcu = {
      grup: 'Boyut ve ağırlık',
      sira: 1,
      cizimsiz: [],
      bolumler: [
        {
          cizimler: [{ src: 'https://medya.venthub.com.tr/olcu/a.png', konum: { A: [0.1, 0.2] as [number, number] }, ek: {} }],
          seriAdi: 'Lineo',
          birim: 'mm',
          uye: [0, 1],
          satirlar: [
            { harf: 'A', degerler: ['210', '230'] },
            { harf: 'B', degerler: ['5', '5'] },
          ],
        },
      ],
    }
    render(<KarsilastirGovdesi {...taban} modelSayisi={2} tablo={{ ...tablo, olcu }} />)
    expect(screen.getByText('Yalnız farklar (2)')).toBeTruthy()
    expect(screen.getByText('Tüm satırlar (3)')).toBeTruthy()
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
      { grup: 'Performans', ad: 'Debi', birim: 'm³/h', degerler: ['260', '310'] },
      { grup: 'Elektrik', ad: 'Faz', degerler: ['Mono', 'Mono'] },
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
