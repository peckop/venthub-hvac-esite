/**
 * INV-GUVENLIK-M2-1 — ALT-469 migration'ının (20261226120000) kapıları metin düzeyinde korunur.
 *
 * NE ÖLÇER: (a) kilit zaman aşımlarıyla başlar, (b) process_goods_receipt kalem ve ürün kiracı denetimini, kiracı koşullu ürün güncellemesini,
 * satır sayısı denetimini ve kiracılı stok hareketi insert'ini taşır ve service_role muafiyeti EKLEMEZ, imza/SECURITY DEFINER/search_path değişmez,
 * (c) purchase_order_items tablo INSERT'i geri alınır ve kolon grant'i tam altı sipariş kolonudur (qty_received ve tenant_id yok),
 * (d) insert politikası kiracı + ürün + sipariş koşulunu AND ile taşır, (e) öz-kontrol bloğu ve geri alma dosyası eski gövdeyi ve grant'i döndürür.
 * NE ÖLÇMEZ: gerçek davranışı (gölge DB sınaması yapılmadı: Docker/bellek, OPS kararı 26 Aralık).
 */
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const KOK = path.resolve(__dirname, '../../..')
const AD = '20261226120000_guvenlik_m2_satinalma_kiraci'
const MIG = path.join(KOK, 'supabase/migrations', `${AD}.sql`)
const GERI = path.join(KOK, 'scripts/db/geri-alma', `${AD}.geri-al.sql`)
const TABAN = path.join(KOK, 'supabase/baselines/2026-12-27_public_schema.sql')

export function yorumsuz(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--.*$/gm, '')
}

export function normal(metin: string): string {
  return metin.replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim().toLowerCase()
}

/** `create or replace function public.process_goods_receipt` gövdesi ($$ ... $$). */
export function islevGovdesi(sql: string): string {
  return /process_goods_receipt[\s\S]*?\$\$([\s\S]*?)\$\$;/i.exec(yorumsuz(sql))?.[1] ?? ''
}

describe('INV-GUVENLIK-M2-1', () => {
  const sql = fs.readFileSync(MIG, 'utf8')
  const s = yorumsuz(sql)
  const govde = islevGovdesi(sql)

  it('kilit zaman aşımlarıyla başlar', () => {
    expect(/set\s+lock_timeout\s*=/i.test(s)).toBe(true)
    expect(/set\s+statement_timeout\s*=/i.test(s)).toBe(true)
  })

  it('imza, SECURITY DEFINER ve search_path değişmez; EXECUTE grant\'ine dokunulmaz', () => {
    expect(
      /create or replace function public\.process_goods_receipt\(p_po_id uuid, p_document_no text, p_lines jsonb, p_note text default null::text\)\s+returns jsonb\s+language plpgsql\s+security definer\s+set search_path to 'pg_catalog, public'/i.test(
        s,
      ),
    ).toBe(true)
    expect(/grant[^;]*process_goods_receipt|revoke[^;]*process_goods_receipt/i.test(s)).toBe(false)
  })

  it('doğrulama turu: kalem ve ürün kiracı denetimi, service_role muafiyeti yok', () => {
    expect(govde).not.toBe('')
    const dogrulama = govde.slice(0, govde.indexOf('insert into public.goods_receipts'))
    expect(govde.indexOf('insert into public.goods_receipts')).toBeGreaterThan(0)
    expect(normal(dogrulama)).toContain(
      normal(`if v_poi.tenant_id is distinct from v_po.tenant_id
       or not exists (
         select 1 from public.products pr
         where pr.id = v_line.product_id and pr.tenant_id = v_po.tenant_id
       ) then`),
    )
    // kiracı denetimine service_role istisnası eklenmemiş: o if bloğunda auth.role() yok
    const blok = /if v_poi\.tenant_id is distinct from[\s\S]*?end if;/i.exec(dogrulama)?.[0] ?? ''
    expect(blok).not.toBe('')
    expect(/auth\.role|service_role/i.test(blok)).toBe(false)
  })

  it('yazma turu: ürün güncellemesi kiracı koşullu ve satır sayısı denetimli; hareket kiracılı', () => {
    const yazma = govde.slice(govde.indexOf('insert into public.goods_receipts'))
    expect(normal(yazma)).toContain(normal("where id = v_line.product_id and tenant_id = v_po.tenant_id;"))
    expect(normal(yazma)).toContain('get diagnostics v_rows = row_count; if v_rows <> 1 then raise exception')
    expect(normal(yazma)).toContain(
      normal('(tenant_id, product_id, delta, reason, unit_cost, unit_cost_currency, goods_receipt_id) values (v_po.tenant_id, v_line.product_id,'),
    )
  })

  it('purchase_order_items: istemci UPDATE geri çekilir; toplam sorgusu kiracılı; tablodaki tüm grant/revoke sırası beklenen', () => {
    expect(/revoke update on table public\.purchase_order_items from authenticated;/i.test(s)).toBe(true)
    expect(normal(govde)).toContain('where po_id = p_po_id and tenant_id = v_po.tenant_id;')
    const ifadeler = [...s.matchAll(/\b(grant|revoke)\b[^;]*?on table public\.purchase_order_items[^;]*;/gi)].map((m) => normal(m[0]))
    expect(ifadeler).toEqual([
      'revoke insert on table public.purchase_order_items from authenticated;',
      'grant insert (po_id, product_id, qty_ordered, unit_cost, currency, tax_rate) on table public.purchase_order_items to authenticated;',
      'revoke update on table public.purchase_order_items from authenticated;',
    ])
  })

  it('purchase_order_items: tablo INSERT geri, kolon grant\'i tam altı sipariş kolonu', () => {
    expect(/revoke insert on table public\.purchase_order_items from authenticated;/i.test(s)).toBe(true)
    const kolonlar = /grant insert \(([^)]+)\) on table public\.purchase_order_items to authenticated;/i.exec(s)?.[1]
    expect(kolonlar).toBeDefined()
    expect(
      kolonlar!.split(',').map((k) => k.trim()).sort(),
    ).toEqual(['currency', 'po_id', 'product_id', 'qty_ordered', 'tax_rate', 'unit_cost'])
  })

  it('kolon grant\'i purchasing.service.ts kalem insert alanlarıyla birebir aynı', () => {
    const servis = fs.readFileSync(path.join(KOK, 'src/lib/services/purchasing.service.ts'), 'utf8')
    const ekleme = /\.from\('purchase_order_items'\)\s*\.insert\(([\s\S]*?)\)\s*\.select/.exec(servis)?.[1] ?? ''
    const alanlar = [...ekleme.matchAll(/^\s*([a-z_]+):/gm)].map((m) => m[1]).sort()
    expect(alanlar).toEqual(['currency', 'po_id', 'product_id', 'qty_ordered', 'tax_rate', 'unit_cost'])
  })

  it('insert politikası: kiracı, is_admin_user, ürün ve sipariş koşulu AND ile; select sarmalı', () => {
    const p = /create policy purchase_order_items_admin_insert[\s\S]*?;\s*\n/i.exec(s)?.[0] ?? ''
    expect(normal(p)).toBe(
      normal(`create policy purchase_order_items_admin_insert on public.purchase_order_items for insert to authenticated
        with check (
          tenant_id = (select public.jwt_tenant_id())
          and (select public.is_admin_user())
          and exists (select 1 from public.products pr where pr.id = purchase_order_items.product_id and pr.tenant_id = purchase_order_items.tenant_id)
          and exists (select 1 from public.purchase_orders po where po.id = purchase_order_items.po_id and po.tenant_id = purchase_order_items.tenant_id)
        );`),
    )
  })

  it('öz-kontrol bloğu var', () => {
    expect(/do \$kontrol\$/i.test(s)).toBe(true)
  })

  it('geri alma: eski gövde tabandaki gövdeyle aynı, tablo INSERT ve eski politika döner', () => {
    const g = fs.readFileSync(GERI, 'utf8')
    const taban = fs.readFileSync(TABAN, 'utf8')
    const eski = /CREATE OR REPLACE FUNCTION "public"\."process_goods_receipt"[\s\S]*?\$\$([\s\S]*?)\$\$;/.exec(taban)?.[1]
    expect(eski).toBeDefined()
    expect(normal(islevGovdesi(g))).toBe(normal(yorumsuz(eski!)))
    const gy = yorumsuz(g)
    expect(/revoke insert on table public\.purchase_order_items from authenticated;\s*grant insert on table public\.purchase_order_items to authenticated;/i.test(gy)).toBe(true)
    expect(/create policy purchase_order_items_admin_insert/i.test(gy)).toBe(true)
    expect(normal(gy)).toContain('with check ( tenant_id = (select public.jwt_tenant_id()) and (select public.is_admin_user()) );'.replace(/\(\s+/g, '(').replace(/\s+\)/g, ')'))
    expect(/grant update on table public\.purchase_order_items to authenticated;/i.test(gy)).toBe(true)
    expect(/security definer/i.test(gy) && /set "?search_path"? to 'pg_catalog, public'/i.test(gy)).toBe(true)
  })

  describe('sabotaj kolları', () => {
    it('muafiyetli ya da koşulsuz ürün denetimi yakalanır', () => {
      const bozuk = "if coalesce(auth.role(), '') <> 'service_role' and not exists (select 1 from public.products pr where pr.id = v_line.product_id) then"
      expect(normal(bozuk)).not.toContain(normal('pr.id = v_line.product_id and pr.tenant_id = v_po.tenant_id'))
    })
    it('kolon kümesi fazlalığı yakalanır', () => {
      const m = /grant insert \(([^)]+)\) on table/i.exec('grant insert (po_id, qty_received) on table public.purchase_order_items to authenticated;')
      expect(m![1].split(',').map((k) => k.trim())).toContain('qty_received')
    })
  })
})
