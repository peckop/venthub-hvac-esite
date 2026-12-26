import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { GecisSecenegi } from '@/lib/panel/yazma-ortak/gecis'
import type { IslemSonucu } from '@/lib/panel/yazma-ortak/yazma-tipleri'

import { GecisDugmesi, hataAnahtari } from './gecis-dugmesi'

type Durum = 'confirmed' | 'cancelled'

const METIN: Record<string, string> = {
  'henuz-acik': 'Henüz açık değil',
  onayla: 'Onayla',
  vazgec: 'Vazgeç',
  neden: 'Neden',
  'neden-yardim': 'Bu not işlem geçmişine yazılır.',
  'neden-sayac': '{n} / {m} karakter',
  'neden-zorunlu': 'Neden yazmanız gerekiyor.',
  'neden-gecersiz': 'Neden en az 3, en çok 500 karakter olmalı.',
  'hata-eski': 'Kayıt siz bakarken değişti.',
  'hata-yok': 'Kayıt bulunamadı.',
  'hata-yetkisiz': 'Bu işlem için yetkiniz yok.',
  'hata-gecis': 'Bu geçiş şu an yapılamıyor.',
  'hata-ag': 'Bağlantı kurulamadı.',
  'hata-kayit': 'Kayıt yapılamadı.',
  'hata-dogrulama': 'Girilen bilgiler geçerli değil.',
}
const ETIKET: Record<Durum, string> = { confirmed: 'Onaylandı yap', cancelled: 'İptal et' }
const SECENEKLER: GecisSecenegi<Durum>[] = [
  { hedef: 'confirmed', acik: false },
  { hedef: 'cancelled', acik: true },
]
const BASARI: IslemSonucu = { ok: true, guncelleme: '2026-12-25 10:00:00+00' }

afterEach(() => cleanup())

function kur(onay: (h: Durum, n: string | null) => Promise<IslemSonucu>, nedenZorunlu = true) {
  render(<GecisDugmesi secenekler={SECENEKLER} etiket={(h) => ETIKET[h]} nedenZorunlu={nedenZorunlu} onay={onay} metin={METIN} />)
}
const dugme = (ad: string) => screen.getByRole('button', { name: ad }) as HTMLButtonElement
const nedenAlani = () => screen.getByLabelText(/^Neden/) as HTMLTextAreaElement
const pencere = () => screen.queryByRole('dialog')

async function aciVeYaz(neden: string) {
  fireEvent.click(dugme('İptal et'))
  await screen.findByRole('dialog')
  fireEvent.change(nedenAlani(), { target: { value: neden } })
}

describe('GecisDugmesi: hedef kaybı', () => {
  it('pencere açıkken seçilen geçiş seçeneklerden düşerse pencere kapanır ve onay çağrılmaz', async () => {
    const onay = vi.fn(async (): Promise<IslemSonucu> => BASARI)
    const { rerender } = render(<GecisDugmesi secenekler={SECENEKLER} etiket={(h) => ETIKET[h]} nedenZorunlu onay={onay} metin={METIN} />)
    fireEvent.click(dugme('İptal et'))
    await screen.findByRole('dialog')
    rerender(<GecisDugmesi secenekler={[{ hedef: 'confirmed', acik: false }, { hedef: 'cancelled', acik: false }]} etiket={(h) => ETIKET[h]} nedenZorunlu onay={onay} metin={METIN} />)
    await waitFor(() => expect(pencere()).toBeNull())
    expect(onay).not.toHaveBeenCalled()
  })

  it('geçiş hâlâ açıksa kayıt yenilenince pencere açık kalır', async () => {
    const onay = vi.fn(async (): Promise<IslemSonucu> => BASARI)
    const { rerender } = render(<GecisDugmesi secenekler={SECENEKLER} etiket={(h) => ETIKET[h]} nedenZorunlu onay={onay} metin={METIN} />)
    fireEvent.click(dugme('İptal et'))
    await screen.findByRole('dialog')
    rerender(<GecisDugmesi secenekler={[...SECENEKLER]} etiket={(h) => ETIKET[h]} nedenZorunlu onay={onay} metin={METIN} />)
    expect(pencere()).not.toBeNull()
  })
})

describe('GecisDugmesi: düğmeler', () => {
  it('açık olmayan düğme devre dışıdır ve title "Henüz açık değil"; basınca pencere açılmaz', () => {
    kur(vi.fn())
    const kapali = dugme('Onaylandı yap')
    expect(kapali.disabled).toBe(true)
    expect(kapali.title).toBe('Henüz açık değil')
    fireEvent.click(kapali)
    expect(pencere()).toBeNull()
  })

  it('açık düğme etkindir ve title taşımaz; pencere ilk başta kapalı', () => {
    kur(vi.fn())
    const acik = dugme('İptal et')
    expect(acik.disabled).toBe(false)
    expect(acik.title).toBe('')
    expect(pencere()).toBeNull()
  })

  it('hata kodu → metin anahtarı: kayit-yapilamadi kısa ada, diğerleri hata-<kod>', () => {
    expect(hataAnahtari('kayit-yapilamadi')).toBe('hata-kayit')
    expect(hataAnahtari('eski')).toBe('hata-eski')
    expect(hataAnahtari('gecis')).toBe('hata-gecis')
    expect(hataAnahtari('dogrulama')).toBe('hata-dogrulama')
  })
})

describe('GecisDugmesi: onay akışı', () => {
  it('onayda callback hedef ve temiz nedenle TEK sefer çağrılır; başarıda pencere kapanır', async () => {
    const onay = vi.fn(async () => BASARI)
    kur(onay)
    await aciVeYaz('  musteri\nistedi  ')
    fireEvent.click(dugme('Onayla'))
    await waitFor(() => expect(pencere()).toBeNull())
    expect(onay).toHaveBeenCalledTimes(1)
    expect(onay).toHaveBeenCalledWith('cancelled', 'musteri istedi')
  })

  it('başarıdan sonra bileşen sökülmez: düğmeler yeniden etkin ve ikinci geçiş açılır', async () => {
    const onay = vi.fn(async () => BASARI)
    kur(onay)
    await aciVeYaz('ilk gecis nedeni')
    fireEvent.click(dugme('Onayla'))
    await waitFor(() => expect(pencere()).toBeNull())
    await waitFor(() => expect(dugme('İptal et').disabled).toBe(false))
    await aciVeYaz('ikinci gecis nedeni')
    fireEvent.click(dugme('Onayla'))
    await waitFor(() => expect(onay).toHaveBeenCalledTimes(2))
  })

  it('neden zorunlu değilken boş onayda neden null gider', async () => {
    const onay = vi.fn(async () => BASARI)
    kur(onay, false)
    fireEvent.click(dugme('İptal et'))
    await screen.findByRole('dialog')
    fireEvent.click(dugme('Onayla'))
    await waitFor(() => expect(onay).toHaveBeenCalledWith('cancelled', null))
  })

  it('zorunlu neden boşken callback çağrılmaz, alan hatası gösterilir, pencere açık kalır', async () => {
    const onay = vi.fn(async () => BASARI)
    kur(onay)
    await aciVeYaz('   ')
    fireEvent.click(dugme('Onayla'))
    await screen.findByText('Neden yazmanız gerekiyor.')
    expect(onay).not.toHaveBeenCalled()
    expect(pencere()).not.toBeNull()
  })

  it('çok kısa neden "geçersiz" gösterir ve callback çağrılmaz', async () => {
    const onay = vi.fn(async () => BASARI)
    kur(onay)
    await aciVeYaz('ab')
    fireEvent.click(dugme('Onayla'))
    await screen.findByText('Neden en az 3, en çok 500 karakter olmalı.')
    expect(onay).not.toHaveBeenCalled()
  })

  it('Vazgeç pencereyi kapatır ve callback çağrılmaz; yeniden açılınca neden boş', async () => {
    const onay = vi.fn(async () => BASARI)
    kur(onay)
    await aciVeYaz('yazilmis neden')
    fireEvent.click(dugme('Vazgeç'))
    await waitFor(() => expect(pencere()).toBeNull())
    expect(onay).not.toHaveBeenCalled()
    fireEvent.click(dugme('İptal et'))
    await screen.findByRole('dialog')
    expect(nedenAlani().value).toBe('')
  })

  it('çift tıklamada tek çağrı; bekleme sırasında düğmeler devre dışı', async () => {
    let bitir: (s: IslemSonucu) => void = () => undefined
    const onay = vi.fn(() => new Promise<IslemSonucu>((coz) => (bitir = coz)))
    kur(onay)
    await aciVeYaz('musteri istedi')
    const onayDugmesi = dugme('Onayla')
    fireEvent.click(onayDugmesi)
    fireEvent.click(onayDugmesi)
    expect(onay).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(dugme('Onayla').disabled).toBe(true))
    expect(dugme('İptal et').disabled).toBe(true)
    await act(async () => {
      bitir(BASARI)
    })
    await waitFor(() => expect(pencere()).toBeNull())
    expect(onay).toHaveBeenCalledTimes(1)
  })
})

describe('GecisDugmesi: hata yolları', () => {
  it.each([
    [{ kod: 'eski' }, 'Kayıt siz bakarken değişti.'],
    [{ kod: 'yok' }, 'Kayıt bulunamadı.'],
    [{ kod: 'yetkisiz' }, 'Bu işlem için yetkiniz yok.'],
    [{ kod: 'gecis' }, 'Bu geçiş şu an yapılamıyor.'],
    [{ kod: 'ag' }, 'Bağlantı kurulamadı.'],
    [{ kod: 'kayit-yapilamadi' }, 'Kayıt yapılamadı.'],
    [{ kod: 'dogrulama', alanlar: {} }, 'Girilen bilgiler geçerli değil.'],
  ] as const)('ok:false %j → "%s" pencerede, pencere açık, girdi korunur', async (hata, yazi) => {
    const onay = vi.fn(async (): Promise<IslemSonucu> => ({ ok: false, hata }))
    kur(onay)
    await aciVeYaz('musteri istedi')
    fireEvent.click(dugme('Onayla'))
    const uyari = await screen.findByRole('alert')
    expect(uyari.textContent).toBe(yazi)
    expect(pencere()).not.toBeNull()
    expect(nedenAlani().value).toBe('musteri istedi')
    // Bekleme bitti: yeniden denenebilir.
    await waitFor(() => expect(dugme('Onayla').disabled).toBe(false))
  })

  it('doğrulama hatası neden alanını işaret ederse alan hatası da görünür', async () => {
    const onay = vi.fn(async (): Promise<IslemSonucu> => ({ ok: false, hata: { kod: 'dogrulama', alanlar: { neden: 'gecersiz' } } }))
    kur(onay)
    await aciVeYaz('musteri istedi')
    fireEvent.click(dugme('Onayla'))
    await screen.findByText('Neden en az 3, en çok 500 karakter olmalı.')
    expect(pencere()).not.toBeNull()
  })

  it('ağ hatasında aynı girdiyle yeniden denenir; ikinci çağrı başarılıysa pencere kapanır ve hata kalkar', async () => {
    const onay = vi.fn<(h: Durum, n: string | null) => Promise<IslemSonucu>>()
    onay.mockResolvedValueOnce({ ok: false, hata: { kod: 'ag' } }).mockResolvedValueOnce(BASARI)
    kur(onay)
    await aciVeYaz('musteri istedi')
    fireEvent.click(dugme('Onayla'))
    await screen.findByText('Bağlantı kurulamadı.')
    await waitFor(() => expect(dugme('Onayla').disabled).toBe(false))
    fireEvent.click(dugme('Onayla'))
    await waitFor(() => expect(pencere()).toBeNull())
    expect(onay).toHaveBeenCalledTimes(2)
    expect(onay).toHaveBeenNthCalledWith(1, 'cancelled', 'musteri istedi')
    expect(onay).toHaveBeenNthCalledWith(2, 'cancelled', 'musteri istedi')
  })

  it('eski kayıt hatasında da girdi korunur ve yeniden denenebilir', async () => {
    const onay = vi.fn<(h: Durum, n: string | null) => Promise<IslemSonucu>>()
    onay.mockResolvedValueOnce({ ok: false, hata: { kod: 'eski' } }).mockResolvedValueOnce(BASARI)
    kur(onay)
    await aciVeYaz('musteri istedi')
    fireEvent.click(dugme('Onayla'))
    await screen.findByText('Kayıt siz bakarken değişti.')
    await waitFor(() => expect(dugme('Onayla').disabled).toBe(false))
    expect(nedenAlani().value).toBe('musteri istedi')
    fireEvent.click(dugme('Onayla'))
    await waitFor(() => expect(pencere()).toBeNull())
  })

  it('callback fırlatırsa ağ hatası gösterilir, girdi korunur ve düğme tekrar açılır; ham ileti sızmaz', async () => {
    const onay = vi.fn(async (): Promise<IslemSonucu> => {
      throw new Error('ham-rpc-iletisi-SQLSTATE')
    })
    kur(onay)
    await aciVeYaz('musteri istedi')
    fireEvent.click(dugme('Onayla'))
    const uyari = await screen.findByRole('alert')
    expect(uyari.textContent).toBe('Bağlantı kurulamadı.')
    expect(document.body.textContent).not.toContain('SQLSTATE')
    expect(nedenAlani().value).toBe('musteri istedi')
    await waitFor(() => expect(dugme('Onayla').disabled).toBe(false))
  })

  it('hata gösterilirken yeni açılışta eski hata ve neden temizlenir', async () => {
    const onay = vi.fn(async (): Promise<IslemSonucu> => ({ ok: false, hata: { kod: 'yetkisiz' } }))
    kur(onay)
    await aciVeYaz('musteri istedi')
    fireEvent.click(dugme('Onayla'))
    await screen.findByRole('alert')
    fireEvent.click(dugme('Vazgeç'))
    await waitFor(() => expect(pencere()).toBeNull())
    fireEvent.click(dugme('İptal et'))
    await screen.findByRole('dialog')
    expect(screen.queryByText('Bu işlem için yetkiniz yok.')).toBeNull()
    expect(nedenAlani().value).toBe('')
  })
})

describe('GecisDugmesi: bayat kayıt (eski) ve yenile', () => {
  const ESKI: IslemSonucu = { ok: false, hata: { kod: 'eski' } }
  const metinYenile = { ...METIN, yenile: 'Yenile' }
  function kurYenile(onay: (h: Durum, n: string | null) => Promise<IslemSonucu>, yenile?: () => void) {
    render(<GecisDugmesi secenekler={SECENEKLER} etiket={(h) => ETIKET[h]} nedenZorunlu onay={onay} metin={metinYenile} yenile={yenile} />)
  }

  it('eski hatasında ana düğme Yenile olur, yenile() çalışır, hata silinir, yazılan neden korunur ve yeniden onaylanabilir', async () => {
    const onay = vi.fn(async (): Promise<IslemSonucu> => ESKI)
    const yenile = vi.fn()
    kurYenile(onay, yenile)
    await aciVeYaz('musteri istedi')
    fireEvent.click(dugme('Onayla'))
    await screen.findByText('Kayıt siz bakarken değişti.')
    expect(screen.queryByRole('button', { name: 'Onayla' })).toBeNull()
    fireEvent.click(dugme('Yenile'))
    expect(yenile).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.queryByText('Kayıt siz bakarken değişti.')).toBeNull())
    expect(nedenAlani().value).toBe('musteri istedi')
    expect(dugme('Onayla').disabled).toBe(false)
    expect(onay).toHaveBeenCalledTimes(1)
  })

  it('yenile verilmezse eski hatasında da ana düğme Onayla kalır', async () => {
    kurYenile(vi.fn(async (): Promise<IslemSonucu> => ESKI))
    await aciVeYaz('musteri istedi')
    fireEvent.click(dugme('Onayla'))
    await screen.findByText('Kayıt siz bakarken değişti.')
    expect(dugme('Onayla')).toBeTruthy()
  })
})
