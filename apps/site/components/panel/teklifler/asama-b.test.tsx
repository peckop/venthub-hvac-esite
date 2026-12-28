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

  const yalnizCiz = (ek: Partial<TeklifKaydi>) => render(<OnizlemePaneli kayit={birinci(ek)} baglam={{ M, dil: 'tr', bugun, maliyetYetkisi: false }} metin={metin} />)
  const dugme = (ad: string): HTMLButtonElement => screen.getByRole('button', { name: ad })

  it('ana eylem durumun sıradaki işidir (gönderildi: Kabul), kapalıdır (yazma yolu yok); Aç da kapalıdır; sabit "Gönder" ÇİZİLMEZ', () => {
    ciz(false, null)
    expect(dugme(T['bl.e-kabul'] ?? '').disabled).toBe(true)
    expect(dugme(T['pn.ac'] ?? '').disabled).toBe(true)
    expect(screen.queryByRole('button', { name: T['bl.e-gonder'] ?? '' })).toBeNull()
  })

  it('ana eylem adı duruma göre değişir (adlar menü tablosundan): taslak Gönder, kabul Siparişe adımı, süresi dolan Revize', () => {
    yalnizCiz({ durum: 'taslak' })
    expect(dugme(T['bl.e-gonder'] ?? '').disabled).toBe(true)
    cleanup()
    yalnizCiz({ durum: 'kabul' })
    expect(dugme(T['bl.e-siparise'] ?? '').disabled).toBe(true)
    cleanup()
    yalnizCiz({ durum: 'suresi_doldu' })
    expect(dugme(T['bl.e-revize'] ?? '').disabled).toBe(true)
  })

  it('ana işi olmayan durumda (siparişe döndü, reddedildi, iptal) ana eylem hiç çizilmez: yalnız kapalı Aç kalır', () => {
    for (const durum of ['siparise_dondu', 'kayip', 'iptal'] as const) {
      yalnizCiz({ durum })
      expect(screen.getAllByRole('button').map((b) => b.textContent), durum).toEqual([T['pn.ac']])
      cleanup()
    }
  })

  it('kalemler "adet × ad" yazılır (Türkçe binlik ayracı); adedi sıfır olan kalem yalnız adıyla', () => {
    yalnizCiz({ kalemler: [{ ad: 'Fan Kutusu', adet: 3, tutar: 10 }, { ad: 'Menfez', adet: 1234.5, tutar: 5 }, { ad: 'Boş Adet', adet: 0, tutar: 1 }] })
    const yazi = document.body.textContent ?? ''
    expect(yazi).toContain('3 × Fan Kutusu')
    expect(yazi).toContain('1.234,5 × Menfez')
    expect(yazi).toContain('Boş Adet')
    expect(yazi).not.toContain('0 × Boş Adet')
  })

  it('revizyon etiketi alt satırda yalnız 2. ve sonraki revizyonda: R1 yazılmaz, R2 yazılır', () => {
    yalnizCiz({ musteri: 'Örnek Firma Q', revizyon: 1 })
    expect(document.body.textContent).toContain('Örnek Firma Q')
    expect(document.body.textContent).not.toContain('R1')
    cleanup()
    yalnizCiz({ musteri: 'Örnek Firma Q', revizyon: 2 })
    expect(document.body.textContent).toContain('Örnek Firma Q · R2')
  })

  it('durum rozeti renkli hap için durum kodunu taşır (Badge durum)', () => {
    document.documentElement.dataset['gorsel'] = '2'
    const kabuk = document.createElement('div')
    kabuk.setAttribute('data-panel-shell', '')
    document.body.appendChild(kabuk)
    try {
      yalnizCiz({ durum: 'kabul' })
      expect(document.querySelector('[data-rozet][data-durum="kabul"]')).toBeTruthy()
    } finally {
      kabuk.remove()
      Reflect.deleteProperty(document.documentElement.dataset, 'gorsel')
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

  const kartlar = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.vh-pano-kart')]

  it('kart kârı: ölçülen kâr çubuğuyla çizilir; ölçülemeyen kartta "–" ve boş çubuk ÇİZİLMEZ', () => {
    const kar = birinci({ id: 'k-var', no: 'TK-VAR', maliyet: { tutar: null, kar: 25 } })
    const yok = birinci({ id: 'k-yok', no: 'TK-YOK', maliyet: { tutar: null, kar: null } })
    render(<TeklifPanosu teklifler={[kar, yok]} bos="" metin={metin} M={M} dil="tr" bugun={bugun} maliyetYetkisi />)
    const var_ = kartlar().find((k) => k.textContent?.includes('TK-VAR'))
    const yok_ = kartlar().find((k) => k.textContent?.includes('TK-YOK'))
    expect(var_?.querySelector('.vh-pano-k-kar')?.textContent).toBe('%25')
    expect(yok_).toBeTruthy()
    expect(yok_?.querySelector('.vh-pano-k-kar')).toBeNull()
    expect(yok_?.textContent).not.toContain('–')
  })

  it('kart revizyon etiketi yalnız 2. ve sonraki revizyonda; "Sıradaki: …" ana işi olan durumda yazılır, olmayanda yazılmaz', () => {
    const r1 = birinci({ id: 'r1', no: 'TK-R1', revizyon: 1, durum: 'taslak' })
    const r2 = birinci({ id: 'r2', no: 'TK-R2', revizyon: 2, durum: 'siparise_dondu' })
    render(<TeklifPanosu teklifler={[r1, r2]} bos="" metin={metin} M={M} dil="tr" bugun={bugun} maliyetYetkisi={false} />)
    const k1 = kartlar().find((k) => k.textContent?.includes('TK-R1'))
    const k2 = kartlar().find((k) => k.textContent?.includes('TK-R2'))
    expect(k1?.querySelector('.vh-pano-k-rev')).toBeNull()
    expect(k2?.querySelector('.vh-pano-k-rev')?.textContent).toBe('R2')
    expect(k1?.querySelector('.vh-pano-k-adim')?.textContent).toBe(`Sıradaki: ${T['bl.e-gonder']}`)
    expect(k2?.querySelector('.vh-pano-k-adim')).toBeNull()
  })

  it('sütun başlığında "en eski n gün": dolu her sütunda sütundaki en büyük bekleme günü (bugün − son güncelleme), boş sütunda hiç yok; uydurma "0" yazılmaz', () => {
    // Bekleme günleri elle: gönderildi sütununda 3 ve 9 gün (en eski 9), taslak sütununda 0 gün (bugün güncellendi), öteki sütunlar boş.
    const g1 = birinci({ id: 'g1', no: 'TK-G1', durum: 'gonderildi', guncelleme: '2026-12-23T08:00:00Z' })
    const g2 = birinci({ id: 'g2', no: 'TK-G2', durum: 'gonderildi', guncelleme: '2026-12-17T08:00:00Z' })
    const t1 = birinci({ id: 't1', no: 'TK-T1', durum: 'taslak', guncelleme: '2026-12-26T08:00:00Z' })
    render(<TeklifPanosu teklifler={[g1, g2, t1]} bos="" metin={metin} M={M} dil="tr" bugun={bugun} maliyetYetkisi={false} />)
    const eski = (durum: string): string | null => document.querySelector(`[data-dt-pano-sutun="${durum}"] .vh-pano-s-eski`)?.textContent ?? null
    expect(eski('gonderildi')).toBe('en eski 9 gün')
    expect(eski('taslak')).toBe('en eski 0 gün')
    expect(eski('kabul')).toBeNull()
    expect(eski('onay_bekliyor')).toBeNull()
  })

  it('kâr verisi yokken (okumada kolon yok) yetkisizde kâr hiç çizilmez; yetkilide sütun ortalaması ölçülemediği için de çizilmez', () => {
    ciz(false)
    expect(document.body.textContent).not.toContain(T['tk.k-oran'])
    cleanup()
    ciz(true)
    expect(document.body.textContent).not.toMatch(/Ort\. %/)
  })

  it('sütun başlığı simgesi (prototip vh-pano-s-ust): her sütunda durumun prototip simgesi 16 px img olarak, kalıbın simge köküyle çizilir', () => {
    Reflect.set(window, '__vhSimgeKok', '/ui/')
    try {
      ciz(false)
      // Prototip belge.js DURUM_SIMGE tablosundan elle yazılmış beklenenler (sütun başına).
      const beklenen: ReadonlyArray<readonly [string, string]> = [
        ['taslak', 'duzenle'],
        ['onay_bekliyor', 'uyari'],
        ['gonderildi', 'ileri'],
        ['kabul', 'onay'],
        ['siparise_dondu', 'kilit'],
      ]
      // Kapalı durumlar (kayıp, iptal, süresi doldu) kalıpta tek "Kapalı" şeridine birleşir ve kendi sütun başı çizilmez; onların simgeleri durum.test.ts'te sabitlenir.
      for (const [durum, simge] of beklenen) {
        const img = document.querySelector(`[data-dt-pano-sutun="${durum}"] img.vh-pano-s-simge`)
        expect(img?.getAttribute('src'), durum).toBe(`/ui/venthub-ui-${simge}-22.svg`)
      }
    } finally {
      Reflect.deleteProperty(window, '__vhSimgeKok')
    }
  })
})
