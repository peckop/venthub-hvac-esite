import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { bugunGunu } from '@/lib/panel/teklifler/gorunum'
import { teklifMetniDilden } from '@/lib/panel/teklifler/metin'
import type { TeklifKaydi } from '@/lib/panel/teklifler/okuma'
import { OLCUM_SIMDI, olcumOkumasi } from '@/lib/panel/teklifler/olcum-ornek'

import { TeklifListesi } from './teklif-listesi'

/**
 * Teklifler listesi: satırı açma (STS-178; prototip teklifler-kalip.js 115-116). Çift tık ve Enter YALNIZ elle açılmış taslağı belge ekranında açar (`/yeni?id=`);
 * taslak olmayan ya da elle açılmamış satırın açılacak sayfası yoktur, oraya gidilmez. Ağ yok; yönlendirici sahte.
 */
const itilen = vi.hoisted(() => vi.fn<(adres: string) => void>())
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: itilen }) }))

beforeEach(() => {
  itilen.mockReset()
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1366 })
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1100 })
})
afterEach(() => {
  cleanup()
  Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth')
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 })
  localStorage.clear()
})

const kayitlar = (): readonly TeklifKaydi[] => {
  const o = olcumOkumasi(false)
  const liste = o.durum === 'tamam' ? o.teklifler : []
  const taslak = liste.find((t) => t.durum === 'taslak')
  const gonderildi = liste.find((t) => t.durum === 'gonderildi')
  if (taslak === undefined || gonderildi === undefined) throw new Error('örnek veri beklenen biçimde değil')
  return [
    { ...taslak, id: '11111111-1111-4111-8111-111111111111', no: null, musteri: 'Elle Taslak Ltd', kaynak: 'manual' },
    { ...taslak, id: '22222222-2222-4222-8222-222222222222', no: null, musteri: 'Site Taslak Ltd', kaynak: 'site' },
    { ...gonderildi, id: '33333333-3333-4333-8333-333333333333', musteri: 'Gonderilmis Ltd', kaynak: 'manual' },
  ]
}

const goster = (): void => {
  render(<TeklifListesi teklifler={kayitlar()} bugun={bugunGunu(OLCUM_SIMDI)} dil="tr" metin={teklifMetniDilden('tr')} kesildi={false} sinir={200} ilk={{ hizli: '', tarih: '', site: false }} maliyetYetkisi />)
}
const satir = (ad: string): HTMLElement => within(screen.getByRole('table')).getAllByRole('row').find((r) => (r.textContent ?? '').includes(ad)) as HTMLElement

describe('TeklifListesi: satırı açma', () => {
  it('elle açılmış taslakta çift tık belge ekranını kimlikle açar', () => {
    goster()
    fireEvent.doubleClick(satir('Elle Taslak Ltd'))
    expect(itilen).toHaveBeenCalledTimes(1)
    expect(itilen).toHaveBeenCalledWith('/tr/panel/teklifler/yeni?id=11111111-1111-4111-8111-111111111111')
  })

  it('Enter de açar', () => {
    goster()
    fireEvent.keyDown(satir('Elle Taslak Ltd'), { key: 'Enter' })
    expect(itilen).toHaveBeenCalledTimes(1)
  })

  it('tek tık açmaz (tablo görünümünde önizleme/seçim yerinde kalır)', () => {
    goster()
    fireEvent.click(satir('Elle Taslak Ltd'))
    expect(itilen).not.toHaveBeenCalled()
  })

  it('site kaynaklı taslak ve gönderilmiş teklif AÇILMAZ (açılacak sayfa yok)', () => {
    goster()
    fireEvent.doubleClick(satir('Site Taslak Ltd'))
    fireEvent.doubleClick(satir('Gonderilmis Ltd'))
    expect(itilen).not.toHaveBeenCalled()
  })
})
