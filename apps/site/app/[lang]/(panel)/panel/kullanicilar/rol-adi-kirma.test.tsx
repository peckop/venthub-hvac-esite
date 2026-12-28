import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, render } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EPOSTA_RPC } from '@/lib/panel/kullanicilar/okuma'
import { sahteIstemci } from '@/lib/panel/kullanicilar/test-istemcisi'
import { MATRIS_BASLIK_KIRMA_CSS, ROLLER_AD_KIRMA_CSS } from './bolumler'
import { kullaniciMetniDilden } from './metin-dilden'
import KullanicilarSayfasi from './page'

/**
 * Uzun sistem rol adı ("Muhasebeci (müşavir)", gerçek verideki yedinci sistem rolü) iki tabloda da TAM okunur (STS-135). Hata: Roller tablosunda ad düğmesi 104 px,
 * metin 115 px (düğme `nowrap` + `…`: "Muhasebeci (müşav"); yetki tablosunda başlık 112 px sütuna (`--sutun-orta`) sığmayıp sağ kenarda kesiliyor ve tablo yatay kayıyordu
 * (`th` `nowrap`). jsdom'da yerleşim ÖLÇÜLEMEZ; bu sınav yapıyı sınar: ad DOM'da eksiksiz, ve ad düğmesi ile başlık hücresinin satır içi `nowrap` kuralını bölümün kendi
 * `<style>`ı (önemli kuralla) ezer. Gerçek ölçüm `?zor=1` ölçüm adresindedir. Sütun genişlikleri ve ortak tablo dosyası değişmez. Ağ yok: Supabase, kapı ve eylemler sahte.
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
const TOHUM = (kod: string, moduller: string[], eylemler: string[]) => ({ id: `rol-${kod}`, kod, ad: kod, sistem: true, moduller, eylemler })
const ROLLER = [
  TOHUM('super_admin', TUM, ['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'kullanici', 'firma_ayar']),
  TOHUM('admin', TUM, ['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'firma_ayar']),
  TOHUM('moderator', ['katalog', 'magaza'], ['gor', 'ekle', 'degistir']),
  TOHUM('warehouse', ['stok'], ['gor', 'ekle', 'degistir', 'ayar']),
  TOHUM('sales', ['satis', 'cari', 'servis'], ['gor', 'ekle', 'degistir']),
  TOHUM('viewer', [], ['gor']),
  TOHUM('user', [], []),
  // Gerçek veride yedinci personel sistem rolü: kod `muhasebe`, görünen ad "Muhasebeci (müşavir)".
  TOHUM('muhasebe', ['muhasebe'], ['gor']),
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
      role_permissions: [],
      admin_audit_log: [],
    }),
  )
  render(await coz(await KullanicilarSayfasi({ params: Promise.resolve({ lang }), searchParams: Promise.resolve({}) })))
}

beforeEach(() => {
  for (const f of [kapi, istemciFabrikasi, cagiran]) f.mockReset()
  kapi.mockResolvedValue(undefined)
  cagiran.mockResolvedValue({ oturumRolu: 'super_admin', kiraciId: KIRACI, benimId: BEN })
  window.innerWidth = 1604
})
afterEach(() => {
  cleanup()
  window.innerWidth = 1024
})

// BAĞIMSIZ beklenen: yazıdır, sözlük anahtarından okunmaz.
const UZUN_AD = 'Muhasebeci (müşavir)'
const roller = () => document.querySelector('[data-roller]') as HTMLElement
const matris = () => document.querySelector('[data-matris]') as HTMLElement
/** Bölümün kendi `<style>` metni (sayfada bölüm içinde, üretilmiş token dosyasında değil). */
const bolumKurali = (bolum: HTMLElement) => [...bolum.querySelectorAll('style')].map((s) => s.textContent).join('')

describe('uzun sistem rol adı iki tabloda tam okunur', () => {
  it('sözlükteki ad yazıyla aynı (sınavın dayanağı)', () => {
    expect(kullaniciMetniDilden('tr')['ku.oneri-muhasebe']).toBe(UZUN_AD)
  })

  it('Roller tablosu: ad düğmesi adı eksiksiz taşır ve bölüm `nowrap` + `…` kuralını önemli kuralla ezer (düğmede satır içi nowrap vardır)', async () => {
    await ac()
    const dugme = [...roller().querySelectorAll<HTMLElement>('[data-dt-baglanti] button')].find((b) => b.textContent === UZUN_AD)
    expect(dugme, 'ad düğmesi').toBeDefined()
    // Düğme satır içi `nowrap` taşır: bölüm kuralı yalnız `!important` ile onu ezebilir.
    expect(dugme?.style.whiteSpace).toBe('nowrap')
    const kural = bolumKurali(roller())
    expect(kural).toMatch(/\[data-roller\] tbody td:first-child button\{[^}]*white-space:normal!important/)
    expect(kural).toMatch(/\[data-roller\] tbody td:first-child button\{[^}]*text-overflow:clip!important/)
  })

  it('Yetki tablosu: başlık hücresi adı eksiksiz taşır ve bölüm `th` `nowrap` kuralını önemli kuralla ezer', async () => {
    await ac()
    const baslik = [...matris().querySelectorAll<HTMLElement>('thead th')].find((h) => h.textContent === UZUN_AD)
    expect(baslik, 'başlık hücresi').toBeDefined()
    expect(baslik?.style.whiteSpace).toBe('nowrap')
    expect(bolumKurali(matris())).toMatch(/\[data-matris\] th\{[^}]*white-space:normal!important/)
  })

  it('iki satırlı ad düğmesi komşu satıra binmez: dikey iç boşluk en çok 2 px (satır 37 px, iki satır metin ~32 px)', () => {
    expect(ROLLER_AD_KIRMA_CSS).toMatch(/padding-block:2px!important/)
  })

  it('kurallar dışa aktarılan metindir ve bölümde aynen durur; sütun genişliğine ve ortak tablo dosyasına dokunmaz', async () => {
    await ac()
    expect(bolumKurali(roller())).toBe(ROLLER_AD_KIRMA_CSS)
    expect(bolumKurali(matris())).toContain(MATRIS_BASLIK_KIRMA_CSS)
    // Yalnız kırma: genişlik, yükseklik ya da sütun ölçüsü kuralı yok (diğer sütunların bugünkü ölçüsü değişmez).
    for (const css of [ROLLER_AD_KIRMA_CSS, MATRIS_BASLIK_KIRMA_CSS]) expect(css).not.toMatch(/(?:^|[;{])\s*(?:width|min-width|max-width|height)\s*:/)
    const tablo = readFileSync(join(process.cwd(), 'styles', 'tokens', 'tablo.css'), 'utf8')
    expect(tablo).not.toContain('[data-roller]')
  })
})
