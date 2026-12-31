import { cleanup, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode, Suspense } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { pahaliEylemSiniri } from '@/lib/panel/liste/pahali-eylem-siniri'
import { diziyiKes, GIZLI_AYRINTI, iliskiSatiriHam, type KayitliIstek, modelSatiri, sahteIstemci, type YanitSaglayici } from '@/lib/panel/urun-iliskileri/test-destek'

import UrunIliskileriSayfasi from './page'

/**
 * URN-383: panel › Ürün ilişkileri (salt okunur). Ağ yok: kapı, kiracı ve yönlendirme sahte; Supabase istemcisi GERÇEK istemcidir, `fetch` sahte PostgREST'e yönlenir
 * (`lib/panel/urun-iliskileri/test-destek.ts`). Okuma gerçek `iliskileriOku`dur: kayıt yok / tamam / okunamadı / yetkisiz ayrı durumlar çizilir.
 */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
const kiraciOku = vi.hoisted(() => vi.fn<() => Promise<string | null>>())
const cagiran = vi.hoisted(() => vi.fn<() => Promise<{ oturumRolu: string | null; kiraciId: string | null; benimId: string | null }>>())
const yonlendir = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }))
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
vi.mock('@/lib/panel/urunler/kiraci', () => ({ kiraciKimligiOku: kiraciOku }))
vi.mock('@/lib/panel/teklifler/kimlik', () => ({ cagiranBilgisi: cagiran }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => yonlendir,
  usePathname: () => '/tr/panel/urun-iliskileri',
}))

const KIRACI = '11111111-1111-4111-8111-111111111111'
let istekler: KayitliIstek[] = []

const MODELLER = [modelSatiri(1, { sku: 'FAN-1', ad_tr: 'Fan bir', ad_en: 'Fan one' }), modelSatiri(2, { sku: 'KLAPE-2', ad_tr: 'Klape iki', ad_en: null }), modelSatiri(3, { sku: 'KUMANDA-3', ad_tr: 'Kumanda üç', ad_en: 'Control three' })]
const ILISKILER = [iliskiSatiriHam(1, 2, 'aksesuar'), iliskiSatiriHam(1, 3, 'zorunlu'), iliskiSatiriHam(2, 1, 'alternatif')]
const veriVar: YanitSaglayici = (istek) => (istek.kaynak === 'iliski' ? diziyiKes(ILISKILER, istek) : istek.kaynak === 'model' ? diziyiKes(MODELLER, istek) : undefined)
const veriYok: YanitSaglayici = (istek) => (istek.kaynak === 'iliski' ? diziyiKes([], istek) : undefined)

/** Sunucu (async) bileşenleri ağaçta çözer: Suspense içindeki veri bileşeni de bekletilir, sonra tek ağaç çizilir. */
async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

function suspenseleriBul(dugum: ReactNode, bulunan: Array<ReactElement<{ fallback?: ReactNode }>> = []): Array<ReactElement<{ fallback?: ReactNode }>> {
  if (!isValidElement(dugum)) return bulunan
  const el = dugum as ReactElement<{ children?: ReactNode; fallback?: ReactNode }>
  if (el.type === Suspense) bulunan.push(el)
  for (const c of Children.toArray(el.props.children)) suspenseleriBul(c, bulunan)
  return bulunan
}

async function ac(sorgu: Record<string, string> = {}, lang = 'tr', kiraci: string | null = KIRACI, saglayici: YanitSaglayici = veriYok) {
  istemciFabrikasi.mockResolvedValue(sahteIstemci(saglayici, istekler))
  kiraciOku.mockResolvedValue(kiraci)
  const el = await UrunIliskileriSayfasi({ params: Promise.resolve({ lang }), searchParams: Promise.resolve(sorgu) })
  render(await coz(el))
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
  kiraciOku.mockReset()
  cagiran.mockReset()
  cagiran.mockResolvedValue({ oturumRolu: null, kiraciId: null, benimId: null }) // belirteç çözülmedi: mevcut yol (kiraciOku)
  pahaliEylemSiniri.sifirla()
  istekler = []
})
afterEach(() => cleanup())

describe('Ürün ilişkileri sayfası: kapı ve dil', () => {
  it('kapı ilk ifadedir: fırlatırsa hiçbir şey çizilmez, dil okunmaz, istemci kurulmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(UrunIliskileriSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('kaynak: `await panelKapisi()` fonksiyonun ilk ifadesidir (params ve istemciden önce)', () => {
    const kaynak = readFileSync(path.resolve(process.cwd(), 'app/[lang]/(panel)/panel/urun-iliskileri/page.tsx'), 'utf8')
    const govde = kaynak.slice(kaynak.indexOf('export default async function'))
    expect(govde.indexOf('await panelKapisi()')).toBeGreaterThan(-1)
    expect(govde.indexOf('await panelKapisi()')).toBeLessThan(govde.indexOf('await params'))
    expect(govde.indexOf('await panelKapisi()')).toBeLessThan(govde.indexOf('supabaseSunucuIstemcisi()'))
  })

  it('bilinmeyen dil 404 verir', async () => {
    await expect(UrunIliskileriSayfasi({ params: Promise.resolve({ lang: 'xx' }) })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('yükleniyor: tek Suspense sınırı yalnız veri bölümünü sarar; yedek etiketli iskelettir', async () => {
    istemciFabrikasi.mockResolvedValue(sahteIstemci(veriYok, istekler))
    const el = await UrunIliskileriSayfasi({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve({}) })
    const sinirlar = suspenseleriBul(el)
    expect(sinirlar).toHaveLength(1)
    render(<div>{sinirlar[0]?.props.fallback}</div>)
    expect(screen.getByLabelText('Liste yükleniyor…')).toBeTruthy()
  })
})

describe('Ürün ilişkileri sayfası: durumlar', () => {
  it('kiracı yoksa "yetkisiz" gösterilir; hiçbir sorgu atılmaz', async () => {
    await ac({}, 'tr', null)
    expect(screen.getByText('Bu listeyi görme yetkiniz yok.')).toBeTruthy()
    expect(istekler).toHaveLength(0)
    expect(screen.queryByText('Henüz ürün ilişkisi yok. Ürün kartı › İlişkiler sekmesinden eklenir.')).toBeNull()
  })

  it('kiracı varken ve kayıt yokken: başlık, alt metin, boş hâl; yalnız ilişki tablosu sorgulanır, durum satırı prototipteki gibi "0 ilişki · 0 ürün" çizilir', async () => {
    await ac()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ürün ilişkileri')
    expect(screen.getByText(/Ürünler arasındaki aksesuar, zorunlu aksesuar, alternatif, yedek parça ve uyumsuzluk ilişkileri/)).toBeTruthy()
    expect(screen.getByText('Henüz ürün ilişkisi yok. Ürün kartı › İlişkiler sekmesinden eklenir.')).toBeTruthy()
    expect(istekler.length).toBeGreaterThan(0)
    expect(istekler.every((i) => i.kaynak === 'iliski' && i.yontem === 'GET')).toBe(true)
    expect(document.querySelector('[data-liste-durum]')?.textContent).toBe('0 ilişki · 0 ürün')
    expect(document.querySelector('[data-iliski-durum]')).toBeNull()
  })

  it('kayıt yokken tür kartları gerçek 0 gösterir ("Henüz açık değil" değil)', async () => {
    await ac()
    const sayilar = Array.from(document.querySelectorAll('[data-iliski-sayi]')).map((e) => e.textContent)
    expect(sayilar).toEqual(['0 ilişki', '0 ilişki', '0 ilişki', '0 ilişki', '0 ilişki'])
    expect(document.body.textContent ?? '').not.toContain('Henüz açık değil')
  })

  it('kayıt varken: durum satırı, tür kartı sayıları ve tablo satırları (kaynak adı ve kodu) gerçek veriden gelir; her sorgu kiracı süzgeçli', async () => {
    await ac({}, 'tr', KIRACI, veriVar)
    expect(document.querySelector('[data-liste-durum]')?.textContent).toBe('3 ilişki · 2 ürün')
    const sayi = (tur: string): string | null | undefined => document.querySelector(`[data-iliski-tur="${tur}"] [data-iliski-sayi]`)?.textContent
    expect([sayi('aksesuar'), sayi('zorunlu'), sayi('alternatif'), sayi('yedek'), sayi('uyumsuz')]).toEqual(['1 ilişki', '1 ilişki', '1 ilişki', '0 ilişki', '0 ilişki'])
    expect(screen.getAllByText('Fan bir').length).toBeGreaterThan(0)
    expect(screen.getAllByText('FAN-1').length).toBeGreaterThan(0)
    expect(screen.queryByText('Henüz ürün ilişkisi yok. Ürün kartı › İlişkiler sekmesinden eklenir.')).toBeNull()
    for (const i of istekler) expect(i.adres.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
  })

  it('okunamadı: "Liste okunamadı."; ayrıntı yazılmaz, kartlarda sayı yerine "Henüz açık değil", "kayıt yok" yazılmaz', async () => {
    await ac({}, 'tr', KIRACI, () => ({ kod: '57014' }))
    expect(screen.getByRole('alert').textContent).toContain('Liste okunamadı.')
    expect(document.body.textContent ?? '').not.toContain(GIZLI_AYRINTI)
    expect(screen.queryByText('Henüz ürün ilişkisi yok. Ürün kartı › İlişkiler sekmesinden eklenir.')).toBeNull()
    expect(Array.from(document.querySelectorAll('[data-iliski-sayi]')).map((e) => e.textContent)).toEqual(Array(5).fill('Henüz açık değil'))
  })

  it('yetkisiz (42501): "Bu listeyi görme yetkiniz yok."; ayrıntı yazılmaz', async () => {
    await ac({}, 'tr', KIRACI, () => ({ kod: '42501' }))
    expect(screen.getByText('Bu listeyi görme yetkiniz yok.')).toBeTruthy()
    expect(document.body.textContent ?? '').not.toContain(GIZLI_AYRINTI)
  })

  it('UI-2/UI-6: "İlişki türleri" bölümünde beş tür kartı, sırayla; her birinde ad, sayı ve etki metni', async () => {
    await ac()
    const bolum = within(document.querySelector('[data-iliski-turler]') as HTMLElement)
    // Prototip: `pi.turler` yalnız aria-label; görünen başlık yok (OPS düzeltmesi).
    expect(document.querySelector('[data-iliski-turler]')?.getAttribute('aria-label')).toBe('İlişki türleri')
    expect(bolum.queryByRole('heading')).toBeNull()
    const kartlar = Array.from(document.querySelectorAll('[data-iliski-tur]'))
    expect(kartlar.map((k) => k.getAttribute('data-iliski-tur'))).toEqual(['aksesuar', 'zorunlu', 'alternatif', 'yedek', 'uyumsuz'])
    const beklenen: Record<string, [string, string]> = {
      aksesuar: ['Aksesuar', 'Ürün kartında birlikte kullanılan ürünler arasında stok ve fiyatıyla görünür.'],
      zorunlu: ['Zorunlu aksesuar', 'Teklifte bu ürün varken aksesuar yoksa uyarı çıkar; uyarıdan tek tıkla eklenir.'],
      alternatif: ['Alternatif', 'Ürün kartında yerine önerilebilecek ürün olarak görünür.'],
      yedek: ['Yedek parça', 'Ürün kartında yedek parça olarak stok ve fiyatıyla görünür.'],
      uyumsuz: ['Uyumsuz', 'Teklifte iki ürün birlikte varsa "birlikte kullanılamaz" uyarısı çıkar.'],
    }
    for (const k of kartlar) {
      const [ad, etki] = beklenen[k.getAttribute('data-iliski-tur') ?? ''] ?? ['', '']
      const kart = within(k as HTMLElement)
      expect(kart.getByText(ad)).toBeTruthy()
      expect(kart.getByText(etki)).toBeTruthy()
      expect(k.querySelector('[data-iliski-sayi]')?.textContent).toBe('0 ilişki')
    }
  })

  it('masaüstü sırası: tür kartları tablonun üstünde (telefon sırası istemci ucunda)', async () => {
    await ac()
    const yerlesim = document.querySelector('[data-iliski-yerlesim]') as HTMLElement
    const bolumler = Array.from(yerlesim.children).filter((c) => c.tagName !== 'STYLE')
    expect(bolumler[0]?.hasAttribute('data-iliski-turler')).toBe(true)
    // ÜI-12: telefon sırası CSS order ile (JS yok); kural yerleşimin doğrudan çocuğu olan tür bölümüne işler.
    expect(yerlesim.querySelector('style')?.textContent).toContain('[data-iliski-yerlesim]>[data-iliski-turler]{order:9}')
  })

  it('EN: başlık, tür adları ve etki metni İngilizce', async () => {
    await ac({}, 'en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Product relations')
    expect(screen.getByText('Required accessory')).toBeTruthy()
    expect(screen.getByText('Shown on the product card as a spare part, with stock and price.')).toBeTruthy()
    expect(Array.from(document.querySelectorAll('[data-iliski-sayi]')).map((e) => e.textContent)).toEqual(Array(5).fill('0 relations'))
  })

  it('UI-8: yazma yok; ilişki ekleyen, değiştiren ya da silen hiçbir düğme çizilmez', async () => {
    await ac()
    for (const ad of [/ekle/i, /sil/i, /Kaydet/i, /Vazgeç/i, /değiştir/i]) expect(screen.queryByRole('button', { name: ad })).toBeNull()
  })

  it('adres: arama sorgusu (lk-q) tablo durumuna taşınır; başka parametre taşınmaz', async () => {
    await ac({ 'lk-q': 'fan', x: 'y' })
    expect((screen.getByPlaceholderText('Ürün kodu, ad ya da ilişki türü') as HTMLInputElement).value).toBe('fan')
  })
})

describe('Ürün ilişkileri sayfası: oran sınırı (URN-438, sınıf sayfa-oku)', () => {
  const KIM = { kiraciId: KIRACI, aktorId: 'u1' }
  const doldur = async (n: number): Promise<void> => {
    for (let i = 0; i < n; i++) await pahaliEylemSiniri.calistir(KIM, 'sayfa-oku', async () => 0)
  }
  const belirteclenmis = (): void => {
    cagiran.mockResolvedValue({ oturumRolu: 'super_admin', kiraciId: KIRACI, benimId: 'u1' })
  }

  it('belirteç çözülüyorsa kiracı sınırdan gelir ve okuma yapılır; art arda gezinti geçer', async () => {
    belirteclenmis()
    for (let i = 0; i < 5; i++) {
      istekler = []
      await ac({}, 'tr', null, veriVar)
      expect(istekler.length).toBeGreaterThan(0)
      expect(screen.queryByText('Bu listeyi görme yetkiniz yok.')).toBeNull()
      cleanup()
    }
  })

  it('sınır dolunca okuma HİÇ yapılmaz ve görünür ileti liste.cok-istek olur', async () => {
    belirteclenmis()
    await doldur(120)
    await ac({}, 'tr', KIRACI, veriVar)
    expect(istekler).toHaveLength(0)
    expect(screen.getByRole('alert').textContent).toBe('Çok sık istek gönderildi ya da önceki işlem sürüyor; birkaç saniye sonra yeniden deneyin.')
    expect(screen.queryByText('Liste okunamadı.')).toBeNull()
  })

  it('kilitli eylem (kimlik) sürerken sayfa okuması engellenmez (kilitsiz sınıf)', async () => {
    belirteclenmis()
    let coz: (v: number) => void = () => undefined
    const kilitli = pahaliEylemSiniri.calistir(KIM, 'kimlik', () => new Promise<number>((r) => { coz = r }))
    await ac({}, 'tr', KIRACI, veriVar)
    expect(istekler.length).toBeGreaterThan(0)
    expect(screen.queryByText('Çok sık istek gönderildi ya da önceki işlem sürüyor; birkaç saniye sonra yeniden deneyin.')).toBeNull()
    coz(1)
    await kilitli
  })

  it('kimlik çözülemezse sınır uygulanmaz ve mevcut yetkisiz yolu bozulmaz (sorgu yok)', async () => {
    await doldur(120)
    await ac({}, 'tr', null, veriVar)
    expect(istekler).toHaveLength(0)
    expect(screen.getByText('Bu listeyi görme yetkiniz yok.')).toBeTruthy()
  })
})
