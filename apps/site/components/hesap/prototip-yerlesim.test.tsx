import { readFileSync } from 'node:fs'
import path from 'node:path'

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { hesapMetniDilden } from './dilden-metin'
import { IadeServis } from './iade-servis'
import { Siparisler } from './siparisler'
import { TekrarEkle } from './tekrar-ekle'

/**
 * Hesabım prototip yerleşimi (STS-58 tasarım kabul satırları 2, 4, 5, 6, 8, 9, 12). Beklenen değerler prototipten (Hesap.dc.html ve hesap-isv.css, `.vh-kalip.pt-isv`)
 * elle yazılmıştır; stil dosyası kaynak olarak okunur (jsdom yerleşim hesaplamaz).
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }))

const metin = hesapMetniDilden('tr')
const T = (a: string): string => metin[a] ?? `⟦${a}⟧`
const css = readFileSync(path.join(process.cwd(), 'app', '[lang]', '(vitrin)', 'hesap', 'hesap.css'), 'utf8').replace(/\r\n/g, '\n')
const sayfa = readFileSync(path.join(process.cwd(), 'components', 'hesap', 'hesap-sayfasi.tsx'), 'utf8').replace(/\r\n/g, '\n')

afterEach(cleanup)

describe('satır 5 ve 12: içerik sütunu ve üst hiza', () => {
  it('yerleşim prototipin esnek satırıdır: menü 260 temelli (en çok 320), içerik 520 temelli ve baskın (999), aralık 28; 808 altında sarılır', () => {
    expect(css).toMatch(/\[data-hesap-yerlesim\] \{\n\s*display: flex;\n\s*flex-wrap: wrap;\n\s*align-items: flex-start;\n\s*gap: var\(--bosluk-28\);/)
    expect(css).toMatch(/\[data-hesap-menu\] \{\n\s*flex: 1 1 260px;\n\s*max-width: 320px;/)
    expect(css).toMatch(/\[data-hesap-icerik\] \{\n\s*flex: 999 1 520px;/)
  })

  it('dış kap: yan dolgu max(--space-page, (100% - --icerik-max) / 2), telefonda 16; satır kabı inline dolgu koymaz (CSS kuralını ezmesin); üst dolgu 28; main data-hesap-kap taşır', () => {
    const kap = sayfa.slice(sayfa.indexOf('const KAP_STILI'), sayfa.indexOf('} as const', sayfa.indexOf('const KAP_STILI')))
    expect(kap).not.toMatch(/maxWidth/)
    expect(kap).not.toMatch(/padding:/)
    expect(kap).not.toMatch(/paddingTop/)
    expect(css).toMatch(/padding-top: var\(--bosluk-16\);/)
    expect(css).toMatch(/padding-top: calc\(var\(--bosluk-8\) \+ var\(--kapak-ust\)\);/)
    expect(css).toMatch(/\[data-hesap-konum\] \{\n\s*display: none;/)
    expect((sayfa.match(/<main id="icerik" data-hesap-kap="" style=\{KAP_STILI\}>/g) ?? []).length).toBe(2)
    expect(css).toMatch(/\[data-hesap-kap\] \{\n\s*padding-inline: max\(var\(--space-page\), calc\(\(100% - var\(--icerik-max\)\) \/ 2\)\);/)
    expect(css).toMatch(/@media \(max-width: 767px\) \{\n\s*\[data-hesap-kap\] \{\n\s*padding-inline: var\(--bosluk-16\);/)
  })
})

describe('satır 2 ve 4: Siparişlerim gövde hizası ve eylem aralığı', () => {
  it('açık gövde başlık sütununa hizalıdır (46 + DS 6 = 52)', () => {
    render(
      <Siparisler
        metin={metin}
        dil="tr"
        siparisler={{
          tur: 'tamam',
          toplam: 1,
          siparisler: [{ id: 'o-1', order_number: 'W-1', status: 'confirmed', payment_status: 'paid', total_amount: 10, currency: 'TRY', tracking_number: null, tracking_url: null, kargo_firmasi: null, adres: null, created_at: '2026-12-20T10:00:00Z', kalemler: [] }],
        }}
        urunlerHref={null}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: /W-1/ }))
    const detay = document.querySelector('[data-siparis-detay]') as HTMLElement
    expect(detay.style.paddingLeft).toBe('calc(var(--bosluk-48) - var(--bosluk-2))')
  })

  it('"Tekrar sepete ekle" yanındaki boş durum bölgesi akış dışıdır (flex aralığını ikiye katlamaz); dolunca satıra girer', () => {
    const { container } = render(<TekrarEkle metin={metin} ogeler={[{ sku: 'A-1', adlar: { tr: 'Örnek', en: 'Sample' }, adet: 1 }]} />)
    const bolge = container.querySelector('[role="status"]') as HTMLElement
    expect(bolge.style.position).toBe('absolute')
    fireEvent.click(screen.getByRole('button', { name: T('hf.tekrar') }))
    expect((container.querySelector('[role="status"]') as HTMLElement).style.position).toBe('')
  })
})

describe('satır 6, 8, 9: İade ve servis kalıbı', () => {
  const ciz = () => render(<IadeServis metin={metin} karsilama="Merhaba" dil="tr" adresler={[]} iadeler={[]} siparisler={[]} />)

  it('üst blok: iki başlatma düğmesi DS Button (İade başlat çerçeveli, Servis talebi aç ana; köşe ve ölçü bileşende); özet dört kutu, etiket solda sayı sağda (köşe --radius-kart)', () => {
    ciz()
    const iade = document.querySelector('[data-isv-ust] [data-isv-iade-btn]') as HTMLElement
    const servis = document.querySelector('[data-isv-ust] [data-isv-servis-btn]') as HTMLElement
    expect(iade).not.toBeNull()
    expect(servis).not.toBeNull()
    // DS Button çıkarttığı ortak köşe (oval) ve türüne göre dolgu: çerçeveli = açık zemin + petrol çerçeve, ana = dolu kiremit. Çıplak <button> değil.
    expect(iade.style.borderRadius).toBe('var(--radius-dugme)')
    expect(servis.style.borderRadius).toBe('var(--radius-dugme)')
    expect(iade.style.border).toMatch(/1\.5px solid/)
    expect(servis.style.background).toMatch(/action-terracotta-deep/)
    expect(css).not.toMatch(/\[data-isv-iade-btn\]/)
    expect(css).not.toMatch(/\[data-isv-servis-btn\]/)
    expect(document.querySelectorAll('[data-isv-ozet-kutu]')).toHaveLength(4)
    for (const kutu of Array.from(document.querySelectorAll('[data-isv-ozet-kutu]'))) {
      expect(kutu.children[0]?.hasAttribute('data-isv-ozet-etiket')).toBe(true)
      expect(kutu.children[1]?.hasAttribute('data-isv-ozet-deger')).toBe(true)
    }
    expect(css).toMatch(/\[data-isv-ozet-kutu\] \{[^}]*border-radius: var\(--radius-kart\);/)
  })

  it('sekme satırı: dört DS çip (oval, sekme anlamı korunur), seçili olan dolu petrol (DS Chip, aria-selected); çipin stili hesap.css\'te değil bileşendedir', () => {
    ciz()
    const sekmeler = Array.from(document.querySelectorAll<HTMLElement>('[data-isv-sekme]'))
    expect(sekmeler).toHaveLength(4)
    expect(sekmeler.map((s) => s.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false', 'false'])
    expect(sekmeler.every((s) => s.getAttribute('data-etkin') === 'cip' && s.style.borderRadius === 'var(--radius-dugme)')).toBe(true)
    expect(sekmeler[0]?.style.background).toMatch(/primary-navy/)
    expect(css).not.toMatch(/\[data-isv-sekme\] \{/)
    expect(css).toMatch(/\[data-isv-sekmeler\] \{\n\s*display: flex;\n\s*flex-wrap: wrap;/)
  })

  it('garanti kutusu: köşe --radius-kart, başlık bandı en az 36, boş yazı kutu içinde', () => {
    ciz()
    fireEvent.click(document.querySelectorAll('[data-isv-sekme]')[3] as HTMLElement)
    const kutu = document.querySelector('[data-isv-kutu]') as HTMLElement
    expect(kutu.querySelector('[data-isv-kutu-ust]')).not.toBeNull()
    expect(kutu.querySelector('[data-isv-bos]')).not.toBeNull()
    expect(css).toMatch(/\[data-isv-kutu\] \{[^}]*border-radius: var\(--radius-kart\);/)
    expect(css).toMatch(/\[data-isv-kutu-ust\] \{[^}]*min-height: var\(--bosluk-36\);/)
  })
  it('375: menü prototipteki gibi en çok 320 px; telefonda genişlik kuralı yok (karar 2 kalktı)', () => {
    expect(css).not.toMatch(/\[data-hesap-menu\] \{[^}]*max-width: none/)
    expect(css).not.toMatch(/onaylı karar 2/)
  })

  it('fatura türü ve kişi rolü seçicileri kip görünüşünde form yanıtıdır (Segmented yanit): tur=secim yok, radiogroup/radio, ✓ işareti yok', () => {
    for (const dosya of ['fatura-profili-formu.tsx', 'bayi-ekranlari.tsx']) {
      const kaynak = readFileSync(path.join(__dirname, dosya), 'utf8')
      expect(kaynak, dosya).toMatch(/<Segmented\s+yanit\s/)
      expect(kaynak, dosya).not.toMatch(/tur="secim"/)
    }
  })

  it('768: prototipteki esnek satır (menü 260/en çok 320, içerik 520 temelli ve 999 esneme, aralık 28, sarılır): 688 px kapta 260+28+520=808 sığmaz, içerik tam genişlik', () => {
    expect(css).toMatch(/\[data-hesap-yerlesim\] \{[^}]*flex-wrap: wrap;[^}]*gap: var\(--bosluk-28\);/)
    expect(css).toMatch(/\[data-hesap-menu\] \{[^}]*flex: 1 1 260px;[^}]*max-width: 320px;/)
    expect(css).toMatch(/\[data-hesap-icerik\] \{[^}]*flex: 999 1 520px;/)
    expect(260 + 28 + 520).toBeGreaterThan(768 - 2 * 40)
  })

  it('iade ve servis kalıbı yazısı body-small (15): boş yazı da kalıbın içinde, kendi yazı boyunu vermez', () => {
    expect(css).toMatch(/\[data-isv-kalip\] \{[^}]*font-size: var\(--size-body-small\);/)
    expect(css).not.toMatch(/\[data-isv-bos\] \{[^}]*font-size/)
  })
})

describe('Tasarım #4059: kenar çubuğu adı ve Bilgilerim yıldızı', () => {
  const menu = readFileSync(path.join(process.cwd(), 'components', 'hesap', 'hesap-menusu.tsx'), 'utf8').replace(/\r\n/g, '\n')
  const fatura = readFileSync(path.join(process.cwd(), 'components', 'hesap', 'fatura-profili-formu.tsx'), 'utf8').replace(/\r\n/g, '\n')

  it('kullanıcı adı prototipteki gibi span, 700, text-strong (rgb(16,36,46)); strong değil', () => {
    expect(menu).toMatch(/<span data-hesap-ad="">\{ad\}<\/span>/)
    expect(menu).not.toMatch(/<strong data-hesap-ad/)
    expect(css).toMatch(/\[data-hesap-ad\] \{[^}]*font-weight: 700;[^}]*color: hsl\(var\(--text-strong\)\);/)
  })

  it('Bilgilerim fatura formunda görsel zorunlu yıldızı gizlenir (yalnız bu form); zorunluluk required ve aria-required ile kalır', () => {
    expect(fatura).toMatch(/<form ref=\{formRef\} data-hesap-fatura-form=""/)
    expect(css).toMatch(/\[data-hesap-fatura-form\] label span\[aria-hidden="true"\]\[style\*="--field-required"\] \{\s*display: none;/)
    expect((fatura.match(/\n\s*zorunlu\n/g) ?? []).length).toBe(4)
  })
})

describe('Tasarım #4059: sipariş numarası düz yazı, adres kartı başlığı 16/600', () => {
  const sip = readFileSync(path.join(process.cwd(), 'components', 'hesap', 'siparisler.tsx'), 'utf8').replace(/\r\n/g, '\n')
  const adres = readFileSync(path.join(process.cwd(), 'components', 'hesap', 'adres-defteri.tsx'), 'utf8').replace(/\r\n/g, '\n')
  const rozet = /const ROZET: React\.CSSProperties = \{[^}]*\}/.exec(sip)?.[0] ?? ''

  it('sipariş numarası kenarlıksız düz yazı: tek satır, primary-navy, caption boyu; çerçeve, yarıçap ve iç boşluk yok', () => {
    expect(rozet).not.toBe('')
    expect(rozet).toMatch(/color: 'hsl\(var\(--primary-navy\)\)'/)
    expect(rozet).toMatch(/fontSize: 'var\(--size-caption\)'/)
    expect(rozet).toMatch(/whiteSpace: 'nowrap'/)
    expect(rozet).not.toMatch(/border|padding/)
  })

  it('adres kartı başlığı h2 gövde boyu (16) ve 600', () => {
    expect(adres).toMatch(/<h2 style=\{\{ margin: 0, fontSize: 'var\(--size-body\)', fontWeight: 600 \}\}>\{adi\}<\/h2>/)
  })
})
