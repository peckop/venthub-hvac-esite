import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ToastBaglam } from '@/components/ds/shell/KiyasBaglam'
import { sozluk } from '@/i18n'
import type { IceAktarBaglamOkuma } from '@/lib/panel/urunler/ice-aktar/baglam'
import { TUM_ANAHTARLAR } from '@/lib/panel/urunler/ice-aktar/metin'
import type { YazimRaporu, YazimSatiri, YazimSonucu } from '@/lib/panel/urunler/ice-aktar/yaz-tipleri'
import { IceAktarDugmesi, IceAktarSaglayici } from './ice-aktar-saglayici'

/**
 * Liste → kutu → eylem bağlaması (URN-408): düğme (başlık, telefon başlığı, Başlangıç kartı) tek kutuyu açar; bağlam okunamazsa ya da sağlayıcı yoksa düğme kapalı kalır;
 * sunucudan gelen damga ve rapor uyarıları bozulmadan ekrana ve eyleme ulaşır. Bağlam burada hazır çözülmüş sözdür (sunucu okuması `baglam.test.ts`'te).
 */

const DAMGA = '2026-12-15T14:18:05.88631+00:00'
const SOZLUK_TR: Readonly<Record<string, string>> = sozluk('tr')
const metin: Record<string, string> = {}
for (const k of TUM_ANAHTARLAR) metin[k] = SOZLUK_TR[k] ?? ''
const HAD = SOZLUK_TR['pu.henuz-acik-degil'] ?? 'Henüz açık değil'

const tamam: IceAktarBaglamOkuma = {
  durum: 'tamam',
  baglam: { mevcut: [['VAR-1', { kaynak: 'panel', guncelleme: DAMGA }]], seriler: [{ id: 's1', ad: 'Kanal Fanı' }], turler: [{ id: 't1', adTr: 'Kanal Tipi Fanlar' }], teknik: {} },
}

const rapor = (ek: Partial<YazimRaporu>): YazimRaporu => ({ eklenen: 0, guncellenen: 1, degismeyen: 0, hatalar: [], atlananTeknik: 0, yayinaAlinmayan: 0, arsivDurumuKorunan: 0, yazilanSatirlar: [], ...ek })

const CSV = 'model_kodu;model_adi\r\nVAR-1;Eski ad\r\n'

type Uygula = (parca: readonly YazimSatiri[]) => Promise<YazimSonucu>
type BaglamOku = () => Promise<IceAktarBaglamOkuma>

const goster = vi.fn()

async function cizim(baglamOku: BaglamOku, onUygula: Uygula): Promise<void> {
  await act(async () => {
    render(
      <ToastBaglam.Provider value={{ goster }}>
        <IceAktarSaglayici eylemler={{ baglamOku, onUygula }} dil="tr" metin={metin} yazi={HAD}>
          <IceAktarDugmesi tur="ana" yazi={HAD}>
            İçe aktar
          </IceAktarDugmesi>
          <IceAktarDugmesi yazi={HAD}>İçe aktar </IceAktarDugmesi>
        </IceAktarSaglayici>
      </ToastBaglam.Provider>,
    )
  })
}
const tikla = async (i: number): Promise<void> => {
  const dugmeler = screen.getAllByRole('button', { name: /^İçe aktar/ })
  await act(async () => {
    fireEvent.click(dugmeler[i] as HTMLElement)
  })
}
const dosyaSec = async (icerik: string): Promise<void> => {
  const alan = document.querySelector<HTMLInputElement>('input[type="file"]')
  if (alan === null) throw new Error('dosya alanı yok')
  await act(async () => {
    fireEvent.change(alan, { target: { files: [new File([icerik], 'u.csv', { type: 'text/csv' })] } })
  })
}

afterEach(() => {
  cleanup()
  goster.mockReset()
})

describe('İçe aktar düğmeleri', () => {
  it('bağlam okunur ve kutu açılır (iki düğme tek kutu); okuma yalnız basınca yapılır', async () => {
    const baglamOku = vi.fn<BaglamOku>(async () => tamam)
    await cizim(baglamOku, vi.fn<Uygula>())
    expect(screen.getAllByRole('button', { name: /^İçe aktar/ })).toHaveLength(2)
    expect(baglamOku).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
    await tikla(1)
    expect(await screen.findAllByRole('dialog')).toHaveLength(1)
    expect(baglamOku).toHaveBeenCalledTimes(1)
    expect(goster).not.toHaveBeenCalled()
  })

  it.each([['yetkisiz'], ['olculemedi']] as const)('bağlam %s ise kutu AÇILMAZ ve "Henüz açık değil" bildirimi çıkar', async (durum) => {
    await cizim(async () => ({ durum }), vi.fn<Uygula>())
    await tikla(0)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(goster).toHaveBeenCalledWith({ metin: HAD })
  })

  it('okuma fırlatırsa (ağ yok) kutu açılmaz, bildirim çıkar, düğme yeniden denenebilir', async () => {
    const baglamOku = vi.fn<BaglamOku>().mockRejectedValueOnce(new Error('ag yok')).mockResolvedValueOnce(tamam)
    await cizim(baglamOku, vi.fn<Uygula>())
    await tikla(0)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(goster).toHaveBeenCalledWith({ metin: HAD })
    await tikla(0)
    expect(await screen.findAllByRole('dialog')).toHaveLength(1)
  })

  it('sağlayıcı yoksa (ölçüm yolu) düğme kutu açmaz', () => {
    render(<IceAktarDugmesi yazi={HAD}>İçe aktar</IceAktarDugmesi>)
    fireEvent.click(screen.getByRole('button', { name: 'İçe aktar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('liste → kutu → eylem', () => {
  it('SKU eşleşir; sunucunun damgası HAM haliyle eyleme gider; yayın, arşiv ve teknik uyarıları ekranda görünür', async () => {
    const onUygula = vi.fn<Uygula>(async () => ({ ok: true, rapor: rapor({ yayinaAlinmayan: 2, arsivDurumuKorunan: 3, atlananTeknik: 4, yazilanSatirlar: [2] }) }))
    await cizim(async () => tamam, onUygula)
    await tikla(0)
    await screen.findByRole('dialog')
    await dosyaSec(CSV)
    // VAR-1 mevcut (SKU anahtarı) → "güncellenecek", yeni değil.
    expect(await screen.findByText(/0 yeni · 1 güncellenecek/)).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Uygula' }))
    })
    expect(onUygula).toHaveBeenCalledTimes(1)
    const parca = onUygula.mock.calls[0]?.[0]
    expect(parca?.[0]).toMatchObject({ tur: 'guncel', kod: 'VAR-1', beklenen: DAMGA })
    expect(await screen.findByText('2 yeni ürün taslak olarak eklendi; yayına almak için ürün kartından yayınlayın.')).toBeTruthy()
    expect(screen.getByText('3 ürün arşivde olduğu için durumu değiştirilmedi; diğer alanları yazıldı.')).toBeTruthy()
    expect(screen.getByText(/^4 teknik değer yazılmadı/)).toBeTruthy()
  })
})
