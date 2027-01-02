import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { sozluk } from '@/i18n'
import { EKSIK_ANAHTARLAR, GORSEL_ANAHTARLARI, YEDEK_METIN } from '@/lib/panel/gorseller/metin'
import { gorselSayimlari, satirKur } from '@/lib/panel/gorseller/sorgu'
import type { GorselSatiri } from '@/lib/panel/gorseller/tipler'
import { LISTE_ANAHTARLARI, LISTE_ONEKLERI } from '@/components/panel/liste/metin'

import { GorselListe } from './gorsel-liste'

/** URN-386: Görseller listesi bileşeni. Satır menüsündeki düzenleme eylemleri çizilir ama devre dışıdır; ürün kartı eylemi açık ve yönlendirir. */
const yonlendir = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => yonlendir, usePathname: () => '/tr/panel/gorseller' }))

function metin(): Record<string, string> {
  const s: Readonly<Record<string, string>> = sozluk('tr')
  const m: Record<string, string> = {}
  for (const k of [...LISTE_ANAHTARLARI, ...GORSEL_ANAHTARLARI]) m[k] = s[k] ?? ''
  for (const [k, v] of Object.entries(s)) if (LISTE_ONEKLERI.some((o) => k.startsWith(o))) m[k] = v
  for (const k of EKSIK_ANAHTARLAR) m[k] = YEDEK_METIN.tr[k]
  return m
}

const satir = (n: number, yol = `https://medya.venthub.com.tr/katalog/foto-${n}.jpg`): GorselSatiri =>
  satirKur(
    { id: `g-${n}`, modelId: 'm-1', yol, fotoTuru: 'model', sira: n, altTr: n === 2 ? null : 'Alt', altEn: 'Alt EN', durum: 'yayinda', olusturma: '2026-12-05T10:00:00Z' },
    { id: 'm-1', sku: 'SKU-1', adTr: 'Fan 1', adEn: 'Fan EN 1' },
    'tr',
  )

function ac(satirlar: GorselSatiri[]) {
  render(<GorselListe durum="tamam" satirlar={satirlar} toplam={satirlar.length} sayfa={1} boyut={50} sorgu="" sayimlar={gorselSayimlari(satirlar)} dil="tr" metin={metin()} />)
}

afterEach(() => {
  cleanup()
  yonlendir.push.mockReset()
})

describe('GorselListe', () => {
  it('satır: dosya adı, model adı ve kodu, "model: <ad>" kullanımı; kayıtta olmayan sütunlar (boyut, etiket, ad) yok', () => {
    ac([satir(1)])
    expect(screen.getAllByText('foto-1.jpg').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Fan 1').length).toBeGreaterThan(0)
    expect(screen.getAllByText('SKU-1').length).toBeGreaterThan(0)
    expect(screen.getAllByText('model: Fan 1').length).toBeGreaterThan(0)
    for (const yok of ['Etiket', 'Boyut', 'Genişlik', 'Kod']) expect(screen.queryByText(yok)).toBeNull()
  })

  it('satır menüsü: Ürün kartı açık ve kart adresine gider; Değiştir, Düzenle ve Görseli sil devre dışı', () => {
    ac([satir(1)])
    fireEvent.click(screen.getAllByRole('button', { name: metin()['dt.eylemler'] ?? 'x' })[0] as HTMLElement)
    const kart = screen.getByRole('menuitem', { name: 'Ürün kartı' })
    expect(kart.getAttribute('aria-disabled')).not.toBe('true')
    for (const ad of ['Değiştir', 'Düzenle', 'Görseli sil']) {
      const oge = screen.getByRole('menuitem', { name: ad })
      expect(oge.getAttribute('aria-disabled') === 'true' || (oge as HTMLButtonElement).disabled, ad).toBe(true)
    }
    fireEvent.click(kart)
    expect(yonlendir.push).toHaveBeenCalledWith('/tr/panel/urunler/SKU-1')
  })

  it('çözülemeyen adreste önizleme yerine boş kutu; çözülenlerde resim', () => {
    ac([satir(1), satir(2, 'http://x.example/a.jpg')])
    expect(document.querySelectorAll('[data-dt-gorsel-kutu]').length).toBeGreaterThan(0)
    expect(document.querySelector('img[src*="x.example"]')).toBeNull()
    expect(document.querySelector('img[src="https://medya.venthub.com.tr/katalog/foto-1.jpg"]')).not.toBeNull()
  })

  it('alt metni boş satırda "yok" işareti çizilir', () => {
    ac([satir(2)])
    expect(screen.getAllByText('yok').length).toBeGreaterThan(0)
  })
})
