import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { sozluk } from '@/i18n'

import { SunucuListe } from './sunucu-liste'
import type { ListeSutunu, SunucuDisaAktarSonucu } from './tipler'

const yonlendir = vi.hoisted(() => ({ replace: vi.fn() }))
const indir = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: yonlendir.replace }),
  usePathname: () => '/tr/panel/deneme',
}))
vi.mock('@/components/panel/liste/indir', () => ({ dosyaIndir: indir, listeyiIndir: indir }))

/**
 * URN-435: sunucu kipi SEÇİLİ Excel/CSV, `kayitlarEksik` yüzünden kilitlenmez: yuva (`seciliDisaAktar`) varsa dosya SUNUCUDA iz yazılarak üretilir;
 * `ok: true` + `iz: 'yazildi'` yoksa dosya yok. Yuva yoksa eski fail-closed davranış kalır.
 */
const metin = {
  ...(sozluk('tr') as Record<string, string>),
  'liste.excel-secili': 'Excel (seçili)', 'liste.yukleniyor': 'Liste yükleniyor…', 'liste.okunamadi': 'Liste okunamadı.', 'liste.yetkisiz': 'Bu listeyi görme yetkiniz yok.',
}
const M = sozluk('tr') as Record<string, string>

interface Satir {
  id: string
  ad: string
}
const sutunlar: ListeSutunu<Satir>[] = [{ id: 'ad', ad: 'Ad', metin: (k) => k.ad, hucre: (k) => k.ad, esnek: true }]
const uret = (n: number): Satir[] => Array.from({ length: n }, (_, i) => ({ id: `id${i}`, ad: `Kayıt ${i}` }))
const ortak = { ad: 'deneme', etiket: 'Deneme listesi', sutunlar, kimlik: (k: Satir) => k.id, secimKurali: 'kal' as const, metin, dil: 'tr' as const, bos: 'Kayıt yok', bosSuzgec: 'Süzgece uyan kayıt yok.' }
const sayfa = { satirlar: uret(50), toplam: 120, sayfa: 1, boyut: 50 }
const hepsi = Array.from({ length: 120 }, (_, i) => `id${i}`)
const tumKimlikler = async () => ({ ok: true as const, kimlikler: hepsi })

type Yuva = (kimlikler: readonly string[]) => Promise<SunucuDisaAktarSonucu<Satir>>

/** Sözleşmeyi bozan (iz kanıtsız, kayıtsız, boş) sunucu yanıtı: ağdan gelen ham JSON gibi tipsiz okunur. */
const hamYanit = (json: string): Yuva => async () => {
  const v: SunucuDisaAktarSonucu<Satir> = JSON.parse(json)
  return v
}

async function hepsiniSec(): Promise<void> {
  fireEvent.click(screen.getAllByRole('checkbox')[1]!)
  fireEvent.click(screen.getByRole('button', { name: /Süzgece uyan 120 satırın hepsini seç/ }))
  await waitFor(() => expect(screen.getByText(/120 seçili/)).toBeTruthy())
}

const csv = (): HTMLElement => screen.getByRole('button', { name: M['dt.disa-aktar'] })
const excel = (): HTMLElement => screen.getByRole('button', { name: 'Excel (seçili)' })

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  yonlendir.replace.mockReset()
  indir.mockReset()
  window.history.replaceState(null, '', '/tr/panel/deneme')
})
afterEach(() => cleanup())

describe('sunucu kipi seçili dışa aktarma yuvası (URN-435)', () => {
  it('yuva yokken seçili dışa aktarma VARSAYILAN KAPALI: ne CSV ne Excel düğmesi çıkar, tarayıcı kayıtlarından izsiz dosya üretilemez', async () => {
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" tumKimlikler={tumKimlikler} />)
    await hepsiniSec()
    expect(screen.queryByRole('button', { name: M['dt.disa-aktar'] })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Excel (seçili)' })).toBeNull()
    expect(indir).not.toHaveBeenCalled()
  })

  it('yuva yokken kayıtları yüklü seçili satırda da düğme çıkmaz (ray olsun olmasın)', () => {
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" />)
    fireEvent.click(screen.getAllByRole('checkbox')[1]!)
    expect(screen.queryByRole('button', { name: M['dt.disa-aktar'] })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Excel (seçili)' })).toBeNull()
  })

  it('yuva varken: "hepsini seç" sonrası CSV sunucudan seçili kimliklerle istenir ve dosya yalnız iz yazıldıysa üretilir', async () => {
    const kayitlar = hepsi.map((id, i) => ({ id, ad: `Sunucu ${i}` }))
    const yuva = vi.fn<Yuva>(async () => ({ ok: true, iz: 'yazildi', kayitlar }))
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="lk-s-tur=Fan" tumKimlikler={tumKimlikler} seciliDisaAktar={yuva} />)
    await hepsiniSec()
    fireEvent.click(csv())
    await waitFor(() => expect(indir).toHaveBeenCalledTimes(1))
    // Yuva SEÇİLİ kimliklerin tamamını alır (süzgeçle kesişmez, sayfa dışı kimlikler dahil).
    expect(yuva).toHaveBeenCalledTimes(1)
    expect([...(yuva.mock.calls[0]?.[0] ?? [])].sort()).toEqual([...hepsi].sort())
    expect(indir).toHaveBeenCalledWith('csv', 'deneme', expect.anything(), kayitlar, 'tr')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('seçilenden az satır dönerse dosya verilir AMA eksik sayısı görünür bildirilir; tam dönerse bildirim yok', async () => {
    const eksik = hepsi.slice(0, 100).map((id) => ({ id, ad: id }))
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" tumKimlikler={tumKimlikler} seciliDisaAktar={async () => ({ ok: true, iz: 'yazildi', kayitlar: eksik })} />)
    await hepsiniSec()
    fireEvent.click(csv())
    await waitFor(() => expect(indir).toHaveBeenCalledTimes(1))
    expect(screen.getByRole('alert').textContent).toBe(M['liste.indir-eksik']?.replace('{n}', '20'))
    expect(M['liste.indir-eksik']).toContain('{n}')
  })

  it('Excel (seçili) de aynı yuvayı kullanır ve xlsx biçimini ister', async () => {
    const kayitlar = hepsi.map((id) => ({ id, ad: id }))
    const yuva = vi.fn<Yuva>(async () => ({ ok: true, iz: 'yazildi', kayitlar }))
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" tumKimlikler={tumKimlikler} seciliDisaAktar={yuva} />)
    await hepsiniSec()
    fireEvent.click(excel())
    await waitFor(() => expect(indir).toHaveBeenCalledTimes(1))
    expect(indir.mock.calls[0]?.[0]).toBe('xlsx')
  })

  it.each([
    ['yetkisiz', M['liste.yetkisiz']],
    ['iz-yazilamadi', M['liste.indir-iz-yazilamadi']],
    ['cok-secim', M['liste.indir-cok-secim']],
    ['cok-istek', M['liste.cok-istek']],
    ['okunamadi', M['liste.indir-yapilamadi']],
    ['gecersiz-secim', M['liste.indir-yapilamadi']],
  ] as const)('hata %s: görünür ileti, DOSYA YOK, seçim değişmez', async (hata, iletisi) => {
    const yuva = vi.fn<Yuva>(async () => ({ ok: false, hata }))
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" tumKimlikler={tumKimlikler} seciliDisaAktar={yuva} />)
    await hepsiniSec()
    fireEvent.click(csv())
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(iletisi))
    expect(indir).not.toHaveBeenCalled()
    expect(screen.getByText(/120 seçili/)).toBeTruthy()
  })

  it.each([
    ['iz alanı yok', '{"ok":true,"kayitlar":[{"id":"x","ad":"x"}]}'],
    ['kayıt yok', '{"ok":true,"iz":"yazildi"}'],
    ['iz yazılmadı', '{"ok":true,"iz":"yazilmadi","kayitlar":[]}'],
    ['boş yanıt', 'null'],
  ])('FAIL-CLOSED: iz kanıtı yoksa (%s) dosya üretilmez', async (_ad, json) => {
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" tumKimlikler={tumKimlikler} seciliDisaAktar={hamYanit(json)} />)
    await hepsiniSec()
    fireEvent.click(csv())
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(M['liste.indir-yapilamadi']))
    expect(indir).not.toHaveBeenCalled()
  })

  it('yuva fırlatırsa dosya yok ve ileti görünür', async () => {
    const yuva = vi.fn<Yuva>(async () => {
      throw new Error('ağ yok')
    })
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" tumKimlikler={tumKimlikler} seciliDisaAktar={yuva} />)
    await hepsiniSec()
    fireEvent.click(csv())
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(M['liste.indir-yapilamadi']))
    expect(indir).not.toHaveBeenCalled()
  })

  it('çift tıklama ikinci sunucu isteği açmaz', async () => {
    let bitir: (s: SunucuDisaAktarSonucu<Satir>) => void = () => undefined
    const yuva = vi.fn<Yuva>(() => new Promise<SunucuDisaAktarSonucu<Satir>>((coz) => { bitir = coz }))
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" tumKimlikler={tumKimlikler} seciliDisaAktar={yuva} />)
    await hepsiniSec()
    const d = csv()
    fireEvent.click(d)
    fireEvent.click(d)
    expect(yuva).toHaveBeenCalledTimes(1)
    await act(async () => bitir({ ok: true, iz: 'yazildi', kayitlar: [{ id: 'a', ad: 'a' }] }))
    await waitFor(() => expect(indir).toHaveBeenCalledTimes(1))
  })

  it('dışa aktarma kapalıysa yuva olsa bile düğmeler çıkmaz', () => {
    render(<SunucuListe {...ortak} sayfaVerisi={sayfa} sorgu="" kapat={{ disaAktar: 'gerekçe' }} seciliDisaAktar={async () => ({ ok: false, hata: 'okunamadi' })} />)
    fireEvent.click(screen.getAllByRole('checkbox')[1]!)
    expect(screen.queryByRole('button', { name: M['dt.disa-aktar'] })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Excel (seçili)' })).toBeNull()
  })
})
