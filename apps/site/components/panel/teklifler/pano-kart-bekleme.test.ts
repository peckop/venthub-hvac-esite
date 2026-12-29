import { describe, expect, it } from 'vitest'

import { sozluk } from '@/i18n'
import type { TeklifKaydi } from '@/lib/panel/teklifler/okuma'
import { OLCUM_SIMDI, olcumOkumasi } from '@/lib/panel/teklifler/olcum-ornek'

import { teklifPanoKarti } from './pano-kart'

/**
 * Kart metası "N gündür" (STS-141; prototip teklifler-mantik.js `bekle`: son güncellemeden bugüne, gün > 0 ise yazılır, durum sınırı yok).
 * Beklenen yazılar sözlükteki şablonlardan elle yazılmış değerlerdir ("3 gündür", "3 gündür Taslak").
 */
const T = sozluk('tr')
const SOZ: Readonly<Record<string, string>> = T
const baglam = { M: (a: string): string => SOZ[a] ?? '', dil: 'tr' as const, bugun: '2026-12-26', maliyetYetkisi: false }

const taban = (): TeklifKaydi => {
  const o = olcumOkumasi(false, false, false)
  const t = o.durum === 'tamam' ? o.teklifler.find((x) => x.durum === 'taslak' && x.kalemler.length > 0) : undefined
  if (t === undefined) throw new Error(`örnek taslak yok (${OLCUM_SIMDI.toISOString()})`)
  return t
}

describe('teklif kartı durum rozeti', () => {
  it('ölçüm örneğindeki her kartta rozet durum kodunu taşır (kod yoksa kalıp rozeti solgun düşer, tablo hücresiyle aynı alan)', () => {
    const o = olcumOkumasi(false, false, false)
    const liste = o.durum === 'tamam' ? o.teklifler : []
    expect(liste.length).toBeGreaterThan(0)
    for (const t of liste) {
      const k = teklifPanoKarti(t, baglam)
      expect(k.durum?.durum, `${t.no ?? t.id}`).toBe(t.durum)
      expect(k.durum?.ad, `${t.no ?? t.id}`).toBeTruthy()
      expect(k.durum?.sinif, `${t.no ?? t.id}`).toBeTruthy()
    }
    expect(new Set(liste.map((t) => t.durum)).size).toBeGreaterThan(3)
  })
})

describe('teklif kartı meta: "N gündür"', () => {
  it('ölçüm örneğinde tam bir kart "5 gündür" çizer (ikinci taslak); öteki kartlar çizmez', () => {
    const o = olcumOkumasi(false, false, false)
    const liste = o.durum === 'tamam' ? o.teklifler : []
    const yazilar = liste.map((t) => (teklifPanoKarti(t, baglam).meta ?? []).filter((m) => m.yazi.includes('gündür')).map((m) => m.yazi))
    expect(liste).toHaveLength(12)
    expect(yazilar.flat()).toEqual(['5 gündür'])
  })

  it('son güncelleme 3 gün önce: kalem bilgisinden sonra "3 gündür", ipucu durum adını taşır', () => {
    const t = { ...taban(), guncelleme: '2026-12-23T08:00:00Z' }
    const meta = teklifPanoKarti(t, baglam).meta ?? []
    expect(meta).toHaveLength(2)
    expect(meta[1]).toEqual({ yazi: '3 gündür', ipucu: `3 gündür ${T['bl.d-taslak']}`, sabit: true })
  })

  it('güncelleme bugün (0 gün): "gündür" yazılmaz, yalnız kalem bilgisi kalır', () => {
    const t = { ...taban(), guncelleme: '2026-12-26T08:00:00Z' }
    const meta = teklifPanoKarti(t, baglam).meta ?? []
    expect(meta).toHaveLength(1)
    expect(meta.some((m) => m.yazi.includes('gündür'))).toBe(false)
  })

  it('güncelleme yoksa oluşturma günü yedeği kullanılır; tarih okunamıyorsa hiçbir şey uydurulmaz', () => {
    const govde: TeklifKaydi = { ...taban() }
    Reflect.deleteProperty(govde, 'guncelleme')
    const eski: TeklifKaydi = { ...govde, olusturma: '2026-12-16T08:00:00Z' }
    expect((teklifPanoKarti(eski, baglam).meta ?? []).map((m) => m.yazi)).toContain('10 gündür')
    const bozuk: TeklifKaydi = { ...govde, olusturma: 'okunamadi' }
    expect(teklifPanoKarti(bozuk, baglam).meta?.some((m) => m.yazi.includes('gündür'))).toBe(false)
  })
})
