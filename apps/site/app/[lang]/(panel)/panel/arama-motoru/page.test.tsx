import { readFileSync } from 'node:fs'
import path from 'node:path'

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { Children, Suspense, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SEO_ANAHTARLARI } from '@/components/panel/site-seo/metin'
import { sozluk } from '@/i18n'
import { SABIT_TANIMLAR } from '@/lib/panel/site-seo/sabit'
import { type SatirVerisi, sahteVeritabani } from '@/lib/services/katalog/test-destek'
import { ESKI_ADRES_HARITASI, GONE_ADRESLERI } from '@/lib/yonlendirme'

import { aramaMotoruMetniDilden } from './metin-dilden'
import AramaMotoruSayfasi from './page'

/** URN-390: panel › Arama motoru ve Yönlendirmeler (okuma). Ağ yok: Supabase ve kapı sahte. Oturumlu ölçüm yapılmadı. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
vi.mock('@/lib/panel/urunler/kiraci', () => ({ kiraciKimligiOku: async () => '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

const GRUP: SatirVerisi = { tenant_id: '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30', id: 'k1', ust_id: null, kademe: 1, sira: 1, kod: 'konut', baslik: false, durum: 'yayinda', slug_tr: 'konut-havalandirma-urunleri', slug_en: 'residential-ventilation-products', ad_tr: 'Konut Havalandırma Ürünleri', ad_en: 'Residential Ventilation Products' }
const TUR: SatirVerisi = { tenant_id: '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30', id: 'k2', ust_id: 'k1', kademe: 2, sira: 1, kod: 'bathroom-toilet-fans', baslik: false, durum: 'yayinda', slug_tr: 'banyo-fanlari', slug_en: 'bathroom-fans', ad_tr: 'Banyo Fanları', ad_en: 'Bathroom Fans' }
const SERI: SatirVerisi = { tenant_id: '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30', id: 'a1', sira: 1, kod: 'vortice-lineo', durum: 'yayinda', tur_sira: 0, slug_tr: 'vortice-lineo-kanal-fanlari', slug_en: 'vortice-lineo-inline-duct-fans', ad_tr: 'Vortice Lineo Kanal Fanları', ad_en: 'Vortice Lineo Inline Duct Fans' }
const YAZI: SatirVerisi = { tenant_id: '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30', id: 'y1', kod: 'kanal-tipi-fan-nedir', tur: 'rehber', durum: 'yayinda', slug_tr: 'kanal-tipi-fan-nedir-nerede-kullanilir', baslik_tr: 'Kanal Tipi Fan Nedir?', ozet_tr: 'Özet metni.' }
const TABLOLAR = { katalog_kategori: [GRUP, TUR], katalog_aile: [SERI], icerik_yazi: [YAZI] }
/** Fikstürdeki satır sayısı (bir grup, bir tür, bir seri, bir yazı) + sabit tanımlar: sayfa sayısının bağımsız hesabı. */
const BEKLENEN_SAYFA = SABIT_TANIMLAR.length + 4

/** Sunucu (async) bileşenleri ağaçta çözer: Suspense içindeki veri bileşeni de bekletilir. */
async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

function suspenseBul(dugum: ReactNode): ReactElement<{ fallback?: ReactNode }> | null {
  if (!isValidElement(dugum)) return null
  const el = dugum as ReactElement<{ children?: ReactNode; fallback?: ReactNode }>
  if (el.type === Suspense) return el
  for (const c of Children.toArray(el.props.children)) {
    const r = suspenseBul(c)
    if (r !== null) return r
  }
  return null
}

type Ozellikler = { lang?: string; ara?: Record<string, string | string[] | undefined>; tablolar?: Record<string, readonly SatirVerisi[]>; hatalar?: Record<string, { message: string; code: string }> }

function sahne({ tablolar = TABLOLAR, hatalar }: Ozellikler = {}): void {
  istemciFabrikasi.mockResolvedValue(sahteVeritabani({ tablolar, ...(hatalar === undefined ? {} : { hatalar }) }).istemci)
}

async function ac(o: Ozellikler = {}) {
  sahne(o)
  const dugum = await AramaMotoruSayfasi({ params: Promise.resolve({ lang: o.lang ?? 'tr' }), searchParams: Promise.resolve(o.ara ?? {}) })
  return render(await coz(dugum))
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
  localStorage.clear()
  window.history.replaceState(null, '', '/')
})
afterEach(() => cleanup())

describe('arama motoru sayfası: kapı ve girdi', () => {
  it('kapı geçmezse sayfa çizilmez, istemci kurulmaz, dil okunmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(AramaMotoruSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404', async () => {
    await expect(ac({ lang: 'de' })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('yükleniyor: seo veri bölümü Suspense içinde; başlık hemen gelir', async () => {
    sahne()
    const el = await AramaMotoruSayfasi({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve({}) })
    const sinir = suspenseBul(el)
    expect(sinir).not.toBeNull()
    expect(isValidElement(sinir?.props.fallback)).toBe(true)
  })
})

describe('arama motoru bölümü', () => {
  it('varsayılan ve bilinmeyen bölüm seo: başlık, durum satırı (N sayfa · O özel), dört sütun, gerçek satırlar', async () => {
    for (const ara of [{}, { bolum: 'seo' }, { bolum: 'bilinmeyen' }, { bolum: '' }, { bolum: 'YONLENDIRME' }]) {
      await ac({ ara })
      expect(screen.getByRole('heading', { level: 1 }).textContent, JSON.stringify(ara)).toBe('Arama motoru')
      expect(screen.getByRole('status').textContent).toContain(`${BEKLENEN_SAYFA} sayfa · 0 özel`)
      const basliklar = within(screen.getByRole('table')).getAllByRole('columnheader').map((h) => h.textContent ?? '')
      for (const b of ['Sayfa', 'Adres', 'Arama başlığı', 'Durum']) expect(basliklar.some((x) => x.includes(b)), b).toBe(true)
      expect(screen.getAllByText('Konut Havalandırma Ürünleri').length).toBeGreaterThan(0)
      expect(screen.getAllByText('/tr/urunler/konut-havalandirma-urunleri').length).toBeGreaterThan(0)
      expect(screen.getAllByText('Konut Havalandırma Ürünleri | VentHub').length).toBeGreaterThan(0)
      cleanup()
    }
  })

  it('"Yönlendirme ekle" seo bölümünde çizilmez; sayfa hiçbir veri yazmaz', async () => {
    await ac()
    expect(screen.queryByRole('button', { name: 'Yönlendirme ekle' })).toBeNull()
  })

  it('arama adresten gelir (lk-q): "hakkımızda" yazan arama yalnız eşleşen satırları bırakır; bolum parametresi liste sorgusuna taşınmaz', async () => {
    await ac({ ara: { 'lk-q': 'hakkımızda', bolum: 'seo' } })
    const tablo = screen.getByRole('table')
    expect(within(tablo).getAllByText('Hakkımızda').length).toBeGreaterThan(0)
    expect(within(tablo).queryByText('Konut Havalandırma Ürünleri')).toBeNull()
  })

  it('EN panel: başlık ve sütun adları İngilizce; EN adres ana satırda değil, TR adres ana (prototip), EN başlık gösterilir', async () => {
    await ac({ lang: 'en' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(sozluk('en')['pn.site-seo'])
    expect(screen.getByRole('status').textContent).toContain(`${BEKLENEN_SAYFA} pages · 0 custom`)
    expect(screen.getAllByText('Residential Ventilation Products | VentHub').length).toBeGreaterThan(0)
    expect(screen.queryByText('Konut Havalandırma Ürünleri | VentHub')).toBeNull()
  })

  it('kayıt yok değil okunamadı ve yetkisiz ayrı durumlardır: uyarı çizilir, tablo yok', async () => {
    await ac({ hatalar: { katalog_kategori: { message: 'gizli ayrıntı', code: 'XX000' } } })
    expect(screen.getByRole('alert').textContent).toBe(sozluk('tr')['liste.okunamadi'])
    expect(screen.queryByRole('table')).toBeNull()
    expect(document.body.textContent).not.toContain('gizli ayrıntı')
    cleanup()
    await ac({ hatalar: { icerik_yazi: { message: 'gizli', code: '42501' } } })
    expect(screen.getByRole('alert').textContent).toBe(sozluk('tr')['liste.yetkisiz'])
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('düzenleme eylemi devre dışı: satır menüsündeki "Başlık ve açıklamayı düzenle" tıklanamaz', async () => {
    await ac()
    fireEvent.click(screen.getAllByRole('button', { name: sozluk('tr')['dt.eylemler'] })[0]!)
    const eylem = screen.getByRole('menuitem', { name: 'Başlık ve açıklamayı düzenle' })
    expect(eylem.hasAttribute('disabled') || eylem.getAttribute('aria-disabled') === 'true').toBe(true)
  })
})

describe('yönlendirmeler bölümü', () => {
  const TOPLAM = ESKI_ADRES_HARITASI.size + GONE_ADRESLERI.size

  it('başlık, durum satırı (gerçek tablo sayısı), üç sütun; "Yönlendirme ekle" devre dışı ve açıklaması "Henüz açık değil"', async () => {
    await ac({ ara: { bolum: 'yonlendirme' } })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Yönlendirmeler')
    expect(screen.getByRole('status').textContent).toContain(`${TOPLAM} yönlendirme`)
    const basliklar = within(screen.getByRole('table')).getAllByRole('columnheader').map((h) => h.textContent ?? '')
    for (const b of ['Eski adres', 'Yeni adres', 'Tür']) expect(basliklar.some((x) => x.includes(b)), b).toBe(true)
    const ekle = screen.getByRole('button', { name: 'Yönlendirme ekle' })
    expect((ekle as HTMLButtonElement).disabled).toBe(true)
    expect(ekle.getAttribute('title')).toBe('Henüz açık değil')
    fireEvent.click(ekle)
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
  })

  it('satırlar sitenin gerçek 308 haritasıdır: ilk satırın eski ve yeni adresi proxy haritasıyla aynı, tür "308 · kalıcı"; sayfalama 50`şer', async () => {
    await ac({ ara: { bolum: 'yonlendirme' } })
    const [ilkEski, ilkYeni] = [...ESKI_ADRES_HARITASI.entries()][0] ?? ['', '']
    const tablo = screen.getByRole('table')
    expect(within(tablo).getAllByText(ilkEski).length).toBeGreaterThan(0)
    expect(within(tablo).getAllByText(ilkYeni).length).toBeGreaterThan(0)
    expect(within(tablo).getAllByText('308 · kalıcı').length).toBeGreaterThan(0)
    expect(within(tablo).getAllByRole('row').length).toBeLessThanOrEqual(51)
  })

  it('arama eski ya da yeni adreste çalışır; eşleşmeyen arama süzgeç sonucu boş metnini gösterir', async () => {
    await ac({ ara: { bolum: 'yonlendirme', 'lk-q': '/en/account/addresses' } })
    expect(within(screen.getByRole('table')).getAllByText('/en/account/addresses').length).toBeGreaterThan(0)
    cleanup()
    await ac({ ara: { bolum: 'yonlendirme', 'lk-q': 'bu-adres-hic-yok-xyz' } })
    expect(screen.getByText('Bu arama ya da süzgeçle yönlendirme bulunamadı.')).toBeTruthy()
  })

  it('"Kaldır" satır eylemi çizilir ama devre dışıdır', async () => {
    await ac({ ara: { bolum: 'yonlendirme' } })
    fireEvent.click(screen.getAllByRole('button', { name: sozluk('tr')['dt.eylemler'] })[0]!)
    const eylem = screen.getByRole('menuitem', { name: 'Kaldır' })
    expect(eylem.hasAttribute('disabled') || eylem.getAttribute('aria-disabled') === 'true').toBe(true)
  })

  it('SM-8 sapması açıktır: liste "salt okunur" notunu taşır', async () => {
    await ac({ ara: { bolum: 'yonlendirme' } })
    expect(screen.getByRole('status').textContent).toContain('yalnız okunur')
  })
})

describe('metin ve kaynak', () => {
  it('her ekran anahtarının iki dilde de dolu bir değeri vardır (sözlükte ya da yedekte)', () => {
    for (const dil of ['tr', 'en'] as const) {
      const metin = aramaMotoruMetniDilden(dil)
      for (const anahtar of SEO_ANAHTARLARI) expect(metin[anahtar], `${dil}/${anahtar}`).toBeTruthy()
      expect(metin['seo.durum']).toContain('{n}')
      expect(metin['seo.durum']).toContain('{o}')
      expect(metin['yon.durum']).toContain('{n}')
    }
  })

  it('sayfa dosyaları veri yazmaz: ekleme, güncelleme, silme, upsert, rpc, yönetici anahtarı yok', () => {
    const klasor = path.resolve(process.cwd(), 'app/[lang]/(panel)/panel/arama-motoru')
    const dosyalar = [path.join(klasor, 'page.tsx'), path.join(klasor, 'govde.tsx'), path.resolve(process.cwd(), 'lib/panel/site-seo/okuma.ts')]
    for (const dosya of dosyalar) {
      const kaynak = readFileSync(dosya, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
      expect(kaynak, dosya).not.toMatch(/\.(insert|update|delete|upsert|rpc)\(|service_role|SERVICE_ROLE/)
    }
  })

  it('kapı page.tsx`in ilk işlemidir (dil okunmadan önce)', () => {
    const kaynak = readFileSync(path.resolve(process.cwd(), 'app/[lang]/(panel)/panel/arama-motoru/page.tsx'), 'utf8').replace(/\r\n/g, '\n')
    const govde = kaynak.slice(kaynak.indexOf('export default async function'))
    expect(govde.indexOf('await panelKapisi()')).toBeGreaterThan(-1)
    expect(govde.indexOf('await panelKapisi()')).toBeLessThan(govde.indexOf('await params'))
  })
})
