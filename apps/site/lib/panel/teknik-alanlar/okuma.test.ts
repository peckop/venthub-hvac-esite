// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { GRUP_KOLONLARI, gruplariCoz, KATEGORI_KOLONLARI, OZELLIK_KOLONLARI, ozellikleriCoz, TEKNIK_SAYFA_SINIRI, teknikAlanlariOku, turleriCoz } from './okuma'
import { ANON_ANAHTAR, grupSatiri, kategoriSatiri, type KayitliIstek, ozellikSatiri, sahteIstemci } from './test-destek'

/** URN-378: Teknik alanlar okuma katmanı. Ağ yok: gerçek Supabase istemcisi + sahte PostgREST (test-destek.ts). */

const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'

const dolu = () => ({
  ozellik: { veri: [ozellikSatiri('phase', 'elektrik', { birim: 'V', sira: 2 }), ozellikSatiri('weight_kg', 'olcu', { durum: 'taslak', etiket_en: null })] },
  grup: { veri: [grupSatiri('elektrik', 1), grupSatiri('olcu', 2)] },
  kategori: { veri: [kategoriSatiri('jet-fans', { kart_kolonlari: ['phase'] }), kategoriSatiri('baslik-dugumu', { baslik: true }), kategoriSatiri('eski', { durum: 'taslak' })] },
})

describe('teknikAlanlariOku', () => {
  it('tamam: üç tablo, yalnız GET; anon anahtar ve oturum belirteci; başlık düğümü ve yayında olmayan tür düşer', async () => {
    const istekler: KayitliIstek[] = []
    const sonuc = await teknikAlanlariOku(sahteIstemci(dolu(), istekler, 'oturum-belirteci'), KIRACI)
    expect(sonuc.durum).toBe('tamam')
    if (sonuc.durum !== 'tamam') return
    expect(sonuc.veri.ozellikler).toEqual([
      { anahtar: 'phase', etiketTr: 'Alan phase', etiketEn: 'Field phase', grup: 'elektrik', birim: 'V', sira: 2, yayinda: true },
      { anahtar: 'weight_kg', etiketTr: 'Alan weight_kg', etiketEn: null, grup: 'olcu', birim: null, sira: 0, yayinda: false },
    ])
    expect(sonuc.veri.gruplar.map((g) => g.kod)).toEqual(['elektrik', 'olcu'])
    expect(sonuc.veri.turler).toEqual([{ kod: 'jet-fans', adTr: 'Tür jet-fans', adEn: 'Type jet-fans', kartKolonlari: ['phase'] }])
    expect(istekler.map((i) => i.kaynak).sort()).toEqual(['grup', 'kategori', 'ozellik'])
    for (const i of istekler) {
      expect(i.yontem).toBe('GET')
      expect(i.apikey).toBe(ANON_ANAHTAR)
      expect(i.authorization).toBe('Bearer oturum-belirteci')
      // URN-382: kiracı kimliği belirteçten çözülür ve her sorguda açık süzgeç olarak gider.
      expect(i.adres.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    }
  })

  it('kiracı yoksa (null) hiçbir sorgu atılmaz ve yetkisiz döner; varsayılan kiracıya düşülmez (URN-382)', async () => {
    const istekler: KayitliIstek[] = []
    expect(await teknikAlanlariOku(sahteIstemci(dolu(), istekler), null)).toEqual({ durum: 'yetkisiz' })
    expect(istekler).toEqual([])
  })

  it('kayıt yok: tamam ve boş diziler (okunamadıdan ayrı)', async () => {
    expect(await teknikAlanlariOku(sahteIstemci({ ozellik: { veri: [] }, grup: { veri: [] }, kategori: { veri: [] } }), KIRACI)).toEqual({ durum: 'tamam', veri: { ozellikler: [], gruplar: [], turler: [] } })
  })

  it('42501: yetkisiz; başka hata ve bozuk satır: olculemedi', async () => {
    expect(await teknikAlanlariOku(sahteIstemci({ ...dolu(), grup: { kod: '42501' } }), KIRACI)).toEqual({ durum: 'yetkisiz' })
    expect(await teknikAlanlariOku(sahteIstemci({ ...dolu(), kategori: { kod: 'XX000' } }), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await teknikAlanlariOku(sahteIstemci({ ...dolu(), ozellik: { veri: [{ anahtar: 'x' }] } }), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await teknikAlanlariOku(sahteIstemci({ ...dolu(), ozellik: { veri: 'dizi değil' } }), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('1000 satır sınırı: kesilmiş olabilir, okunamadı sayılır', async () => {
    const cok = Array.from({ length: TEKNIK_SAYFA_SINIRI }, (_, i) => grupSatiri(`g${i}`, i))
    expect(await teknikAlanlariOku(sahteIstemci({ ...dolu(), grup: { veri: cok } }), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('istemci fırlatırsa: olculemedi', async () => {
    const atan = Object.assign(sahteIstemci({}), {
      from: () => {
        throw new Error('ağ yok')
      },
    })
    expect(await teknikAlanlariOku(atan, KIRACI)).toEqual({ durum: 'olculemedi' })
  })
})

describe('çözücüler', () => {
  it('ozellikleriCoz: boş etiket_en ve birim null olur; sira sayı değilse bozuk', () => {
    expect(ozellikleriCoz([ozellikSatiri('a', 'g', { etiket_en: '', birim: '' })])).toEqual([{ anahtar: 'a', etiketTr: 'Alan a', etiketEn: null, grup: 'g', birim: null, sira: 0, yayinda: true }])
    expect(ozellikleriCoz([ozellikSatiri('a', 'g', { sira: '1' })])).toBeNull()
  })
  it('gruplariCoz ve turleriCoz: bozuk satır null', () => {
    expect(gruplariCoz([{ kod: 'x' }])).toBeNull()
    expect(turleriCoz([kategoriSatiri('a', { kart_kolonlari: [1] })])).toBeNull()
    expect(turleriCoz([kategoriSatiri('a', { kart_kolonlari: null })])).toBeNull()
  })
})

/** Seçilen kolonlar, canlıda authenticated'a verilen SELECT grant'inin alt kümesi olmalı (kolon dışı seçim PostgREST 42501 verir). */
describe('grant alt kümesi (M1 migration + yönetici okuma politikası)', () => {
  const kok = path.resolve(process.cwd(), '..', '..', 'supabase', 'migrations')
  const m1 = readFileSync(path.join(kok, '20261208090000_katalog_tablolari_m1.sql'), 'utf8').replace(/\r\n/g, '\n')
  const yonetici = readFileSync(path.join(kok, '20261224220000_panel_okuma_yetkisi.sql'), 'utf8').replace(/\r\n/g, '\n')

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

  const durumlar: ReadonlyArray<[string, readonly string[]]> = [
    ['katalog_ozellik', OZELLIK_KOLONLARI],
    ['katalog_ozellik_grup', GRUP_KOLONLARI],
    ['katalog_kategori', KATEGORI_KOLONLARI],
  ]
  for (const [tablo, secilen] of durumlar) {
    it(`${tablo}: seçilen kolonlar tablo kolonlarının alt kümesi; grant kolon listesiz tam tablo SELECT (authenticated)`, () => {
      const kolonlar = tabloKolonlari(tablo)
      expect(kolonlar.length).toBeGreaterThan(5)
      expect(secilen.filter((k) => !kolonlar.includes(k))).toEqual([])
      expect(m1).toMatch(new RegExp(`grant select on table public\\.${tablo} to anon, authenticated;`))
      expect(m1).not.toMatch(new RegExp(`grant select \\([^)]*\\) on (table )?public\\.${tablo}`))
    })
  }

  it('yönetici okuma politikası özellik ve grup tablolarında var; bu ekran onlara yazma grant ya da politikası istemez', () => {
    expect(yonetici).toMatch(/create policy katalog_ozellik_okuma_yonetici on public\.katalog_ozellik for select to authenticated/)
    expect(yonetici).toMatch(/create policy katalog_ozellik_grup_okuma_yonetici on public\.katalog_ozellik_grup for select to authenticated/)
  })

  it('okuma kaynağı yazma çağrısı içermez', () => {
    const kaynak = readFileSync(path.resolve(process.cwd(), 'lib/panel/teknik-alanlar/okuma.ts'), 'utf8')
    expect(kaynak).not.toMatch(/\.(insert|update|upsert|delete|rpc)\(/)
  })
})
