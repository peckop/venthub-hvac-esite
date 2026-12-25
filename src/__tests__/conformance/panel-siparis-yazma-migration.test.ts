import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

// ALT-444 D2: sipariş yazma işlevleri migration'ının metin bekçisi (davranış: scripts/db/alt444-d2-golge-sinama.sql).
const ADI = '20261225150000_panel_siparis_yazma'
const kok = process.cwd()
const sql = fs.readFileSync(path.join(kok, 'supabase/migrations', `${ADI}.sql`), 'utf8')
const geri = fs.readFileSync(path.join(kok, 'scripts/db/geri-alma', `${ADI}.geri-al.sql`), 'utf8')
const yorumsuz = (s: string) => s.replace(/--.*$/gm, '')
const govde = yorumsuz(sql)

const YAZMA = ['siparis_hazirlaniyor', 'siparis_teslim_edildi', 'siparis_iptal_odenmemis']
const IMZALAR = [
  'siparis_hazirlaniyor(uuid, text, timestamptz)',
  'siparis_teslim_edildi(uuid, text, timestamptz)',
  'siparis_iptal_odenmemis(uuid, text, timestamptz)',
]
const parcala = (s: string) => s.split(/create or replace function /i).slice(1)
const yazmaGovdeleri = parcala(govde).filter((g) => YAZMA.some((a) => g.startsWith(`public.${a}(`)))

// Kapı UPDATE/INSERT/SELECT'ten ÖNCE gelmeli (sıra bozulursa yetkisiz çağrı tabloya dokunur).
const kapiSirasiBozuk = (g: string): boolean => {
  const kapi = g.indexOf('if v_kiraci is null then')
  const ilk = g.search(/\bfrom public\.|\bupdate public\.|\binsert into public\./)
  return kapi < 0 || (ilk >= 0 && ilk < kapi)
}

// Tek sınama işlevi: sabotaj testleri de AYNI işlevi kullanır (kopya mantık sahte-yeşil üretir).
function ihlaller(metin: string): string[] {
  const out: string[] = []
  const gs = parcala(yorumsuz(metin)).filter((g) => YAZMA.some((a) => g.startsWith(`public.${a}(`)))
  if (gs.length !== 3) out.push('uc-yazma-islevi-yok')
  for (const g of gs) {
    const ad = g.slice(0, 40)
    if (!/security definer/i.test(g)) out.push(`definer-yok:${ad}`)
    if (kapiSirasiBozuk(g)) out.push(`kapi-sirasi:${ad}`)
    if (!/set search_path = ''/i.test(g)) out.push(`search-path:${ad}`)
    if (!/v_kiraci uuid := public\.panel_yonetici_kiracisi\(\)/.test(g)) out.push(`kiraci-kaynagi:${ad}`)
    if (!/if v_kiraci is null then\s+raise exception 'yetkisiz' using errcode = '42501';\s+end if;/.test(g)) out.push(`yonetici-kapisi:${ad}`)
    if (!/insert into public\.admin_audit_log/.test(g)) out.push(`denetim-satiri:${ad}`)
    if (/p_tenant|p_kiraci/i.test(g)) out.push(`kiraci-parametresi:${ad}`)
    if (/net\.http_|pg_notify|http_post/i.test(g)) out.push(`dis-cagri:${ad}`)
  }
  for (const g of gs) {
    if (!/o\.tenant_id = v_kiraci for update/.test(g)) out.push(`kiraci-suzgeci-kilit:${g.slice(0, 30)}`)
    if (!/errcode = 'P0409'/.test(g) || !/\.updated_at is distinct from p_beklenen_guncelleme then/.test(g)) out.push(`iyimser-kilit:${g.slice(0, 30)}`)
    if (!/errcode = 'P0422'/.test(g)) out.push(`on-kosul:${g.slice(0, 30)}`)
  }
  const iptal = gs.find((x) => x.startsWith('public.siparis_iptal_odenmemis('))
  if (iptal && !/v_eski\.payment_token is not null/.test(iptal)) out.push('jetonlu-siparis-korumasi')
  if (iptal) {
    if (!/v_eski\.created_at > now\(\) - interval '30 minutes'/.test(iptal)) out.push('taze-siparis-korumasi')
    if (!/e\.env = 'edge' and e\.extra ->> 'fn' = 'iyzico-callback' and e\.extra ->> 'code' = 'PAYMENT_ORDER_MISMATCH' and e\.extra ->> 'order_id' = v_eski\.id::text/.test(iptal)) out.push('mismatch-korumasi')
    if (!/coalesce\(v_eski\.payment_status, 'pending'\) not in \('pending', 'failed'\)/.test(iptal)) out.push('odeme-durumu-kosulu')
  }
  if (/payment_status = 'paid'/.test(yorumsuz(metin).replace(/v_eski\.payment_status is distinct from 'paid'/g, ''))) out.push('odeme-durumu-paid-yazimi')
  const grants = yorumsuz(metin).match(/\bgrant\b[^;]*;/gi) ?? []
  const revokes = yorumsuz(metin).match(/\brevoke\b[^;]*;/gi) ?? []
  if (grants.length !== 3) out.push(`grant-sayisi:${grants.length}`)
  for (const g of grants) if (!/^grant execute on function public\.siparis_(hazirlaniyor|teslim_edildi|iptal_odenmemis)\([^)]*\) to authenticated;$/i.test(g.trim())) out.push(`grant-disi:${g}`)
  if (revokes.length !== 3) out.push(`revoke-sayisi:${revokes.length}`)
  for (const r of revokes) if (!/from public, anon;$/i.test(r.trim())) out.push(`revoke-eksik:${r}`)
  if (/grant\s+(insert|update|delete|all|select)\b[^;]*\bon\s+(table\s+)?public\.venthub_orders/i.test(yorumsuz(metin))) out.push('orders-tablo-grant')
  if (/create\s+trigger/i.test(yorumsuz(metin))) out.push('yeni-tetik')
  return out
}

describe('INV-PANEL-SIPARIS-YAZMA-1: sipariş yazma işlevleri (ALT-444 D2)', () => {
  it('migration bekçiden temiz geçer', () => {
    expect(ihlaller(sql)).toEqual([])
  })

  it('üç yazma işlevi var ve imzaları sabit', () => {
    expect(yazmaGovdeleri.length).toBe(3)
    for (const i of IMZALAR) expect(govde.includes(`revoke all on function public.${i} from public, anon;`), i).toBe(true)
  })

  describe('sabotaj: aynı ihlaller() işlevi bozulmuş metinde kırmızı verir', () => {
    it('yönetici kapısı silinirse', () => {
      expect(ihlaller(sql.replace("if v_kiraci is null then", 'if false then')).length).toBeGreaterThan(0)
    })
    it('denetim insert\'ü bir işlevden düşerse', () => {
      expect(ihlaller(sql.replace('insert into public.admin_audit_log', 'select 1 /* x */, public.admin_audit_log')).length).toBeGreaterThan(0)
    })
    it('anon revoke eksilirse', () => {
      expect(ihlaller(sql.replace(/from public, anon;/, 'from public;')).length).toBeGreaterThan(0)
    })
    it('venthub_orders tablosuna doğrudan grant eklenirse', () => {
      expect(ihlaller(`${sql}\ngrant update on table public.venthub_orders to authenticated;`).length).toBeGreaterThan(0)
    })
    it('venthub_orders\'a ikinci (çift denetim) tetik eklenirse', () => {
      expect(ihlaller(`${sql}\ncreate trigger t after update on public.venthub_orders for each row execute function public.denetim_izi_yaz();`).length).toBeGreaterThan(0)
    })
    it('30 dakika koşulu gevşerse (0 minutes)', () => {
      expect(ihlaller(sql.replace("interval '30 minutes'", "interval '0 minutes'")).length).toBeGreaterThan(0)
    })
    it('MISMATCH koşulu silinirse', () => {
      expect(ihlaller(sql.replace(/\n     or exists \(select 1 from public\.client_errors[^\n]*then/, ' then')).length).toBeGreaterThan(0)
    })
    it('iyimser kilit karşılaştırması if false olursa', () => {
      expect(ihlaller(sql.replace('if v_eski.updated_at is distinct from p_beklenen_guncelleme then', 'if false then')).length).toBeGreaterThan(0)
    })
    it('yetki kapısı güncellemenin altına taşınırsa', () => {
      const g = sql.replace(/(  if v_kiraci is null then\n    raise exception 'yetkisiz' using errcode = '42501';\n  end if;\n)([\s\S]*?)(  update public\.venthub_orders)/, '$2$1$3')
      expect(ihlaller(g).length).toBeGreaterThan(0)
    })
    it('jetonlu sipariş koruması kalkarsa', () => {
      expect(ihlaller(sql.replace('or v_eski.payment_token is not null', 'or false')).length).toBeGreaterThan(0)
    })
    it('iptal işlevi ödeme durumunu paid yazarsa', () => {
      expect(ihlaller(sql.replace(/payment_status = 'failed'(\s+where)/, "payment_status = 'paid'$1")).length).toBeGreaterThan(0)
    })
    it('kiracı parametresi eklenirse', () => {
      expect(ihlaller(sql.replace('p_neden text', 'p_neden text, p_tenant uuid')).length).toBeGreaterThan(0)
    })
  })

  it('geri alma üç işlevi düşürür, sipariş tablosuna dokunmaz', () => {
    const g = yorumsuz(geri)
    for (const i of IMZALAR) expect(g.includes(`drop function if exists public.${i};`), i).toBe(true)
    expect(/drop table|alter table|delete from|truncate/i.test(g)).toBe(false)
  })
})
