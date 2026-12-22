// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-ALT356-SERI-KAYDI-1 · ALT-356 migration'ının (katalog_aile.seri_kaydi, katalog_model_kademe.ses_lp_mesafe_m ve ses_lp_olcut) METİN değişmezleri
 * (veritabanı gerektirmez). Davranışın kendisi (kolon, kısıt, grant, kural tablosu) migration'ın kendi bekçi bloğundadır ve uygulama anında koşar;
 * bu dosya o bekçinin ve geri almanın dayandığı metin bağlarını sabitler. Gölgede koşum bu makinede ölçülemedi (Docker kapalı): PR gövdesine yazıldı.
 */

const KOK = path.resolve(__dirname, '../../..')
const DAMGA = '20261222070000'
const AD = `${DAMGA}_katalog_seri_kaydi_ses_lp_olcut`
const MIGRASYON = path.join(KOK, `supabase/migrations/${AD}.sql`)
const GERI_ALMA = path.join(KOK, `scripts/db/geri-alma/${AD}.geri-al.sql`)

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')
const kodMetni = (sql: string): string => sql.replace(/--[^\n]*/g, '')

const MIG = lf(MIGRASYON)
const GERI = lf(GERI_ALMA)
const KOD = kodMetni(MIG)

describe('INV-ALT356-SERI-KAYDI-1 · migration dosyası ve geri alma', () => {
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
    expect(KOD).toContain('ALT-356 guard')
  })

  it('dört kolon idempotent eklenir ve tipleri sabittir', () => {
    expect(KOD).toContain('alter table public.katalog_aile add column if not exists seri_kaydi jsonb;')
    expect(KOD).toContain('alter table public.katalog_aile add column if not exists olcu_cizimi jsonb;')
    expect(KOD).toContain('alter table public.katalog_model_kademe add column if not exists ses_lp_mesafe_m numeric(3,1);')
    expect(KOD).toContain('alter table public.katalog_model_kademe add column if not exists ses_lp_olcut text;')
  })

  it('CHECK kısıtları NOT VALID eklenir, VALIDATE bloğun dışındadır (squawk INV-MIGRATION-3)', () => {
    expect((KOD.match(/\bnot valid;/g) ?? []).length).toBe(4)
    const blokSonu = KOD.indexOf('$c$;')
    expect(blokSonu).toBeGreaterThan(0)
    const validate = [...KOD.matchAll(/validate constraint (\w+);/g)]
    expect(validate.map((m) => m[1]).sort()).toEqual([
      'katalog_aile_olcu_cizimi_ck',
      'katalog_aile_seri_kaydi_ck',
      'katalog_model_kademe_ses_lp_mesafe_ck',
      'katalog_model_kademe_ses_lp_olcut_ck',
    ])
    for (const m of validate) expect(m.index).toBeGreaterThan(blokSonu)
    expect(KOD).toContain("jsonb_typeof(seri_kaydi) = 'object'")
    expect(KOD).toContain("jsonb_typeof(olcu_cizimi) = 'object'")
    expect(KOD).toContain('octet_length(olcu_cizimi::text) <= 65536')
    expect(KOD).toContain('octet_length(seri_kaydi::text) <= 65536')
    expect(KOD).toContain("ses_lp_olcut in ('olculen', 'hesaplanan', 'turetilen')")
    expect(KOD).toContain('ses_lp_mesafe_m > 0')
  })

  it('okuma: üç kolona AÇIK kolon düzeyi SELECT (anon, authenticated); yazma grant\'i ve tablo düzeyi SELECT yok', () => {
    expect(KOD).toContain('grant select (seri_kaydi, olcu_cizimi) on table public.katalog_aile to anon, authenticated;')
    expect(KOD).toContain('grant select (ses_lp_mesafe_m, ses_lp_olcut) on table public.katalog_model_kademe to anon, authenticated;')
    expect(KOD).not.toMatch(/grant\s+(insert|update|all)\b/i)
    expect(KOD).not.toMatch(/grant\s+select\s+on\s+table/i)
    expect(KOD).toContain("has_table_privilege('anon', 'public.katalog_aile', 'select')")
  })

  it('paket yazıcısı: yalnız P listeleri genişler (Y değişmez), bekçi Y kümelerini sabitler, ACL kapalı', () => {
    expect(KOD).toContain("'kapak_gorsel_yol,seri_kaydi,olcu_cizimi,kaynak,durum'''")
    expect(KOD).toContain("'basinc_turu,kalite,ses_lp_mesafe_m,ses_lp_olcut,kaynak,durum'''")
    expect(KOD).toContain(`v_aile -> 'y' <> '["sira","durum"]'::jsonb`)
    expect(KOD).toContain(`v_kad -> 'y' <> '["durum"]'::jsonb`)
    expect(KOD).toContain('revoke all on function public.katalog_tablo_kurali(text) from public, anon, authenticated, service_role;')
    expect(KOD).toContain('v_say <> 1')
    expect(KOD).toContain('execute v_def;')
    expect(KOD).toContain('v_def := replace(v_def, v_eski, v_yeni);')
  })

  it('yıkıcı ifade, veri yazımı ve başka fonksiyon yeniden tanımı yok', () => {
    expect(KOD).not.toMatch(/\b(insert\s+into|delete\s+from|truncate|update\s+public\.)\b/i)
    expect(KOD).not.toMatch(/\bdrop\s+(table|column|function|schema|constraint)\b/i)
    expect(KOD).not.toMatch(/create\s+(or\s+replace\s+)?function/i)
    expect(KOD).not.toMatch(/\bcron\.schedule\b|\bnet\.http_post\b/i)
  })
})

describe('INV-ALT356-SERI-KAYDI-1 · geri alma betiği', () => {
  const geriKod = kodMetni(GERI)

  it('tek işlem, kural tablosunu eski haline döndürür, kolon ve kısıtları düşürür, kendini doğrular', () => {
    expect((geriKod.match(/^\s*begin;/gm) ?? []).length).toBe(1)
    expect((geriKod.match(/^\s*commit;/gm) ?? []).length).toBe(1)
    expect(geriKod).toContain("'kapak_gorsel_yol,kaynak,durum'''")
    expect(geriKod).toContain("'basinc_turu,kalite,kaynak,durum'''")
    for (const k of ['katalog_aile_seri_kaydi_ck', 'katalog_aile_olcu_cizimi_ck', 'katalog_model_kademe_ses_lp_mesafe_ck', 'katalog_model_kademe_ses_lp_olcut_ck']) {
      expect(geriKod).toContain(`drop constraint if exists ${k};`)
    }
    for (const t of ['seri_kaydi', 'olcu_cizimi', 'ses_lp_mesafe_m', 'ses_lp_olcut']) expect(geriKod).toContain(`drop column if exists ${t};`)
    expect(geriKod).toContain('geri alma guard')
    expect(geriKod).toContain('execute v_def;')
  })

  it('geri alma yalnız bu migration\'ın kolonlarına dokunur (başka tablo ya da kolon düşmez)', () => {
    const dusenler = [...geriKod.matchAll(/drop column if exists (\w+);/g)].map((m) => m[1]).sort()
    expect(dusenler).toEqual(['olcu_cizimi', 'seri_kaydi', 'ses_lp_mesafe_m', 'ses_lp_olcut'])
    expect(geriKod).not.toMatch(/\bdrop\s+(table|schema|function)\b/i)
  })

  it('geri alma, ters yönde migration ile aynı iki dize çiftini kullanır (ileri ve geri simetrik)', () => {
    for (const parca of ['seri_kaydi,olcu_cizimi,kaynak,durum', 'ses_lp_mesafe_m,ses_lp_olcut,kaynak,durum']) {
      expect(MIG).toContain(parca)
      expect(GERI).toContain(parca)
    }
  })
})
