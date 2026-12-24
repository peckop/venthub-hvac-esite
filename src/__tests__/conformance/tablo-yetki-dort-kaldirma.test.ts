import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-TABLO-YETKI-DORT-1 · kullanılmayan tablo yetkileri kaldırılır (ALT-408).
 *
 * NE ÖLÇER: migration 26 public tablodan anon/authenticated için TRUNCATE, TRIGGER, REFERENCES, MAINTAIN'i alır
 * (24 tabloda iki rol, iki tabloda yalnız authenticated), SELECT/INSERT/UPDATE/DELETE'e dokunmaz, postgres rolünün
 * public varsayılan tablo yetkisinden aynı dört yetkiyi çıkarır, sonunda kendini doğrular; geri alma dosyası aynı kümeyi
 * geri verir. Canlıdaki gerçek ACL'yi ölçmez (o, migration içindeki doğrulama bloğunun ve CI PG testlerinin işi).
 */

const KOK = path.resolve(__dirname, '../../..')
const MIGRATION = 'supabase/migrations/20261224150000_tablo_yetki_dort_kaldirma.sql'
const GERI_AL = 'scripts/db/geri-alma/20261224150000_tablo_yetki_dort_kaldirma.geri-al.sql'
const oku = (g: string) => fs.readFileSync(path.join(KOK, g), 'utf8').replace(/\r\n/g, '\n')

/** SQL yorumlarını atar. */
const yorumsuz = (sql: string) =>
  sql
    .split('\n')
    .map((s) => s.replace(/--.*$/, ''))
    .join('\n')

const DORT = 'truncate, trigger, references, maintain'
const HER_ROL_TABLOSU = [
  'admin_audit_log', 'cart_items', 'categories', 'coupons', 'error_groups', 'goods_receipts', 'inventory_settings',
  'order_invoices', 'order_notes', 'pricing_policy', 'pricing_rule', 'product_families', 'product_images', 'product_prices',
  'products', 'project_items', 'purchase_order_items', 'purchase_orders', 'shopping_carts', 'site_settings', 'suppliers',
  'user_addresses', 'user_invoice_profiles', 'user_projects',
]
const YALNIZ_AUTHENTICATED = ['data_subject_requests', 'venthub_returns']

describe('INV-TABLO-YETKI-DORT-1', () => {
  const mig = yorumsuz(oku(MIGRATION))
  const geri = yorumsuz(oku(GERI_AL))

  it('her tablo için doğru rol kümesinden dört yetki alınır', () => {
    for (const t of HER_ROL_TABLOSU) expect(mig).toContain(`revoke ${DORT} on public.${t} from anon, authenticated;`)
    for (const t of YALNIZ_AUTHENTICATED) expect(mig).toContain(`revoke ${DORT} on public.${t} from authenticated;`)
    const revokeSayisi = (mig.match(/^revoke /gm) ?? []).length
    expect(revokeSayisi).toBe(HER_ROL_TABLOSU.length + YALNIZ_AUTHENTICATED.length)
  })

  it('söz dizimi: foreach döngüleri "in array array[...]" biçiminde (yapışık "arrayarray" migration\'ı hiç uygulatmazdı)', () => {
    expect(mig).not.toMatch(/arrayarray/)
    const dongular = mig.match(/foreach \w+ in [^\n]*/g) ?? []
    expect(dongular.length).toBeGreaterThanOrEqual(5)
    for (const d of dongular) expect(d).toMatch(/^foreach \w+ in array array\[/)
  })

  it('SELECT/INSERT/UPDATE/DELETE alınmaz; service_role ve başka şema hedeflenmez', () => {
    const revokeSatirlari = mig.split('\n').filter((s) => /^\s*revoke\s/i.test(s))
    for (const s of revokeSatirlari) {
      expect(s).not.toMatch(/\b(select|insert|update|delete|all)\b/i)
      expect(s).not.toMatch(/service_role|public\s*;|\bpublic\s+from\b/i)
      expect(s).toContain('on public.')
    }
  })

  it('postgres rolünün public varsayılan tablo yetkisinden aynı dört yetki çıkarılır', () => {
    expect(mig).toContain(`alter default privileges for role postgres in schema public revoke ${DORT} on tables from anon, authenticated;`)
    // Doğrulama bloğu varsayılan ACL'yi ölçer (aclexplode)
    expect(mig).toContain('aclexplode(d.defaclacl)')
    expect(mig).toContain("pg_get_userbyid(d.defaclrole) = 'postgres'")
  })

  it('doğrulama bloğu: tüm public tablolarda dört yetki kalmadığını ve SELECT\'in durduğunu ölçer; işlem bloğu ve zaman aşımı var', () => {
    expect(mig).toContain("c.relkind in ('r', 'p', 'v', 'm', 'f')")
    // products'ta authenticated yalnız KOLON düzeyinde SELECT'e sahip (ALT-123 maliyet kilidi): tablo düzeyi sınama bu migration'ı canlıda geri sarardı.
    expect(mig).toContain("has_any_column_privilege('authenticated', 'public.' || t, 'SELECT')")
    expect(mig).not.toContain("has_table_privilege('authenticated', 'public.' || t, 'SELECT')")
    expect(mig).toContain("raise exception 'public tablolarinda anon/authenticated icin dort yetkiden biri hala acik'")
    expect(mig).toContain("'SELECT'")
    expect(mig).toMatch(/set lock_timeout = '5s';\nset statement_timeout = '60s';\n\nbegin;/)
    expect(mig.trimEnd().endsWith('commit;')).toBe(true)
  })

  it('geri alma dosyası aynı kümeyi ve varsayılan yetkiyi geri verir', () => {
    for (const t of HER_ROL_TABLOSU) expect(geri).toContain(`grant ${DORT} on public.${t} to anon, authenticated;`)
    for (const t of YALNIZ_AUTHENTICATED) expect(geri).toContain(`grant ${DORT} on public.${t} to authenticated;`)
    expect(geri).toContain(`alter default privileges for role postgres in schema public grant ${DORT} on tables to anon, authenticated;`)
  })

  it('sabotaj: bir tablonun satırı eksikse ya da başka yetki karışırsa kapı kırmızı olur', () => {
    const eksik = mig.replace(`revoke ${DORT} on public.products from anon, authenticated;\n`, '')
    expect(eksik).not.toContain(`revoke ${DORT} on public.products from anon, authenticated;`)
    const karisik = mig.replace(`revoke ${DORT} on public.coupons`, `revoke select, ${DORT} on public.coupons`)
    expect(karisik.split('\n').some((s) => /^\s*revoke\s/i.test(s) && /\bselect\b/i.test(s))).toBe(true)
  })
})
