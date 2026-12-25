import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { GORSEL_OKUNAN_KOLONLAR, gorselleriOku, TARAMA_SAYFA_TAVANI } from './okuma'
import { diziyiKes, GIZLI_AYRINTI, gorselSatiri, type KayitliIstek, KIRACI, modelSatiri, sahteIstemci, type YanitSaglayici } from './test-destek'

/** URN-386: Görseller okuma katmanı. Ağ yok: sahte PostgREST (fetch); yalnız GET, her sorguda kiracı süzgeci, sayfalı tarama, hata ayrıntısı sızmaz. */

const MODELLER = Array.from({ length: 7 }, (_, i) => modelSatiri(i + 1))
const gorseller = (n: number): Record<string, unknown>[] => Array.from({ length: n }, (_, i) => gorselSatiri(i + 1))

function saglayici(tum: readonly unknown[], modeller: readonly unknown[] = MODELLER, maxSatir = 1000): YanitSaglayici {
  return (istek) => (istek.kaynak === 'gorsel' ? diziyiKes(tum, istek, maxSatir) : istek.kaynak === 'model' ? diziyiKes(modeller, istek, maxSatir) : undefined)
}

describe('gorselleriOku: kapı ve kiracı', () => {
  it('kiracı yoksa hiçbir sorgu atılmaz ve durum yetkisiz olur', async () => {
    const istekler: KayitliIstek[] = []
    const sonuc = await gorselleriOku(sahteIstemci(saglayici(gorseller(3)), istekler), null)
    expect(sonuc).toEqual({ durum: 'yetkisiz' })
    expect(istekler).toHaveLength(0)
  })

  it('her sorgu (görsel ve model, her sayfa) kiracı süzgeciyle ve yalnız GET ile atılır', async () => {
    const istekler: KayitliIstek[] = []
    const sonuc = await gorselleriOku(sahteIstemci(saglayici(gorseller(2500)), istekler), KIRACI)
    expect(sonuc.durum).toBe('tamam')
    expect(istekler.length).toBeGreaterThanOrEqual(4)
    for (const i of istekler) {
      expect(i.yontem).toBe('GET')
      expect(i.adres.searchParams.get('tenant_id'), i.adres.href).toBe(`eq.${KIRACI}`)
    }
  })
})

describe('gorselleriOku: sayfalı tarama (PostgREST 1000 kesmesi)', () => {
  it('2500 görsel 1000 satır tavanıyla kesilse de bütün satırlar toplanır (üç sayfa, kaydırmalı aralık)', async () => {
    const istekler: KayitliIstek[] = []
    const sonuc = await gorselleriOku(sahteIstemci(saglayici(gorseller(2500)), istekler), KIRACI)
    expect(sonuc.durum).toBe('tamam')
    if (sonuc.durum !== 'tamam') return
    expect(sonuc.kayitlar).toHaveLength(2500)
    expect(new Set(sonuc.kayitlar.map((k) => k.id)).size).toBe(2500)
    expect(istekler.filter((i) => i.kaynak === 'gorsel').map((i) => i.adres.searchParams.get('offset'))).toEqual(['0', '1000', '2000'])
  })

  it('sunucu sayfayı istenenden küçük keserse (500) satır atlanmaz: bir sonraki aralık toplanan sayıdan başlar', async () => {
    const sonuc = await gorselleriOku(sahteIstemci(saglayici(gorseller(1300), MODELLER, 500)), KIRACI)
    expect(sonuc.durum).toBe('tamam')
    if (sonuc.durum !== 'tamam') return
    expect(sonuc.kayitlar).toHaveLength(1300)
    expect(new Set(sonuc.kayitlar.map((k) => k.id)).size).toBe(1300)
  })

  it('model adları da sayfalı taranır ve kimliğe göre eşlenir', async () => {
    const cok = Array.from({ length: 1306 }, (_, i) => modelSatiri(i + 1))
    const sonuc = await gorselleriOku(sahteIstemci(saglayici(gorseller(3), cok)), KIRACI)
    expect(sonuc.durum).toBe('tamam')
    if (sonuc.durum !== 'tamam') return
    expect(sonuc.modeller.size).toBe(1306)
    expect(sonuc.modeller.get('m-1300')?.sku).toBe('SKU-1300')
  })

  it('görsel yoksa tamam ve boş liste döner; model taraması hiç atılmaz', async () => {
    const istekler: KayitliIstek[] = []
    const sonuc = await gorselleriOku(sahteIstemci(saglayici([]), istekler), KIRACI)
    expect(sonuc).toEqual({ durum: 'tamam', kayitlar: [], modeller: new Map() })
    expect(istekler.filter((i) => i.kaynak === 'model')).toHaveLength(0)
  })

  it('toplam bildirilen sayıya ulaşmadan boş sayfa gelirse olculemedi (eksik liste doğru gibi gösterilmez)', async () => {
    const sonuc = await gorselleriOku(sahteIstemci((i) => (i.kaynak === 'gorsel' ? { veri: i.adres.searchParams.get('offset') === '0' ? gorseller(10) : [], toplam: 25 } : undefined)), KIRACI)
    expect(sonuc).toEqual({ durum: 'olculemedi' })
  })

  it(`tarama tavanı (${TARAMA_SAYFA_TAVANI} sayfa) aşılırsa olculemedi`, async () => {
    // Her sayfa 1 satır döner, toplam hiç dolmaz: tavan sessizce kesmez.
    const sonuc = await gorselleriOku(sahteIstemci((i) => (i.kaynak === 'gorsel' ? { veri: [gorselSatiri(Number(i.adres.searchParams.get('offset')) + 1)], toplam: 1_000_000 } : undefined)), KIRACI)
    expect(sonuc).toEqual({ durum: 'olculemedi' })
  })
})

describe('gorselleriOku: hata durumları (ayrıntı sızmaz)', () => {
  it('42501 görsel okumasında yetkisiz; ham hata ayrıntısı sonuçta yoktur', async () => {
    const sonuc = await gorselleriOku(sahteIstemci((i) => (i.kaynak === 'gorsel' ? { kod: '42501' } : undefined)), KIRACI)
    expect(sonuc).toEqual({ durum: 'yetkisiz' })
    expect(JSON.stringify(sonuc)).not.toContain(GIZLI_AYRINTI)
  })

  it('model taramasında 42501 de yetkisiz; başka kod olculemedi', async () => {
    expect(await gorselleriOku(sahteIstemci((i) => (i.kaynak === 'gorsel' ? diziyiKes(gorseller(2), i) : { kod: '42501' })), KIRACI)).toEqual({ durum: 'yetkisiz' })
    expect(await gorselleriOku(sahteIstemci((i) => (i.kaynak === 'gorsel' ? diziyiKes(gorseller(2), i) : { kod: 'PGRST301' })), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('ağ hatası (fetch fırlatır) olculemedi; ayrıntı sızmaz', async () => {
    const sonuc = await gorselleriOku(sahteIstemci(() => ({ ag: true })), KIRACI)
    expect(sonuc).toEqual({ durum: 'olculemedi' })
    expect(JSON.stringify(sonuc)).not.toContain(GIZLI_AYRINTI)
  })

  it('çözülemeyen satır (yanlış tür, geçersiz durum, eksik kolon) olculemedi olur, sessizce atlanmaz', async () => {
    for (const bozuk of [{ foto_turu: 'baska' }, { durum: 'gizli' }, { yol: null }, { sira: 'x' }, { created_at: null }]) {
      const sonuc = await gorselleriOku(sahteIstemci(saglayici([gorselSatiri(1, bozuk)])), KIRACI)
      expect(sonuc, JSON.stringify(bozuk)).toEqual({ durum: 'olculemedi' })
    }
    expect(await gorselleriOku(sahteIstemci(saglayici([gorselSatiri(1)], [modelSatiri(1, { sku: '' })])), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('alt metni null olan satır geçerlidir ve null kalır (uydurma metin yok)', async () => {
    const sonuc = await gorselleriOku(sahteIstemci(saglayici([gorselSatiri(1, { alt_tr: null, alt_en: null })])), KIRACI)
    expect(sonuc.durum).toBe('tamam')
    if (sonuc.durum !== 'tamam') return
    expect(sonuc.kayitlar[0]?.altTr).toBeNull()
    expect(sonuc.kayitlar[0]?.altEn).toBeNull()
  })
})

/** Seçilen ve süzülen kolonlar, canlıda authenticated'a verilen kolon düzeyi SELECT'in alt kümesi olmalı (kolon dışı seçim PostgREST 42501 verir). */
describe('grant alt kümesi (m1 tablo + m2 kolon düzeyi SELECT) ve yönetici okuma politikaları', () => {
  const kok = path.resolve(process.cwd(), '..', '..', 'supabase', 'migrations')
  const oku = (ad: string): string => readFileSync(path.join(kok, ad), 'utf8').replace(/\r\n/g, '\n')
  const m1 = oku('20261208090000_katalog_tablolari_m1.sql')
  const m2 = oku('20261208120000_katalog_yukle_m2.sql')
  const yonetici = oku('20261224220000_panel_okuma_yetkisi.sql')

  function tabloKolonlari(tablo: string): string[] {
    const bas = m1.indexOf(`create table if not exists public.${tablo} (`)
    expect(bas, `${tablo} create table`).toBeGreaterThan(-1)
    const bitis = m1.indexOf('\n);', bas)
    return m1
      .slice(bas, bitis)
      .split('\n')
      .slice(1)
      .map((s) => /^ {2}([a-z_]+) /.exec(s)?.[1])
      .filter((k): k is string => k !== undefined && k !== 'constraint')
  }

  for (const [tablo, okunan] of Object.entries(GORSEL_OKUNAN_KOLONLAR)) {
    it(`${tablo}: okunan kolonlar tablo kolonlarının alt kümesi ve iç kolon (kaynak, %_kaynak) değil`, () => {
      const secilen: readonly string[] = okunan
      const kolonlar = tabloKolonlari(tablo)
      expect(kolonlar.length).toBeGreaterThan(5)
      expect(secilen.filter((k) => !kolonlar.includes(k))).toEqual([])
      expect(secilen.filter((k) => k === 'kaynak' || k.endsWith('_kaynak'))).toEqual([])
    })
  }

  it('m2: iç kolonlar yalnız kaynak ve %_kaynak; tablo düzeyi SELECT geri alınıp kolon düzeyi verilir; iki tablo da katalog_tablolar() içinde', () => {
    expect(m2).toMatch(/p_kolon = 'kaynak'\s+or p_kolon like '%\\_kaynak'/)
    expect(m2).toContain("execute format('revoke select on table public.%I from anon, authenticated', t);")
    expect(m2).toContain("execute format('grant select (%s) on table public.%I to anon, authenticated', v_cols, t);")
    for (const tablo of Object.keys(GORSEL_OKUNAN_KOLONLAR)) expect(m2, tablo).toContain(`'${tablo}'`)
  })

  it('`kaynak` kolonu seçilmez: okuma kaynağı select metinlerinde yoktur (canlıda authenticated okuyamaz)', () => {
    const kaynak = readFileSync(path.resolve(process.cwd(), 'lib/panel/gorseller/okuma.ts'), 'utf8')
    const secimler = [...kaynak.matchAll(/const (?:GORSEL|MODEL)_SECIM = '([^']+)'/g)].map((m) => m[1])
    expect(secimler).toHaveLength(2)
    for (const s of secimler) expect(s).not.toMatch(/kaynak/)
  })

  it('yönetici okuma politikası görsel ve model tablolarında var (taslak ve arşiv dahil); bu ekran yazma politikası istemez', () => {
    for (const tablo of ['katalog_model_gorsel', 'katalog_model']) {
      expect(yonetici).toMatch(new RegExp(`create policy ${tablo}_okuma_yonetici on public\\.${tablo} for select to authenticated using \\(\\(select public\\.is_admin_user\\(\\)\\) and tenant_id = \\(select public\\.panel_yonetici_kiracisi\\(\\)\\)\\)`))
    }
  })

  it('okuma kaynağı yalnız select: yazma, rpc, service_role, console ve ham hata ayrıntısı yok', () => {
    const kaynak = readFileSync(path.resolve(process.cwd(), 'lib/panel/gorseller/okuma.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const yasak of [/\.insert\(/, /\.update\(/, /\.upsert\(/, /\.delete\(/, /\.rpc\(/, /service_role/, /console\./, /error\.message/, /\.storage/]) expect(kaynak).not.toMatch(yasak)
  })
})
