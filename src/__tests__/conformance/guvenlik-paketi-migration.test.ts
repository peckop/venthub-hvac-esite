/**
 * INV-GUVENLIK-PAKETI-1 — ALT-437 migration'ının kapıları metin düzeyinde korunur.
 *
 * NE ÖLÇER: 20261225090000 migration'ı (a) anon'dan yazma yetkisini 25 tablodan da geri alır ve
 * authenticated'a dokunmaz, (b) kayıt tetiği işlevinde istemci tenant_id'sini yalnız ayrıcalıklı çağrıda
 * okur, (c) işlevi istemci rollerine kapatır, (d) kilit zaman aşımlarıyla başlar, (e) geri alma dosyası var.
 * NE ÖLÇMEZ: gerçek davranışı; o `scripts/db/alt437-golge-sinama.sql` gölge sınamasının işi (15/15).
 */
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const KOK = path.resolve(__dirname, '../../..')
const AD = '20261225090000_guvenlik_paketi_anon_yazma_kayit_tenant'
const MIG = path.join(KOK, 'supabase/migrations', `${AD}.sql`)
const GERI = path.join(KOK, 'scripts/db/geri-alma', `${AD}.geri-al.sql`)

const TABLOLAR = [
  'admin_audit_log', 'cart_items', 'categories', 'coupons', 'error_groups', 'goods_receipts', 'inventory_settings',
  'order_invoices', 'order_notes', 'pricing_policy', 'pricing_rule', 'product_families', 'product_images',
  'product_prices', 'products', 'project_items', 'purchase_order_items', 'purchase_orders', 'shopping_carts',
  'site_settings', 'suppliers', 'user_addresses', 'user_invoice_profiles', 'user_profiles', 'user_projects',
]

export function yorumsuz(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, ' ').split('\n').map((s) => s.replace(/--.*$/, '')).join('\n')
}

/** İlk `revoke insert, update, delete on table ... from anon;` ifadesindeki tablo adlarını döker. */
export function anonRevokeTablolari(sql: string): { yetkiler: string[]; tablolar: string[]; rol: string } | null {
  const m = /revoke\s+([a-z,\s]+?)\s+on\s+table\s+([\s\S]+?)\s+from\s+([a-z_,\s]+?);/i.exec(yorumsuz(sql))
  if (!m) return null
  return {
    yetkiler: m[1].split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
    tablolar: m[2].split(',').map((s) => s.trim().replace(/^public\./, '')).filter(Boolean),
    rol: m[3].trim().toLowerCase(),
  }
}

describe('INV-GUVENLIK-PAKETI-1', () => {
  const sql = fs.readFileSync(MIG, 'utf8')

  it('kilit zaman aşımlarıyla başlar', () => {
    const s = yorumsuz(sql)
    expect(/set\s+lock_timeout\s*=/i.test(s)).toBe(true)
    expect(/set\s+statement_timeout\s*=/i.test(s)).toBe(true)
  })

  it('25 tablonun hepsinde yalnız anon için INSERT/UPDATE/DELETE geri alınır', () => {
    const r = anonRevokeTablolari(sql)
    expect(r).not.toBeNull()
    expect(r!.rol).toBe('anon')
    expect(r!.yetkiler.sort()).toEqual(['delete', 'insert', 'update'])
    expect([...r!.tablolar].sort()).toEqual([...TABLOLAR].sort())
  })

  it('authenticated ve service_role için revoke yok (tablolar)', () => {
    const s = yorumsuz(sql)
    const tabloRevokeler = [...s.matchAll(/revoke[\s\S]*?;/gi)].map((m) => m[0]).filter((x) => /on\s+table/i.test(x))
    for (const x of tabloRevokeler) expect(/authenticated|service_role/i.test(x)).toBe(false)
  })

  it('kayıt tetiği: tenant_id yalnız ayrıcalıklı dalda okunur, search_path boş, işlev kapalı', () => {
    const s = yorumsuz(sql)
    const govde = /create or replace function public\.handle_new_user_metadata\(\)[\s\S]*?\$\$;/i.exec(s)?.[0] ?? ''
    expect(govde).not.toBe('')
    expect(/set search_path\s*=\s*''/i.test(govde)).toBe(true)
    const okumalar = [...govde.matchAll(/raw_user_meta_data\s*->>\s*'tenant_id'/g)].map((m) => m.index ?? -1)
    expect(okumalar, 'tenant_id tam bir kez okunmalı').toHaveLength(1)
    const ayr = govde.indexOf('if ayricalikli then')
    const bitis = govde.indexOf('end if;', ayr)
    expect(ayr).toBeGreaterThan(-1)
    // okuma ayrıcalıklı bloğun içinde: ilk `end if;` (iç begin/exception bloğundan sonraki) dahil kapsamda
    const blokSonu = govde.indexOf('end if;', govde.indexOf('exception when others', ayr))
    expect(okumalar[0]).toBeGreaterThan(ayr)
    expect(okumalar[0]).toBeLessThan(blokSonu)
    expect(bitis).toBeGreaterThan(ayr)
    expect(/revoke all on function public\.handle_new_user_metadata\(\) from public, anon, authenticated;/i.test(s)).toBe(true)
  })

  it('yeni tablolar için varsayılan ayrıcalıktan anon yazma geri alınır', () => {
    expect(
      /alter default privileges for role postgres in schema public revoke insert, update, delete on tables from anon;/i.test(yorumsuz(sql)),
    ).toBe(true)
  })

  it('coupons anon okuma politikası kaldırılır ve geri almada yeniden kurulur', () => {
    expect(/drop policy if exists coupons_select_anon on public\.coupons;/i.test(yorumsuz(sql))).toBe(true)
    expect(/create policy coupons_select_anon on public\.coupons for select to anon/i.test(yorumsuz(fs.readFileSync(GERI, 'utf8')))).toBe(true)
  })

  it('geri alma dosyası var ve grant\'leri döndürür', () => {
    const g = fs.readFileSync(GERI, 'utf8')
    for (const t of TABLOLAR) expect(g.includes(`public.${t}`), t).toBe(true)
    expect(/grant insert, update, delete on table/i.test(yorumsuz(g))).toBe(true)
  })

  describe('ayrıştırıcı kolları (sabotaj)', () => {
    it('tablo eksilirse yakalanır', () => {
      const r = anonRevokeTablolari('revoke insert, update, delete on table public.a, public.b from anon;')
      expect(r!.tablolar).toEqual(['a', 'b'])
    })
    it('yorum içindeki revoke sayılmaz', () => {
      expect(anonRevokeTablolari('-- revoke insert on table public.a from anon;\nselect 1;')).toBeNull()
    })
    it('yanlış rol görünür', () => {
      expect(anonRevokeTablolari('revoke insert on table public.a from authenticated;')!.rol).toBe('authenticated')
    })
  })
})
