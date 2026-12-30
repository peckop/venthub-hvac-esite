import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { sozluk } from '@/i18n'
import type { MotorSutunu } from '@/lib/panel/liste/tipler'
import type { UrunSatiri } from '@/lib/panel/urunler/tipler'

import { URUN_ONEKLERI, URUN_TUM_ANAHTARLAR, type UrunMetni } from './metin'
import { UrunlerListe } from './urunler-liste'

const indir = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }), usePathname: () => '/tr/panel/urunler' }))
vi.mock('@/components/panel/liste/indir', () => ({ dosyaIndir: indir, listeyiIndir: indir }))

/** URN-435: Ürünler dışa aktarmasında Durum sütunu sayfadaki rozete bağlı değildir (seçili satırlar başka sayfalardan gelir). */
const kaynak: Readonly<Record<string, string>> = sozluk('tr')
const metin: UrunMetni = (() => {
  const m: Record<string, string> = {}
  for (const a of URUN_TUM_ANAHTARLAR) m[a] = kaynak[a] ?? ''
  for (const [a, d] of Object.entries(kaynak)) if (URUN_ONEKLERI.some((o) => a.startsWith(o))) m[a] = d
  return { ...m, 'pu.henuz-acik-degil': 'Henüz açık değil' }
})()

const satir = (ek: Partial<UrunSatiri> = {}): UrunSatiri => ({
  id: 'm1', sku: 'SKU-1', modelKodu: 'VRT-1', adTr: 'Fan 1', adEn: null, aileId: null, aileAdTr: 'Lineo', markaAd: 'Vortice', durum: 'yayinda', teklifModu: false,
  kdvOrani: 20, gorselSayisi: 1, stokAdedi: 4, fiyat: null, ...ek,
})

afterEach(() => {
  cleanup()
  indir.mockReset()
})

describe('Ürünler seçili dışa aktarma: Durum sütunu', () => {
  it('sayfada hiç rozet yokken Durum başlığı ekranda çizilmez AMA dosyada Durum sütunu vardır ve başka sayfadan gelen taslak satır "Gizli" yazılır', async () => {
    // Sayfadaki tek satır rozetsiz (yayında, teklif modu kapalı, görselli): ekranda Durum sütunu yok.
    const yuva = vi.fn(async () => ({ ok: true as const, iz: 'yazildi' as const, kayitlar: [satir({ id: 'baska', durum: 'taslak' }), satir({ id: 'm1' })] }))
    render(
      <UrunlerListe
        durum="tamam"
        satirlar={[satir()]}
        toplam={1}
        sayfa={1}
        boyut={50}
        sorgu=""
        seriler={[]}
        seriDurumu="tamam"
        dil="tr"
        metin={metin}
        seviyeAdresleri={{ seri: '/tr/panel/urunler?seviye=seri', model: '/tr/panel/urunler' }}
        seciliDisaAktar={yuva}
      />,
    )
    expect(screen.queryByRole('columnheader', { name: kaynak['pu.durum'] })).toBeNull()
    fireEvent.click(screen.getAllByRole('checkbox')[1]!)
    fireEvent.click(screen.getByRole('button', { name: kaynak['dt.disa-aktar'] }))
    await waitFor(() => expect(indir).toHaveBeenCalledTimes(1))
    const sutunlar = indir.mock.calls[0]?.[2] as readonly MotorSutunu<UrunSatiri>[]
    const durum = sutunlar.find((s) => s.ad === kaynak['pu.durum'])
    expect(durum).toBeDefined()
    expect(durum?.metin(satir({ durum: 'taslak' }))).toBe(kaynak['pu.d-gizli'])
    expect(durum?.metin(satir())).toBe('')
  })
})
