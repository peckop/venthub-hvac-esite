// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-TEKLIF-OKUMA-SORUMLU-1 · STS-130 PR-C: `20261231100000_teklif_okuma_sorumlu.sql` migration'ının METİN değişmezleri (veritabanı gerektirmez).
 * Davranış (rol başına görünürlük) `teklif-okuma-sorumlu-pg.test.ts` ile gerçek Postgres'te ölçülür; bu dosya "kapı düştü", "anon'a açıldı",
 * "yazma politikası eklendi", "sorumluluk koşulu düştü", "kiracı koşulu düştü" ve "mevcut politika düşürüldü" sabotajlarını CI'da DB olmadan da kırmızıya çevirir.
 */
const KOK = path.resolve(__dirname, '../../..')
const AD = '20261231100000_teklif_okuma_sorumlu'
const MIGRASYON = path.join(KOK, `supabase/migrations/${AD}.sql`)
const GERI_ALMA = path.join(KOK, `scripts/db/geri-alma/${AD}.geri-al.sql`)

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')
const kodMetni = (sql: string): string => sql.replace(/--[^\r\n]*/g, '')
const bosluksuz = (s: string): string => s.replace(/\s+/g, ' ')

const HAM = lf(MIGRASYON)
const KOD = bosluksuz(kodMetni(HAM)).toLowerCase()
const GERI = bosluksuz(kodMetni(lf(GERI_ALMA))).toLowerCase()

describe('INV-TEKLIF-OKUMA-SORUMLU-1 · migration', () => {
  it('14 haneli damga, geri alma aynı damgayla var, zaman aşımları begin öncesinde, tek commit, kural 13 uyarısı başlıkta', () => {
    expect(AD).toMatch(/^\d{14}_/)
    expect(fs.existsSync(GERI_ALMA)).toBe(true)
    expect(kodMetni(HAM)).toMatch(/set lock_timeout = '5s';\s*set statement_timeout = '60s';\s*begin;/)
    expect((kodMetni(HAM).match(/^\s*commit;/gm) ?? []).length).toBe(1)
    expect(HAM).toContain('⚠ MIGRATION İÇERİR')
    expect(HAM).toMatch(/GERİ ALMA:/)
  })

  it('iki politika: yalnız authenticated için SELECT; kiracı (jeton + profil), teklif/gör kapısı VE sorumluluk koşulu ikisinde de; anon ve RESTRICTIVE yok', () => {
    for (const [ad, tablo, bag] of [
      ['quotes_select_sorumlu', 'venthub_quotes', 'a.quote_id = venthub_quotes.id'],
      ['quote_items_select_sorumlu', 'venthub_quote_items', 'a.quote_id = venthub_quote_items.quote_id'],
    ] as const) {
      const govde = new RegExp(`create policy ${ad} on public\\.${tablo} for select to authenticated using \\((.*?)\\);`).exec(KOD)?.[1] ?? ''
      expect(govde, `${ad} bulunamadi`).not.toBe('')
      expect(govde).toContain('tenant_id = public.jwt_tenant_id()')
      expect(govde).toContain('tenant_id = (select public.erp_kiracim())')
      expect(govde).toContain("(select public.erp_yetki_alan_k('teklif', 'gor'))")
      expect(govde, 'sorumluluk koşulu yok: herkes herşeyi okurdu').toContain(bag)
      expect(govde).toContain('a.user_id = (select auth.uid())')
    }
    // Politika bölümü (işlev gövdesinden sonra): anon/public hedefi, RESTRICTIVE, yazma kolu ve tablo yetkisi yok.
    const politikalar = KOD.slice(KOD.indexOf('drop policy'), KOD.indexOf('create or replace function public.quote_sorumlu_ata'))
    expect(politikalar.length, 'politika bölümü bulunamadı').toBeGreaterThan(200)
    expect(politikalar).not.toMatch(/ to anon| to public|as restrictive|for (insert|update|delete|all)\b|grant |alter table/)
  })

  it('mevcut SELECT politikalarına DOKUNMAZ: düşürülenler yalnız kendi iki politikası', () => {
    const dususler = [...KOD.matchAll(/drop policy (?:if exists )?(\w+) on/g)].map((m) => m[1])
    expect(dususler.sort()).toEqual(['quote_items_select_sorumlu', 'quotes_select_sorumlu'])
  })

  it('quote_manual_taslak_olustur: imza ve yetkiler aynı; açanı sorumlu yazar (atayan = açan) ve işlev yetkisi yine yalnız authenticated', () => {
    expect(KOD).toContain('create or replace function public.quote_manual_taslak_olustur(p_baslik jsonb, p_kalemler jsonb) returns uuid')
    expect(KOD).toContain('insert into public.venthub_quote_assignments (quote_id, tenant_id, user_id, atayan) values (v_teklif, v_kiraci, v_aktor, v_aktor);')
    expect(KOD).toContain('revoke all on function public.quote_manual_taslak_olustur(jsonb, jsonb) from public, anon, service_role;')
    expect(KOD).toContain('grant execute on function public.quote_manual_taslak_olustur(jsonb, jsonb) to authenticated;')
    expect(KOD).toContain("erp_yetki_alan_k('teklif', 'ekle')")
  })

  it('quote_sorumlu_ata: yönetici olmayan yalnız sorumlusu kendisi olan teklifi devreder (sahiplik sınırı gövdede), yönetici canlı profilden', () => {
    expect(KOD).toContain('if v_eski is distinct from v_aktor and not exists ( select 1 from public.user_profiles up where up.id = v_aktor and up.tenant_id = v_kiraci and up.role in (\'admin\', \'super_admin\') ) then raise exception')
    expect(KOD).toContain("errcode = '42501'")
    expect(KOD).toContain('revoke all on function public.quote_sorumlu_ata(uuid, uuid) from public, anon, service_role;')
    expect(KOD).toContain('grant execute on function public.quote_sorumlu_ata(uuid, uuid) to authenticated;')
  })

  it('geri alma: iki politikayı düşürür; işlevi açanı sorumlu YAZMAYAN gövdeye döndürür; veriye dokunmaz', () => {
    const dususler = [...GERI.matchAll(/drop policy (?:if exists )?(\w+) on/g)].map((m) => m[1])
    expect(dususler.sort()).toEqual(['quote_items_select_sorumlu', 'quotes_select_sorumlu'])
    expect(GERI).toContain('create or replace function public.quote_manual_taslak_olustur')
    expect(GERI).toContain('create or replace function public.quote_sorumlu_ata')
    expect(GERI, 'geri alma açanı sorumlu yazmamalı').not.toContain('values (v_teklif, v_kiraci, v_aktor, v_aktor)')
    expect(GERI, 'geri alma sahiplik sınırını geri getirmemeli').not.toContain('yalniz yonetici ya da mevcut sorumlu')
    // Veriye dokunmaz: işlev gövdeleri (STS-154 atama işlevi kendi delete'ini taşır) hariç, betik doğrudan delete/truncate/drop table/alter table içermez.
    const disGovde = GERI.replace(/\$f\$[\s\S]*?\$f\$/g, '')
    expect(disGovde).not.toMatch(/delete |truncate|drop table|alter table/)
  })
})
