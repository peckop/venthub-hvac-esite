import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, render } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EPOSTA_RPC } from '@/lib/panel/kullanicilar/okuma'
import { sahteIstemci } from '@/lib/panel/kullanicilar/test-istemcisi'
import { MATRIS_ALT_SATIR_CSS } from './bolumler'
import KullanicilarSayfasi from './page'
import { kullaniciMetniDilden } from './metin-dilden'

/**
 * Yetki tablosu KISMİ hücresi (STS-135). Hata: kısmi yazma hücresi ("Okur" + "ekler, değiştirir") `{ ana, alt }` biçimindeydi; dar sütunda `alt` üç satıra
 * sarılıyor, `max-height: 1.3em` ile kırpılıyor ama satır yüksekliğini büyütmüyordu: yazılar alttaki satırın üstüne biniyordu (Kuponlar, Ürünler, Kategoriler, Stok, Teklifler,
 * Servis, İadeler). jsdom'da yerleşim ÖLÇÜLEMEZ (satır yüksekliği, sarma); bu sınav yapıyı sınar: metin eksiksiz ve ayrı öğelerde, genişletici özet yok, hücre kırpma ya da
 * sabit yükseklik taşımıyor, alt satır `nowrap` sınıfında. Gerçek yerleşim ölçümü `?kismi=1` ölçüm adresinde yapılır (`olcum-ornek.ts`). Ağ yok: Supabase, kapı ve eylemler sahte.
 */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
const cagiran = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
vi.mock('@/lib/panel/kullanicilar/kimlik', () => ({ cagiranBilgisi: cagiran }))
vi.mock('./eylemler', () => ({ kaydetKullaniciRol: vi.fn(), topluKullaniciRol: vi.fn(), kullaniciCsvIndir: vi.fn(), kullaniciExcelIndir: vi.fn() }))
vi.mock('@/components/panel/liste/indir', () => ({ dosyaIndir: vi.fn(), listeyiIndir: vi.fn() }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'
const BEN = '11111111-1111-4111-8111-111111111111'
const TUM = ['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog']
// Gerçek tohum (migration 20261214083243_erp1a_yetki_ayar.sql): sistem rollerinin modül ve eylemleri; beklenen değerler koddan DEĞİL buradan okunur.
const TOHUM = (kod: string, moduller: string[], eylemler: string[]) => ({ id: `rol-${kod}`, kod, ad: kod, sistem: true, moduller, eylemler })
const ROLLER = [
  TOHUM('super_admin', TUM, ['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'kullanici', 'firma_ayar']),
  TOHUM('admin', TUM, ['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'firma_ayar']),
  TOHUM('moderator', ['katalog', 'magaza'], ['gor', 'ekle', 'degistir']),
  TOHUM('warehouse', ['stok'], ['gor', 'ekle', 'degistir', 'ayar']),
  TOHUM('sales', ['satis', 'cari', 'servis'], ['gor', 'ekle', 'degistir']),
  TOHUM('viewer', [], ['gor']),
  TOHUM('user', [], []),
  // Gerçek firma rolü gibi kısmi yetkili: bazı alanlarda yalnız okur, bazılarında okur + ekler + değiştirir (siler yok), biri yalnız ekler, biri ekler + siler, biri hepsi.
  { id: 'rol-servis', kod: 'ornek_servis', ad: 'Örnek servis', sistem: false, moduller: [], eylemler: ['gor'] },
]
const izin = (alan: string, g: boolean, e: boolean, d: boolean, s: boolean) => ({ rol_id: 'rol-servis', alan, g, e, d, s })
const IZINLER = [
  izin('siparis', true, false, false, false),
  izin('lojistik', true, true, true, false),
  izin('iade', true, true, true, false),
  izin('servis', true, true, true, false),
  izin('teklif', true, true, true, false),
  izin('kupon', true, false, false, false),
  izin('urun', true, true, true, false),
  izin('kategori', true, true, true, false),
  izin('stok', true, true, true, true),
  izin('fiyat', true, true, false, false),
  izin('satinalma', true, true, false, true),
]
const PROFILLER = [{ id: BEN, role: 'super_admin', full_name: 'Firma Sahibi', created_at: '2026-12-05T10:00:00Z' }]

type Dugum = ReactNode
async function coz(dugum: Dugum): Promise<Dugum> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

async function ac(lang = 'tr') {
  istemciFabrikasi.mockResolvedValue(
    sahteIstemci({
      user_profiles: PROFILLER,
      [EPOSTA_RPC]: [{ id: BEN, email: 'sahip@example.com', phone: null, full_name: 'Firma Sahibi', role: 'super_admin', created_at: '2026-12-05T10:00:00Z', updated_at: '2026-12-05T10:00:00Z' }] as never,
      tenant_roles: ROLLER as never,
      kullanici_rol: [],
      role_permissions: IZINLER as never,
      admin_audit_log: [],
    }),
  )
  render(await coz(await KullanicilarSayfasi({ params: Promise.resolve({ lang }), searchParams: Promise.resolve({}) })))
}

beforeEach(() => {
  for (const f of [kapi, istemciFabrikasi, cagiran]) f.mockReset()
  kapi.mockResolvedValue(undefined)
  cagiran.mockResolvedValue({ oturumRolu: 'super_admin', kiraciId: KIRACI, benimId: BEN })
  window.innerWidth = 1366
})
afterEach(() => {
  cleanup()
  window.innerWidth = 1024
})

const T = kullaniciMetniDilden('tr')
const bolum = () => document.querySelector('[data-matris]') as HTMLElement
const satirBul = (alan: string) => [...bolum().querySelectorAll('tbody tr')].find((tr) => tr.querySelector('td')?.textContent === alan) as HTMLElement
/** Sütun başlığının adıyla hücre: sütun sırasına bağlı değil. */
const hucre = (alan: string, sutun: string): HTMLElement => {
  const sira = [...bolum().querySelectorAll('thead th')].findIndex((h) => h.textContent === sutun)
  expect(sira, `${sutun} sütunu`).toBeGreaterThan(0)
  return satirBul(alan).querySelectorAll('td')[sira] as HTMLElement
}
const tumOgeler = (kok: HTMLElement): HTMLElement[] => [kok, ...kok.querySelectorAll<HTMLElement>('*')]

// BAĞIMSIZ beklenenler (sözlükten değil, yazıdan): kısmi hücrenin üst satırı ve açık eylemler.
const OKUR = 'Okur'
const FIRMA = 'Örnek servis'
const KISMI = [
  { alan: 'ku.m-lojistik', eylemler: 'ekler, değiştirir' },
  { alan: 'ku.m-iade', eylemler: 'ekler, değiştirir' },
  { alan: 'ku.m-servis', eylemler: 'ekler, değiştirir' },
  { alan: 'ku.m-teklif', eylemler: 'ekler, değiştirir' },
  { alan: 'ku.m-urun', eylemler: 'ekler, değiştirir' },
  { alan: 'ku.m-kategori', eylemler: 'ekler, değiştirir' },
  { alan: 'ku.m-fiyat', eylemler: 'ekler' },
  { alan: 'ku.m-satinalma', eylemler: 'ekler, siler' },
] as const

describe('yetki tablosu kısmi hücre: yazı eksiksiz ve satıra binmez', () => {
  it.each(KISMI)('$alan: "Okur" ve açık eylemler ($eylemler) ayrı öğelerde, eksiksiz; "Yazar" gibi genişletici özet YOK', async ({ alan, eylemler }) => {
    await ac()
    const h = hucre(T[alan], FIRMA)
    expect(h.textContent).toBe(`${OKUR}${eylemler}`)
    // İki ayrı öğe: üst satır "Okur", alt satır açık eylemler; ikisi de DOM'da tam.
    const parcalar = [...h.querySelectorAll('span')].map((x) => x.textContent)
    expect(parcalar).toContain(OKUR)
    expect(parcalar).toContain(eylemler)
    // Yetkiyi olduğundan geniş göstermek yasak: kısmi hücrede "Yazar" yok, açık olmayan eylem (örn. siler) yazılmaz.
    expect(h.textContent).not.toContain(T['ku.yazar'])
    expect(h.querySelector('[data-rozet]')).toBeNull()
    if (!eylemler.includes('siler')) expect(h.textContent).not.toContain('siler')
    if (!eylemler.includes('değiştirir')) expect(h.textContent).not.toContain('değiştirir')
  })

  it('satır yüksekliğine bağlı değil: kısmi hücrede kırpma (max-height, overflow gizli) ve satırda sabit yükseklik yok; alt satır tek satır sınıfında', async () => {
    await ac()
    for (const { alan, eylemler } of KISMI) {
      const h = hucre(T[alan], FIRMA)
      // Hata: `{ ana, alt }` alt öğesi `max-height: 1.3em` taşıyordu; sarılan satırlar satırı büyütmeden taşıyordu.
      for (const el of tumOgeler(h)) expect(el.style.maxHeight, `${alan} ${el.tagName}`).toBe('')
      const tr = h.closest('tr') as HTMLElement
      const alt = h.querySelector<HTMLElement>('.vh-tablo-alt')
      expect(alt?.textContent, alan).toBe(eylemler)
      // Satırı, hücreyi ve alt satırı kırpan öğe yok (üst satırın "Okur" yazısı kısa düz yazıdır, yatay `…` kalıbı satır yüksekliğini etkilemez).
      for (const el of [tr, h, alt as HTMLElement]) {
        expect(el.style.overflow, `${alan} ${el.tagName}`).not.toBe('hidden')
        expect(el.style.height === '' || el === h, `${alan} ${el.tagName}`).toBe(true)
      }
      expect(tr.style.maxHeight).toBe('')
    }
    // Alt satırın tek satır kuralı ortak tablo biçiminde (kalıp): sarılırsa satır büyümeden taşardı.
    const css = readFileSync(join(process.cwd(), 'styles', 'tokens', 'tablo.css'), 'utf8')
    expect(css).toMatch(/\.vh-tablo-alt\{[^}]*white-space:nowrap/)
  })

  it('veride karşılığı olmayan satırlarda (içerik, kullanıcı, denetim) hücre BOŞTUR: prototipte yazı yok (Tasarım ölçümü, STS-135)', async () => {
    await ac()
    for (const kapali of [T['ku.m-icerik'], T['ku.m-kullanici'], T['ku.m-denetim']]) {
      const h = hucre(kapali, FIRMA)
      expect(h.textContent, kapali).toBe('')
      expect(h.textContent, kapali).not.toContain(T['pu.henuz-acik-degil'])
    }
  })

  it('kısmi hücrenin alt satırı gövde renginde ve 1,3 satır aralığında (yalnız yetki tablosu kapsamında)', async () => {
    await ac()
    expect(MATRIS_ALT_SATIR_CSS).toMatch(/\[data-matris\] \.vh-tablo-iki\{[^}]*line-height:1\.3/)
    expect(MATRIS_ALT_SATIR_CSS).toMatch(/\[data-matris\] \.vh-tablo-alt\{[^}]*color:hsl\(var\(--text-body\)\)/)
    // Üretilmiş token dosyasına elle kural eklenmez (token denetimi): kural sayfada, dosyada yok.
    const tablo = readFileSync(join(process.cwd(), 'styles', 'tokens', 'tablo.css'), 'utf8')
    expect(tablo).not.toContain('[data-matris]')
    expect(document.querySelector('[data-matris] style')?.textContent).toBe(MATRIS_ALT_SATIR_CSS)
  })

  it('Yazar ve Okur hücreleri rozettir; kısmi olmayan hücre değişmez (Yazar = üç eylem birden, yalnız okuma = soluk Okur)', async () => {
    await ac()
    expect(hucre(T['ku.m-stok'], FIRMA).textContent).toBe(T['ku.yazar'])
    expect(hucre(T['ku.m-siparis'], FIRMA).textContent).toBe(OKUR)
    expect(hucre(T['ku.m-kupon'], FIRMA).textContent).toBe(OKUR)
    expect(hucre(T['ku.m-fatura'], FIRMA).textContent).toBe('')
  })

  it('satış rolü (sistem): kısmi hücre aynı biçimde ("Okur" + "ekler, değiştirir", sil yok)', async () => {
    await ac()
    const h = hucre(T['ku.m-siparis'], T['pn.rol-sales'])
    expect(h.textContent).toBe(`${OKUR}ekler, değiştirir`)
    expect(h.querySelector('.vh-tablo-alt')?.textContent).toBe('ekler, değiştirir')
  })
})

