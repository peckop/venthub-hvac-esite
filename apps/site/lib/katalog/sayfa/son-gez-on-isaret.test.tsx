import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MahalSecici, type MahalSeciciProps } from '@/app/[lang]/(vitrin)/_bilesen/mahal-secici'
import { CEREZ_DEPO_ANAHTARI, CEREZ_SURUMU, secimYaz } from '@/components/kabuk/cerez-kayit'
import { urunKartiMetniDilden } from './anasayfa-metin'
import { SON_GEZ_ISARET_OZELLIGI, SON_GEZ_ON_ISARET_BETIGI, SON_GEZ_YER_OZELLIGI } from './son-gez-on-isaret'
import { SON_GEZ_ANAHTARI, SON_GEZILENLER } from './son-gezilen'

/**
 * URN-336: ana sayfa açılış sıçraması. "Son baktıklarınız" şeridi tarayıcı kaydından geldiği için sunucuda yoktur; boyamadan önce çalışan betik
 * `<html data-vh-son>` yazar, `globals.css` yer tutucuya şerit yüksekliğini verir. Betik tek yerdedir (`son-gez-on-isaret.ts`).
 */

const ozellik = (ek: Partial<MahalSeciciProps> = {}): MahalSeciciProps => ({
  veri: null,
  metin: {
    etiket: 'Mekân', genel: 'Genel', mekanlar: 'Mekânlar:', sik: 'Sık aranan:', atla: 'Bu sayfadaki bölümler:', tumCozum: '{ad} için tüm çözümler →',
    tumu: 'Tümü →', tumuAriaSablonu: 'Tümü: {hedef}', baslik: 'Kimlik başlığı', alt: undefined,
    agac: 'Tüm ürün ağacı →', sonBaktiklariniz: 'Son baktıklarınız', sonAlt: 'Bu cihazda saklanır.', temizle: 'Temizle',
  },
  kartMetni: urunKartiMetniDilden('tr'),
  oklar: { onceki: 'Önceki', sonraki: 'Sonraki' },
  yerel: 'tr-TR',
  dil: 'tr',
  genel: [],
  sonSeritKartli: false,
  agacHref: '/tr/urunler',
  seriGrubu: {},
  nasil: null,
  markalar: null,
  ...ek,
})

const betigiCalistir = (): void => {
  new Function(SON_GEZ_ON_ISARET_BETIGI)()
}
const isaret = (): boolean => document.documentElement.hasAttribute(SON_GEZ_ISARET_OZELLIGI)

beforeEach(() => {
  Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true) // hydrateRoot + act (RTL dışı)
  window.localStorage.clear()
  secimYaz({ islevsel: true }) // ALT-488: kayıt İşlevsel çerez grubundandır; izin yoksa betik işaret koymaz (aşağıda ayrıca sınanır)
  document.documentElement.removeAttribute(SON_GEZ_ISARET_OZELLIGI)
})
afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
  window.localStorage.clear()
  document.documentElement.removeAttribute(SON_GEZ_ISARET_OZELLIGI)
})

describe('URN-336: boyama öncesi betik', () => {
  it('geçerli kayıt varsa <html> işaretlenir', () => {
    window.localStorage.setItem(SON_GEZ_ANAHTARI, JSON.stringify([{ sku: 'VRT-1', adlar: { tr: 'A', en: null }, adresler: { tr: '/tr/urunler/a', en: null } }]))
    betigiCalistir()
    expect(isaret()).toBe(true)
  })

  it('İşlevsel izni yokken (kapalı, eski sürüm ya da hiç seçilmemiş) geçerli kayıt olsa da işaret konmaz: şerit çizilmeyecek, yer ayrılmaz', () => {
    const kayit = JSON.stringify([{ sku: 'VRT-1', adlar: { tr: 'A', en: null }, adresler: { tr: '/tr/urunler/a', en: null } }])
    for (const tercih of [JSON.stringify({ surum: CEREZ_SURUMU, zorunlu: true, islevsel: false }), JSON.stringify({ surum: 1, analitik: true, pazarlama: true }), null]) {
      window.localStorage.clear()
      if (tercih !== null) window.localStorage.setItem(CEREZ_DEPO_ANAHTARI, tercih)
      window.localStorage.setItem(SON_GEZ_ANAHTARI, kayit)
      betigiCalistir()
      expect(isaret(), `tercih: ${String(tercih)}`).toBe(false)
    }
  })

  it('kayıt yok, boş liste, bozuk metin, dizi olmayan ya da skusuz satır: işaret konmaz (yer ayrılmaz)', () => {
    betigiCalistir()
    expect(isaret()).toBe(false)
    const gecersizler = ['[]', '{bozuk', '{"sku":"A"}', '[{"ad":"x"}]', '[{"sku":""}]', '[null]', '""', 'null']
    for (const ham of gecersizler) {
      window.localStorage.setItem(SON_GEZ_ANAHTARI, ham)
      betigiCalistir()
      expect(isaret(), `geçersiz kayıt: ${ham}`).toBe(false)
    }
  })

  it('"Temizle" sonrası kayıt (`[]`) işaret koymaz', () => {
    SON_GEZILENLER.temizle()
    betigiCalistir()
    expect(isaret()).toBe(false)
  })

  it('depo erişimi hata verirse (gizli kip) betik fırlatmaz ve işaret koymaz', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('erişim yok')
    })
    expect(() => betigiCalistir()).not.toThrow()
    expect(isaret()).toBe(false)
  })

  it('betik veri yazmaz ve ağa çıkmaz', () => {
    const yaz = vi.spyOn(Storage.prototype, 'setItem')
    expect(SON_GEZ_ON_ISARET_BETIGI).not.toMatch(/fetch|XMLHttpRequest|sendBeacon|setItem/)
    betigiCalistir()
    expect(yaz).not.toHaveBeenCalled()
  })
})

describe('URN-336: yer tutucu ve betik yalnız sunucu çıktısında; tek yerde', () => {
  it('sunucu çıktısı betiği TAM BİR kez ve yer tutucuyu içerir; betik metni tek kaynaktan gelir', () => {
    const html = renderToString(<MahalSecici {...ozellik()} />)
    expect(html.split('<script').length - 1).toBe(1)
    expect(html).toContain(SON_GEZ_ON_ISARET_BETIGI)
    expect(html).toContain(`${SON_GEZ_YER_OZELLIGI}=""`)
  })

  it('hidrasyon: kayıt varsa şerit gelir, yer tutucu ve betik kalkar; uyuşmazlık hatası yok', async () => {
    const hatalar = vi.spyOn(console, 'error').mockImplementation(() => {})
    const html = renderToString(<MahalSecici {...ozellik()} />)
    SON_GEZILENLER.ekle({ sku: 'VRT-9', adlar: { tr: 'Son 9', en: 'Last 9' }, adresler: { tr: '/tr/urunler/s-9', en: '/en/products/s-9' }, marka: 'Vortice' })
    const kap = document.createElement('div')
    kap.innerHTML = html
    document.body.appendChild(kap)
    let kok: ReturnType<typeof hydrateRoot> | undefined
    await act(async () => {
      kok = hydrateRoot(kap, <MahalSecici {...ozellik()} />)
    })
    expect(kap.querySelector('[data-as="kisisel"]')).not.toBeNull()
    expect(kap.querySelector(`[${SON_GEZ_YER_OZELLIGI}]`)).toBeNull()
    expect(kap.querySelector('script')).toBeNull()
    expect(hatalar).not.toHaveBeenCalled()
    await act(async () => kok?.unmount())
  })

  it('hidrasyon: kayıt yoksa şerit gelmez ve yer tutucu da kalkar (yer ayrılmış kalmaz)', async () => {
    const hatalar = vi.spyOn(console, 'error').mockImplementation(() => {})
    const html = renderToString(<MahalSecici {...ozellik()} />)
    const kap = document.createElement('div')
    kap.innerHTML = html
    document.body.appendChild(kap)
    let kok: ReturnType<typeof hydrateRoot> | undefined
    await act(async () => {
      kok = hydrateRoot(kap, <MahalSecici {...ozellik()} />)
    })
    expect(kap.querySelector('[data-as="kisisel"]')).toBeNull()
    expect(kap.querySelector(`[${SON_GEZ_YER_OZELLIGI}]`)).toBeNull()
    expect(hatalar).not.toHaveBeenCalled()
    await act(async () => kok?.unmount())
  })
})

describe('URN-336: globals.css kuralı', () => {
  const css = readFileSync(join(process.cwd(), 'app/globals.css'), 'utf8').replace(/\r\n/g, '\n')

  it('yer tutucu varsayılan olarak yer kaplamaz (display: none); yalnız <html data-vh-son> varken yükseklik alır', () => {
    expect(css).toMatch(/\[data-as-son-yer\]\s*\{\s*display:\s*none;\s*\}/)
    const kural = css.match(/html\[data-vh-son\]\s+\[data-as-son-yer\]\s*\{([^}]*)\}/)
    expect(kural?.[1]).toMatch(/display:\s*block/)
    expect(kural?.[1]).toMatch(/min-height:\s*\d+px/)
  })

  it('masaüstü (768 ve üstü) kuralı da yalnız işaret varken uygulanır', () => {
    expect(css).toMatch(/@media \(min-width: 768px\)\s*\{\s*html\[data-vh-son\]\s+\[data-as-son-yer\]\s*\{\s*min-height:\s*\d+px;/)
  })

  it('CSS ve bileşen aynı öznitelik adlarını kullanır', () => {
    expect(SON_GEZ_ISARET_OZELLIGI).toBe('data-vh-son')
    expect(SON_GEZ_YER_OZELLIGI).toBe('data-as-son-yer')
  })
})
