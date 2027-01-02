import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import type { DataTableHucre } from '@/components/ds/data/DataTable'
import type { ListeSutunu } from '@/components/panel/liste'
import { sozluk } from '@/i18n'
import { siralaKayit } from '@/lib/panel/liste/motor'
import type { UiDurum } from '@/lib/panel/teklifler/durum'
import { bugunGunu } from '@/lib/panel/teklifler/gorunum'
import type { TeklifKaydi } from '@/lib/panel/teklifler/okuma'
import { OLCUM_SIMDI, olcumOkumasi } from '@/lib/panel/teklifler/olcum-ornek'

import { gecerlilikAltyazisi, numaraEylemleri, satirEylemleri, siradakiYazisi, teklifBakisi, teklifSutunlari } from './tablo'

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

  // STS-156: prototip teklifler-mantik.js:146 "Doldu" der ama tehlike tonunu yalnız açık durumda geçerlilik geçmişse verir; süresi dolan kayıtta ton yok (ölçülen: rgb(92,92,92) gri).
  it('"Doldu" alt yazısı: süresi dolan kayıtta (gerçek expired ve türeyen) tonsuz; açık durumda geçerliliği geçmiş kayıtta tehlike kalır', () => {
    const baglam = { M, bugun: bugunGunu(OLCUM_SIMDI) }
    expect(gecerlilikAltyazisi(kayit('suresi_doldu', { gecerlilik: '2026-01-01' }), baglam)).toEqual({ alt: T['tk.tt-doldu'] })
    expect(gecerlilikAltyazisi(kayit('suresi_doldu', { gecerlilik: null }), baglam)).toEqual({ alt: T['tk.tt-doldu'] })
    expect(gecerlilikAltyazisi(kayit('gonderildi', { gecerlilik: '2026-01-01' }), baglam)).toEqual({ alt: T['tk.tt-doldu'], altTon: 'tehlike' })
    expect(gecerlilikAltyazisi(kayit('taslak', { gecerlilik: '2026-01-01' }), baglam)).toEqual({ alt: T['tk.tt-doldu'], altTon: 'tehlike' })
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

/**
 * Durum rozeti onay işareti (prototip belge.js `durumAd`: tamamlanan durumlarda "✓ " öneki): tablo rozeti, hızlı bakış rozeti ve Kart/Pano rozeti aynı adı taşır;
 * süzgeç etiketi, arama metni ve alt satır düz ad kalır (prototipte `bl.d-*`). Beklenen adlar prototip sözlüğünden ELLE yazıldı.
 */
describe('durum rozeti: tamamlanan durumlarda başta "✓ "', () => {
  const rozetAdi = (d: UiDurum): unknown => durumHucresi(kayit(d)).rozetler[0]?.ad

  it('tablo rozeti: Kabul edildi ve Siparişe döndü işaretli, Kısmen siparişte ve İş emrine döndü de işaretli, öteki durumlar düz', () => {
    expect(rozetAdi('kabul')).toBe('✓ Kabul edildi')
    expect(rozetAdi('siparise_dondu')).toBe('✓ Siparişe döndü')
    expect(rozetAdi('kismi_siparis')).toBe('✓ Kısmen siparişte')
    for (const d of ['talep', 'taslak', 'onay_bekliyor', 'gonderildi', 'kayip', 'iptal', 'suresi_doldu'] as const) expect(String(rozetAdi(d)).startsWith('✓'), d).toBe(false)
    expect(rozetAdi('taslak')).toBe('Taslak')
  })

  it('arama metni ve süzgeç etiketi düz ad kalır (✓ yalnız rozette)', () => {
    expect(sutun('durum').metin(kayit('kabul'))).toBe('Kabul edildi')
    expect(sutun('durum').suzgec?.etiket?.('kabul')).toBe('Kabul edildi')
  })

  it('hızlı bakış rozeti de işaretlidir; başlık altındaki durum yazısı düz', () => {
    const bakis = teklifBakisi(kayit('siparise_dondu'), { M, dil: 'tr', bugun })
    render(<div>{bakis.rozet}</div>)
    expect(document.body.textContent).toBe('✓ Siparişe döndü')
    expect(bakis.alt).toContain('Siparişe döndü')
    expect(bakis.alt).not.toContain('✓')
  })
})

/**
 * Numara hücresi menüsü, ölçüm örneğinin 12 kaydında (prototip belge.js `noMenuOgeler` 1320-1329): "Revizyon aç" (`nm.revize`) yalnız durum makinesinde revize eylemi olan durumlarda
 * (gönderildi, kabul, kısmen siparişte, iş emrine döndü, siparişe döndü, süresi doldu); beklenen adlar prototip sözlüğünden ELLE yazıldı.
 */
describe('numara menüsü adları (ölçüm örneğinin 12 kaydı)', () => {
  const ADLAR_TAM = ['Çoğalt', 'Revizyon aç', 'Yazdır / PDF', 'Gönder…', 'Numarayı kopyala', 'Bağlantıyı kopyala']
  const adlar = (t: TeklifKaydi): string[] => numaraEylemleri(t, M).map((e) => e.ad)

  it('gönderildi, kabul ve siparişe döndü kayıtlarında Revizyon aç Çoğalt\'ın hemen ardındadır; taslak, kayıp ve iptalde yoktur', () => {
    const o = olcumOkumasi(false)
    if (o.durum !== 'tamam') throw new Error('örnek okuma yok')
    expect(o.teklifler.map((t) => t.durum)).toEqual(['taslak', 'taslak', 'taslak', 'gonderildi', 'gonderildi', 'kabul', 'siparise_dondu', 'kayip', 'iptal', 'taslak', 'gonderildi', 'gonderildi'])
    for (const t of o.teklifler) {
      const ad = adlar(t)
      if (['gonderildi', 'kabul', 'siparise_dondu'].includes(t.durum)) expect(ad, t.no ?? '').toEqual(ADLAR_TAM)
      else expect(ad, t.no ?? '').not.toContain('Revizyon aç')
    }
    expect(o.teklifler.filter((t) => adlar(t).includes('Revizyon aç'))).toHaveLength(6)
  })

  it('Yazdır adı prototipteki "Yazdır / PDF" (nm.yazdir)', () => {
    expect(adlar(kayit('gonderildi'))).toContain('Yazdır / PDF')
  })

  it('menü maddeleri prototip simge adını taşır; kopyalama ve Önizle açıkça simgesiz (null), kalıp adından tahmin etmez', () => {
    const numara = Object.fromEntries(numaraEylemleri(kayit('gonderildi'), M).map((e) => [e.ad, e.simge]))
    expect(numara).toMatchObject({ Çoğalt: 'arti', 'Revizyon aç': 'duzenle', 'Yazdır / PDF': 'indir-pdf', 'Gönder…': 'ileri', 'Numarayı kopyala': null, 'Bağlantıyı kopyala': null })
    const satir = Object.fromEntries(satirEylemleri(kayit('taslak'), M).map((e) => [e.ad, e.simge]))
    expect(satir).toMatchObject({ Gönder: 'ileri', 'Müşteri onayını kaydet (göndermeden)': 'onay', 'Müşteri siparişine çevir': 'teklif-listesi', Çoğalt: 'arti', Önizle: null, 'Not ekle / Görev planla': 'iletisim', 'İptal et…': 'kaldir' })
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
