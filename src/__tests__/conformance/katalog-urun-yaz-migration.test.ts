/**
 * INV-KATALOG-URUN-YAZ-1 (ALT-435, panel ortak altyapı M2): katalog_urun_ekle / katalog_urun_guncelle sarmalayıcıları.
 *
 * Bu test YALNIZ metin eşlemesidir (migration, geri alma ve gölge sınama dosyasının birbirine uyduğunu ve güvenlik değişmezlerinin yerinde olduğunu sabitler).
 * Davranış kanıtı PG17 gölge sınamasıdır (scripts/db/alt435-golge-sinama.sql, 62 satır; ileri → geri → ikinci ileri; iki bağlantılı VH409 elle ölçüldü).
 * Plan: docs/plans/admin-panel-ortak-altyapi-2026-12-24.md §2.2-§2.3.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const KOK = join(__dirname, '..', '..', '..')
const AD = '20261224234000_katalog_urun_yaz_m2'
const oku = (...p: string[]): string => readFileSync(join(KOK, ...p), 'utf8').replace(/\r\n/g, '\n')
const MIG = oku('supabase', 'migrations', `${AD}.sql`)
const GERI = oku('scripts', 'db', 'geri-alma', `${AD}.geri-al.sql`)
const SINAMA = oku('scripts', 'db', 'alt435-golge-sinama.sql')
/** Yorum satırları atılmış gövde: başlık notları yasak adları anabilir, kod anmamalı. */
const KOD = MIG.split('\n').filter((s) => !s.trim().startsWith('--')).join('\n')

function islev(ad: string): string {
  const bas = KOD.search(new RegExp(`create or replace function public\\.${ad}\\(`))
  expect(bas, `${ad} tanımı yok`).toBeGreaterThanOrEqual(0)
  const son = KOD.indexOf('\n$$;', bas)
  expect(son).toBeGreaterThan(bas)
  return KOD.slice(bas, son)
}

describe('INV-KATALOG-URUN-YAZ-1 · M2 panel ürün yazma sarmalayıcıları', () => {
  const EKLE = islev('katalog_urun_ekle')
  const GUNCELLE = islev('katalog_urun_guncelle')

  it('iki işlev SECURITY DEFINER ve search_path boş', () => {
    for (const g of [EKLE, GUNCELLE]) {
      expect(g).toMatch(/security definer/)
      expect(g).toMatch(/set search_path = ''/)
    }
  })

  it('kiracı/yetki kapısı: ilk ifade katalog_yetki_coz(…, \'panel\'); jwt_tenant_id kod içinde YOK', () => {
    for (const g of [EKLE, GUNCELLE]) {
      const ilk = g.slice(g.indexOf('begin') + 5).trim().split('\n').find((s) => s.trim() && !s.trim().startsWith('--')) ?? ''
      expect(ilk).toMatch(/perform public\.katalog_yetki_coz\(p_tenant_id, 'panel'\)/)
    }
    expect(KOD).not.toMatch(/jwt_tenant_id/)
  })

  it('yazım yalnız katalog_yukle(…, \'panel\', false) üzerinden; doğrudan insert/update/delete yok', () => {
    expect(EKLE).toMatch(/public\.katalog_yukle\(p_tenant_id, 'katalog_model', jsonb_build_array\(v_satir\), 'panel', false\)/)
    expect(GUNCELLE).toMatch(/public\.katalog_yukle\(p_tenant_id, 'katalog_model', jsonb_build_array\(v_alanlar\), 'panel', false\)/)
    expect(KOD).not.toMatch(/\binsert into\b/i)
    expect(KOD).not.toMatch(/\bupdate public\./i)
    expect(KOD).not.toMatch(/\bdelete from\b/i)
  })

  it('kaynak istemciden gelmez: ekle sabit panel yazar, kaynak/tenant_id/id/created_at/updated_at reddedilir', () => {
    expect(EKLE).toMatch(/jsonb_build_object\('kaynak', 'panel'\)/)
    expect(EKLE).toMatch(/x <> 'kaynak'/)
    expect(GUNCELLE).toMatch(/in \('kaynak', 'tenant_id', 'id', 'created_at', 'updated_at'\)/)
    expect(GUNCELLE).toMatch(/sku değiştirilemez/)
  })

  it('iyimser kilit: önce kiracı advisory kilidi (katalog_isle ile AYNI anahtar), sonra damga karşılaştırması, VH409', () => {
    const kilit = GUNCELLE.indexOf("pg_advisory_xact_lock(hashtextextended('katalog:' || p_tenant_id::text, 0))")
    const damga = GUNCELLE.indexOf('v_eski.updated_at is distinct from v_beklenen')
    const yaz = GUNCELLE.indexOf('public.katalog_yukle(')
    expect(kilit).toBeGreaterThan(0)
    expect(damga).toBeGreaterThan(kilit)
    expect(yaz).toBeGreaterThan(damga)
    expect(GUNCELLE).toMatch(/errcode = 'VH409'/)
    expect(GUNCELLE).toMatch(/pg_input_is_valid\(p_beklenen_guncelleme, 'timestamptz'\)/)
  })

  it('gönderilmeyen alan eski satırdan DOLDURULMAZ; teknik anahtar bazında birleşir, açık null siler', () => {
    expect(GUNCELLE).not.toMatch(/to_jsonb\(v_eski\)\s*\|\|/)
    expect(GUNCELLE).toMatch(/jsonb_typeof\(e\.value\) = 'null'/)
    expect(GUNCELLE).toMatch(/jsonb_object_agg\(e\.key, e\.value\)/)
  })

  it('ACL: public + anon + service_role KAPALI (service_role panel çağıramaz), authenticated AÇIK; geri alma iki işlevi düşürür, veriye dokunmaz', () => {
    expect(KOD).toMatch(/revoke all on function public\.katalog_urun_ekle\(uuid, jsonb\) from public, anon, service_role;/)
    expect(KOD).toMatch(/revoke all on function public\.katalog_urun_guncelle\(uuid, uuid, jsonb, text\) from public, anon, service_role;/)
    expect(KOD).toMatch(/grant execute on function public\.katalog_urun_ekle\(uuid, jsonb\) to authenticated;/)
    expect(KOD).toMatch(/grant execute on function public\.katalog_urun_guncelle\(uuid, uuid, jsonb, text\) to authenticated;/)
    expect(GERI).toMatch(/drop function if exists public\.katalog_urun_ekle\(uuid, jsonb\);/)
    expect(GERI).toMatch(/drop function if exists public\.katalog_urun_guncelle\(uuid, uuid, jsonb, text\);/)
    expect(GERI).not.toMatch(/\b(delete|truncate|update)\b/i)
  })

  it('boyut tavanı kilitten önce; damga biçimi ofsetli ISO ile sınırlı', () => {
    for (const g of [EKLE, GUNCELLE]) {
      expect(g).toMatch(/octet_length\((p_satir|p_alanlar)::text\) > 262144/)
      expect(g.indexOf('octet_length')).toBeLessThan(g.indexOf('pg_advisory_xact_lock'))
    }
    expect(GUNCELLE).toMatch(/p_beklenen_guncelleme !~ '\^\\d\{4\}/)
  })

  it('gölge sınama: reddeden ve geçiren çiftler (kaynak kuralı, VH409, teknik birleşim, kiracı) ve gölge adı kapısı', () => {
    expect(SINAMA).toMatch(/current_database\(\) not like '%golge%'/)
    for (const etiket of ['E3 ', 'E5 ', 'G3 eski damga', 'G5 ikinci yazan', 'G7 unopim', 'G9 unopim', 'G20 teknik', 'G22 teknik', 'G24 teknik', 'G32 ', 'G33 ', 'P1 panelden']) {
      expect(SINAMA, `sınama satırı yok: ${etiket}`).toContain(etiket)
    }
    expect(SINAMA).toMatch(/'ERR:VH409'/)
    expect(SINAMA).toMatch(/'ERR:42501'/)
    expect(SINAMA).toMatch(/'ERR:23505'/)
  })
})
