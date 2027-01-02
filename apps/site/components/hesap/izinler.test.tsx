import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import type { FormSonucu } from '@/lib/hesap/form-islemleri'
import type { RizaDurumu } from '@/lib/hesap/izin'
import { hata } from '@/lib/hesap/ortak'
import { hesapMetniDilden } from './dilden-metin'
import { type IzinEylemleri, Izinler } from './izinler'

/**
 * Hesabım "İletişim izinleri" (ALT-399; prototip Hesap.dc A7 satır 4-7, HB-41). Beklenen DAVRANIŞ prototipten elle yazılmıştır: başlık ve alt açıklama, işaretsiz kutu,
 * üç durum cümlesi ("İzin verildi: {tarih}", "İzin geri çekildi: {tarih}", "İzin verilmedi"). Tarih örnekleri elle çözülmüş sabitlerdir (Europe/Istanbul gün biçimi).
 * KRİTİK: OKUNAMADI ≠ İZİN YOK: okuma hatasında kutu ve "İzin verilmedi" cümlesi ÇİZİLMEZ.
 */

const { yenile } = vi.hoisted(() => ({ yenile: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: yenile }) }))

configure({ asyncUtilTimeout: 5000 })
vi.setConfig({ testTimeout: 30_000 })

const metin = hesapMetniDilden('tr')
const T = (anahtar: string): string => metin[anahtar] ?? `⟦${anahtar}⟧`

const TAMAM: FormSonucu = { tur: 'tamam' }
const YOK: RizaDurumu = { tur: 'sepet_hatirlatma', durum: 'yok', zaman: null }
const VERILDI: RizaDurumu = { tur: 'sepet_hatirlatma', durum: 'verildi', zaman: '2026-12-22T08:00:00Z' }
const GERI: RizaDurumu = { tur: 'sepet_hatirlatma', durum: 'geri_alindi', zaman: '2026-12-23T21:30:00Z' }

type SahteEylemler = IzinEylemleri & { ver: ReturnType<typeof vi.fn>; geriAl: ReturnType<typeof vi.fn> }
const eylemler = (ek: Partial<IzinEylemleri> = {}): SahteEylemler => ({ ver: vi.fn(async () => TAMAM), geriAl: vi.fn(async () => TAMAM), ...ek }) as SahteEylemler

function ciz(izin: RizaDurumu | null, e = eylemler(), ek: { dil?: 'tr' | 'en'; hata?: ReturnType<typeof hata> } = {}) {
  const dil = ek.dil ?? 'tr'
  const sonuc = render(
    <Izinler
      metin={hesapMetniDilden(dil)}
      dil={dil}
      izinler={ek.hata !== undefined ? ek.hata : { tur: 'tamam', izinler: izin === null ? [] : [izin] }}
      eylemler={e}
      girisHref="/tr/giris"
      yenileHref="/tr/hesap?sekme=bilgiler"
    />,
  )
  return { ...sonuc, e }
}

beforeEach(() => yenile.mockClear())
afterEach(cleanup)

const kutu = () => screen.getByRole('checkbox') as HTMLInputElement
const durumCumlesi = () => document.querySelector('[data-hesap-izin-durum]') as HTMLElement

describe('İletişim izinleri · dolu / boş', () => {
  it('kayıt yok: başlık, alt açıklama, İŞARETSİZ kutu ve "İzin verilmedi" cümlesi (prototip A7)', () => {
    ciz(YOK)
    expect(screen.getByRole('heading', { level: 2, name: 'İletişim izinleri' })).toBeTruthy()
    expect(screen.getByText('İsteğe bağlıdır; dilediğiniz zaman kaldırabilirsiniz.')).toBeTruthy()
    expect(screen.getByLabelText('Sepette bıraktığım ürünler için hatırlatma e-postası almak istiyorum.')).toBe(kutu())
    expect(kutu().checked).toBe(false)
    expect(durumCumlesi().textContent).toBe('İzin verilmedi; hatırlatma e-postası gönderilmez.')
  })

  it('izin verilmiş: kutu işaretli; "İzin verildi: {tarih}" (22.12.2026) ve vazgeçme bağlantısı taahhüdü', () => {
    ciz(VERILDI)
    expect(kutu().checked).toBe(true)
    expect(durumCumlesi().textContent).toBe('İzin verildi: 22.12.2026. Her e-postada vazgeçme bağlantısı bulunur.')
  })

  it('geri çekilmiş: kutu işaretsiz; "İzin geri çekildi: {tarih}" (UTC 21:30 → Istanbul ertesi gün 24.12.2026)', () => {
    ciz(GERI)
    expect(kutu().checked).toBe(false)
    expect(durumCumlesi().textContent).toBe('İzin geri çekildi: 24.12.2026.')
  })

  it('İngilizce: sözlükteki EN metinler ve gün/ay/yıl biçimi (en-GB)', () => {
    ciz(VERILDI, eylemler(), { dil: 'en' })
    expect(screen.getByRole('heading', { level: 2, name: 'Contact permissions' })).toBeTruthy()
    expect(durumCumlesi().textContent).toBe('Consent given: 22/12/2026. Every email has an unsubscribe link.')
    expect(screen.getByLabelText('I want reminder emails for items I leave in my cart.')).toBeTruthy()
  })

  it('yalnız sepet hatırlatma kutusu çizilir (ödeme adımı ayrı tür değil, aynı rızayı kaynak=odeme ile yazar); ham tür adı ve özet ekrana gitmez', () => {
    const { container } = ciz(VERILDI)
    expect(screen.getAllByRole('checkbox')).toHaveLength(1)
    expect(container.textContent).not.toMatch(/odeme_rizasi|sepet_hatirlatma|taslak|[0-9a-f]{64}/)
  })
})

describe('İletişim izinleri · OKUNAMADI ≠ İZİN YOK', () => {
  it.each(['ag_hatasi', 'yetki_yok', 'veri_hatasi'] as const)('okuma hatası (%s): kutu ve "İzin verilmedi" ÇİZİLMEZ; sözlük metniyle hata ve "tekrar dene"', (kod) => {
    ciz(null, eylemler(), { hata: hata(kod) })
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(document.querySelector('[data-hesap-izin-durum]')).toBeNull()
    expect(screen.queryByText(T('hs.izin-yok'))).toBeNull()
    expect(screen.getByText(T(hata(kod).sozlukAnahtari))).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'İletişim izinleri' })).toBeTruthy()
    expect(screen.getByRole('link', { name: T('ck.r-tekrar') }).getAttribute('href')).toBe('/tr/hesap?sekme=bilgiler')
  })

  it('başarılı okumada sepet hatırlatma girişi YOKSA (sözleşme ihlali) de izin "yok" çizilmez: okunamadı olarak ele alınır', () => {
    render(<Izinler metin={metin} dil="tr" izinler={{ tur: 'tamam', izinler: [] }} eylemler={eylemler()} />)
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.queryByText(T('hs.izin-yok'))).toBeNull()
  })

  it('"tekrar dene" bağlantısı yoksa (adres çözülemedi) ölü bağlantı konmaz', () => {
    render(<Izinler metin={metin} dil="tr" izinler={hata('ag_hatasi')} eylemler={eylemler()} />)
    expect(screen.queryByRole('link')).toBeNull()
  })
})

describe('İletişim izinleri · yazma', () => {
  it('kutuyu işaretlemek ver() çağırır: YALNIZ tür ve dil gider (kimlik, zaman, kaynak, sürüm, özet yok); sonra sunucudan yenilenir', async () => {
    const { e } = ciz(YOK)
    fireEvent.click(kutu())
    await waitFor(() => expect(yenile).toHaveBeenCalledTimes(1))
    expect(e.ver).toHaveBeenCalledTimes(1)
    expect(e.ver).toHaveBeenCalledWith({ tur: 'sepet_hatirlatma', dil: 'tr' })
    expect(e.geriAl).not.toHaveBeenCalled()
    expect(Object.keys(e.ver.mock.calls[0]?.[0] as object).sort()).toEqual(['dil', 'tur'])
  })

  it('yenileme gelince (sunucu durumu değişince) kutu DEFTERDEKİ son kaydı gösterir; eski hedef kalmaz', async () => {
    const e = eylemler()
    const { rerender } = ciz(YOK, e)
    fireEvent.click(kutu())
    await waitFor(() => expect(yenile).toHaveBeenCalledTimes(1))
    expect(kutu().checked).toBe(true)
    const yeniden = (izin: RizaDurumu) => rerender(<Izinler metin={metin} dil="tr" izinler={{ tur: 'tamam', izinler: [izin] }} eylemler={e} />)
    // sunucu "verildi" döndü: aynı görünüm, cümle artık tarihli
    yeniden(VERILDI)
    expect(kutu().checked).toBe(true)
    expect(durumCumlesi().textContent).toBe('İzin verildi: 22.12.2026. Her e-postada vazgeçme bağlantısı bulunur.')
    // başka sekmede geri çekildi ve sayfa yenilendi: kutu eski hedefi (işaretli) DEĞİL, defterdeki durumu gösterir
    yeniden(GERI)
    expect(kutu().checked).toBe(false)
    expect(durumCumlesi().textContent).toBe('İzin geri çekildi: 24.12.2026.')
  })

  it('işaretli kutuyu kaldırmak geriAl() çağırır: YALNIZ tür gider', async () => {
    const { e } = ciz(VERILDI)
    fireEvent.click(kutu())
    await waitFor(() => expect(yenile).toHaveBeenCalledTimes(1))
    expect(e.geriAl).toHaveBeenCalledWith({ tur: 'sepet_hatirlatma' })
    expect(e.ver).not.toHaveBeenCalled()
  })

  it('istek sürerken kutu KAPALIDIR (çift tıklama tek istek); kutu hedef değeri gösterir', async () => {
    let bitir: (s: FormSonucu) => void = () => undefined
    const e = eylemler({ ver: vi.fn(() => new Promise<FormSonucu>((coz) => (bitir = coz))) })
    ciz(YOK, e)
    fireEvent.click(kutu())
    await waitFor(() => expect(kutu().disabled).toBe(true))
    expect(kutu().checked).toBe(true)
    fireEvent.click(kutu())
    expect(e.ver).toHaveBeenCalledTimes(1)
    bitir(TAMAM)
    await waitFor(() => expect(kutu().disabled).toBe(false))
    expect(yenile).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['sunucu hata verdi', async (): Promise<FormSonucu> => hata('veri_hatasi'), T('hesap.hata.genel')],
    ['yetki yok', async (): Promise<FormSonucu> => hata('yetki_yok'), T('hesap.hata.yetki_yok')],
    ['alan hatası (beklenmez)', async (): Promise<FormSonucu> => ({ tur: 'alan_hatasi', alanlar: { x: 'y' } }), T('hesap.hata.gecersiz_girdi')],
    ['eylem reddedildi (ağ koptu)', async (): Promise<FormSonucu> => Promise.reject(new Error('Failed to fetch')), T('hesap.hata.ag')],
  ])('yazma başarısız (%s): kutu ESKİ durumuna döner, hata sözlük metniyle görünür, durum YİNE yenilenir (yanıt kaybolduysa defterdeki durum görünsün), ham hata ekranda yok', async (_ad, calistir, beklenen) => {
    const e = eylemler({ ver: vi.fn(calistir) })
    ciz(YOK, e)
    fireEvent.click(kutu())
    await waitFor(() => expect(screen.getByText(beklenen)).toBeTruthy())
    expect(kutu().checked).toBe(false)
    expect(kutu().disabled).toBe(false)
    expect(yenile).toHaveBeenCalledTimes(1)
    expect(document.body.textContent).not.toContain('Failed to fetch')
    // durum cümlesi defterdeki durumu söylemeye devam eder (başarısız yazma "verildi" yapmaz)
    expect(durumCumlesi().textContent).toBe(T('hs.izin-yok'))
  })

  it('oturum düşerse hata kutusunun yanında giriş bağlantısı görünür', async () => {
    ciz(YOK, eylemler({ ver: vi.fn(async (): Promise<FormSonucu> => hata('oturum_yok')) }))
    fireEvent.click(kutu())
    await waitFor(() => expect(screen.getByRole('link', { name: T('hs.giris') }).getAttribute('href')).toBe('/tr/giris'))
  })
})

describe('İletişim izinleri · erişilebilirlik', () => {
  it.each([
    ['kayıt yok', YOK],
    ['verilmiş', VERILDI],
    ['geri çekilmiş', GERI],
  ])('axe: %s hâlinde ihlal yok; kutunun etiketi var ve durum cümlesi canlı bölgedir', async (_ad, izin) => {
    const { container } = ciz(izin)
    expect((await axe(container)).violations).toEqual([])
    expect(kutu().labels?.[0]?.textContent).toContain('hatırlatma e-postası')
    expect(durumCumlesi().getAttribute('aria-live')).toBe('polite')
  })

  it('axe: okuma hatası hâlinde ihlal yok', async () => {
    const { container } = ciz(null, eylemler(), { hata: hata('ag_hatasi') })
    expect((await axe(container)).violations).toEqual([])
  })
})
