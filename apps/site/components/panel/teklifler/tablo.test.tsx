import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import type { DataTableHucre } from '@/components/ds/data/DataTable'
import type { ListeSutunu } from '@/components/panel/liste'
import { sozluk } from '@/i18n'
import { siralaKayit } from '@/lib/panel/liste/motor'
import type { UiDurum } from '@/lib/panel/teklifler/durum'
import { bugunGunu } from '@/lib/panel/teklifler/gorunum'
import type { TeklifKaydi } from '@/lib/panel/teklifler/okuma'
import { OLCUM_SIMDI } from '@/lib/panel/teklifler/olcum-ornek'

import { siradakiYazisi, teklifBakisi, teklifSutunlari } from './tablo'

/**
 * Teklifler sütun tanımları (STS-141, prototip ile kod farkları): durum hücresi ("Gecikti · Sıradaki: …", rozet durum kodu), sıralama düğmeleri, kâr grup ortalaması,
 * hızlı bakış kalemleri. Saf tanımlar: hücre işlevleri doğrudan çağrılır, ağ yok.
 */
afterEach(() => cleanup())

const T = sozluk('tr')
const SOZ: Readonly<Record<string, string>> = T
const M = (a: string): string => SOZ[a] ?? ''
const bugun = bugunGunu(OLCUM_SIMDI)

const kayit = (durum: UiDurum, ek: Partial<TeklifKaydi> = {}): TeklifKaydi => ({
  id: `id-${durum}`,
  no: 'TK20260001',
  revizyon: 1,
  durum,
  kaynak: 'pdp',
  musteri: 'Örnek Firma A',
  para: 'TRY',
  vergisiz: 1000,
  genel: 1200,
  gecerlilik: '2027-06-30',
  gonderim: null,
  olusturma: '2026-12-20T10:00:00Z',
  siparisBagli: false,
  projeBagli: false,
  kalemler: [],
  maliyet: null,
  sorumlu: null,
  ...ek,
})

const sutunlar = (maliyetYetkisi: boolean): ListeSutunu<TeklifKaydi>[] => teklifSutunlari({ M, dil: 'tr', bugun, maliyetYetkisi })
const sutun = (id: string, maliyetYetkisi = true): ListeSutunu<TeklifKaydi> => {
  const s = sutunlar(maliyetYetkisi).find((x) => x.id === id)
  if (s === undefined) throw new Error(`sütun yok: ${id}`)
  return s
}

type RozetHucresi = Extract<NonNullable<DataTableHucre>, { rozetler: unknown }>
/** Durum sütununun hücresi; rozet hücresi değilse test düşer. */
function durumHucresi(t: TeklifKaydi): RozetHucresi {
  const h = sutun('durum').hucre(t, () => undefined)
  if (h === null || typeof h !== 'object' || !('rozetler' in h)) throw new Error('durum hücresi rozet hücresi değil')
  return h
}
/** İlk rozetin durum kodu (DataTable çalışma anında okur; kalıp tipi bu alanı bildirmez). */
function rozetDurumu(h: RozetHucresi): unknown {
  const r = h.rozetler[0]
  return r !== undefined && 'durum' in r ? r.durum : undefined
}

describe('durum hücresi: rozet durum kodu ve alt satır', () => {
  it('rozet durum kodunu taşır (renkli hap, Pano ile aynı renk)', () => {
    expect(rozetDurumu(durumHucresi(kayit('kabul')))).toBe('kabul')
    expect(rozetDurumu(durumHucresi(kayit('is_emrine_dondu')))).toBe('is_emrine_dondu')
  })

  it('ana işi olan durumda alt satır "Sıradaki: adım" (nötr ton); ana işi olmayanda alt satır yok', () => {
    const h = durumHucresi(kayit('taslak'))
    expect(h.alt).toBe(`Sıradaki: ${T['bl.e-gonder']}`)
    expect(h.altTon).toBeUndefined()
    expect(durumHucresi(kayit('kabul')).alt).toBe(`Sıradaki: ${T['bl.e-siparise']}`)
    for (const d of ['siparise_dondu', 'kayip', 'iptal'] as const) {
      const x = durumHucresi(kayit(d))
      expect(x.alt, d).toBeUndefined()
      expect(x.altTon, d).toBeUndefined()
    }
  })

  it('gecikmiş teklifte "Gecikti · Sıradaki: adım"; yalnız gecikme kırmızıdır', () => {
    const gecikmis = kayit('gonderildi', { gecerlilik: '2026-01-01' })
    const h = durumHucresi(gecikmis)
    expect(h.alt).toBe(`${T['tk.pano-gecikti']} · Sıradaki: ${T['bl.e-kabul']}`)
    expect(h.altTon).toBe('tehlike')
  })

  it('siradakiYazisi: adım adı sözlükten, İngilizce kalıpla da çalışır', () => {
    const EN: Readonly<Record<string, string>> = sozluk('en')
    expect(siradakiYazisi('taslak', (a) => EN[a] ?? '')).toBe(`Next: ${EN['bl.e-gonder']}`)
    expect(siradakiYazisi('kayip', M)).toBe('')
  })
})

describe('sıralama düğmeleri (prototip teklifler-mantik.js 140): yalnız Müşteri ve Tutar sıralanır', () => {
  it('maliyet yetkisinde de yetkisizde de sıralanabilir sütunlar yalnız cari ve tutardır; No, Durum, Tarih ve öteki hepsi kapalı', () => {
    for (const yetki of [true, false]) {
      const acik = sutunlar(yetki)
        .filter((s) => s.siralanir !== false && s.siralamaKapali !== true)
        .map((s) => s.id)
      expect(acik, String(yetki)).toEqual(['cari', 'tutar'])
    }
  })
})

describe('Tarih sıralaması (prototip teklifler-mantik.js:62: önce gün, eşitse oluşturulma zamanı) ve gizlenme önceliği', () => {
  const sirala = (liste: TeklifKaydi[]): string[] =>
    siralaKayit(liste, sutunlar(true), { id: 'tarih', yon: 'azalan' }, 'tr').map((t) => t.id)
  const t = (id: string, olusturma: string): TeklifKaydi => kayit('taslak', { id, olusturma })

  it('yeni gün önce gelir; aynı günde oluşturma zamanı (saat ve dakika) belirler', () => {
    expect(sirala([t('a-eski-gun', '2026-12-24T22:00:00Z'), t('b-yeni-gun-erken', '2026-12-26T06:00:00Z'), t('c-yeni-gun-gec', '2026-12-26T08:30:00Z')])).toEqual(['c-yeni-gun-gec', 'b-yeni-gun-erken', 'a-eski-gun'])
  })

  it('artan sırada tersi: eski gün önce, aynı günde erken zaman önce', () => {
    const artan = siralaKayit([t('b', '2026-12-26T08:00:00Z'), t('a', '2026-12-26T07:00:00Z'), t('z', '2026-12-25T23:00:00Z')], sutunlar(true), { id: 'tarih', yon: 'artan' }, 'tr').map((x) => x.id)
    expect(artan).toEqual(['z', 'a', 'b'])
  })

  it('1366 px gizleme sırası: DataTable yüksek öncelik sayısını önce gizler; Sorumlu (10) önce, Kâr (9) sonra, Tarih (8) en son düşer', () => {
    const oncelik = (id: string): number => sutun(id).oncelik ?? 0
    expect(oncelik('sorumlu')).toBeGreaterThan(oncelik('kar'))
    expect(oncelik('kar')).toBeGreaterThan(oncelik('tarih'))
    // Tarih, görünür öteki sütunlardan (No, Cari, Durum, Tutar) yüksek öncelikli sayıya sahip olsa da hepsinden önce Sorumlu ve Kâr düşer.
    expect([oncelik('sorumlu'), oncelik('kar'), oncelik('tarih')]).toEqual([10, 9, 8])
  })
})

describe('Sorumlu hücresi: veri yokken "–", kayıtta varsa baş harf dairesi', () => {
  it('sorumlu null: tanımsız hücre ("–"); dolu: kisi nesnesi', () => {
    expect(sutun('sorumlu').hucre(kayit('taslak'), () => undefined)).toEqual({ tanimsiz: true })
    expect(sutun('sorumlu').hucre(kayit('taslak', { sorumlu: { ad: 'Mehmet Demir', ben: true } }), () => undefined)).toEqual({ kisi: { ad: 'Mehmet Demir', ben: true, etiket: M('pj.t-sorumlu') } })
  })
})

describe('Kâr sütunu grup ortalaması (prototip sagSutun.kar)', () => {
  const k = (durum: UiDurum, vergisiz: number, kar: number | null): TeklifKaydi => kayit(durum, { vergisiz, maliyet: { tutar: null, kar } })

  it('grubun kâr ortalaması "Ort. %x" yazısıyla; kayıtların vergisiz tutarıyla ağırlıklanır', () => {
    expect(sutun('kar').toplamlayici?.([k('gonderildi', 1000, 20), k('gonderildi', 3000, 40)])).toBe('Ort. %35')
  })

  it('kapalı grup (reddedildi) da kendi ortalamasını yazar; ölçülebilir kâr yoksa boş', () => {
    const toplamlayici = sutun('kar').toplamlayici
    expect(toplamlayici?.([k('kayip', 1000, 20), k('kayip', 1000, 40)])).toBe('Ort. %30')
    expect(toplamlayici?.([k('taslak', 1000, null)])).toBe('')
    expect(toplamlayici?.([])).toBe('')
  })

  it('maliyet yetkisi yoksa Kâr sütunu (ve onunla grup ortalaması) hiç yoktur', () => {
    expect(sutunlar(false).some((s) => s.id === 'kar')).toBe(false)
  })
})

describe('hızlı bakış kalemleri', () => {
  it('"adet × ad" yazılır', () => {
    const t = kayit('gonderildi', { kalemler: [{ ad: 'Fan Kutusu', adet: 2, tutar: 10 }, { ad: 'Menfez', adet: 12, tutar: 5 }] })
    const bakis = teklifBakisi(t, { M, dil: 'tr', bugun })
    render(<div>{bakis.govde}</div>)
    const yazi = document.body.textContent ?? ''
    expect(yazi).toContain('2 × Fan Kutusu')
    expect(yazi).toContain('12 × Menfez')
  })
})
