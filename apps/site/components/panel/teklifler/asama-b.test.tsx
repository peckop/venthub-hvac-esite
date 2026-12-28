import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { sozluk } from '@/i18n'
import { bugunGunu } from '@/lib/panel/teklifler/gorunum'
import { teklifMetniDilden } from '@/lib/panel/teklifler/metin'
import type { TeklifKaydi } from '@/lib/panel/teklifler/okuma'
import { OLCUM_SIMDI, olcumOkumasi } from '@/lib/panel/teklifler/olcum-ornek'

import { OnizlemePaneli } from './onizleme-paneli'
import { aramaAlanlari, aramaAlanMetni } from './tablo'
import { TeklifPanosu } from './teklif-panosu'

/**
 * Teklifler aşama B parçaları (STS-141): "Nerede aransın" alanları, sağ önizleme (maliyet/kâr yetkisi, eylemler), Pano (ekle düğmesi, kâr yetkisi). Ağ yok.
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))
afterEach(() => cleanup())

const T = sozluk('tr')
const SOZ: Readonly<Record<string, string>> = T
const M = (a: string): string => SOZ[a] ?? ''
const metin = teklifMetniDilden('tr')
const bugun = bugunGunu(OLCUM_SIMDI)

const kayitlar = (): readonly TeklifKaydi[] => {
  const o = olcumOkumasi(false)
  if (o.durum !== 'tamam') throw new Error('örnek okuma yok')
  return o.teklifler
}
const birinci = (ek: Partial<TeklifKaydi> = {}): TeklifKaydi => {
  const k = kayitlar()[3]
  if (k === undefined) throw new Error('örnek kayıt yok')
  return { ...k, ...ek }
}

describe('Nerede aransın: alanlar ve alan metni', () => {
  it('alan sırası OPS emrindeki gibidir ve sınıf bilgisi taşır', () => {
    const a = aramaAlanlari(M)
    expect(a.map((x) => x.id)).toEqual(['cari', 'proje', 'urun', 'durum', 'sorumlu', 'ptur', 'no', 'kod'])
    expect(a.map((x) => x.ad)).toEqual([T['lt.a-musteri'], T['lt.a-proje'], T['lt.a-urun'], T['lt.a-durum'], T['lt.a-sorumlu'], T['lt.a-ptur'], T['lt.a-belge-no'], T['lt.a-urun-kodu']])
    expect(a.find((x) => x.id === 'no')?.tur).toEqual(['sayi', 'kod'])
    expect(a.find((x) => x.id === 'kod')?.tur).toBe('kod')
  })

  it('alan metni yalnız o alandan gelir; canlı okumada olmayan alanlar boştur (uydurma metin aranmaz)', () => {
    const t = birinci({ musteri: 'Örnek Firma Z', no: 'TK20269999', sorumlu: { ad: 'Ayşe', ben: false }, kalemler: [{ ad: 'Fan Kutusu', adet: 1, tutar: 10 }, { ad: 'Menfez', adet: 1, tutar: 5 }] })
    expect(aramaAlanMetni(t, 'cari', M)).toBe('Örnek Firma Z')
    expect(aramaAlanMetni(t, 'no', M)).toBe('TK20269999')
    expect(aramaAlanMetni(t, 'urun', M)).toBe('Fan Kutusu Menfez')
    expect(aramaAlanMetni(t, 'durum', M)).toBe(M('bl.d-gonderildi'))
    expect(aramaAlanMetni(t, 'sorumlu', M)).toBe('Ayşe')
    for (const bos of ['proje', 'ptur', 'kod', 'bilinmeyen']) expect(aramaAlanMetni(t, bos, M)).toBe('')
    expect(aramaAlanMetni(birinci({ no: null, sorumlu: null }), 'no', M)).toBe('')
    expect(aramaAlanMetni(birinci({ sorumlu: null }), 'sorumlu', M)).toBe('')
  })
})

describe('sağ önizleme paneli: maliyet ve kâr yalnız yetkide', () => {
  const ciz = (maliyetYetkisi: boolean, kar: number | null) =>
    render(<OnizlemePaneli kayit={birinci({ maliyet: maliyetYetkisi ? { tutar: null, kar } : null })} baglam={{ M, dil: 'tr', bugun, maliyetYetkisi }} metin={metin} />)

  it('yetkili: Maliyet ve Kâr satırı çizilir (Kâr değeri yazı olarak; maliyet okunmadığından "Henüz açık değil")', () => {
    ciz(true, 25)
    const yazi = document.body.textContent ?? ''
    expect(yazi).toContain(T['tk.tt-maliyet'])
    expect(yazi).toContain(T['tk.tt-kar'])
    expect(yazi).toContain('%25')
  })

  it('yetkisiz: Maliyet ve Kâr satırı HİÇ yok ve kâr değeri sayfada geçmez', () => {
    ciz(false, null)
    const yazi = document.body.textContent ?? ''
    expect(yazi).not.toContain(T['tk.tt-maliyet'])
    expect(yazi).not.toContain('%25')
  })

  it('eylemler: Gönder ve Aç çizilir, ikisi de kapalı (yazma yolu yok)', () => {
    ciz(false, null)
    for (const ad of [T['bl.e-gonder'], T['pn.ac']]) {
      const d = screen.getByRole('button', { name: ad })
      expect((d as HTMLButtonElement).disabled).toBe(true)
    }
  })
})

describe('Pano: ekle düğmesi ve kâr yetkisi', () => {
  const ciz = (maliyetYetkisi: boolean) =>
    render(<TeklifPanosu teklifler={kayitlar()} bos="" metin={metin} M={M} dil="tr" bugun={bugun} maliyetYetkisi={maliyetYetkisi} />)

  it('taslak sütununda "+ Teklif ekle" vardır; basınca "Henüz açık değil" bildirimi çıkar (yazma yok)', () => {
    ciz(true)
    const ekle = screen.getAllByRole('button', { name: T['tk.pano-ekle'] })
    expect(ekle).toHaveLength(1)
    fireEvent.click(ekle[0] as HTMLElement)
    expect(screen.getByRole('status').textContent).toBe(T['pu.henuz-acik-degil'])
  })

  it('kâr verisi yokken (okumada kolon yok) yetkisizde kâr hiç çizilmez; yetkilide sütun ortalaması ölçülemediği için de çizilmez', () => {
    ciz(false)
    expect(document.body.textContent).not.toContain(T['tk.k-oran'])
    cleanup()
    ciz(true)
    expect(document.body.textContent).not.toMatch(/Ort\. %/)
  })
})
