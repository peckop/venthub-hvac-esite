import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ALT, SEAT50, SES, STATIK, TOPLAM, argumanlar, geriAlmaKilidi, hedefSatirlar, hedefTeknik, kilit, ozet, paket, paketDenetle, sonDenetim, veriOku, yazilacaklar, yazimOnayi, yedekDenetle } from '../katalog-seat50-tasima.mjs'

const KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
type Satir = Record<string, unknown>
const p = paket()
const govde = { rpm_max: 1450, ip_rating: 'IP55' }
const oncekiTeknik = (d: { yuksek_statik_pa: number; alt_statik_pa: number }): Satir => ({ ...govde, [TOPLAM]: d.yuksek_statik_pa, [ALT]: d.alt_statik_pa })
const canliKur = (degis: (sku: string, s: Satir) => Satir = (_k, s) => s): Satir[] => [
  ...[...p].map(([sku, d], i) => degis(sku, { id: `id${i}`, sku, durum: 'yayinda', ad_tr: `ad ${sku}`, teknik: oncekiTeknik(d) })),
  { id: 'baska', sku: 'SEA-00000000', durum: 'yayinda', ad_tr: 'B', teknik: { [TOPLAM]: 1 } },
]
const yedekKur = (kiraci = KIRACI) => ({ is: 'ops832f', kiraci, satirlar: [...p].map(([sku, d]) => ({ sku, teknik: oncekiTeknik(d) })) })
const ilk = [...p.keys()][0]

describe('katalog-seat50-tasima (OPS-832, SEAT 50 basınç ve ses anahtarı)', () => {
  it('paket SEAT 50 üç modeli; yüksek nokta 723 / 1757, alt nokta 533 / 1300, ses 58 / 68; özet ve onay numarası başlıktaki ile aynı', () => {
    expect(paketDenetle()).toEqual([])
    expect([...p.keys()].sort()).toEqual([...SEAT50].sort())
    expect(p.get('SEA-51501000')).toEqual({ yuksek_statik_pa: 723, alt_statik_pa: 533, ses_lpa_3m_db: 58 })
    expect(p.get('SEA-51502000')).toEqual({ yuksek_statik_pa: 1757, alt_statik_pa: 1300, ses_lpa_3m_db: 68 })
    expect(p.get('SEA-51502003')).toEqual({ yuksek_statik_pa: 1757, alt_statik_pa: 1300, ses_lpa_3m_db: 68 })
    const kaynak = readFileSync(join(__dirname, '..', 'katalog-seat50-tasima.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*\r?$/m.exec(kaynak)?.[1]).toBe(ozet())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('835')
  })

  it('kaynak alıntısı veri dosyasındaki sayıları içerir (hiçbir nokta nominal yazılmaz)', () => {
    const veri = veriOku()
    for (const d of p.values()) {
      expect(veri.kaynak).toContain(String(d.yuksek_statik_pa))
      expect(veri.kaynak).toContain(String(d.alt_statik_pa))
    }
    expect(JSON.stringify(veri)).not.toMatch(/nominal_static/)
  })

  it('paket denetimi: model kümesi, yüksek > alt, ses aralığı', () => {
    const veri = veriOku()
    expect(paketDenetle({ ...veri, satirlar: { ...veri.satirlar, [ilk]: { ...veri.satirlar[ilk], alt_statik_pa: 99999 } } }).join()).toMatch(/büyük olmalı/)
    expect(paketDenetle({ ...veri, satirlar: { ...veri.satirlar, [ilk]: { ...veri.satirlar[ilk], ses_lpa_3m_db: 5 } } }).join()).toMatch(/makul aralıkta değil/)
    const eksik = { ...veri.satirlar }
    delete eksik[ilk]
    expect(paketDenetle({ ...veri, satirlar: eksik, model: 2 }).join()).toMatch(/üç modeliyle aynı değil/)
  })

  it('hedef teknik: toplam anahtarı kalkar, yüksek nokta statiğe gelir, ses eklenir, alt nokta ve gövde birebir', () => {
    const d = p.get(ilk)!
    const h = hedefTeknik(oncekiTeknik(d), d)
    expect(h).toEqual({ ...govde, [STATIK]: d.yuksek_statik_pa, [ALT]: d.alt_statik_pa, [SES]: d.ses_lpa_3m_db })
    expect(h).not.toHaveProperty(TOPLAM)
  })

  describe('önceki değer kilidi', () => {
    it('önce durumda ve kısmen yazılmış (hedef) durumda temiz', () => {
      expect(kilit(canliKur())).toEqual([])
      expect(kilit(canliKur((k, s) => (k === ilk ? { ...s, teknik: hedefTeknik(s.teknik as Satir, p.get(k)!) } : s)))).toEqual([])
    })
    it('model yok, taslak, değer farklı ya da ses dolu ise durur', () => {
      expect(kilit(canliKur().filter((s) => s.sku !== ilk)).join()).toMatch(/canlıda 0 satır/)
      expect(kilit(canliKur((k, s) => (k === ilk ? { ...s, durum: 'taslak' } : s))).join()).toMatch(/yayında olmalı/)
      expect(kilit(canliKur((k, s) => (k === ilk ? { ...s, teknik: { ...(s.teknik as Satir), [TOPLAM]: 1 } } : s))).join()).toMatch(/değişmiş, yazılmaz/)
      expect(kilit(canliKur((k, s) => (k === ilk ? { ...s, teknik: { ...(s.teknik as Satir), [SES]: 40 } } : s))).join()).toMatch(/değişmiş, yazılmaz/)
      expect(kilit(canliKur((k, s) => (k === ilk ? { ...s, teknik: { ...(s.teknik as Satir), [ALT]: 1 } } : s))).join()).toMatch(/değişmiş, yazılmaz/)
    })
  })

  it('hedef satırlar yalnız sku ve teknik taşır; yazılacak yalnız farklı olanlar; son denetim paket dışını korur', () => {
    const once = canliKur()
    const hedefler = hedefSatirlar(once)
    expect(hedefler.every((h: Satir) => Object.keys(h).sort().join() === 'sku,teknik')).toBe(true)
    expect(yazilacaklar(hedefler, once)).toHaveLength(3)
    const sonra: Satir[] = once.map((s) => (p.has(s.sku as string) ? { ...s, teknik: hedefTeknik(s.teknik as Satir, p.get(s.sku as string)!) } : s))
    expect(sonDenetim(once, sonra, new Map(hedefler.map((h: Satir) => [h.sku as string, h.teknik])))).toEqual([])
    const bozuk = sonra.map((s) => (s.sku === 'SEA-00000000' ? { ...s, ad_tr: 'X' } : s))
    expect(sonDenetim(once, bozuk, new Map(hedefler.map((h: Satir) => [h.sku as string, h.teknik]))).join()).toMatch(/beklenmeyen değişiklik/)
  })

  it('geri alma: yedek bu işin yedeği olmalı; canlı yedek ya da hedefse geçer', () => {
    expect(yedekDenetle(yedekKur(), KIRACI)).toEqual([])
    expect(yedekDenetle(yedekKur('baska'), KIRACI).join()).toMatch(/bu iş ya da kiracı için değil/)
    const once = canliKur()
    expect(geriAlmaKilidi(once, yedekKur())).toEqual([])
    const hedefte = once.map((s) => (p.has(s.sku as string) ? { ...s, teknik: hedefTeknik(s.teknik as Satir, p.get(s.sku as string)!) } : s))
    expect(geriAlmaKilidi(hedefte, yedekKur())).toEqual([])
    const degismis = once.map((s) => (s.sku === ilk ? { ...s, teknik: { x: 1 } } : s))
    expect(geriAlmaKilidi(degismis, yedekKur()).join()).toMatch(/paketten sonra değişmiş/)
  })

  it('yazım onayı: --yaz için özet ve OPS onayı zorunlu; kuru koşuda gerekmez', () => {
    expect(() => yazimOnayi({ yaz: false })).not.toThrow()
    expect(() => yazimOnayi({ yaz: true })).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ yaz: true, 'beklenen-ozet': 'a'.repeat(64) })).toThrow(/özetiyle eşleşmiyor/)
    expect(argumanlar(['--kiraci', 'k', '--cikti', 'c'])).toMatchObject({ kiraci: 'k', cikti: 'c', yaz: false })
    expect(() => argumanlar(['--kiraci=k'])).toThrow(/bilinmeyen argüman/)
  })
})
