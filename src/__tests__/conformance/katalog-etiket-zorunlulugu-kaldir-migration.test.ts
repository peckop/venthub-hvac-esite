// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-KTL148-ETIKET-1 · KTL-148 migration'ının (yayına geçen serinin uygulama etiketi zorunluluğu kalkar) METİN değişmezleri.
 *
 * Davranış kararı (OPS, 15 Aralık 2026): prototipte "seri yayına geçerken uygulama etiketi şart" kuralı yok; etiketsiz seri ürün ağacında görünür,
 * yalnız uygulama alanı sayfasında listelenmez. Bu dosya şunu sabitler: (1) migration YALNIZ etiket bloğunu çıkarır, başka kural silmez ya da eklemez;
 * (2) bugün yayında olanı bozan kural (son etiketin arşive çekilmesi engeli) yerinde kalır; (3) ACL açılmaz; (4) geri alma aynı bloğu geri koyar;
 * (5) M2'deki kaynak blok migration'ın aradığı desenle eşleşir.
 */

const KOK = path.resolve(__dirname, '../../..')
const AD = '20261215120100_katalog_etiket_zorunlulugu_kaldir'
const lf = (yol: string): string => fs.readFileSync(path.join(KOK, yol), 'utf8').replace(/\r/g, '')

const MIG = lf(`supabase/migrations/${AD}.sql`)
const GERI = lf(`scripts/db/geri-alma/${AD}.geri-al.sql`)
const M2 = lf('supabase/migrations/20261208120000_katalog_yukle_m2.sql')
const kod = (s: string): string => s.replace(/--[^\n]*/g, '')

describe('INV-KTL148-ETIKET-1 etiket zorunluluğunun kaldırılması', () => {
  it('damga 14 hane, tek ve katalog_durum_paket_yazici migration\'ından sonra gelir', () => {
    const adlar = fs.readdirSync(path.join(KOK, 'supabase/migrations')).filter((a) => a.startsWith('20261215120100'))
    expect(adlar).toEqual([`${AD}.sql`])
    expect('20261215120100' > '20261215120000').toBe(true)
  })

  it('migration yalnız katalog_satir_dogrula\'yı yeniden kurar; yıkıcı ifade, GRANT ve veri yazımı yok', () => {
    const k = kod(MIG)
    expect(k).toContain('katalog_satir_dogrula')
    expect(k).not.toMatch(/\b(drop|truncate|delete\s+from|insert\s+into|update\s+public\.)/i)
    expect(k).not.toMatch(/\bgrant\b/i)
    expect(k).not.toMatch(/create or replace function public\.(?!katalog_satir_dogrula)/)
  })

  it('M2\'deki etiket bloğu migration\'ın çıkardığı desenle eşleşir (kaynak blok gerçekten var)', () => {
    const m2 = M2.replace(/\s+/g, ' ')
    expect(m2).toContain(
      "if v_gecis and not exists (select 1 from public.katalog_aile_uygulama u where u.tenant_id = v_t and u.aile_id = v_id and u.durum <> 'arsiv') then v_h := v_h || 'yayına geçen serinin uygulama etiketi yok (katalog_aile_uygulama)'::text; end if;",
    )
    expect(MIG).toContain('if v_gecis and not exists \\(select 1 from public\\.katalog_aile_uygulama u')
  })

  it('bekçi: etiket kuralı gider, bugün yayında olanı koruyan kurallar kalır, ACL kapalıdır', () => {
    expect(MIG).toContain("v_src ~ 'yayına geçen serinin uygulama etiketi yok'")
    expect(MIG).toContain("yayındaki serinin son uygulama etiketi arşive çekilemez")
    expect(MIG).toContain('kategori yaprak değil')
    expect(MIG).toContain("has_function_privilege('anon'")
    expect(M2).toContain('yayındaki serinin son uygulama etiketi arşive çekilemez') // kural M2'de var, silinmiyor
  })

  it('idempotent: etiket bloğu yoksa hiçbir şey yapmadan döner; beklenmeyen biçimde bekçi hatasıyla durur', () => {
    expect(MIG).toContain('return; -- zaten kaldırılmış')
    expect(MIG).toContain('değişiklik yapılmadı')
  })

  it('geri alma aynı bloğu M2 metniyle geri koyar ve ACL\'i bekçiler', () => {
    expect(GERI).toContain("if v_gecis and not exists (select 1 from public.katalog_aile_uygulama u")
    expect(GERI).toContain("yayına geçen serinin uygulama etiketi yok (katalog_aile_uygulama)")
    expect(GERI).toContain("has_function_privilege('anon'")
    expect(kod(GERI)).not.toMatch(/\b(drop|truncate|delete\s+from|insert\s+into)\b/i)
  })
})
