import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { olcuCizimiOku } from '@/lib/katalog/sayfa/olcu-cizimi'
import { bosBolumleriSuz } from './bos-bolum-gizle'
import { BolumSutunu } from './bolum-sutunu'
import { BolumYerTutucu } from './bolum-yer-tutucu'
import { SeriKesit } from './seri-kayit-bolumleri'
import { olcuSecimMetni, SeriOlcu, type SeriOlcuMetni } from './seri-olcu'

afterEach(cleanup)

/** Kabul turu D2 · seri sayfası TASARIM satırları: SR-32/G-1, SR-56…59, SR-74, SR-77, SR-83. */

describe('BolumSutunu (SR-32 / G-1)', () => {
  it('bölümleri tek sütunda toplar; 960 sınırı CSS değişkeninden ve yalnız 1280 px ve üstünde', () => {
    const { container } = render(
      <BolumSutunu>
        <section>a</section>
        <section>b</section>
      </BolumSutunu>,
    )
    const sutun = container.querySelector('[data-bolum-sutun]') as HTMLElement
    expect(sutun.querySelectorAll('section')).toHaveLength(2)
    expect(sutun.style.width).toBe('100%')
    const kural = container.querySelector('style')?.textContent ?? ''
    expect(kural).toContain('@media (min-width:1280px)')
    expect(kural).toContain('max-width:var(--bolum-sutun)')
    // Sınır satır içi değil: dar ekranda (1280 altı) sütun kap kadardır.
    expect(sutun.style.maxWidth).toBe('')
  })
})

describe('BolumYerTutucu baslikGovdede (SR-83)', () => {
  it('dolu gövde kendi başlığını taşıyorsa kap başlık çizmez; yer tutucuda başlık yerinde kalır', () => {
    const { container } = render(
      <BolumYerTutucu id="k-sss" baslik="Kap başlığı" baslikGovdede veriYok="veri yok">
        <h2>Gövdenin başlığı</h2>
      </BolumYerTutucu>,
    )
    expect(container.querySelectorAll('h2')).toHaveLength(1)
    expect(container.querySelector('h2')?.textContent).toBe('Gövdenin başlığı')
    cleanup()
    const bos = render(<BolumYerTutucu id="k-sss" baslik="Kap başlığı" baslikGovdede veriYok="veri yok" bosGizle={false} />)
    expect(bos.container.querySelector('h2')?.textContent).toBe('Kap başlığı')
    expect(bos.container.textContent).toContain('veri yok')
  })

  it('varsayılan: dolu gövdede de kap başlığı çizilir (öteki bölümler değişmez)', () => {
    const { container } = render(
      <BolumYerTutucu id="k-olculer" baslik="Ölçüler" veriYok="veri yok">
        <p>gövde</p>
      </BolumYerTutucu>,
    )
    expect(container.querySelector('h2')?.textContent).toBe('Ölçüler')
  })
})

describe('BolumYerTutucu bosGizle (URN-313)', () => {
  it('gizleme açık ve veri yok: hiçbir şey çizilmez (kimlik, başlık, "veri yok" metni yok)', () => {
    for (const bos of [undefined, null, false] as const) {
      const { container } = render(
        <BolumYerTutucu id="k-hangisi" baslik="Hangisi" veriYok="veri yok" bosGizle>
          {bos}
        </BolumYerTutucu>,
      )
      expect(container.innerHTML, String(bos)).toBe('')
      cleanup()
    }
  })

  it('gizleme açık ve veri var: bölüm bugünkü gibi çizilir', () => {
    const { container } = render(
      <BolumYerTutucu id="k-olculer" baslik="Ölçüler" veriYok="veri yok" bosGizle>
        <p>gövde</p>
      </BolumYerTutucu>,
    )
    expect(container.querySelector('#k-olculer h2')?.textContent).toBe('Ölçüler')
    expect(container.textContent).toContain('gövde')
    expect(container.querySelector('[data-yer-tutucu]')).toBeNull()
  })

  it('gizleme kapalı (önizleme): veri yokken yer tutucu çizilir', () => {
    const { container } = render(<BolumYerTutucu id="k-hangisi" baslik="Hangisi" veriYok="veri yok" bosGizle={false} />)
    expect(container.querySelector('section#k-hangisi[data-yer-tutucu]')).not.toBeNull()
    expect(container.textContent).toContain('veri yok')
  })

  it('bayrak verilmezse verisiz bölüm her kipte gizlenir (OPS 24 Aralık: önizleme şalteri kalktı); bosGizle={false} yer tutucuyu çizer', () => {
    for (const yayin of ['canli', '']) {
      vi.stubEnv('VENTHUB_YAYIN', yayin)
      expect(render(<BolumYerTutucu id="k-sss" baslik="SSS" veriYok="veri yok" />).container.innerHTML).toBe('')
      cleanup()
    }
    expect(render(<BolumYerTutucu id="k-sss" baslik="SSS" veriYok="veri yok" bosGizle={false} />).container.querySelector('[data-yer-tutucu]')).not.toBeNull()
    vi.unstubAllEnvs()
  })
})

describe('bosBolumleriSuz (URN-313)', () => {
  const CIPLER = [{ id: 'k-modeller' }, { id: 'k-hangisi' }, { id: 'k-sss' }]
  it('gizleme açıkken verisiz bölümün çipi düşer, sıra korunur; kapalıyken liste aynen kalır ve girdi değişmez', () => {
    const girdi = JSON.stringify(CIPLER)
    expect(bosBolumleriSuz(CIPLER, new Set(['k-hangisi']), true).map((c) => c.id)).toEqual(['k-modeller', 'k-sss'])
    expect(bosBolumleriSuz(CIPLER, new Set(['k-hangisi']), false).map((c) => c.id)).toEqual(['k-modeller', 'k-hangisi', 'k-sss'])
    expect(bosBolumleriSuz(CIPLER, new Set(), true)).toEqual(CIPLER)
    expect(JSON.stringify(CIPLER)).toBe(girdi)
  })
})

describe('SeriKesit (SR-56…59, SR-83)', () => {
  const KESIT = { gorsel: 'https://medya.example/yapi.png', alt: 'Kesit', isaretler: [{ x: 10, y: 20, ad: 'Motor yuvası' }] }
  const METIN: Record<string, string> = new Proxy({}, { get: (_h, ad) => (typeof ad === 'string' ? ad : undefined) })

  it('kesit AÇIK başlar: işaret listesi ilk çizimde görünür, ziyaretçi kapatabilir', () => {
    const { container } = render(<SeriKesit kesit={KESIT} metin={METIN} baslikYedek="Yapısı ve parçaları" />)
    const dugme = container.querySelector('button[aria-expanded]') as HTMLElement
    expect(dugme.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getAllByText('Motor yuvası').length).toBeGreaterThan(0)
    fireEvent.click(dugme)
    expect(dugme.getAttribute('aria-expanded')).toBe('false')
  })

  it('başlık: kayıttaki kesit başlığı, yoksa yedek; bölümde tek h2', () => {
    const { container } = render(<SeriKesit kesit={KESIT} metin={METIN} baslikYedek="Yapısı ve parçaları" />)
    expect(container.querySelectorAll('h2')).toHaveLength(1)
    expect(container.querySelector('h2')?.textContent).toBe('Yapısı ve parçaları')
    cleanup()
    const kayitli = render(<SeriKesit kesit={{ ...KESIT, baslik: 'Sessizliğin arkasındaki yapı' }} metin={METIN} baslikYedek="Yapısı ve parçaları" />)
    expect(kayitli.container.querySelector('h2')?.textContent).toBe('Sessizliğin arkasındaki yapı')
  })
})

const METIN_OLCU: SeriOlcuMetni = {
  harfler: 'Ölçü harfleri',
  not: 'Ölçüler mm.',
  veriYok: 'veri yok',
  secili: 'seçili',
  cizimAlt: 'Ölçü çizimi',
  konumYok: 'konum yok',
  cizimdeYok: 'çizimde yok',
  ipucu: 'Harfe basın: sütun ve çizimdeki etiket adı; modele basın: satır.',
  harfSec: 'Seçili harf {h} (çizimde "{c}")',
}

describe('olcuSecimMetni (SR-74)', () => {
  it('seçim yokken ipucu; ipucu metni verilmemişse satır yok', () => {
    expect(olcuSecimMetni({ harf: null, ad: null, deger: null, birim: 'mm', metin: METIN_OLCU })).toBe(METIN_OLCU.ipucu)
    expect(olcuSecimMetni({ harf: null, ad: null, deger: null, birim: 'mm', metin: { ...METIN_OLCU, ipucu: undefined } })).toBeNull()
  })

  it('yalnız model seçiliyse model adı; harf seçiliyse harf ve çizimdeki etiket ("ØD" → "Ø D")', () => {
    expect(olcuSecimMetni({ harf: null, ad: 'Lineo 100 Quiet', deger: null, birim: 'mm', metin: METIN_OLCU })).toBe('Lineo 100 Quiet')
    expect(olcuSecimMetni({ harf: 'ØD', ad: null, deger: null, birim: 'mm', metin: METIN_OLCU })).toBe('Seçili harf ØD (çizimde "Ø D")')
  })

  it('harf ve model birlikte: " · model adı: değer birim"; değer yoksa "veri yok"', () => {
    expect(olcuSecimMetni({ harf: 'A', ad: 'Lineo 100 Quiet', deger: '156', birim: 'mm', metin: METIN_OLCU })).toBe('Seçili harf A (çizimde "A") · Lineo 100 Quiet: 156 mm')
    expect(olcuSecimMetni({ harf: 'A', ad: 'Lineo 100 Quiet', deger: null, birim: 'mm', metin: METIN_OLCU })).toBe('Seçili harf A (çizimde "A") · Lineo 100 Quiet: veri yok')
  })
})

describe('SeriOlcu sütun başlığı (SR-77)', () => {
  const OLCU = olcuCizimiOku({
    harf: ['A'],
    olcu: { 'VRT-17160': { A: 156 }, 'VRT-17161': { A: 200 } },
    cizim: [{ gorsel: 'https://medya.example/olcu/a.png', modeller: [] }],
  })

  it('sütun başlığı modelin adıdır, kod altında durur; ipucu satırı tablonun üstünde', () => {
    if (OLCU === null) throw new Error('ham geçerli')
    render(<SeriOlcu olcu={OLCU} metin={METIN_OLCU} dil="tr" adlar={{ 'VRT-17160': 'Lineo 100 Quiet', 'VRT-17161': 'LINEO 125 QUIET' }} />)
    expect(screen.getByRole('button', { name: /Lineo 100 Quiet/ })).toBeTruthy()
    expect(screen.getByText('17160')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe(METIN_OLCU.ipucu)
  })

  it('modele basınca satır modelin adını yazar; ad verilmeyen çağrıda sütun başlığı koddur (eski davranış)', () => {
    if (OLCU === null) throw new Error('ham geçerli')
    render(<SeriOlcu olcu={OLCU} metin={METIN_OLCU} dil="tr" adlar={{ 'VRT-17160': 'Lineo 100 Quiet' }} />)
    fireEvent.click(screen.getByRole('button', { name: /Lineo 100 Quiet/ }))
    expect(screen.getByRole('status').textContent).toBe('Lineo 100 Quiet')
    cleanup()
    render(<SeriOlcu olcu={OLCU} metin={METIN_OLCU} dil="tr" />)
    expect(screen.getByRole('button', { name: /VRT-17160/ })).toBeTruthy()
  })
})
