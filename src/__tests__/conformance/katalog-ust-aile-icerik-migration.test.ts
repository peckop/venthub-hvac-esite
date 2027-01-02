// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-KTL224-UST-AILE-ICERIK-1 · KTL-224 migration'ının (katalog_ust_aile.icerik) METİN değişmezleri (veritabanı gerektirmez).
 * Davranışın kendisi (kolon, kısıt, grant, kural tablosu) migration'ın kendi bekçi bloğundadır ve uygulama anında koşar;
 * bu dosya o bekçinin ve geri almanın dayandığı metin bağlarını sabitler. Emsal: katalog-seri-kaydi-migration.test.ts (ALT-356).
 */

const KOK = path.resolve(__dirname, '../../..')
const DAMGA = '20261223040000'
const AD = `${DAMGA}_katalog_ust_aile_icerik`
const MIGRASYON = path.join(KOK, `supabase/migrations/${AD}.sql`)
const GERI_ALMA = path.join(KOK, `scripts/db/geri-alma/${AD}.geri-al.sql`)

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')
const kodMetni = (sql: string): string => sql.replace(/--[^\n]*/g, '')

const MIG = lf(MIGRASYON)
const GERI = lf(GERI_ALMA)
const KOD = kodMetni(MIG)

describe('INV-KTL224-UST-AILE-ICERIK-1 · migration dosyası', () => {
  it('dosya adı 14 haneli damga, geri alma dosyası aynı damgayla var, damga tek', () => {
    expect(fs.existsSync(MIGRASYON)).toBe(true)
    expect(fs.existsSync(GERI_ALMA)).toBe(true)
    const ayni = fs.readdirSync(path.join(KOK, 'supabase/migrations')).filter((a) => a.startsWith(`${DAMGA}_`))
    expect(ayni).toEqual([`${AD}.sql`])
  })

  it('kalıp: zaman aşımları işlemden önce, tek begin/commit, bekçi bloğu var', () => {
    expect(KOD).toMatch(/set lock_timeout = '5s';\s*set statement_timeout = '60s';\s*begin;/)
    expect((KOD.match(/^\s*begin;/gm) ?? []).length).toBe(1)
    expect((KOD.match(/^\s*commit;/gm) ?? []).length).toBe(1)
    expect(KOD).toContain('$guard$')
    expect(KOD).toContain('KTL-224 guard')
  })

  it('kolon idempotent eklenir (jsonb, null varsayılanlı)', () => {
    expect(KOD).toContain('alter table public.katalog_ust_aile add column if not exists icerik jsonb;')
    expect(KOD).not.toMatch(/add column[^;]*\bdefault\b/i)
    expect(KOD).not.toMatch(/add column[^;]*\bnot null\b/i)
  })

  it('CHECK kısıtı NOT VALID eklenir, VALIDATE bloğun dışındadır (squawk INV-MIGRATION-3)', () => {
    expect((KOD.match(/\bnot valid;/g) ?? []).length).toBe(1)
    const blokSonu = KOD.indexOf('$c$;')
    expect(blokSonu).toBeGreaterThan(0)
    const validate = [...KOD.matchAll(/validate constraint (\w+);/g)]
    expect(validate.map((m) => m[1])).toEqual(['katalog_ust_aile_icerik_ck'])
    for (const m of validate) expect(m.index).toBeGreaterThan(blokSonu)
    expect(KOD).toContain("jsonb_typeof(icerik) = 'object'")
    expect(KOD).toContain('octet_length(icerik::text) <= 65536')
    expect(KOD).toContain('icerik is null or')
  })

  it("okuma: kolona AÇIK kolon düzeyi SELECT (anon, authenticated); yazma grant'i ve tablo düzeyi SELECT yok", () => {
    expect(KOD).toContain('grant select (icerik) on table public.katalog_ust_aile to anon, authenticated;')
    expect(KOD).not.toMatch(/grant\s+(insert|update|all)\b/i)
    expect(KOD).not.toMatch(/grant\s+select\s+on\s+table/i)
    expect(KOD).toContain("has_table_privilege('anon', 'public.katalog_ust_aile', 'select')")
  })

  it('paket yazıcısı: yalnız P listesi genişler (Y değişmez), bekçi Y kümesini sabitler, ACL kapalı', () => {
    expect(KOD).toContain("'marka_id,kod,ad,slug_tr,slug_en,kaynak,durum'''")
    expect(KOD).toContain("'marka_id,kod,ad,slug_tr,slug_en,icerik,kaynak,durum'''")
    expect(KOD).toContain(`v_ust -> 'y' <> '["sira","durum"]'::jsonb`)
    expect(KOD).toContain('revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;')
    expect(KOD).toContain('v_say <> 1')
    expect(KOD).toContain('execute v_def;')
    expect(KOD).toContain('v_def := replace(v_def, v_eski, v_yeni);')
    expect(KOD).toContain("katalog_tazeleme_kuyrugu_guncelle_tg")
  })

  it('yıkıcı ifade, veri yazımı ve başka fonksiyon yeniden tanımı yok', () => {
    expect(KOD).not.toMatch(/\b(insert\s+into|delete\s+from|truncate|update\s+public\.)\b/i)
    expect(KOD).not.toMatch(/\bdrop\s+(table|column|function|schema|constraint)\b/i)
    expect(KOD).not.toMatch(/create\s+(or\s+replace\s+)?function/i)
    expect(KOD).not.toMatch(/\bcron\.schedule\b|\bnet\.http_post\b/i)
  })

  it('PR kuralı: migration yalnız katalog_ust_aile ve katalog_tablo_kurali tablosuna dokunur', () => {
    const tablolar = new Set([...KOD.matchAll(/\b(?:alter table|on table)\s+public\.(\w+)/g)].map((m) => m[1]))
    expect([...tablolar].sort()).toEqual(['katalog_ust_aile'])
  })
})

describe('INV-KTL224-UST-AILE-ICERIK-1 · geri alma betiği', () => {
  const geriKod = kodMetni(GERI)

  it('tek işlem, kural tablosunu eski haline döndürür, kısıtı ve kolonu düşürür, kendini doğrular', () => {
    expect((geriKod.match(/^\s*begin;/gm) ?? []).length).toBe(1)
    expect((geriKod.match(/^\s*commit;/gm) ?? []).length).toBe(1)
    expect(geriKod).toContain("'marka_id,kod,ad,slug_tr,slug_en,kaynak,durum'''")
    expect(geriKod).toContain('drop constraint if exists katalog_ust_aile_icerik_ck;')
    expect(geriKod).toContain('drop column if exists icerik;')
    expect(geriKod).toContain('geri alma guard')
    expect(geriKod).toContain('execute v_def;')
    expect(geriKod).toContain('revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;')
  })

  it("geri alma yalnız bu migration'ın kolonuna dokunur", () => {
    const dusenler = [...geriKod.matchAll(/drop column if exists (\w+);/g)].map((m) => m[1])
    expect(dusenler).toEqual(['icerik'])
    expect(geriKod).not.toMatch(/\bdrop\s+(table|schema|function)\b/i)
  })

  it('geri alma, ters yönde migration ile aynı dize çiftini kullanır (ileri ve geri simetrik)', () => {
    expect(MIG).toContain('slug_en,icerik,kaynak,durum')
    expect(GERI).toContain('slug_en,icerik,kaynak,durum')
    expect(MIG).toContain('slug_en,kaynak,durum')
    expect(GERI).toContain('slug_en,kaynak,durum')
  })
})
