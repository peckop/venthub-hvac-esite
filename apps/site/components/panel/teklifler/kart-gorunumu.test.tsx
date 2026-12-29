import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { sozluk } from '@/i18n'
import { durumAnahtari } from '@/lib/panel/teklifler/durum'
import { bugunGunu } from '@/lib/panel/teklifler/gorunum'
import { teklifMetniDilden } from '@/lib/panel/teklifler/metin'
import type { TeklifKaydi } from '@/lib/panel/teklifler/okuma'
import { OLCUM_SIMDI, olcumOkumasi, ZOR_EKSI_KAR, ZOR_UZUN_AD } from '@/lib/panel/teklifler/olcum-ornek'

import { teklifPanoKarti } from './pano-kart'
import { TeklifListesi } from './teklif-listesi'

/**
 * Teklifler Kart görünümü (STS-141, #3960; kalıp yuvası `panoKart`, TSR-307): her kayıt cari başlıklı teklif kartı olarak çizilir (no, durum rozeti, gün çipi, tutar, kâr, sorumlu).
 * Örnek veri `?zor=1` ile 18 kayıttır (12 varsayılan + 6 zor kayıt: uzun cari adı, tutarsız, süresi geçmiş, projeye bağlı, uzun ürün adı, eksi kâr). Ağ yok.
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))

const T = sozluk('tr')
/** Anahtarı dizge olan okumalar için gevşek görünüm (sözlük anahtarı tipi dar). */
const SOZ: Readonly<Record<string, string>> = T
const bugun = bugunGunu(OLCUM_SIMDI)
const ZOR_ILK_NO = 'TK20260101'

beforeEach(() => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1366 })
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1100 })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth')
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 })
  localStorage.clear()
  window.history.replaceState(null, '', window.location.pathname)
})

const kayitlar = (maliyetYetkisi: boolean): readonly TeklifKaydi[] => {
  const o = olcumOkumasi(false, maliyetYetkisi, true)
  if (o.durum !== 'tamam') throw new Error('örnek okuma yok')
  return o.teklifler
}

const kartGoster = (liste: readonly TeklifKaydi[], maliyetYetkisi: boolean): void => {
  render(
    <TeklifListesi teklifler={liste} bugun={bugun} dil="tr" metin={teklifMetniDilden('tr')} kesildi={false} sinir={200} ilk={{ hizli: '', tarih: '', site: false }} maliyetYetkisi={maliyetYetkisi} />,
  )
  fireEvent.click(screen.getByRole('tab', { name: T['t.kart'] ?? '' }))
}

const kartlar = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.vh-kart-izgara [data-dt-kart]')]
const noMetni = (k: Element): string => k.querySelector('.vh-pano-k-no')?.textContent ?? ''
const kartNo = (no: string): HTMLElement => {
  const k = kartlar().find((x) => noMetni(x) === no)
  if (k === undefined) throw new Error(`kart yok: ${no}`)
  return k
}
const kartNoPosta = (k: HTMLElement): string => k.textContent ?? ''

describe('Kart görünümü: cari başlıklı teklif kartı (panoKart yuvası)', () => {
  it('kart sayısı kayıt sayısına eşittir (?zor=1: 18) ve her kartta no, müşteri, durum rozeti ve tutar vardır', () => {
    const liste = kayitlar(true)
    expect(liste.length).toBe(18)
    kartGoster(liste, true)
    const k = kartlar()
    expect(k.length).toBe(liste.length)
    for (const kart of k) {
      expect(noMetni(kart), 'no').not.toBe('')
      expect(kart.querySelector('.vh-pano-k-musteri')?.textContent ?? '', 'müşteri').not.toBe('')
      const kayit = liste.find((t) => t.no === noMetni(kart))
      expect(kayit, 'kayıt').toBeDefined()
      expect(kart.querySelector('.vh-pano-k-haplar')?.textContent ?? '', 'durum').toContain(SOZ[durumAnahtari(kayit?.durum ?? 'taslak')] ?? '#yok')
      expect(kart.querySelector('.vh-pano-k-tutar')?.textContent ?? '', 'tutar').not.toBe('')
    }
    // Eski genel kart (etiket-değer kartı) yerine yuva kartı: kalıp kart ızgarasında yalnız teklif kartı sınıfı vardır.
    expect(document.querySelectorAll('.vh-kart-izgara > :not(.vh-pano-kart)').length).toBe(0)
  })

  it('tutarı boş kartta tutar "—" yazar; ₺0,00 ya da uydurma tutar yoktur', () => {
    const liste = kayitlar(true)
    const bos = liste.find((t) => t.no === 'TK20260102')
    expect(bos?.genel, 'zor kayıt 1 tutarsız olmalı').toBeNull()
    kartGoster(liste, true)
    const kart = kartNo('TK20260102')
    expect(kart.querySelector('.vh-pano-k-tutar')?.textContent).toBe('—')
    expect(kartNoPosta(kart)).not.toContain('₺0,00')
    expect(kartNoPosta(kart)).not.toMatch(/0,00/)
  })

  it('süresi geçmiş gönderilmiş teklifin kartında gecikti işareti ve "Geçti" çipi vardır; gecikmemiş kartta yoktur', () => {
    kartGoster(kayitlar(true), true)
    const gec = kartNo('TK20260103')
    expect(gec.hasAttribute('data-gecikti')).toBe(true)
    expect(gec.querySelector('.vh-pano-gecikti')?.textContent).toBe(T['tk.pano-gecikti'])
    expect(gec.querySelector('.vh-pano-hap')?.textContent).toBe(T['tk.pano-gecti'])
    expect(gec.querySelector('.vh-pano-hap')?.getAttribute('data-ton')).toBe('tehlike')
    const rahat = kartNo(ZOR_ILK_NO)
    expect(rahat.hasAttribute('data-gecikti')).toBe(false)
    expect(rahat.querySelector('.vh-pano-gecikti')).toBeNull()
  })

  it('revizyon 1 kartında rev yoktur, 2. revizyonda "R2" yazar', () => {
    const liste = kayitlar(true).map((t) => (t.no === 'TK20260103' ? { ...t, revizyon: 2 } : t))
    kartGoster(liste, true)
    expect(kartNo('TK20260103').querySelector('.vh-pano-k-rev')?.textContent).toBe('R2')
    expect(kartNo(ZOR_ILK_NO).querySelector('.vh-pano-k-rev')).toBeNull()
  })

  it('uzun cari adı kartta TAM metindir (kırpma yalnız CSS ile, metin ve title eksiksiz)', () => {
    kartGoster(kayitlar(true), true)
    const musteri = kartNo(ZOR_ILK_NO).querySelector('.vh-pano-k-musteri')
    expect(musteri?.textContent).toBe(ZOR_UZUN_AD)
    expect(musteri?.getAttribute('title')).toBe(ZOR_UZUN_AD)
  })

  it('maliyet yetkisinde eksi kâr "-%35" yazar; kâr ölçülemeyen kartta kâr alanı hiç çizilmez', () => {
    kartGoster(kayitlar(true), true)
    const kar = kartNo('TK20260106').querySelector('.vh-pano-k-kar')
    expect(kar?.textContent).toBe(`-%${Math.abs(ZOR_EKSI_KAR)}`)
    expect(kar?.hasAttribute('data-eksi')).toBe(true)
    expect(kartNo(ZOR_ILK_NO).querySelector('.vh-pano-k-kar')).toBeNull()
  })

  it('Kart görünümünde "Sıradaki" satırı Taslak ve Gönderildi dahil ana işi olan her kartta vardır (prototip Kart ile Pano aynı satır dizisi); ana işi olmayan durumda satır yoktur', () => {
    kartGoster(kayitlar(true), true)
    expect(kartlar().length).toBeGreaterThan(0)
    const adimli = (no: string): string => kartNo(no).querySelector('.vh-pano-k-adim')?.textContent ?? '#yok'
    const baglam = { M: (a: string): string => SOZ[a] ?? '', dil: 'tr' as const, bugun, maliyetYetkisi: true }
    const by = (d: TeklifKaydi['durum']): TeklifKaydi => {
      const t = kayitlar(true).find((x) => x.durum === d && x.no !== null)
      if (t === undefined) throw new Error(`örnek kayıt yok: ${d}`)
      return t
    }
    // Beklenen yazılar prototip durum makinesinin ana işleridir (belge.js 28-39), koddan türetilmedi.
    expect(adimli(by('taslak').no ?? '')).toBe(`Sıradaki: ${T['bl.e-gonder']}`)
    // Gönderildi örneği süresi geçmiş olabilir: o kartta aynı satır "Gecikti · Sıradaki: …" yazar (Gecikti yazısı bu satırdadır).
    expect(adimli(by('gonderildi').no ?? '').endsWith(`Sıradaki: ${T['bl.e-kabul']}`)).toBe(true)
    expect(adimli(by('kabul').no ?? '')).toBe(`Sıradaki: ${T['bl.e-siparise']}`)
    expect(teklifPanoKarti(by('taslak'), baglam).adim).toBe(`Sıradaki: ${T['bl.e-gonder']}`)
    expect('adim' in teklifPanoKarti(by('siparise_dondu'), baglam)).toBe(false)
  })

  it('kart durum rozeti tamamlanan durumda "✓ " ile başlar (prototip durumAd); öteki durumlar düz ad', () => {
    const baglam = { M: (a: string): string => SOZ[a] ?? '', dil: 'tr' as const, bugun, maliyetYetkisi: true }
    const ad = (d: TeklifKaydi['durum']): string | undefined => {
      const t = kayitlar(true).find((x) => x.durum === d)
      if (t === undefined) throw new Error(`örnek kayıt yok: ${d}`)
      return teklifPanoKarti(t, baglam).durum?.ad
    }
    expect(ad('kabul')).toBe('✓ Kabul edildi')
    expect(ad('siparise_dondu')).toBe('✓ Siparişe döndü')
    expect(ad('taslak')).toBe('Taslak')
    expect(ad('gonderildi')?.startsWith('✓')).toBe(false)
    kartGoster(kayitlar(true), true)
    expect(kartNo('TK20260006').textContent ?? '').toContain('✓ Kabul edildi')
  })

  it('kart tek eşleme: satır sırası prototipteki gibi (no · cari · N kalem · Sıradaki · tutar + avatar); kalem satırı solda kendi satırındadır', () => {
    kartGoster(kayitlar(true), true)
    const kart = kartNo('TK20260001')
    const sinif = [...kart.children].map((c) => c.className.split(' ')[0])
    expect(sinif.slice(0, 5)).toEqual(['vh-pano-k-ust', 'vh-pano-k-musteri', 'vh-pano-k-meta', 'vh-pano-k-adim', 'vh-pano-k-alt'])
    expect(kart.querySelector('.vh-pano-k-meta')?.textContent ?? '').toMatch(/\d/)
    expect(kart.querySelector('.vh-pano-k-alt .vh-pano-k-tutar')).not.toBeNull()
    expect(kart.querySelector('.vh-pano-k-alt .vh-pano-kisi')).not.toBeNull()
  })

  it('avatar yeri her kartta vardır: ölçüm örneğinde baş harfler (MD, EY, AK), sorumlusu olmayan (zor) kartta "–"', () => {
    kartGoster(kayitlar(true), true)
    const daire = (no: string): string => kartNo(no).querySelector('.vh-pano-kisi')?.textContent ?? '#yok'
    expect([daire('TK20260001'), daire('TK20260002'), daire('TK20260004')]).toEqual(['MD', 'EY', 'AK'])
    expect(daire(ZOR_ILK_NO)).toBe('–')
    expect(kartlar().every((k) => k.querySelector('.vh-pano-kisi') !== null)).toBe(true)
    // Sorumlusuz kartın ekran okuyucu adı "Sorumlu: –".
    expect(kartNo(ZOR_ILK_NO).querySelector('.vh-pano-kisi')?.getAttribute('aria-label')).toBe(`${T['pj.t-sorumlu']}: –`)
  })

  it('aşama zinciri yoktur (prototipte hiçbir görünümde zincir çizilmez): kart nesnesinde asama alanı yok', () => {
    const baglam = { M: (a: string): string => SOZ[a] ?? '', dil: 'tr' as const, bugun, maliyetYetkisi: true }
    for (const t of kayitlar(true)) expect('asama' in teklifPanoKarti(t, baglam)).toBe(false)
  })

  it('yetkisizde kartlarda kâr ve maliyet hiçbir yerde yoktur (DOM ve serileştirme)', () => {
    const liste = kayitlar(false)
    for (const t of liste) expect(t.maliyet).toBeNull()
    kartGoster(liste, false)
    expect(kartlar().length).toBe(liste.length)
    expect(document.querySelector('.vh-pano-k-kar')).toBeNull()
    const metin = kartlar().map(kartNoPosta).join('|')
    expect(metin).not.toContain('-%35')
    expect(metin).not.toContain('%35')
    // Serileştirme: kart nesnesinde `kar` anahtarı yok; yetki yanlışlıkla kayıtta maliyet bıraksa bile yetkisiz çağrı kâr üretmez.
    const baglam = { M: (a: string): string => SOZ[a] ?? '', dil: 'tr' as const, bugun, maliyetYetkisi: false }
    const son = kayitlar(true)[17]
    if (son === undefined) throw new Error('örnek kayıt yok')
    const sizan: TeklifKaydi = { ...son, maliyet: { tutar: 6500, kar: ZOR_EKSI_KAR } }
    for (const t of [...liste, sizan]) {
      const kart = teklifPanoKarti(t, baglam)
      expect('kar' in kart).toBe(false)
      expect(JSON.stringify(kart)).not.toMatch(/"kar"|maliyet|%35/)
    }
    // Aynı kayıt yetkide: kâr üretilir (yukarıdaki yokluk "kâr hiç hesaplanmıyor" diye geçmesin).
    expect(teklifPanoKarti(sizan, { ...baglam, maliyetYetkisi: true }).kar?.yazi).toBe('-%35')
  })
})
