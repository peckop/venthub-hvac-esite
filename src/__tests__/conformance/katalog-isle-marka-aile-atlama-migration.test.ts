/**
 * INV-KATALOG-ATLAMA-2 (KTL-392): katalog_isle panel kaynaklı marka ve seri (katalog_marka, katalog_aile) atlaması.
 *
 * YALNIZ metin eşlemesidir. Davranış kanıtı PG17 gölge sınamasıdır (scripts/db/ktl392-golge-sinama.sql, 22 satır: eski motorda ≥14 FAIL,
 * yeni motorda 22/22; ileri → geri → iki kez ileri). Kuru koşu ile gerçek yazımın AYNI özeti verdiği M4 ve A4 satırlarında sınanır.
 * Bu test: yeni gövde ALT-434 M1 gövdesinin yalnız üç bilinen satır değişikliğiyle türediğini, geri almanın M1 gövdesine döndüğünü sabitler.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const KOK = join(__dirname, '..', '..', '..')
const AD = '20270101160000_katalog_isle_marka_aile_atlama'
const M1 = '20261224233000_katalog_isle_atlama_m1'
const oku = (...yol: string[]) => readFileSync(join(KOK, ...yol), 'utf8').replace(/\r\n/g, '\n')
const MIG = oku('supabase', 'migrations', `${AD}.sql`)
const GERI = oku('scripts', 'db', 'geri-alma', `${AD}.geri-al.sql`)
const M1_SQL = oku('supabase', 'migrations', `${M1}.sql`)
const SINAMA = oku('scripts', 'db', 'ktl392-golge-sinama.sql')

/** `CREATE OR REPLACE FUNCTION "public"."katalog_isle"(` ile başlayıp ilk `$_$;` kapanışına kadar olan blok. */
function isleBlogu(metin: string): string {
  const bas = metin.indexOf('CREATE OR REPLACE FUNCTION "public"."katalog_isle"(')
  expect(bas, 'katalog_isle tanımı bulunamadı').toBeGreaterThanOrEqual(0)
  const kalan = metin.slice(bas)
  const son = kalan.search(/\n\$_\$;/)
  expect(son, 'katalog_isle kapanışı bulunamadı').toBeGreaterThan(0)
  return kalan.slice(0, son + 5)
}

const ESKI_KOSUL = "if cardinality(v_h) = 0 and p_tablo = 'katalog_model' then"
const YENI_KOSUL = "if cardinality(v_h) = 0 and p_tablo in ('katalog_model', 'katalog_marka', 'katalog_aile') then"
const ESKI_Y = "elsif p_sinif = 'y' then\n            v_ks := public.katalog_tablo_kurali(p_tablo, v_eski);"
const YENI_Y = "elsif p_sinif = 'p' and p_tablo <> 'katalog_model' and v_eski is not null and (v_satir ->> 'kaynak') = 'panel' then\n            v_h := v_h || 'paket var olan satırın kaynağını panel yapamaz: panel kaynaklı satırı yalnız panel ekler'::text;\n          elsif p_sinif = 'y' and p_tablo = 'katalog_model' then\n            v_ks := public.katalog_tablo_kurali(p_tablo, v_eski);"
const ESKI_YORUM = '-- M1 (ALT-434): panel kaynaklı satır paketle ezilmez.'

describe('INV-KATALOG-ATLAMA-2: KTL-392 migration', () => {
  const yeni = isleBlogu(MIG)
  const m1 = isleBlogu(M1_SQL)

  it('damga 14 hane ve M1 damgasından büyük', () => {
    expect(AD).toMatch(/^\d{14}_/)
    expect(AD.slice(0, 14) > M1.slice(0, 14)).toBe(true)
  })

  it('yeni gövde M1 gövdesinden YALNIZ üç bilinen değişiklikle türer (yorum, atlama koşulu, panel sınıfı kolu yalnız model)', () => {
    const beklenen = m1
      .replace(ESKI_KOSUL, YENI_KOSUL)
      .replace(ESKI_Y, YENI_Y)
      .replace(ESKI_YORUM, `-- KTL-392 (M1 genişletmesi): aynı atlama katalog_marka ve katalog_aile için de geçerli (panel sahiplik tetikleriyle kuru koşu ayrışmasın). M1 (ALT-434): panel kaynaklı satır paketle ezilmez.`)
    expect(yeni).toBe(beklenen)
  })

  it('atlama marka ve seri için de ESKİ satırın kaynağına göredir, gelen değere değil', () => {
    expect(yeni).toContain(YENI_KOSUL)
    expect(yeni).not.toContain(ESKI_KOSUL)
    const atlama = yeni.match(/elsif p_sinif = 'p' and v_eski is not null [^\n]*then\n\s*v_islem := 'atlandi';/)
    expect(atlama, 'atlama dalı bulunamadı').not.toBeNull()
    expect(atlama![0]).toContain("(v_eski ->> 'kaynak') = 'panel'")
    expect(atlama![0]).not.toContain('v_satir')
    expect(yeni).toContain("p_sinif = 'p' and v_eski is null and (v_satir ->> 'kaynak') = 'panel'")
  })

  it('panel sınıfı (y) kolu yalnız katalog_model\'de kalır (marka ve seri için yazıcı küme değişmez)', () => {
    expect(yeni).toContain(YENI_Y)
    expect(yeni).not.toContain(ESKI_Y)
  })

  it('migration yalnız katalog_isle\'yi değiştirir; tablo, politika, grant, tetik yok; imza ve güvenlik sıfatları aynı', () => {
    const olusturlar = [...MIG.matchAll(/create or replace function "?public"?\."?(\w+)"?\(/gi)].map((m) => m[1])
    expect(olusturlar).toEqual(['katalog_isle'])
    expect(MIG).not.toMatch(/\b(create|alter|drop) (table|trigger|policy)\b/i)
    expect(MIG).not.toMatch(/\bgrant\b/i)
    expect(yeni).not.toMatch(/security definer/i)
    expect(yeni).toMatch(/set "?search_path"? (to '' |= ''|TO '')/i)
    expect(yeni.split('\n')[0]).toBe(m1.split('\n')[0]) // imza satırı birebir
  })
})

describe('INV-KATALOG-ATLAMA-2: geri alma ve gölge sınaması', () => {
  it('geri alma M1 gövdesine BİREBİR döner', () => {
    expect(isleBlogu(GERI)).toBe(isleBlogu(M1_SQL))
    expect(GERI).not.toContain("'katalog_marka', 'katalog_aile') then")
  })

  it('gölge sınaması 22 satır, yalnız gölgede koşar, yardımcıları siler, kuru koşu ile gerçek yazım özetini karşılaştırır', () => {
    expect([...SINAMA.matchAll(/pg_temp\.dene\('[MAT]\d+ /g)].length).toBe(22)
    expect(SINAMA).toContain("current_database() not like '%golge%'")
    expect(SINAMA).toContain('drop function public.zz_ktl392_yukle')
    expect(SINAMA).toContain('drop function public.zz_ktl392_dogrudan')
    expect(SINAMA).toContain("pg_temp.dene('M4 kuru koşu ile gerçek yazım AYNI özeti verir")
    expect(SINAMA).toContain("pg_temp.dene('A4 kuru koşu ile gerçek yazım AYNI özeti verir")
    // katalog_yukle'nin beşinci parametresi p_kuru_kosu'dur: yardımcı "yaz" bayrağını tersler (ilk sürümde ters verilmişti)
    expect(SINAMA).toContain("'unopim_paketi', not p_yaz)")
    expect(SINAMA).toContain("pg_temp.dene('T1 tetik savunması")
  })
})
