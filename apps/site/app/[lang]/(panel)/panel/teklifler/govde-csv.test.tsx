import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { sozluk } from '@/i18n'
import type { DisaAktarSonucu } from '@/lib/panel/teklifler/disa-aktar'
import { BaslikEylemleri } from '@/components/panel/teklifler/baslik-eylemleri'
import { EkranSuzgeciSaglayici } from '@/components/panel/teklifler/ekran-suzgeci'
import { teklifMetniDilden, YEREL_METINLER } from '@/lib/panel/teklifler/metin'
import { OLCUM_SIMDI, olcumOkumasi } from '@/lib/panel/teklifler/olcum-ornek'
import { teklifSorgusu } from '@/lib/panel/teklifler/sorgu'

import { TekliflerGovdesi } from './govde'

/**
 * Teklifler CSV düğmesi, ekranla BİRLİKTE (STS-141): düğme sayfa başlığındadır, süzgeç listededir; tıklanınca ekranda süzülen küme sunucu eylemine gider.
 * Arama metni (müşteri adı olabilir) yalnız eylem çağrısının parametresidir: adrese yazılmaz. Ağ yok: eylem ve indirme sahte.
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))
const indir = vi.hoisted(() => vi.fn())
vi.mock('@/components/panel/liste/indir', () => ({ dosyaIndir: indir }))
afterEach(() => cleanup())

const T = sozluk('tr')
const YEREL = YEREL_METINLER.tr

async function coz(dugum: ReactNode): Promise<ReactNode> {
  if (!isValidElement(dugum)) return dugum
  const el = dugum as ReactElement<{ children?: ReactNode }>
  if (typeof el.type === 'function' && el.type.constructor.name === 'AsyncFunction') return coz(await (el.type as (p: unknown) => Promise<ReactNode>)(el.props))
  const cocuklar = await Promise.all(Children.toArray(el.props.children).map(coz))
  return cloneElement(el, undefined, ...cocuklar)
}

const TAMAM: DisaAktarSonucu = { ok: true, dosyaAdi: 'teklifler.csv', icerik: 'x', satir: 4, kesildi: false }
const csvEylem = vi.fn<(dil: string, suzgec?: unknown) => Promise<DisaAktarSonucu>>()

const ac = async () => render(await coz(TekliflerGovdesi({ okuma: Promise.resolve(olcumOkumasi(false)), lang: 'tr', sorgu: teklifSorgusu(undefined), csvEylemi: csvEylem, csvGoster: true, simdi: OLCUM_SIMDI })))
const csvDugmesi = (): HTMLElement => screen.getByRole('button', { name: T['kh.csv'] })
const raydaDugme = (ray: HTMLElement, ad: string): HTMLButtonElement => {
  const d = [...ray.querySelectorAll<HTMLButtonElement>('button.vh-rail-oge')].find((b) => b.querySelector('.vh-rail-ad')?.textContent === ad)
  if (d === undefined) throw new Error(`rayda "${ad}" yok`)
  return d
}
const BOS = { hizli: '', tarih: '', site: false, durum: '', q: '' }

beforeEach(() => {
  csvEylem.mockReset()
  indir.mockReset()
  csvEylem.mockResolvedValue(TAMAM)
})

describe('CSV düğmesi ekrandaki süzgeci gönderir', () => {
  it('süzgeç yokken boş süzgeç gider (tüm liste)', async () => {
    await ac()
    await screen.findByRole('heading', { name: 'Teklifler' })
    fireEvent.click(csvDugmesi())
    await waitFor(() => expect(csvEylem).toHaveBeenCalledTimes(1))
    expect(csvEylem).toHaveBeenCalledWith('tr', BOS)
  })

  it('hızlı görünüm, tarih ve durum ray seçimleri tıklama anında gider', async () => {
    await ac()
    const ray = await screen.findByRole('complementary')
    fireEvent.click(raydaDugme(ray, T['tk.hz-dolacak'] ?? ''))
    fireEvent.click(raydaDugme(ray, T['bl.d-taslak'] ?? ''))
    fireEvent.click([...ray.querySelectorAll('.vh-rail-haplar button')].find((b) => b.textContent === T['tk.tt-t30']) as HTMLElement)
    fireEvent.click(csvDugmesi())
    await waitFor(() => expect(csvEylem).toHaveBeenCalledTimes(1))
    expect(csvEylem).toHaveBeenCalledWith('tr', { hizli: 'dolacak', tarih: '30', site: false, durum: 'taslak', q: '' })
  })

  it('kaynak süzgeci (adresten ?kaynak=site) gider', async () => {
    render(await coz(TekliflerGovdesi({ okuma: Promise.resolve(olcumOkumasi(false)), lang: 'tr', sorgu: teklifSorgusu({ kaynak: 'site' }), csvEylemi: csvEylem, csvGoster: true, simdi: OLCUM_SIMDI })))
    await screen.findByRole('heading', { name: 'Teklifler' })
    fireEvent.click(csvDugmesi())
    await waitFor(() => expect(csvEylem).toHaveBeenCalledTimes(1))
    expect(csvEylem).toHaveBeenCalledWith('tr', { ...BOS, site: true })
  })

  it('arama metni eylem parametresi olarak gider ve ADRESE yazılmaz', async () => {
    await ac()
    await screen.findByRole('heading', { name: 'Teklifler' })
    const kutu = screen.getByPlaceholderText(YEREL['tkl.ara'])
    fireEvent.change(kutu, { target: { value: 'Örnek Firma U' } })
    // Arama kutusu 150 ms bekler (DS araç çubuğu); bekleme bitince liste durumu yuvaya yazılmıştır.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400))
    })
    fireEvent.click(csvDugmesi())
    await waitFor(() => expect(csvEylem).toHaveBeenCalledTimes(1))
    expect(csvEylem).toHaveBeenCalledWith('tr', { ...BOS, q: 'Örnek Firma U' })
    expect(decodeURIComponent(window.location.href)).not.toContain('Firma')
  })

  it('"Nerede aransın" alanı seçili ve arama dolu iken dosya ekrandakini taşıyamaz: düğme kapalı; alan seçilmeden arama taşınır', async () => {
    await ac()
    await screen.findByRole('heading', { name: 'Teklifler' })
    const kutu = screen.getByPlaceholderText(YEREL['tkl.ara'])
    fireEvent.change(kutu, { target: { value: 'Mehmet' } })
    const liste = await screen.findByRole('listbox', { name: 'Nerede aransın' })
    // Henüz alan seçilmedi: arama tüm alanlarda yürür, dosya aynı kümeyi verir.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400))
    })
    expect((csvDugmesi() as HTMLButtonElement).disabled).toBe(false)
    const secenek = liste.querySelector('[role="option"]')
    if (secenek === null) throw new Error('alan seçeneği yok')
    fireEvent.click(secenek)
    await waitFor(() => expect((csvDugmesi() as HTMLButtonElement).disabled).toBe(true))
    expect(csvDugmesi().getAttribute('title')).toBe(YEREL['tkl.csv-suzgec-tasinamaz'])
    fireEvent.click(csvDugmesi())
    expect(csvEylem).not.toHaveBeenCalled()
  })

  it('kâr aralığı süzgeci (yalnız ekranda) seçiliyken düğme kapalı; kaldırılınca açılır', async () => {
    await ac()
    const ray = await screen.findByRole('complementary')
    const hap = (ad: string): HTMLElement => {
      const b = [...ray.querySelectorAll('.vh-rail-haplar button')].find((x) => x.textContent === ad)
      if (b === undefined) throw new Error(`hap yok: ${ad}`)
      return b as HTMLElement
    }
    fireEvent.click(hap(T['tk.tt-kar18'] ?? ''))
    await waitFor(() => expect((csvDugmesi() as HTMLButtonElement).disabled).toBe(true))
    fireEvent.click(hap(T['tk.tt-ttum'] ?? ''))
    await waitFor(() => expect((csvDugmesi() as HTMLButtonElement).disabled).toBe(false))
  })

  it('süzgeç temizlenince sonraki tıklamada boş süzgeç gider (bayat durum kalmaz)', async () => {
    await ac()
    const ray = await screen.findByRole('complementary')
    fireEvent.click(raydaDugme(ray, T['tk.hz-dolacak'] ?? ''))
    fireEvent.click(csvDugmesi())
    await waitFor(() => expect(csvEylem).toHaveBeenCalledTimes(1))
    await waitFor(() => expect((csvDugmesi() as HTMLButtonElement).disabled).toBe(false))
    // Hızlı görünüm çip değildir; aynı ray öğesine yeniden basmak süzgeci kaldırır.
    fireEvent.click(raydaDugme(ray, T['tk.hz-dolacak'] ?? ''))
    fireEvent.click(csvDugmesi())
    await waitFor(() => expect(csvEylem).toHaveBeenCalledTimes(2))
    expect(csvEylem).toHaveBeenLastCalledWith('tr', BOS)
  })
})

describe('liste bağlanmadan ve okuma başarısızken süzgeç adres sorgusundan gelir (süzgeçsiz tüm liste verilmez)', () => {
  const metin = teklifMetniDilden('tr')

  it('iskelet: liste henüz yok, yalnız düğme + yuva; başlangıç süzgeci (hızlı görünüm, tarih, kaynak, durum) gider', async () => {
    const sorgu = teklifSorgusu({ hz: 'dolacak', tarih: '7', kaynak: 'site', 'lk-s-durum': 'taslak' })
    render(
      <EkranSuzgeciSaglayici ilk={{ hizli: sorgu.hizli, tarih: sorgu.tarih, site: sorgu.site, sorgu: sorgu.sorgu }}>
        <BaslikEylemleri metin={metin} dil="tr" csvEylemi={csvEylem} csvGoster />
      </EkranSuzgeciSaglayici>,
    )
    fireEvent.click(csvDugmesi())
    await waitFor(() => expect(csvEylem).toHaveBeenCalledTimes(1))
    expect(csvEylem).toHaveBeenCalledWith('tr', { hizli: 'dolacak', tarih: '7', site: true, durum: 'taslak', q: '' })
  })

  it('okuma olculemedi (liste çizilmez): düğme adres süzgecini gönderir, boş süzgeç değil', async () => {
    render(await coz(TekliflerGovdesi({ okuma: Promise.resolve({ durum: 'olculemedi' }), lang: 'tr', sorgu: teklifSorgusu({ hz: 'kazanilan' }), csvEylemi: csvEylem, csvGoster: true, simdi: OLCUM_SIMDI })))
    await screen.findByText(YEREL['tkl.okunamadi'])
    fireEvent.click(csvDugmesi())
    await waitFor(() => expect(csvEylem).toHaveBeenCalledTimes(1))
    expect(csvEylem).toHaveBeenCalledWith('tr', { ...BOS, hizli: 'kazanilan' })
  })
})

describe('dosyaya taşınamayan sütun süzgeci varken düğme KAPALI kalır', () => {
  const adresli = async (adres: Record<string, string>) =>
    render(await coz(TekliflerGovdesi({ okuma: Promise.resolve(olcumOkumasi(false)), lang: 'tr', sorgu: teklifSorgusu(adres), csvEylemi: csvEylem, csvGoster: true, simdi: OLCUM_SIMDI })))

  it('lk-s-cari: ekranda uygulanır, dosyaya geçmez → düğme kapalı, tıklama eylemi çağırmaz, açıklama başlıkta', async () => {
    await adresli({ 'lk-s-cari': 'Örnek Firma U' })
    await screen.findByRole('heading', { name: 'Teklifler' })
    const d = csvDugmesi() as HTMLButtonElement
    expect(d.disabled).toBe(true)
    expect(d.getAttribute('title')).toBe(YEREL['tkl.csv-suzgec-tasinamaz'])
    fireEvent.click(d)
    expect(csvEylem).not.toHaveBeenCalled()
  })

  it('sorumlu süzgeci (yalnız ekranda, sunucu bilmez): seçiliyken düğme kapalı, eylem çağrılmaz, açıklama başlıkta; kaldırılınca açılır (STS-154)', async () => {
    await ac()
    const ray = await screen.findByRole('complementary')
    fireEvent.click(raydaDugme(ray, 'Mehmet Demir'))
    await waitFor(() => expect((csvDugmesi() as HTMLButtonElement).disabled).toBe(true))
    expect(csvDugmesi().getAttribute('title')).toBe(YEREL['tkl.csv-suzgec-tasinamaz'])
    fireEvent.click(csvDugmesi())
    expect(csvEylem).not.toHaveBeenCalled()
    fireEvent.click(raydaDugme(await screen.findByRole('complementary'), 'Mehmet Demir'))
    await waitFor(() => expect((csvDugmesi() as HTMLButtonElement).disabled).toBe(false))
  })

  it('durum süzgeci taşınabilir: lk-s-durum ile düğme açıktır; boş değerli öteki sütun da engellemez', async () => {
    await adresli({ 'lk-s-durum': 'taslak', 'lk-s-cari': '' })
    await screen.findByRole('heading', { name: 'Teklifler' })
    expect((csvDugmesi() as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('CSV düğmesi sonucu kullanıcıya söyler', () => {
  it('liste sınırda kesildiyse dosya indikten sonra uyarı gösterilir (sayıyla)', async () => {
    csvEylem.mockResolvedValue({ ...TAMAM, satir: 200, kesildi: true })
    await ac()
    await screen.findByRole('heading', { name: 'Teklifler' })
    fireEvent.click(csvDugmesi())
    const uyari = YEREL['tkl.csv-kesildi'].replace('{n}', '200')
    await waitFor(() => expect(screen.getByRole('status', { name: '' }).textContent).toContain(uyari))
    expect(indir).toHaveBeenCalledTimes(1)
    expect(screen.getByText(new RegExp(YEREL['tkl.csv-indi'].replace('{n}', '200')))).toBeTruthy()
  })

  it('kesik değilse uyarı yoktur', async () => {
    await ac()
    await screen.findByRole('heading', { name: 'Teklifler' })
    fireEvent.click(csvDugmesi())
    await waitFor(() => expect(indir).toHaveBeenCalledTimes(1))
    expect(document.body.textContent).not.toContain(YEREL['tkl.csv-kesildi'].replace(' ({n} satır)', ''))
  })

  it('geçersiz süzgeç (gecersiz-suzgec): dosya inmez, süzgeç hatası metni gösterilir', async () => {
    csvEylem.mockResolvedValue({ ok: false, hata: { kod: 'gecersiz-suzgec' } })
    await ac()
    await screen.findByRole('heading', { name: 'Teklifler' })
    fireEvent.click(csvDugmesi())
    await waitFor(() => expect(screen.getByText(YEREL['tkl.csv-hata-suzgec'])).toBeTruthy())
    expect(indir).not.toHaveBeenCalled()
  })
})
