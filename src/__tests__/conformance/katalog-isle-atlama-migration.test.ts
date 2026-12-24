/**
 * INV-KATALOG-ATLAMA-1 (ALT-434, panel ortak altyapı M1): katalog_isle atlama sınıfı + satır-bağımlı katalog_tablo_kurali.
 *
 * Bu test YALNIZ metin eşlemesidir (migration, geri alma ve gölge sınama dosyasının birbirine uyduğunu ve kuralın gelen değere
 * kaydırılmadığını sabitler). Davranış kanıtı PG17 gölge sınamasıdır (scripts/db/alt434-golge-sinama.sql, 35 satır:
 * eski motorda 21 FAIL, M1'de 35/35; ileri → geri → ikinci ileri). Plan: docs/plans/admin-panel-ortak-altyapi-2026-12-24.md §2.2-§2.3.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const KOK = join(__dirname, '..', '..', '..')
const AD = '20261224230000_katalog_isle_atlama_m1'
const MIG = readFileSync(join(KOK, 'supabase', 'migrations', `${AD}.sql`), 'utf8').replace(/\r\n/g, '\n')
const GERI = readFileSync(join(KOK, 'scripts', 'db', 'geri-alma', `${AD}.geri-al.sql`), 'utf8').replace(/\r\n/g, '\n')
const SINAMA = readFileSync(join(KOK, 'scripts', 'db', 'alt434-golge-sinama.sql'), 'utf8').replace(/\r\n/g, '\n')

/** `create or replace function public.<ad>(` ile başlayıp ilk `$$;`/`$_$;` kapanışına kadar olan blok. */
function islevBlogu(metin: string, ad: string): string {
  const bas = metin.search(new RegExp(`create or replace function "?public"?\\."?${ad}"?\\(`, 'i'))
  expect(bas, `${ad} tanımı bulunamadı`).toBeGreaterThanOrEqual(0)
  const kalan = metin.slice(bas)
  const son = kalan.search(/\n\$_?\$;/)
  expect(son, `${ad} kapanışı bulunamadı`).toBeGreaterThan(0)
  return kalan.slice(0, son)
}

describe('INV-KATALOG-ATLAMA-1: M1 migration', () => {
  it('damga 14 hane ve M0b damgasından (20261224220000) büyük', () => {
    expect(AD).toMatch(/^\d{14}_/)
    expect(AD.slice(0, 14) > '20261224220000').toBe(true)
  })

  const isle = islevBlogu(MIG, 'katalog_isle')

  it('atlama kararı ESKİ satırın kaynağına göredir, gelen satırın değerine DEĞİL', () => {
    const atlama = isle.match(/elsif p_sinif = 'p' and v_eski is not null [^\n]*then\n\s*v_islem := 'atlandi';/)
    expect(atlama, 'atlama dalı bulunamadı').not.toBeNull()
    expect(atlama![0]).toContain("(v_eski ->> 'kaynak') = 'panel'")
    expect(atlama![0]).toContain('v_eski is not null')
    expect(atlama![0]).not.toContain('v_satir') // gelen değere bakmak çakışan SKU'da paketin panel satırını sahiplenmesine yol açar
    expect(atlama![0]).not.toContain('v_norm')
  })

  it('atlanan satır doğrulanmaz ve yazılmaz; sayaç ve rapor alanları eklenir', () => {
    expect(isle).toContain("if cardinality(v_h) = 0 and v_islem is distinct from 'atlandi' then")
    expect(isle).toContain("elsif v_islem = 'atlandi' then")
    expect(isle).toContain("'atlandi', v_atlandi")
    expect(isle).toContain("'atlanan', v_atlanan")
    expect(isle).toContain('elle eklenmiş, atlandı')
    // yazım listesine yalnız ekle/güncelle girer (atlandı girmez)
    expect(isle).toContain("v_islem in ('ekle', 'guncelle')")
  })

  it('alt satırlar sahibini izler: görsel ve kademe, ebeveyn model kaynak=panel ise atlanır; paket yeni satırı kaynak=panel ekleyemez', () => {
    expect(isle).toMatch(/p_tablo in \('katalog_model_gorsel', 'katalog_model_kademe'\)[\s\S]*?m\.kaynak = 'panel'\) then\n\s*v_islem := 'atlandi';/)
    expect(isle).toContain("p_sinif = 'p' and v_eski is null and (v_satir ->> 'kaynak') = 'panel'")
    const tetik = islevBlogu(MIG, 'katalog_dogrulama_tetik')
    expect(tetik).toContain("tg_table_name in ('katalog_model_gorsel', 'katalog_model_kademe')")
  })

  it('yazıcı küme satır başına sıfırlanır (satırlar arası sızıntı yok) ve motor SECURITY DEFINER OLMAZ', () => {
    expect(isle).toContain('    v_w := v_w_orj;')
    expect(isle).toContain("v_ks := public.katalog_tablo_kurali(p_tablo, v_eski);")
    expect(isle).not.toMatch(/security definer/i)
    expect(isle).toMatch(/set "?search_path"? (to '' |= ''|TO '')/i)
  })

  it('panel yeni satırda kaynak=panel yazmak zorunda; kolon denetimi satıra daraltılır', () => {
    expect(isle).toContain("(v_satir ->> 'kaynak') is distinct from 'panel'")
    expect(isle).toContain('kolon bu satırın kaynağında panel tarafından yazılamaz')
  })

  it('katalog_tablo_kurali(text, jsonb): yeni satırda p ∪ y, panel satırında kaynak HARİÇ, aksi hâlde değişmez; ACL kapalı', () => {
    const kural = islevBlogu(MIG, 'katalog_tablo_kurali')
    expect(kural).toContain('p_tablo text, p_eski jsonb')
    expect(kural).toMatch(/\bimmutable\b/)
    expect(kural).toContain("set search_path = ''")
    expect(kural).toContain("p_tablo = 'katalog_model' and (p_eski is null or (p_eski ->> 'kaynak') = 'panel')")
    expect(kural).toContain("x <> 'kaynak'")
    expect(MIG).toContain('revoke all on function public.katalog_tablo_kurali(text, jsonb) from public, anon, authenticated, service_role;')
  })

  it('doğrulayıcı: kaynak sahipliği değişmez (panel ↔ paket sahiplenme reddedilir)', () => {
    const dogrula = islevBlogu(MIG, 'katalog_satir_dogrula')
    expect(dogrula).toContain('kaynak değiştirilemez')
    expect(dogrula).toContain("coalesce((p_eski ->> 'kaynak') = 'panel', false) is distinct from coalesce((p_satir ->> 'kaynak') = 'panel', false)")
  })

  it('tetik: paket etiketleri panel kaynaklı model satırına yazamaz (42501)', () => {
    const tetik = islevBlogu(MIG, 'katalog_dogrulama_tetik')
    expect(tetik).toContain("tg_table_name = 'katalog_model' and v_tag in ('katalog_betigi', 'unopim_paketi')")
    expect(tetik).toContain("(to_jsonb(old) ->> 'kaynak') = 'panel'")
    expect(tetik).toContain("errcode = '42501'")
  })

  it('migration yalnız bu dört işlevi değiştirir (tablo, politika, grant yok)', () => {
    const olusturlar = [...MIG.matchAll(/create or replace function "?public"?\."?(\w+)"?\(/gi)].map((m) => m[1]).sort()
    expect(olusturlar).toEqual(['katalog_dogrulama_tetik', 'katalog_isle', 'katalog_satir_dogrula', 'katalog_tablo_kurali'])
    expect(MIG).not.toMatch(/\b(create|alter|drop) table\b/i)
    expect(MIG).not.toMatch(/\bcreate policy\b/i)
    expect(MIG).not.toMatch(/\bgrant\b/i)
  })
})

describe('INV-KATALOG-ATLAMA-1: geri alma ve gölge sınaması', () => {
  it('geri alma: panel satırı varsa DURUR, eski gövdeleri döner, yeni aşırı yüklemeyi düşürür', () => {
    expect(GERI).toContain("select count(*) into v_adet from public.katalog_model where kaynak = 'panel';")
    expect(GERI).toContain("current_setting('alt434.geri_onay', true), '') <> 'evet'")
    expect(GERI).toContain('lock table public.katalog_model in share row exclusive mode;') // denetim ile yazım arası yarış kapalı
    expect(GERI).toContain("errcode = '55000'")
    expect(GERI).toContain('drop function if exists public.katalog_tablo_kurali(text, jsonb);')
    expect(GERI).not.toContain('v_atlandi') // eski motor: atlama yok
    expect(GERI).not.toContain('v_w_orj')
    const dur = GERI.indexOf("errcode = '55000'")
    expect(dur).toBeGreaterThan(0)
    expect(GERI.indexOf('katalog_isle', dur)).toBeGreaterThan(dur) // durma kapısı gövde değişiminden ÖNCE
  })

  it('gölge sınaması 42 numaralı satır + T12b (reddeden + geçiren çift), yalnız gölgede koşar, yardımcıları siler', () => {
    expect([...SINAMA.matchAll(/pg_temp\.dene\('T\d+ /g)].length).toBe(42)
    expect(SINAMA).toContain("pg_temp.dene('T12b ")
    expect(SINAMA).toContain("current_database() not like '%golge%'")
    expect(SINAMA).toContain('drop function public.zz_m1_satir')
    expect(SINAMA).toContain('drop function public.zz_m1_etiketli')
    const reddeden = [...SINAMA.matchAll(/'(ERR:\d{5})'\);/g)].length
    expect(reddeden).toBeGreaterThanOrEqual(10)
  })
})
