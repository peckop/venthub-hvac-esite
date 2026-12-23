// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-KTL225-TUR-SIRA-1 · KTL-225 migration'ının (katalog_aile.tur_sira + paket yazıcısı `sira,tur_sira`) METİN değişmezleri (veritabanı gerektirmez).
 * Davranışın kendisi (kolon, kısıt, grant, kural tablosu) migration'ın kendi bekçi bloğundadır ve uygulama anında koşar;
 * bu dosya o bekçinin ve geri almanın dayandığı metin bağlarını sabitler. Emsal: katalog-ust-aile-icerik-migration.test.ts (KTL-224).
 */

const KOK = path.resolve(__dirname, '../../..')
const DAMGA = '20261223110000'
const AD = `${DAMGA}_katalog_aile_tur_sira`
const MIGRASYON = path.join(KOK, `supabase/migrations/${AD}.sql`)
const GERI_ALMA = path.join(KOK, `scripts/db/geri-alma/${AD}.geri-al.sql`)

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')
const kodMetni = (sql: string): string => sql.replace(/--[^\n]*/g, '')

const MIG = lf(MIGRASYON)
const GERI = lf(GERI_ALMA)
const KOD = kodMetni(MIG)

describe('INV-KTL225-TUR-SIRA-1 · migration dosyası', () => {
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
    expect(KOD).toContain('KTL-225 guard')
  })

  it('kolon idempotent eklenir (integer, not null, sabit varsayılan 0: bugünkü sıra korunur)', () => {
    expect(KOD).toContain('alter table public.katalog_aile add column if not exists tur_sira integer not null default 0;')
  })

  it('CHECK kısıtı NOT VALID eklenir, VALIDATE bloğun dışındadır (squawk INV-MIGRATION-3)', () => {
    expect((KOD.match(/\bnot valid;/g) ?? []).length).toBe(1)
    const blokSonu = KOD.indexOf('$c$;')
    expect(blokSonu).toBeGreaterThan(0)
    const validate = [...KOD.matchAll(/validate constraint (\w+);/g)]
    expect(validate.map((m) => m[1])).toEqual(['katalog_aile_tur_sira_ck'])
    for (const m of validate) expect(m.index).toBeGreaterThan(blokSonu)
    expect(KOD).toContain('check (tur_sira >= 0)')
  })

  it("okuma: kolona AÇIK kolon düzeyi SELECT (anon, authenticated); yazma grant'i ve tablo düzeyi SELECT yok", () => {
    expect(KOD).toContain('grant select (tur_sira) on table public.katalog_aile to anon, authenticated;')
    expect(KOD).not.toMatch(/grant\s+(insert|update|all)\b/i)
    expect(KOD).not.toMatch(/grant\s+select\s+on\s+table/i)
    expect(KOD).toContain("has_table_privilege('anon', 'public.katalog_aile', 'select')")
  })

  it('paket yazıcısı: yalnız katalog_aile P listesi genişler (`sira,tur_sira`), Y değişmez, bekçi sira istisnasını yalnız katalog_aile için ekler', () => {
    expect(KOD).toContain("'seri_kaydi,olcu_cizimi,kaynak,durum'''")
    expect(KOD).toContain("'seri_kaydi,olcu_cizimi,kaynak,durum,sira,tur_sira'''")
    expect(KOD).toContain(`v_aile -> 'y' <> '["sira","durum"]'::jsonb`)
    expect(KOD).toContain("t in ('katalog_kategori', 'katalog_marka', 'katalog_aile') and x = 'sira'")
    expect(KOD).toContain('revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;')
    expect(KOD).toContain('v_say <> 1')
    expect(KOD).toContain('execute v_def;')
    expect(KOD).toContain('v_def := replace(v_def, v_eski, v_yeni);')
    expect(KOD).toContain('katalog_tazeleme_kuyrugu_guncelle_tg')
  })

  it('panelden elle verilmiş sira paket yazımında EZİLMEZ: P∩Y istisnası iki yazıcıya hak verir, koruma paket betiğinin önceki değer kilidindedir', () => {
    // Migration `sira`yı hem panelin (Y) hem paketin (P) yazabildiği kolon yapar; kural tablosu çakışmayı çözmez. Ezmeyi engelleyen katman betik: sira 0 değil ve hedef değilse HİÇBİRİ yazılmaz.
    expect(KOD).toContain("'katalog_aile') and x = 'sira'")
    const betik = lf(path.join(KOK, 'scripts/icerik-hatti/katalog-aile-sira.mjs'))
    expect(betik).toContain('s.sira !== 0 && s.sira !== t.sira')
    expect(betik).toContain('değer değişmiş, yazılmaz')
  })

  it('bugünkü hâl korunur: bekçi kolonun 0 dışında bir değerle başlamadığını doğrular', () => {
    expect(KOD).toContain('where tur_sira <> 0')
  })

  it('yıkıcı ifade, veri yazımı ve başka fonksiyon yeniden tanımı yok', () => {
    expect(KOD).not.toMatch(/\b(insert\s+into|delete\s+from|truncate|update\s+public\.)\b/i)
    expect(KOD).not.toMatch(/\bdrop\s+(table|column|function|schema|constraint)\b/i)
    expect(KOD).not.toMatch(/create\s+(or\s+replace\s+)?function/i)
    expect(KOD).not.toMatch(/\bcron\.schedule\b|\bnet\.http_post\b/i)
  })

  it('PR kuralı: migration yalnız katalog_aile ve katalog_tablo_kurali tablosuna dokunur', () => {
    const tablolar = new Set([...KOD.matchAll(/\b(?:alter table|on table)\s+public\.(\w+)/g)].map((m) => m[1]))
    expect([...tablolar].sort()).toEqual(['katalog_aile'])
  })
})

describe('INV-KTL225-TUR-SIRA-1 · geri alma betiği', () => {
  const geriKod = kodMetni(GERI)

  it('tek işlem, kural tablosunu eski haline döndürür, kısıtı ve kolonu düşürür, kendini doğrular', () => {
    expect((geriKod.match(/^\s*begin;/gm) ?? []).length).toBe(1)
    expect((geriKod.match(/^\s*commit;/gm) ?? []).length).toBe(1)
    expect(geriKod).toContain("'seri_kaydi,olcu_cizimi,kaynak,durum'''")
    expect(geriKod).toContain('drop constraint if exists katalog_aile_tur_sira_ck;')
    expect(geriKod).toContain('drop column if exists tur_sira;')
    expect(geriKod).toContain('geri alma guard')
    expect(geriKod).toContain('execute v_def;')
    expect(geriKod).toContain('revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;')
  })

  it("geri alma yalnız bu migration'ın kolonuna dokunur (sira kolonu ve değerleri yerinde kalır)", () => {
    const dusenler = [...geriKod.matchAll(/drop column if exists (\w+);/g)].map((m) => m[1])
    expect(dusenler).toEqual(['tur_sira'])
    expect(geriKod).not.toMatch(/\bdrop\s+(table|schema|function)\b/i)
  })

  it('geri alma, ters yönde migration ile aynı dize çiftini kullanır (ileri ve geri simetrik)', () => {
    expect(MIG).toContain('olcu_cizimi,kaynak,durum,sira,tur_sira')
    expect(GERI).toContain('olcu_cizimi,kaynak,durum,sira,tur_sira')
    expect(MIG).toContain('olcu_cizimi,kaynak,durum')
    expect(GERI).toContain('olcu_cizimi,kaynak,durum')
  })
})
