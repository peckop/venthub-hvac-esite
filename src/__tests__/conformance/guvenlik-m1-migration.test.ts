/**
 * INV-GUVENLIK-M1-1 — ALT-464 M1 migration'ının (20261226110000) kapıları metin düzeyinde korunur.
 *
 * NE ÖLÇER: (a) kilit zaman aşımlarıyla başlar, (b) anon dört satınalma tablosundan SELECT'i kaybeder,
 * (c) goods_receipts insert politikası düşer ve authenticated yazma geri alınır, (d) tenants tablo SELECT'i kalkar ve
 * kolon grant'i abonelik_plani/config/theme_config/created_at'i İÇERMEZ, (e) products yazma politikaları kiracı koşulu taşır
 * (update'te hem using hem with check) ve auth.uid()/jwt_tenant_id() select ile sarılıdır, (f) öz-kontrol bloğu ve geri alma dosyası var.
 * NE ÖLÇMEZ: gerçek davranışı; o gölge DB sınaması (scripts/db/checks/erp1a_yetki.sql 1195) ve dış uç rolleriyle doğrulamanın işi.
 */
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const KOK = path.resolve(__dirname, '../../..')
const AD = '20261226110000_guvenlik_m1_yetki_politika'
const MIG = path.join(KOK, 'supabase/migrations', `${AD}.sql`)
const GERI = path.join(KOK, 'scripts/db/geri-alma', `${AD}.geri-al.sql`)

export function yorumsuz(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--.*$/gm, '')
}

/** `create policy <ad> on public.products ...;` ifadesinin metni. */
export function politika(sql: string, ad: string): string {
  return new RegExp(`create policy ${ad} on public\\.products[\\s\\S]*?;\\s*\\n`, 'i').exec(yorumsuz(sql))?.[0] ?? ''
}

const KOSUL = /tenant_id\s*=\s*\(select public\.jwt_tenant_id\(\)\)/gi
const KOSUL_METNI = 'tenant_id = (select public.jwt_tenant_id())'
const ROL_METNI =
  "exists (select 1 from public.user_profiles up where up.id = (select auth.uid()) and up.role::text = any (array['admin', 'super_admin', 'moderator']))"

/** Boşluk ve satır farkını siler, parantez çevresindeki boşlukları sıkıştırır; kıyas anlamsal metin üzerindendir. */
export function normal(metin: string): string {
  return metin.replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim().toLowerCase()
}

describe('INV-GUVENLIK-M1-1', () => {
  const sql = fs.readFileSync(MIG, 'utf8')
  const s = yorumsuz(sql)

  it('kilit zaman aşımlarıyla başlar', () => {
    expect(/set\s+lock_timeout\s*=/i.test(s)).toBe(true)
    expect(/set\s+statement_timeout\s*=/i.test(s)).toBe(true)
  })

  it('anon dört satınalma tablosundan SELECT kaybeder', () => {
    const m = /revoke select on table ([\s\S]+?) from anon;/i.exec(s)
    expect(m).not.toBeNull()
    expect(m![1].split(',').map((t) => t.trim().replace(/^public\./, '')).sort()).toEqual(
      ['goods_receipts', 'purchase_order_items', 'purchase_orders', 'suppliers'],
    )
  })

  it('goods_receipts: politika düşer, authenticated yazma geri alınır', () => {
    expect(/drop policy if exists goods_receipts_admin_insert on public\.goods_receipts;/i.test(s)).toBe(true)
    expect(/revoke insert, update, delete on table public\.goods_receipts from authenticated;/i.test(s)).toBe(true)
  })

  it('purchase_order_items: authenticated update ve delete geri alınır, insert ve select dokunulmaz', () => {
    expect(/revoke update, delete on table public\.purchase_order_items from authenticated;/i.test(s)).toBe(true)
    expect(/revoke[^;]*\binsert\b[^;]*on table public\.purchase_order_items/i.test(s)).toBe(false)
  })

  it('tenants: tablo SELECT kalkar, kolon grant\'i kapalı kolonları içermez, tenantServer listesiyle aynıdır', () => {
    expect(/revoke select on table public\.tenants from anon, authenticated;/i.test(s)).toBe(true)
    const kolonlar = /grant select \(([^)]+)\) on table public\.tenants to anon, authenticated;/i.exec(s)?.[1]
    expect(kolonlar).toBeDefined()
    const liste = kolonlar!.split(',').map((k) => k.trim())
    for (const kapali of ['config', 'theme_config', 'abonelik_plani', 'created_at']) expect(liste).not.toContain(kapali)
    const sunucu = fs.readFileSync(path.join(KOK, 'src/utils/tenantServer.ts'), 'utf8')
    const secilen = /\.from\('tenants'\)\s*\.select\('([^']+)'\)/.exec(sunucu)?.[1]
    expect(secilen).toBeDefined()
    expect(liste.sort()).toEqual(secilen!.split(',').map((k) => k.trim()).sort())
  })

  it('products: insert, update (using + with check) ve delete politikaları BİREBİR beklenen metindir (and, to authenticated, rol listesi, sarma)', () => {
    const iki = `${KOSUL_METNI} and ${ROL_METNI}`
    expect(normal(politika(sql, 'prod_admin_insert_opt'))).toBe(
      normal(`create policy prod_admin_insert_opt on public.products for insert to authenticated with check (${iki});`),
    )
    expect(normal(politika(sql, 'prod_admin_update_opt'))).toBe(
      normal(`create policy prod_admin_update_opt on public.products for update to authenticated using (${iki}) with check (${iki});`),
    )
    expect(normal(politika(sql, 'prod_admin_delete_opt'))).toBe(
      normal(`create policy prod_admin_delete_opt on public.products for delete to authenticated using (${iki});`),
    )
  })

  it('öz-kontrol bloğu var; geri alma dosyası grant ve politikaları döndürür', () => {
    expect(/do \$kontrol\$/i.test(s)).toBe(true)
    const g = yorumsuz(fs.readFileSync(GERI, 'utf8'))
    expect(/grant select on table public\.suppliers, public\.purchase_orders, public\.purchase_order_items, public\.goods_receipts to anon;/i.test(g)).toBe(true)
    expect(/grant insert, update, delete on table public\.goods_receipts to authenticated;/i.test(g)).toBe(true)
    expect(/grant update, delete on table public\.purchase_order_items to authenticated;/i.test(g)).toBe(true)
    expect(/grant select on table public\.tenants to anon, authenticated;/i.test(g)).toBe(true)
    for (const p of ['goods_receipts_admin_insert', 'prod_admin_insert_opt', 'prod_admin_update_opt', 'prod_admin_delete_opt']) {
      expect(new RegExp(`create policy ${p}`, 'i').test(g), p).toBe(true)
    }
  })

  describe('ayrıştırıcı kolları (sabotaj)', () => {
    it('kiracı koşulsuz politika yakalanır', () => {
      const kotu = 'create policy prod_admin_insert_opt on public.products for insert to authenticated with check (true);\n'
      expect((politika(kotu, 'prod_admin_insert_opt').match(KOSUL) ?? []).length).toBe(0)
    })
    it('and yerine or, to public, fazladan rol ve çıplak auth.uid() birebir kıyasta yakalanır', () => {
      const iyi = normal(`create policy p on public.products for delete to authenticated using (${KOSUL_METNI} and ${ROL_METNI});`)
      const bozuklar = [
        `create policy p on public.products for delete to authenticated using (${KOSUL_METNI} or ${ROL_METNI});`,
        `create policy p on public.products for delete to public using (${KOSUL_METNI} and ${ROL_METNI});`,
        `create policy p on public.products for delete to authenticated using (${KOSUL_METNI} and ${ROL_METNI.replace("'moderator'", "'moderator', 'viewer'")});`,
        `create policy p on public.products for delete to authenticated using (${KOSUL_METNI} and ${ROL_METNI.replace('(select auth.uid())', '(auth.uid())')});`,
      ]
      for (const b of bozuklar) expect(normal(b)).not.toBe(iyi)
    })
    it('yorumdaki politika sayılmaz', () => {
      expect(politika('-- create policy prod_admin_insert_opt on public.products for insert;\n', 'prod_admin_insert_opt')).toBe('')
    })
  })
})
