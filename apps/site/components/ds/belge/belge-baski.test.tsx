// TSR-121: yazdırma yapısı ve sütun genişlikleri. jsdom yerleşim ölçmez; sayfa bölünmesi gerçek Chrome A4 PDF'iyle ölçülür,
// burada yalnız yapı ve kuralın varlığı korunur.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { BelgeBaslik } from './BelgeKabugu'
import { FiyatListesi } from './FiyatListesi'
import { belgeM } from './metin'
import { KalemTablosu } from './parcalar'
import { Proforma } from './Proforma'
import { TeklifV4, type TeklifV4Veri } from './TeklifV4'
import { KALEMLER, METIN, SATICI } from './ornek.fikstur'

afterEach(cleanup)

const M = belgeM(METIN)
const css = (dosya: string) => readFileSync(resolve(__dirname, '../../../styles', dosya), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

const VERI: TeklifV4Veri = {
  durum: 'gonderildi',
  no: 'TK-ORN-1',
  tarih: '2026-09-12',
  gecerlilik: '2026-09-26',
  para: 'TRY',
  satici: SATICI,
  alici: { unvan: 'Örnek Alıcı Ltd.', adres: 'Alıcı Adresi' },
  kalemler: KALEMLER,
}

describe('teklif v4 yazdırma yapısı', () => {
  it('yalnız antet tekrar eder: thead firma adı ve teklif numarası taşır, kalemler tbody\'dedir', () => {
    const { container } = render(<TeklifV4 veri={VERI} metin={METIN} />)
    const tablo = container.querySelector('.pt-baski-tablo')!
    const bas = tablo.querySelector(':scope > thead')!
    const govde = tablo.querySelector(':scope > tbody')!
    expect(bas.querySelector('.pt-antet')).not.toBeNull()
    expect(bas.textContent).toContain(SATICI.unvan!)
    expect(bas.textContent).toContain('TK-ORN-1')
    expect(bas.querySelector('.pt-kalem-tablo, .pt-adres-grid, .pt-toplam-tablo')).toBeNull()
    for (const sinif of ['.pt-adres-grid', '.pt-kalem-tablo', '.pt-toplam-tablo', '.pt-imza-satir-3']) expect(govde.querySelector(sinif), sinif).not.toBeNull()
    expect(tablo.querySelector(':scope > tfoot .pt-paraf-kutu')).not.toBeNull()
  })

  it('devam sayfalarında yazıcı güvenli kenarı 8 mm; sayfa kutusu yazdırmada blok; satır ve bloklar bölünmez', () => {
    const s = css('belge-teklif-v4.css')
    expect(s).toMatch(/@page vh-teklif\{[^}]*margin:\s*8mm 0;/)
    expect(s).toMatch(/\.pt-sayfa\{display:\s*block;[^}]*padding-top:\s*0;\s*padding-bottom:\s*0;/)
    expect(s).toMatch(/\.pt-kalem-tablo tr[^{]*\{break-inside:\s*avoid/)
  })
})

describe('akan belge sütunları', () => {
  it('kod ve para hücreleri bölünmez, dokuz sütunlu tabloda dolgu daralır', () => {
    const s = css('belge-cikti.css')
    expect(s).toMatch(/td\.vh-bc-kod \{[^}]*white-space: nowrap;/)
    expect(s).toMatch(/nth-child\(9\)[^{]*\{ padding-left: 4px/)
    expect(s).toMatch(/td\.vh-bc-toplam-hucre \{[^}]*nowrap/)
  })

  it('sık tablo eşit sütuna düşmez: table-layout fixed yok, başlık genişlikleri yüzde', () => {
    expect(css('belge-cikti.css')).not.toMatch(/vh-bc-sik \{[^}]*table-layout: fixed/)
    const { container } = render(
      <KalemTablosu sik ustBaslik="Fanlar" kolonlar={[{ ad: 'Kod', genislik: '17%' }, { ad: 'Ürün' }]} satirlar={[{ anahtar: 'a', hucreler: ['K', 'Ü'] }]} />,
    )
    expect([...container.querySelectorAll<HTMLElement>('thead tr:last-child th')].map((t) => t.style.width)).toEqual(['17%', ''])
  })

  it('toplam kutusu uzun tutarda büyür (sabit genişlik yok)', () => {
    const s = css('belge-cikti.css')
    for (const m of s.matchAll(/toplam-(?:kutu|genis)[^{,]*\{([^}]*)\}/g)) expect(m[1]).not.toMatch(/(^|[\s;])width:\s*\d+px/)
    expect(s).toMatch(/\.vh-bc-toplam-kutu \{[^}]*min-width: 300px/)
    // Yazıyla toplam bitişik tek sözcüktür; kırılamazsa e-faturada tablo kâğıdın dışına taşar.
    expect(s).toMatch(/\.vh-bc-toplam-sol \{[^}]*overflow-wrap: anywhere/)
  })
})

describe('teklif v4 sayfa numarası (TSR-128)', () => {
  const stil = (c: HTMLElement) => c.querySelector('style[data-pt-sayfa-etiket]')?.textContent ?? ''

  it('etiket sözlükten gelir: :root özelliği CSS dizesi olarak basılır (TR Sayfa, EN Page)', () => {
    const tr = render(<TeklifV4 veri={VERI} metin={METIN} />)
    expect(stil(tr.container)).toBe(':root{--pt-sayfa-etiket:"Sayfa"}')
    tr.unmount()
    const en = render(<TeklifV4 veri={VERI} metin={{ ...METIN, 'bg.sayfa-etiket': 'Page' }} dil="en" />)
    expect(stil(en.container)).toBe(':root{--pt-sayfa-etiket:"Page"}')
  })

  it('değer CSS dizesine kaçışlanır: tırnak, ters bölü, < ve satır sonu stil öğesinden çıkaramaz', () => {
    const { container } = render(<TeklifV4 veri={VERI} metin={{ ...METIN, 'bg.sayfa-etiket': 'a"b\\c</style><x>\nd' }} />)
    const t = stil(container)
    expect(t).not.toContain('<')
    expect(t).toBe(':root{--pt-sayfa-etiket:"a\\"b\\\\c\\3c /style>\\3c x> d"}')
  })

  it('CSS: @page vh-teklif alt-sol kutusu etiketi ve sayfa sayaçlarını basar, renk token', () => {
    const s = css('belge-teklif-v4.css')
    const kutu = /@page vh-teklif\{[^]*?@bottom-left\{([^}]*)\}/.exec(s)?.[1] ?? ''
    expect(kutu).toMatch(/content:\s*var\(--pt-sayfa-etiket\) "\s" counter\(page\) " \/ " counter\(pages\);/)
    expect(kutu).toMatch(/margin-left:\s*9\.5mm/)
    expect(kutu).not.toMatch(/#[0-9a-f]{3,6}/i)
  })
})

describe('fiyat listesi uzun kod (TSR-128)', () => {
  const KOD = 'ORNKNLFANSANTRIFUJYUKSEKBASINCEC400V3PH50HZ'
  const LISTE = { satici: SATICI, tarih: '2026-09-12', para: 'TRY', alici: { unvan: 'Örnek Alıcı' }, satirlar: [{ grup: 'G', tur: 'T', seri: 'S1', kod: KOD, ad: 'Fan', listeFiyati: 100, bayiFiyati: 70 }] }

  it('kod ve ad sütunu yalnız fiyat listesinde sarar: kod hücresi vh-bc-kod-sar (vh-bc-kod değil), ad hücresi vh-bc-ad-sar', () => {
    const { container } = render(<FiyatListesi veri={LISTE as never} metin={METIN} />)
    const hucreler = [...[...container.querySelectorAll('tbody td')].find((td) => td.textContent === KOD)!.parentElement!.querySelectorAll('td')]
    expect(hucreler[0]!.className).toContain('vh-bc-kod-sar')
    expect(hucreler[0]!.className).not.toMatch(/(^|\s)vh-bc-kod(\s|$)/)
    expect(hucreler[0]!.textContent).toBe(KOD)
    expect(hucreler[1]!.className).toContain('vh-bc-ad-sar')
  })

  it('başka belgelerin kod sütunu bölünmez kalır (vh-bc-kod, nowrap kuralı yerinde)', () => {
    const { container } = render(<Proforma veri={{ satici: SATICI, alici: { unvan: 'Örnek Alıcı' }, no: 'P1', siparisNo: 'S1', tarih: '2026-09-12', para: 'TRY', kalemler: KALEMLER } as never} metin={METIN} />)
    expect(container.querySelector('td.vh-bc-kod')).not.toBeNull()
    expect(container.querySelector('td.vh-bc-kod-sar')).toBeNull()
    expect(css('belge-cikti.css')).toMatch(/td\.vh-bc-kod \{[^}]*white-space: nowrap;/)
  })

  it('CSS: kod-sar hücresi satıra bölünür, uzun tek parça kodu kırar; kısa kod tireden bölünmesin diye en az 16ch; ad hücresi uzun sözcükte kırılır', () => {
    const s = css('belge-cikti.css')
    const kod = /td\.vh-bc-kod-sar \{([^}]*)\}/.exec(s)?.[1] ?? ''
    expect(kod).toMatch(/white-space:\s*normal;/)
    expect(kod).toMatch(/overflow-wrap:\s*anywhere;/)
    expect(kod).toMatch(/word-break:\s*break-word;/)
    expect(kod).toMatch(/min-width:\s*16ch;/)
    expect(s).toMatch(/td\.vh-bc-ad-sar \{[^}]*overflow-wrap:\s*anywhere;/)
  })
})

describe('belge başlığı', () => {
  it('tireli ad normal tireyle yazılır ve bölünmez (U+2011 yedek yazı tipine düşürür)', () => {
    const { container } = render(<BelgeBaslik satici={SATICI} baslik="Satış e-Faturası" M={M} />)
    const h1 = container.querySelector('h1')!
    expect(h1.textContent).toBe('Satış e-Faturası')
    expect([...h1.querySelectorAll('.vh-bc-bolunmez')].map((e) => e.textContent)).toEqual(['e-Faturası'])
    expect(css('belge-cikti.css')).toMatch(/\.vh-bc-bolunmez \{[^}]*white-space: nowrap/)
  })
})
