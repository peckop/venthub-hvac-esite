import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode, Suspense } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { grupSatiri, kategoriSatiri, type KayitliIstek, ozellikSatiri, sahteIstemci, type SahteYanitlar } from '@/lib/panel/teknik-alanlar/test-destek'
import { EKSIK_ANAHTARLAR, TEKNIK_ANAHTARLARI } from './metin'
import TeknikAlanlarSayfasi from './page'

/**
 * URN-378: panel › Teknik alanlar (okuma). Ağ yok: gerçek Supabase istemcisi + sahte PostgREST (lib/panel/teknik-alanlar/test-destek.ts); kapı ve yönlendirme sahte.
 * Tür kodları depodaki 23 Aralık 2026 anlık görüntüsündendir (jet-fans, atex-fans: ikisinde de phase, voltage_v, weight_kg var).
 */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const istemciFabrikasi = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: istemciFabrikasi }))
/** URN-382: kiracı doğrulanmış belirteçten gelir; bu testte oturum sahte (kiracı var). */
vi.mock('@/lib/panel/urunler/kiraci', () => ({ kiraciKimligiOku: async () => '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30' }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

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

function dolu(): SahteYanitlar {
  return {
    ozellik: {
      veri: [
        ozellikSatiri('voltage_v', 'elektrik', { etiket_tr: 'Gerilim', etiket_en: 'Voltage', birim: 'V', sira: 0 }),
        ozellikSatiri('phase', 'elektrik', { etiket_tr: 'Faz', etiket_en: 'Phase', sira: 1 }),
        ozellikSatiri('weight_kg', 'olcu', { etiket_tr: 'Ağırlık', etiket_en: 'Weight', birim: 'kg' }),
        ozellikSatiri('motor_type', 'olcu', { etiket_tr: 'Motor tipi', durum: 'taslak' }),
      ],
    },
    grup: { veri: [grupSatiri('olcu', 2, { etiket_tr: 'Ölçü', etiket_en: 'Dimensions' }), grupSatiri('elektrik', 1, { etiket_tr: 'Elektrik', etiket_en: 'Electrical' })] },
    kategori: { veri: [kategoriSatiri('jet-fans', { ad_tr: 'Jet fanlar', ad_en: 'Jet fans', kart_kolonlari: ['phase'] }), kategoriSatiri('atex-fans', { ad_tr: 'Atex fanlar', ad_en: 'ATEX fans' })] },
  }
}

async function ac(yanitlar: SahteYanitlar, lang = 'tr', istekler: KayitliIstek[] = []) {
  istemciFabrikasi.mockResolvedValue(sahteIstemci(yanitlar, istekler))
  const el = await TeknikAlanlarSayfasi({ params: Promise.resolve({ lang }) })
  render(await coz(el))
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  istemciFabrikasi.mockReset()
})
afterEach(() => cleanup())

describe('teknik alanlar sayfası: kapı ve dil', () => {
  it('kapı geçmezse sayfa çizilmez, istemci kurulmaz, dil okunmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    const params = Promise.resolve({ lang: 'tr' })
    const izle = vi.spyOn(params, 'then')
    await expect(TeknikAlanlarSayfasi({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(izle).not.toHaveBeenCalled()
    expect(istemciFabrikasi).not.toHaveBeenCalled()
  })

  it('geçersiz dil 404', async () => {
    await expect(ac(dolu(), 'de')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('yükleniyor: tek Suspense sınırı yalnız veri bölümünü sarar; başlık hemen gelir', async () => {
    istemciFabrikasi.mockResolvedValue(sahteIstemci(dolu()))
    const el = await TeknikAlanlarSayfasi({ params: Promise.resolve({ lang: 'tr' }) })
    const sinirlar = suspenseleriBul(el)
    expect(sinirlar).toHaveLength(1)
    render(<div>{sinirlar[0]?.props.fallback}</div>)
    expect(screen.getByLabelText('Katalog yükleniyor…')).toBeTruthy()
  })
})

describe('teknik alanlar sayfası: dolu veri', () => {
  it('başlık, alt metin, devre dışı "Yeni alan iste" (+ "Henüz açık değil")', async () => {
    await ac(dolu())
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Teknik alanlar')
    expect(screen.getByText(/Her ürün türü için girilebilen teknik değerler/)).toBeTruthy()
    for (const d of screen.getAllByRole('button', { name: 'Yeni alan iste' })) {
      expect((d as HTMLButtonElement).disabled).toBe(true)
      expect(d.getAttribute('title')).toBe('Henüz açık değil')
    }
  })

  it('ilk tür (ada göre) ve grupları sıralı; alanlar, birim ("–" yoksa), "listede görünür" rozeti; pasif alan görünmez', async () => {
    await ac(dolu())
    const elektrik = document.querySelector('[data-grup="elektrik"]') as HTMLElement
    const olcu = document.querySelector('[data-grup="olcu"]') as HTMLElement
    expect(Array.from(document.querySelectorAll('[data-grup]')).map((g) => g.getAttribute('data-grup'))).toEqual(['elektrik', 'olcu'])
    // İlk tür ada göre "Atex fanlar": kart kolonu yok, rozet yok.
    expect(within(elektrik).getAllByRole('row').slice(1).map((r) => r.getAttribute('data-alan'))).toEqual(['voltage_v', 'phase'])
    expect(within(olcu).getAllByRole('row').slice(1).map((r) => r.getAttribute('data-alan'))).toEqual(['weight_kg'])
    expect(screen.queryByText('Motor tipi')).toBeNull()
    expect(within(document.querySelector('[data-alan="voltage_v"]') as HTMLElement).getByText('V')).toBeTruthy()
    expect(within(document.querySelector('[data-alan="phase"]') as HTMLElement).getByText('–')).toBeTruthy()
    expect(screen.queryByText('listede görünür')).toBeNull()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'jet-fans' } })
    expect(within(document.querySelector('[data-alan="phase"]') as HTMLElement).getByText('listede görünür')).toBeTruthy()
    expect(within(document.querySelector('[data-alan="voltage_v"]') as HTMLElement).queryByText('listede görünür')).toBeNull()
  })

  it('OPS şartı: "Süzgeçte" sütunu ya da rozeti yok; sayı ya da "tam liste" iddiası yok (alan/grup sayacı, toplam)', async () => {
    await ac(dolu())
    expect(screen.queryByText(/Süzgeçte/)).toBeNull()
    expect(screen.queryByText(/Örnek:/)).toBeNull()
    expect([...new Set(screen.getAllByRole('columnheader').map((h) => h.textContent))]).toEqual(['Alan', 'Birim', 'Kullanım', 'Bu alan için güncelleme iste'])
    const metin = document.body.textContent ?? ''
    expect(metin).not.toMatch(/Bu türde|sözlükte toplam|\d+ alan|\d+ grup|toplam/)
  })

  it('grup katlama: başlığa basınca tablo kapanır, tür değişince aynı grup kapalı kalır', async () => {
    await ac(dolu())
    const baslik = screen.getByRole('button', { name: 'Elektrik' })
    expect(baslik.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(baslik)
    expect(screen.getByRole('button', { name: 'Elektrik' }).getAttribute('aria-expanded')).toBe('false')
    expect((document.querySelector('[data-alan="voltage_v"]') as HTMLElement).closest('table')?.hidden).toBe(true)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'jet-fans' } })
    expect((document.querySelector('[data-alan="voltage_v"]') as HTMLElement).closest('table')?.hidden).toBe(true)
    expect(document.querySelector('[data-alan="weight_kg"]')).toBeTruthy()
  })

  it('EN: tür, grup ve alan adları EN; "Not available yet"', async () => {
    await ac(dolu(), 'en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Technical fields')
    expect(screen.getByRole('button', { name: 'Electrical' })).toBeTruthy()
    expect(screen.getByText('Voltage')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Request a field' }).length).toBeGreaterThan(0)
  })

  it('yazma yok: eylemler (satır menüsü, toplu, talep paneli) devre dışı; yalnız GET istekleri', async () => {
    const istekler: KayitliIstek[] = []
    await ac(dolu(), 'tr', istekler)
    for (const ad of ['Talep listesine ekle', 'Kodları kopyala', 'Gönder', 'Vazgeç']) {
      const d = screen.getByRole('button', { name: ad }) as HTMLButtonElement
      expect(d.disabled, ad).toBe(true)
      expect(d.getAttribute('title'), ad).toBe('Henüz açık değil')
    }
    for (const d of screen.getAllByRole('button', { name: 'Bu alan için güncelleme iste' })) expect((d as HTMLButtonElement).disabled).toBe(true)
    for (const alan of screen.getAllByRole('textbox')) expect((alan as HTMLInputElement).disabled).toBe(true)
    expect(istekler.length).toBe(3)
    expect(istekler.every((i) => i.yontem === 'GET')).toBe(true)
  })
})

describe('teknik alanlar sayfası: boş, okunamadı ve yetkisiz ayrı durumlardır', () => {
  it('kayıt yok: boş metin; uyarı (alert) değildir', async () => {
    await ac({ ozellik: { veri: [] }, grup: { veri: [] }, kategori: { veri: [] } })
    expect(document.querySelector('[data-teknik-yok]')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
  })

  it('okunamadı: "Liste okunamadı."; ayrıntı yazılmaz', async () => {
    await ac({ ...dolu(), kategori: { kod: 'XX000' } })
    expect(screen.getByRole('alert').textContent).toBe('Liste okunamadı.')
    expect(document.body.textContent).not.toMatch(/XX000|PGRST/)
    expect(document.querySelector('[data-teknik-yok]')).toBeNull()
  })

  it('yetkisiz (42501): yetki yazısı, okunamadıdan ayrı', async () => {
    await ac({ ...dolu(), ozellik: { kod: '42501' } })
    expect(screen.getByRole('alert').textContent).toBe('Bu listeyi görme yetkiniz yok.')
  })
})

describe('teknik alanlar sayfası: metin anahtarları', () => {
  it('sözlükte olmayan anahtarlar bilinir: eksik listesi gerçekle örtüşür (anahtar sözlüğe girince bu test kırılır, satır silinir)', async () => {
    const { sozluk } = await import('@/i18n')
    for (const dil of ['tr', 'en'] as const) {
      const s: Readonly<Record<string, string>> = sozluk(dil)
      expect(TEKNIK_ANAHTARLARI.filter((a) => s[a] === undefined)).toEqual([...EKSIK_ANAHTARLAR])
    }
  })

  it('bilerek kullanılmayan sayı iddiası anahtarları metin listesinde yok', () => {
    for (const a of ['pt.ozet', 'pt.ozet-n', 'pt.sayfa-yazi', 'pt.grup-n', 'pt.suzgecte', 'pt.ornek']) expect(TEKNIK_ANAHTARLARI).not.toContain(a)
  })
})
