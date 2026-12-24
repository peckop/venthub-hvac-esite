// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-ALT415-MODEL-SIRA-1 · ALT-415 migration'ının (katalog_model.sira + paket yazıcısı `sira`) METİN değişmezleri (veritabanı gerektirmez).
 * Davranış migration'ın kendi bekçi bloğundadır ve uygulama anında koşar; bu dosya o bekçinin ve geri almanın dayandığı metin bağlarını sabitler.
 * Emsal: katalog-aile-tur-sira-migration.test.ts (KTL-225).
 */

const KOK = path.resolve(__dirname, '../../..')
const DAMGA = '20261224160000'
const AD = `${DAMGA}_katalog_model_sira`
const MIGRASYON = path.join(KOK, `supabase/migrations/${AD}.sql`)
const GERI_ALMA = path.join(KOK, `scripts/db/geri-alma/${AD}.geri-al.sql`)

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')
const kodMetni = (sql: string): string => sql.replace(/--[^\n]*/g, '')

const MIG = lf(MIGRASYON)
const GERI = lf(GERI_ALMA)
const KOD = kodMetni(MIG)

describe('INV-ALT415-MODEL-SIRA-1 · migration dosyası', () => {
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
    expect(KOD).toContain('ALT-415 guard')
  })

  it('kolon idempotent eklenir: integer, NULL olabilir, varsayılansız (mevcut satırlara değer yazılmaz)', () => {
    expect(KOD).toContain('alter table public.katalog_model add column if not exists sira integer;')
    expect(KOD).not.toMatch(/add column[^;]*\bsira\b[^;]*(not null|default)/i)
    expect(KOD).toContain('where sira is not null')
  })

  it('CHECK: null ya da > 0; NOT VALID eklenir, VALIDATE bloğun dışındadır (squawk INV-MIGRATION-3)', () => {
    expect((KOD.match(/\bnot valid;/g) ?? []).length).toBe(1)
    const blokSonu = KOD.indexOf('$c$;')
    expect(blokSonu).toBeGreaterThan(0)
    const validate = [...KOD.matchAll(/validate constraint (\w+);/g)]
    expect(validate.map((m) => m[1])).toEqual(['katalog_model_sira_ck'])
    for (const m of validate) expect(m.index).toBeGreaterThan(blokSonu)
    expect(KOD).toContain('check (sira is null or sira > 0)')
  })

  it('benzersizlik kısıtı ya da indeksi YOK (sıra yalnız sıralama içindir)', () => {
    expect(KOD).not.toMatch(/\bunique\b/i)
    expect(KOD).not.toMatch(/create\s+(unique\s+)?index/i)
  })

  it("okuma: kolon düzeyi SELECT (anon, authenticated); yazma grant'i yok", () => {
    expect(KOD).toContain('grant select (sira) on table public.katalog_model to anon, authenticated;')
    expect(KOD).not.toMatch(/grant\s+(insert|update|all)\b/i)
  })

  it('paket yazıcısı: yalnız katalog_model P listesi `sira` ile genişler, Y değişmez', () => {
    expect(KOD).toContain("'hiz_profili_kaynak,isi_egrisi,isi_egrisi_kaynak,kaynak,durum'''")
    expect(KOD).toContain("'hiz_profili_kaynak,isi_egrisi,isi_egrisi_kaynak,kaynak,durum,sira'''")
    expect(KOD).toContain(`v_model -> 'y' <> '["teklif_modu","kdv_orani","durum"]'::jsonb`)
    expect(KOD).toContain('v_say <> 1')
    expect(KOD).toContain('execute v_def;')
    expect(KOD).toContain('revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;')
  })

  it('yıkıcı ifade, veri yazımı ve başka fonksiyon yeniden tanımı yok', () => {
    expect(KOD).not.toMatch(/\b(insert\s+into|delete\s+from|truncate|update\s+public\.)\b/i)
    expect(KOD).not.toMatch(/\bdrop\s+(table|column|function|schema|constraint)\b/i)
    expect(KOD).not.toMatch(/create\s+(or\s+replace\s+)?function/i)
    expect(KOD).not.toMatch(/\bcron\.schedule\b|\bnet\.http_post\b/i)
  })

  it('migration yalnız katalog_model tablosuna dokunur', () => {
    const tablolar = new Set([...KOD.matchAll(/\b(?:alter table|on table)\s+public\.(\w+)/g)].map((m) => m[1]))
    expect([...tablolar].sort()).toEqual(['katalog_model'])
  })
})

describe('INV-ALT415-MODEL-SIRA-1 · geri alma betiği', () => {
  const geriKod = kodMetni(GERI)

  it('tek işlem, kural tablosunu eski haline döndürür, kısıtı ve kolonu düşürür, kendini doğrular', () => {
    expect((geriKod.match(/^\s*begin;/gm) ?? []).length).toBe(1)
    expect((geriKod.match(/^\s*commit;/gm) ?? []).length).toBe(1)
    expect(geriKod).toContain('drop constraint if exists katalog_model_sira_ck;')
    expect(geriKod).toContain('drop column if exists sira;')
    expect(geriKod).toContain('geri alma guard')
    expect(geriKod).toContain('execute v_def;')
    expect(geriKod).toContain('revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;')
  })

  it('ileri ve geri aynı dize çiftini ters yönde kullanır', () => {
    expect(MIG).toContain('isi_egrisi_kaynak,kaynak,durum,sira')
    expect(GERI).toContain('isi_egrisi_kaynak,kaynak,durum,sira')
    expect(GERI).toContain("isi_egrisi_kaynak,kaynak,durum'''")
  })

  it('yalnız katalog_model.sira düşer', () => {
    const dusenler = [...geriKod.matchAll(/drop column if exists (\w+);/g)].map((m) => m[1])
    expect(dusenler).toEqual(['sira'])
    expect(geriKod).not.toMatch(/\bdrop\s+(table|schema|function)\b/i)
  })
})
