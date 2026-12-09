import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import autoTable from 'jspdf-autotable'
import { afterEach,beforeEach, describe, expect, it, vi } from 'vitest'

import type { Product } from '@/types/ui-models'

import { generateProductDatasheet } from '../pdfGenerator'

// Mock jsPDF class
const mockSetFont = vi.fn()
const mockSetFontSize = vi.fn()
const mockText = vi.fn()
const mockSave = vi.fn()
const mockAddFileToVFS = vi.fn()
const mockAddFont = vi.fn()
const mockSplitTextToSize = vi.fn().mockImplementation((text: string) => [text])

vi.mock('jspdf', () => {
  return {
    jsPDF: class {
      internal = {
        pageSize: {
          getWidth: () => 210,
          getHeight: () => 297,
        },
      }
      setFont = mockSetFont
      setFontSize = mockSetFontSize
      setFillColor = vi.fn()
      rect = vi.fn()
      roundedRect = vi.fn()
      setTextColor = vi.fn()
      text = mockText
      setDrawColor = vi.fn()
      line = vi.fn()
      splitTextToSize = mockSplitTextToSize
      addImage = vi.fn()
      addPage = vi.fn()
      setPage = vi.fn()
      save = mockSave
      addFileToVFS = mockAddFileToVFS
      addFont = mockAddFont
    },
  }
})

// Mock jspdf-autotable
vi.mock('jspdf-autotable', () => {
  return {
    default: vi.fn(),
  }
})

describe('generateProductDatasheet Fallback Handling', () => {
  const mockProduct: Product = {
    id: 'test-uuid-12345678',
    name: 'Test VentHub Fan',
    // REC-110: products.name_i18n kolonu eklendi (20260901155000). Kolon nullable ama
    // Row'da VAR, yani her gerçek satır bu alanı taşır — fikstür de taşımalı. Bu satır
    // olmadan derleme kırılıyordu: fikstür, temsil ettiği sahadan eksikti.
    name_i18n: null,
    brand: 'VentHub',
    sku: 'VH-12345',
    model_code: 'VH-FAN-01',
    description: 'High quality ventilation fan with low noise rating.',
    category_id: 'cat-uuid-123',
    subcategory_id: null,
    status: 'active',
    is_featured: true,
    stock_qty: 10,
    low_stock_threshold: 2,
    low_stock_override: false,
    technical_specs: {
      airflow: '400 m³/h',
      noise: '35 dB',
      power: '25 W',
    },
    slug: 'test-venthub-fan',
    purchase_price: 0,
    last_purchase_cost: null,
    last_purchase_currency: null,
    last_purchased_at: null,
    created_at: '2026-06-07T00:00:00Z',
    updated_at: '2026-06-07T00:00:00Z',
    warehouse_location: 'A-1',
    supplier_name: 'Test Supplier',
    tenant_id: 'd3b07384-d113-495f-a558-8c38634e0000',
    deleted_at: null,
    barcode: null,
    depth_mm: null,
    height_mm: null,
    width_mm: null,
    weight_kg: null,
    purchase_currency: 'TRY',
    purchase_rate_to_base: null,
    cost_in_base: null,
    // URN-178: yeni tip üreticisi hesaplanan alanları (display_price*) Row'a yazar; fikstür Row'u temsil eder.
    display_price: null,
    display_price_tax_included: null,
    tax_rate: 20,
    is_taxable: true,
    description_i18n: null,
    family_id: null
  }

  let consoleErrorSpy: ReturnType<typeof vi.spyOn>

  // URN-123: depodaki GERÇEK yazı tipi dosyaları HTTP 200 + font/ttf ile döner (canlıdaki durumun aynısı, bu kez
  // gövde gerçek yazı tipi). Dosya depodan okunur: kapı, fikstürün değil gönderilen dosyanın doğruluğunu ölçer.
  const yaziTipiYaniti = (girdi: string): Response => {
    const dosya = girdi.endsWith('Roboto-Bold.ttf') ? 'Roboto-Bold.ttf' : 'Roboto-Regular.ttf'
    const bayt = readFileSync(join(process.cwd(), 'public', 'fonts', dosya))
    return new Response(new Uint8Array(bayt).buffer, { status: 200, headers: { 'content-type': 'font/ttf' } })
  }
  const gecerliYaziTipiFetch = () =>
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (girdi) => yaziTipiYaniti(String(girdi)))
  // Eski dosyaların canlıdaki davranışı: HTTP 200, `font/ttf`, gövde HTML (ilk baytlar satır sonu + doctype).
  const htmlGovdeliFetch = () =>
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response('\r\n\r\n\r\n<!DOCTYPE html><html><body>Not Found</body></html>', {
          status: 200,
          headers: { 'content-type': 'font/ttf' },
        }),
    )
  const basilanMetinler = () =>
    mockText.mock.calls.flatMap((c) => (Array.isArray(c[0]) ? c[0] : [c[0]])).map(String)

  beforeEach(() => {
    vi.clearAllMocks()
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    consoleErrorSpy.mockRestore()
    vi.restoreAllMocks()
  })

  it('should fallback to helvetica and not crash when font fetch rejects', async () => {
    // Mock global fetch to reject
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network offline'))

    await expect(generateProductDatasheet(mockProduct)).resolves.not.toThrow()

    // It should have caught the error, logged it, and set font to helvetica
    expect(consoleErrorSpy).toHaveBeenCalled()
    expect(mockSetFont).toHaveBeenCalledWith('helvetica')

    fetchSpy.mockRestore()
  })

  it('should fallback to helvetica and not crash when font fetch returns non-ok status', async () => {
    // Mock global fetch to return a non-ok response
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 404,
      statusText: 'Not Found',
    } as Response)

    await expect(generateProductDatasheet(mockProduct)).resolves.not.toThrow()

    expect(consoleErrorSpy).toHaveBeenCalled()
    expect(mockSetFont).toHaveBeenCalledWith('helvetica')

    fetchSpy.mockRestore()
  })

  // URN-72 — föy TARAYICIDA üretilir; alt bilgi tarayıcıdaki gerçek alan adını basar, "localhost" ASLA.
  // Eskiden `SITE_URL` basılıyordu ve tarayıcıda env boş olduğundan canlıda her föyün altında
  // "localhost:3000" yazıyordu (canlı pakette ölçüldü, 2026-10-09). `window` gerçek tarayıcı gibi taklit edilir.
  it('föyün alt bilgisi tarayıcıdaki alan adını basar, localhost basmaz', async () => {
    vi.stubGlobal('window', { location: { host: 'venthub.com.tr', origin: 'https://venthub.com.tr' } })
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'))
    try {
      await generateProductDatasheet(mockProduct)
      const basilan = mockText.mock.calls.flatMap((c) => (Array.isArray(c[0]) ? c[0] : [c[0]])).map(String)
      expect(basilan, 'alt bilgi alan adı basılmadı').toContain('venthub.com.tr')
      expect(basilan.join('\n')).not.toContain('localhost')
    } finally {
      vi.unstubAllGlobals()
      fetchSpy.mockRestore()
    }
  })

  // URN-33 — müşteriye giden föy PDF'i İÇ SKU basmaz (INV-SKU-GORUNMEZ-1, K7).
  // Eskiden üst bilgide `Ref: ${product.sku || product.id.substring(0, 8)}` vardı. Gerçek üretici
  // koşar, jsPDF'e giden TÜM `text()` çağrıları toplanır; hiçbirinde ne SKU ne kimlik parçası
  // geçer, model kodu ise gövdede bir kez durur.
  it.each([['tr'], ['en']])('föyde iç SKU ve kimlik parçası basılmaz, model kodu basılır (%s)', async (lang) => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'))

    await generateProductDatasheet(mockProduct, undefined, undefined, lang)

    const basilan = mockText.mock.calls.flatMap((c) => (Array.isArray(c[0]) ? c[0] : [c[0]])).map(String)
    expect(basilan.length).toBeGreaterThan(3) // boş evren değil: üst bilgi + başlık + model satırı basıldı
    expect(basilan.join('\n')).not.toContain(mockProduct.sku)
    expect(basilan.join('\n')).not.toContain(mockProduct.id.substring(0, 8).toUpperCase())
    expect(basilan.some((m) => m.startsWith('Ref:'))).toBe(false)
    expect(basilan.filter((m) => m.includes(mockProduct.model_code as string))).toHaveLength(1)

    fetchSpy.mockRestore()
  })

  // URN-80 — müşteriye giden föy KAYNAKSIZ üstünlük sözü basmaz. Eskiden her sayfanın üst bilgisinde
  // "HVAC PREMIUM", alt bilgisinde "VentHub Akıllı Sistemi ile oluşturulmuştur." / "...Smart System." yazıyordu;
  // ortada ne bir "premium" ölçüt ne "akıllı" bir sistem vardı. Alt bilgi artık yalnız marka adını taşır; üst
  // bilgide marka adı TEK kez (22 punto) basılır — alt başlık yerine ikinci "VentHub" konmadı.
  it.each([
    ['tr', 'VentHub ile oluşturulmuştur.'],
    ['en', 'Generated by VentHub.'],
  ])('föyde "HVAC PREMIUM" ve "Akıllı Sistem" yok; alt bilgi marka adıyla kalır, marka üst bilgide tek kez (%s)', async (lang, altBilgi) => {
    // URN-123: gömülü Roboto yolu (yedek yolda ş ASCII'ye çevrilir; o ayrıca aşağıda ölçülür).
    const fetchSpy = gecerliYaziTipiFetch()

    await generateProductDatasheet(mockProduct, undefined, undefined, lang)

    const basilan = mockText.mock.calls.flatMap((c) => (Array.isArray(c[0]) ? c[0] : [c[0]])).map(String)
    expect(basilan.length).toBeGreaterThan(3) // boş evren değil: üst bilgi + başlık + model satırı + alt bilgi basıldı
    const tumu = basilan.join('\n')
    expect(tumu).not.toMatch(/HVAC PREMIUM/i)
    expect(tumu).not.toMatch(/premium/i)
    expect(tumu).not.toMatch(/Akıllı|Smart System/i)
    expect(basilan, 'alt bilgi metni beklenen marka satırı değil').toContain(altBilgi)
    expect(basilan.filter((m) => m === 'VentHub'), 'marka adı üst bilgide tek kez basılmalı').toHaveLength(1)

    fetchSpy.mockRestore()
  })

  // URN-123 — yazı tipi dosyaları 7 Haziran'dan 11 Ekim'e kadar HTML'di ve HTTP 200 ile geliyordu: `fetch` ret
  // olmadı, `!ok` olmadı, gövde jsPDF'e gitti (jsPDF hatayı yutar) ve föy bozuk yazı tipiyle üretildi.
  // Aşağıdaki kollar canlıdaki durumu BİREBİR taklit eder: HTTP 200 + font/ttf + HTML gövde.
  describe('yazı tipi dosyası denetimi (URN-123)', () => {
    it('HTTP 200 ama gövde HTML: Roboto jsPDF\'e verilmez, yedeğe düşülür ve neden yazılır', async () => {
      const fetchSpy = htmlGovdeliFetch()

      await expect(generateProductDatasheet(mockProduct)).resolves.not.toThrow()

      expect(mockAddFileToVFS, 'bozuk gövde jsPDF\'e verildi').not.toHaveBeenCalled()
      expect(mockAddFont).not.toHaveBeenCalled()
      expect(mockSetFont).toHaveBeenCalledWith('helvetica')
      expect(mockSetFont.mock.calls.some((c) => c[0] === 'Roboto'), 'Roboto seçildi').toBe(false)
      const hata = consoleErrorSpy.mock.calls.flat().map(String).join('\n')
      expect(hata, 'neden yazılmadı: ilk baytlar').toContain('0d0a0d0a')
      expect(mockSave).toHaveBeenCalledTimes(1) // föy yine de üretilir: okunabilir yedekle

      fetchSpy.mockRestore()
    })

    it('Regular geçerli, Bold HTML: yarım Roboto yok, ikisi birden yedeğe düşer', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (girdi) =>
        String(girdi).endsWith('Roboto-Bold.ttf')
          ? new Response('<!DOCTYPE html><html></html>', { status: 200, headers: { 'content-type': 'font/ttf' } })
          : yaziTipiYaniti(String(girdi)),
      )

      await generateProductDatasheet(mockProduct)

      expect(mockAddFileToVFS, 'Regular tek başına kaydedildi').not.toHaveBeenCalled()
      expect(mockSetFont.mock.calls.some((c) => c[0] === 'Roboto')).toBe(false)

      fetchSpy.mockRestore()
    })

    it('iki dosya da geçerli: Roboto normal ve bold kaydedilir, yazı tipi Roboto olur, metin AYNEN geçer', async () => {
      const fetchSpy = gecerliYaziTipiFetch()
      const urun: Product = { ...mockProduct, name: 'Çalışma Ğ Şık İklim ığş' }

      await generateProductDatasheet(urun)

      expect(mockAddFileToVFS).toHaveBeenCalledTimes(2)
      expect(mockAddFont).toHaveBeenCalledWith('Roboto-Regular.ttf', 'Roboto', 'normal')
      expect(mockAddFont).toHaveBeenCalledWith('Roboto-Bold.ttf', 'Roboto', 'bold')
      expect(mockSetFont.mock.calls.some((c) => c[0] === 'Roboto'), 'Roboto seçilmedi').toBe(true)
      expect(consoleErrorSpy, 'geçerli dosyada hata günlüğü yok').not.toHaveBeenCalled()
      expect(basilanMetinler(), 'gömülü Roboto metne dokunmamalı').toContain('Çalışma Ğ Şık İklim ığş')

      fetchSpy.mockRestore()
    })

    it('yedek yolda ğ Ğ ş Ş ı İ HİÇ basılmaz, ASCII karşılığı basılır (başlık, açıklama, tablo, alt bilgi)', async () => {
      const fetchSpy = htmlGovdeliFetch()
      vi.mocked(autoTable).mockClear()
      const urun: Product = {
        ...mockProduct,
        name: 'Çalışma Ğ Şık İklim',
        description: 'Düşük gürültü, sağlam ışık',
        technical_specs: { motor_type: 'Fırçasız DC' },
      }

      await generateProductDatasheet(urun, undefined, (anahtar) => (anahtar === 'motor_type' ? 'Motor Türü ışığı' : anahtar), 'tr')

      const basilan = basilanMetinler().join('\n')
      expect(basilan, 'yedek yolda WinAnsi dışı harf basıldı').not.toMatch(/[ğĞşŞıİ]/)
      expect(basilan).toContain('Çalisma G Sik Iklim')
      expect(basilan).toContain('Düsük gürültü, saglam isik')
      expect(basilan).toContain('TEKNIK ÜRÜN FÖYÜ')
      expect(basilan).toContain('VentHub ile olusturulmustur.')

      expect(autoTable).toHaveBeenCalledTimes(1)
      const secenekler = vi.mocked(autoTable).mock.calls[0]?.[1]
      const tablo = JSON.stringify([secenekler?.head, secenekler?.body])
      expect(tablo, 'tablo hücresinde WinAnsi dışı harf').not.toMatch(/[ğĞşŞıİ]/)
      expect(tablo).toContain('Deger') // başlık: Değer
      expect(tablo).toContain('Motor Türü isigi') // etiket: ı ş ğ ASCII'ye döner, ü kalır
      expect(tablo).toContain('Firçasiz DC') // değer

      fetchSpy.mockRestore()
    })
  })
})
