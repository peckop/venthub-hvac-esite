import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode, Suspense } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ANON_ANAHTAR, fiyatSatiri, type KayitliIstek, kurSatiri, listeSatiri, sahteIstemci, type SahteYanitlar } from '@/lib/panel/fiyatlar/test-destek'
import { EKSIK_ANAHTARLAR, FIYAT_ANAHTARLARI } from './metin'
import FiyatlarSayfasi from './page'

/**
 * URN-376: panel › Fiyatlar (okuma). Ağ yok: gerçek Supabase istemcisi + sahte PostgREST (lib/panel/fiyatlar/test-destek.ts); kapı, kiracı ve yönlendirme sahte.
 * Bugün sabit (2026-12-25 İstanbul): kurun taze/bayat hâli tarihle ölçülür.
 */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
const yonlendir = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }))
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
vi.mock('@/lib/panel/urunler/kiraci', () => ({ kiraciKimligiOku: async () => '11111111-1111-4111-8111-111111111111' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => yonlendir,
  usePathname: () => '/tr/panel/fiyatlar',
}))

const SERI_ID = '22222222-2222-4222-8222-222222222222'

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

const model = (n: number, ek: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: `m-${n}`, sku: `SKU-${n}`, model_kodu: `VRT-${n}`, ad_tr: `Fan ${n}`, ad_en: `Fan EN ${n}`, aile_id: SERI_ID, aile_ad_tr: 'Lineo', marka_ad: 'Vortice',
  durum: 'yayinda', teklif_modu: true, kdv_orani: 20, gorsel_sayisi: 1, stok_adedi: null, fiyat: { min: null, max: null, para_birimi: null }, ...ek,
})
const rpcYaniti = (satirlar: unknown[], toplam = satirlar.length): { veri: unknown } => ({ veri: { toplam, sayfa: 1, boyut: 50, satirlar } })

/** Tam dolu çalışma: iki liste, iki para birimi, fiyatsız model, teklif modu kapalı model, taze kur. */
function dolu(): SahteYanitlar {
  return {
    'kur-USD': { veri: [kurSatiri('USD', 48.2, '2026-12-24'), kurSatiri('USD', 48.1, '2026-12-23')] },
    'kur-EUR': { veri: [kurSatiri('EUR', 56.25, '2026-12-24')] },
    liste: { veri: [listeSatiri('l1', 'PERAKENDE', { segment: 'son-kullanici' }), listeSatiri('l2', 'BAYI-EUR', { para_birimi: 'EUR', gecerli_bit: '2026-12-31' })] },
    fiyat: { veri: [fiyatSatiri('f1', 'm-1', 'l1', 'TRY', 1000, 20, 1200), fiyatSatiri('f2', 'm-1', 'l2', 'EUR', 25, 20, 30), fiyatSatiri('f3', 'm-3', 'l1', 'USD', 10, 0, 10)] },
    seri: { veri: [{ id: SERI_ID, ad_tr: 'Lineo', durum: 'yayinda' }] },
    rpc: rpcYaniti([model(1), model(2), model(3, { teklif_modu: false })]),
  }
}

async function ac(yanitlar: SahteYanitlar, sorgu: Record<string, string> = {}, lang = 'tr', istekler: KayitliIstek[] = []) {
  istemciFabrikasi.mockResolvedValue(sahteIstemci(yanitlar, istekler))
  const el = await FiyatlarSayfasi({ params: Promise.resolve({ lang }), searchParams: Promise.resolve(sorgu) })
  render(await coz(el))
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-25T09:00:00Z') })
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
  yonlendir.replace.mockReset()
  yonlendir.refresh.mockReset()
  localStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const kurKarti = (para: 'USD' | 'EUR'): HTMLElement => document.querySelector(`[data-kur="${para}"]`) as HTMLElement
const tablo = (): HTMLElement => screen.getByRole('table', { name: 'Fiyatlar' })

describe('fiyatlar sayfası: kapı ve dil', () => {
  it('kapı geçmezse sayfa çizilmez, istemci kurulmaz, dil okunmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(FiyatlarSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404', async () => {
    await expect(ac(dolu(), {}, 'de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('yükleniyor: kur, liste ve model bölümleri ayrı Suspense sınırlarında; başlık hemen gelir', async () => {
    const istekler: KayitliIstek[] = []
    istemciFabrikasi.mockResolvedValue(sahteIstemci(dolu(), istekler))
    const el = await FiyatlarSayfasi({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve({}) })
    const sinirlar = suspenseleriBul(el)
    expect(sinirlar).toHaveLength(3)
    render(
      <>
        {sinirlar.map((s, i) => (
          <div key={i}>{s.props.fallback}</div>
        ))}
      </>,
    )
    expect(screen.getAllByLabelText('Katalog yükleniyor…').length).toBe(3)
  })
})

describe('fiyatlar sayfası: dolu veri', () => {
  it('başlık, alt metin, kayıt çubuğu: Kaydet, Vazgeç, Grup ekle, Geri al devre dışı + "Henüz açık değil"; Kayıtlı yazar', async () => {
    await ac(dolu())
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Fiyatlar')
    expect(screen.getByText(/Her model fiyatı kendi para birimi ve KDV durumuyla tutulur/)).toBeTruthy()
    expect(screen.getByText('Kayıtlı')).toBeTruthy()
    for (const ad of ['Kaydet', 'Değişiklikleri geri al', 'Grup ekle', 'Geri al']) {
      const dugme = screen.getByRole('button', { name: ad })
      expect((dugme as HTMLButtonElement).disabled, ad).toBe(true)
      expect(dugme.getAttribute('title'), ad).toBe('Henüz açık değil')
    }
  })

  it('kur kartı: USD ve EUR en yeni kayıt, değer ve tarih görünür, taze (bayat işareti yok); kaynak TCMB; ayarlar bağlantısı', async () => {
    await ac(dolu())
    const usd = kurKarti('USD')
    const eur = kurKarti('EUR')
    expect(within(usd).getByText('1 USD kaç TL')).toBeTruthy()
    expect(within(usd).getByText('48,20 ₺')).toBeTruthy() // 24 Aralık kaydı; 23 Aralık (48,10) değil
    expect(within(eur).getByText('56,25 ₺')).toBeTruthy()
    expect(usd.textContent).toContain('24')
    expect(usd.textContent).toContain('TCMB günlük')
    expect(usd.hasAttribute('data-bayat')).toBe(false)
    expect(eur.hasAttribute('data-bayat')).toBe(false)
    expect(screen.getByRole('link', { name: 'Ayarları aç' }).getAttribute('href')).toBe('/tr/panel/plan/mu-ayarlar')
  })

  it('yuvarlama seçenekleri yerinde ve devre dışı (yazma yok)', async () => {
    await ac(dolu())
    const grup = screen.getByRole('group', { name: 'Sitede yuvarlama' })
    for (const ad of ['Kuruşlu', 'Tam lira', ',90', ',99']) {
      const chip = within(grup).getByRole('button', { name: ad })
      expect((chip as HTMLButtonElement).disabled, ad).toBe(true)
      expect(chip.getAttribute('title'), ad).toBe('Henüz açık değil')
    }
  })

  it('fiyat listeleri: iki liste, segment, para birimi, geçerlilik, durum', async () => {
    await ac(dolu())
    const l1 = document.querySelector('[data-liste="PERAKENDE"]') as HTMLElement
    const l2 = document.querySelector('[data-liste="BAYI-EUR"]') as HTMLElement
    expect(l1.textContent).toContain('son-kullanici')
    expect(l1.textContent).toContain('TRY')
    expect(l1.textContent).toContain('Aktif')
    expect(l1.textContent).toContain('Yayında')
    expect(l1.textContent).toContain('Süresiz')
    expect(l2.textContent).toContain('EUR')
    expect(l2.textContent).toContain('31')
  })

  it('model tablosu: çoklu liste ve çoklu para birimi, simge VERİDEN; fiyatsız model "Fiyatsız"; teklif modu açıkta "Yalnız teklif", kapalıda KDV dahil tutar', async () => {
    await ac(dolu())
    const t = within(tablo())
    const basliklar = t.getAllByRole('columnheader').map((h) => h.textContent ?? '')
    for (const ad of ['Model', 'Fiyat', 'Sitede']) expect(basliklar.some((b) => b.includes(ad)), ad).toBe(true)
    // Fan 1: iki kayıt (TRY ve EUR), net tutarlar kendi para biriminde; liste kodu, KDV ve KDV dahil tutar alt satırda.
    // Sıra liste koduna göredir (BAYI-EUR, PERAKENDE): hesap ve toplama yok, hepsi kendi para biriminde.
    expect(t.getByText('€25 · ₺1.000')).toBeTruthy()
    expect(t.getByText('BAYI-EUR · %20 · €30 KDV dahil | PERAKENDE · %20 · ₺1.200 KDV dahil')).toBeTruthy()
    // Fan 2: fiyat kaydı yok.
    expect(t.getAllByText('Fiyatsız').length).toBe(1)
    // Fan 3: USD, KDV %0; teklif modu kapalı: Sitede hücresi kaydın brut tutarı.
    expect(t.getAllByText('$10').length).toBeGreaterThanOrEqual(1)
    expect(t.getAllByText('Yalnız teklif').length).toBe(2)
    expect(t.getByText('Fan 1')).toBeTruthy()
    expect(t.getByText(/VRT-1 · Vortice/)).toBeTruthy()
  })

  it('model sayısı gösterilir; yalnız verilen modellerin fiyatı istenir; yalnız GET (RPC hariç), anon anahtar; kur sorguları TRY tabanlı', async () => {
    const istekler: KayitliIstek[] = []
    await ac(dolu(), {}, 'tr', istekler)
    expect(istekler.every((i) => i.apikey === ANON_ANAHTAR)).toBe(true)
    expect(istekler.filter((i) => i.yontem !== 'GET').map((i) => i.kaynak)).toEqual(['rpc'])
    const fiyat = istekler.find((i) => i.kaynak === 'fiyat')
    expect(fiyat?.adres.searchParams.get('model_id')).toBe('in.(m-1,m-2,m-3)')
    for (const k of istekler.filter((i) => i.kaynak.startsWith('kur-'))) expect(k.adres.searchParams.get('base_ccy')).toBe('eq.TRY')
    expect(screen.getByText('3 model')).toBeTruthy()
  })

  it('Sitede süzgeci adrese yazılır (Gizliler = taslak)', async () => {
    await ac(dolu())
    fireEvent.click(screen.getByRole('button', { name: /^Sitede/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Gizli/ }))
    expect(yonlendir.replace).toHaveBeenLastCalledWith('/tr/panel/fiyatlar?lk-s-durum=taslak', { scroll: false })
  })

  it('URN-435: seçili satırlarda CSV/Excel düğmesi YOKTUR (yuva yok: tarayıcı kayıtlarından izsiz dosya üretilmez)', async () => {
    await ac(dolu())
    fireEvent.click(within(tablo()).getAllByRole('checkbox')[1]!)
    expect(screen.queryByRole('button', { name: 'Dışa aktar' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Excel \(seçili\)/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /CSV/ })).toBeNull()
  })

  it('alış, maliyet ve marj sütunları sütun panelinde (varsayılan gizli, tabloda başlığı yok); değer uydurulmaz', async () => {
    await ac(dolu())
    expect(within(tablo()).queryByRole('columnheader', { name: /Alış|Maliyet|Kâr oranı/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Sütunlar/ }))
    const panel = await screen.findByRole('dialog', {}, { timeout: 2000 })
    for (const ad of ['Alış', 'Maliyet', 'Kâr oranı']) expect(within(panel).getByText(ad), ad).toBeTruthy()
    // Sütunlar açılınca hücreler "—" ve ipucu "Henüz açık değil"; hiçbir satırda tutar yok.
    for (const ad of ['Alış', 'Maliyet', 'Kâr oranı']) fireEvent.click(within(panel).getByRole('checkbox', { name: ad }))
    const basliklar = within(tablo()).getAllByRole('columnheader').map((h) => h.textContent ?? '')
    for (const ad of ['Alış', 'Maliyet', 'Kâr oranı']) expect(basliklar.some((b) => b.includes(ad)), ad).toBe(true)
    const ipuclu = Array.from(tablo().querySelectorAll('[title="Henüz açık değil"]')).filter((e) => (e.textContent ?? '').includes('—'))
    expect(ipuclu.length).toBe(9) // 3 model × 3 sütun
  })
})

describe('fiyatlar sayfası: kur bayatlığı', () => {
  it('bayat kur: tarih görünür ve bayat işaretlenir; eşikte (3 gün) olan işaretlenmez', async () => {
    const y = dolu()
    y['kur-USD'] = { veri: [kurSatiri('USD', 48.2, '2026-12-20')] } // 5 gün
    y['kur-EUR'] = { veri: [kurSatiri('EUR', 56.25, '2026-12-22')] } // 3 gün: eşikte, taze
    await ac(y)
    expect(kurKarti('USD').hasAttribute('data-bayat')).toBe(true)
    expect(kurKarti('USD').textContent).toContain('20')
    expect(kurKarti('EUR').hasAttribute('data-bayat')).toBe(false)
  })

  it('elle girilmiş kur ve kur farkı payı yazılır', async () => {
    const y = dolu()
    y['kur-USD'] = { veri: [kurSatiri('USD', 49.5, '2026-12-24', { source: 'manual', spread_pct: 1.5 })] }
    await ac(y)
    expect(kurKarti('USD').textContent).toContain('49,50 ₺ +%1,5')
    expect(kurKarti('USD').textContent).toContain('Elle')
  })

  it('sözlükte olmayan anahtarlar bilinir: eksik listesi gerçekle örtüşür (anahtar sözlüğe girince bu test kırılır, satır silinir)', async () => {
    const { sozluk } = await import('@/i18n')
    for (const dil of ['tr', 'en'] as const) {
      const s: Readonly<Record<string, string>> = sozluk(dil)
      const eksik = FIYAT_ANAHTARLARI.filter((a) => s[a] === undefined)
      expect(eksik).toEqual([...EKSIK_ANAHTARLAR])
    }
  })
})

describe('fiyatlar sayfası: boş, okunamadı ve yetkisiz ayrı durumlardır', () => {
  it('kur kaydı yok ve liste yok: "Henüz kayıt yok."; uyarı (alert) değildir', async () => {
    const y = dolu()
    y['kur-USD'] = { veri: [] }
    y['kur-EUR'] = { veri: [] }
    y.liste = { veri: [] }
    await ac(y)
    expect(document.querySelector('[data-kur-yok]')?.textContent).toBe('Henüz kayıt yok.')
    expect(document.querySelector('[data-liste-yok]')?.textContent).toBe('Henüz kayıt yok.')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('kur tablosu okunamadı: "Liste okunamadı." uyarısı; kayıt yok metni YOK; kalan bölümler çizilir', async () => {
    const y = dolu()
    y['kur-USD'] = { kod: 'XX000' }
    await ac(y)
    expect(screen.getByRole('alert').textContent).toBe('Liste okunamadı.')
    expect(document.querySelector('[data-kur-yok]')).toBeNull()
    expect(document.querySelector('[data-liste="PERAKENDE"]')).toBeTruthy()
    expect(within(tablo()).getByText('Fan 1')).toBeTruthy()
  })

  it('liste yetkisiz: "Bu listeyi görme yetkiniz yok."; okunamadıdan ayrı; model fiyatları yine çizilir', async () => {
    const y = dolu()
    y.liste = { kod: '42501' }
    await ac(y)
    expect(screen.getByRole('alert').textContent).toBe('Bu listeyi görme yetkiniz yok.')
    expect(within(tablo()).getByText('€25 · ₺1.000')).toBeTruthy()
  })

  it('fiyat kayıtları okunamadı: satırlar çizilir ama hücre "Fiyatsız" DEĞİL "Liste okunamadı." yazar', async () => {
    const y = dolu()
    y.fiyat = { kod: 'XX000' }
    await ac(y)
    const t = within(tablo())
    expect(t.getByText('Fan 1')).toBeTruthy()
    expect(t.queryByText('Fiyatsız')).toBeNull()
    expect(t.getAllByText('Liste okunamadı.').length).toBe(3)
  })

  it('fiyat kayıtları yetkisiz: hücre "Bu listeyi görme yetkiniz yok."', async () => {
    const y = dolu()
    y.fiyat = { kod: '42501' }
    await ac(y)
    expect(within(tablo()).getAllByText('Bu listeyi görme yetkiniz yok.').length).toBe(3)
  })

  it('model satırları okunamadı ve yetkisiz: liste kalıbının hata durumu; fiyat sorgusu atılmaz', async () => {
    const istekler: KayitliIstek[] = []
    const y = dolu()
    y.rpc = { kod: 'XX000' }
    await ac(y, {}, 'tr', istekler)
    expect(screen.getAllByRole('alert').some((e) => (e.textContent ?? '').includes('okunamadı'))).toBe(true)
    expect(istekler.some((i) => i.kaynak === 'fiyat')).toBe(false)
    cleanup()
    const y2 = dolu()
    y2.rpc = { kod: '42501' }
    await ac(y2)
    expect(screen.getAllByRole('alert').some((e) => (e.textContent ?? '').includes('yetkiniz yok'))).toBe(true)
  })

  it('hiç model yok (süzgeçsiz): tablo yerine "Henüz kayıt yok."', async () => {
    const y = dolu()
    y.rpc = rpcYaniti([], 0)
    await ac(y)
    expect(screen.queryByRole('table', { name: 'Fiyatlar' })).toBeNull()
    expect(screen.getAllByText('Henüz kayıt yok.').length).toBeGreaterThanOrEqual(1)
  })
})

describe('fiyatlar sayfası: EN', () => {
  it('başlık, kur etiketi, tarih ve tutar biçimi İngilizce; simge yine veriden', async () => {
    await ac(dolu(), {}, 'en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Prices')
    expect(within(kurKarti('USD')).getByText('48.20 ₺')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open settings' }).getAttribute('href')).toBe('/en/panel/plan/mu-ayarlar')
    const t = within(screen.getByRole('table', { name: 'Prices' }))
    expect(t.getByText('€25 · ₺1,000')).toBeTruthy()
    expect(t.getByText('Fan EN 1')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Save' }).getAttribute('title')).toBe('Not available yet')
  })
})

describe('kaynak taraması', () => {
  const klasor = path.dirname(fileURLToPath(import.meta.url))
  const oku = (...p: string[]): string => readFileSync(path.join(klasor, ...p), 'utf8')
  const sayfa = oku('page.tsx')
  const okuma = oku('../../../../../lib/panel/fiyatlar/okuma.ts')
  // Yasak kalıplar parçalı yazılır: bu dosyanın kendisi tip kaçışı ve yetki kaçağı kalıbı içermesin.
  const YASAK = new RegExp(['service_role', 'console\\.', ['user', 'metadata'].join('_'), ['raw', 'user', 'meta', 'data'].join('_'), ['as unknown', 'as'].join(' '), ['@ts', 'expect', 'error'].join('-'), ['@ts', 'ignore'].join('-')].join('|'))

  it('sayfa ilk satırda kapıyı çağırır; yönetici anahtarı, console, tip kaçışı yok; okuma katmanında yazma ve RPC yok; yalnız oturumlu istemci', () => {
    const govde = sayfa.slice(sayfa.indexOf('export default async function'))
    expect(govde.indexOf('await panelKapisi()')).toBeGreaterThan(-1)
    expect(govde.indexOf('await panelKapisi()')).toBeLessThan(govde.indexOf('await params'))
    for (const dosya of [sayfa, okuma, oku('bolumler.tsx'), oku('fiyat-liste.tsx'), oku('../../../../../lib/panel/fiyatlar/kur.ts'), oku('../../../../../lib/panel/fiyatlar/birlestir.ts')]) {
      expect(dosya).not.toMatch(YASAK)
    }
    expect(okuma).not.toMatch(/\.(insert|update|upsert|delete|rpc)\(/)
    expect(sayfa).toContain('supabaseSunucuIstemcisi')
    expect(sayfa).not.toMatch(/createClient|supabaseYonetici/)
  })

  it('istemci bileşeni tam sözlüğü taşımaz (kural 4): fiyat-liste.tsx i18n içe almaz', () => {
    const ist = oku('fiyat-liste.tsx')
    expect(ist.startsWith("'use client'")).toBe(true)
    expect(ist).not.toMatch(/from '@\/i18n/)
  })
})
