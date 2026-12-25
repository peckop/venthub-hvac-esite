import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

// ALT-444 D3: iade geçişi işlevi migration'ının metin bekçisi (davranış: scripts/db/alt444-d3-golge-sinama.sql, 49 çiftlik tam matris).
const ADI = '20261225160000_panel_iade_gecis'
const kok = process.cwd()
const sql = fs.readFileSync(path.join(kok, 'supabase/migrations', `${ADI}.sql`), 'utf8')
const geri = fs.readFileSync(path.join(kok, 'scripts/db/geri-alma', `${ADI}.geri-al.sql`), 'utf8')
const yorumsuz = (s: string) => s.replace(/--.*$/gm, '')
const govde = yorumsuz(sql)

const IMZA = 'iade_gecis(uuid, text, text, timestamptz)'
const parcala = (s: string) => s.split(/create or replace function /i).slice(1)

// Beklenen YALNIZ İLERİ harita (return_transitions.ts ile uyumlu; received -> refunded yok).
const BEKLENEN: Record<string, string[]> = {
  requested: ['approved', 'rejected', 'cancelled'],
  approved: ['in_transit', 'cancelled'],
  in_transit: ['received', 'cancelled'],
  received: [],
  rejected: [],
  refunded: [],
  cancelled: [],
}

function haritayiOku(g: string): Record<string, string[]> | null {
  const m = /v_izin constant jsonb := '(\{[\s\S]*?\})'::jsonb;/.exec(g)
  if (!m) return null
  try {
    return JSON.parse(m[1]) as Record<string, string[]>
  } catch {
    return null
  }
}

// Kapı UPDATE/INSERT/SELECT'ten ÖNCE gelmeli (sıra bozulursa yetkisiz çağrı tabloya dokunur).
const kapiSirasiBozuk = (g: string): boolean => {
  const kapi = g.indexOf('if v_kiraci is null then')
  const ilk = g.search(/\bfrom public\.|\bupdate public\.|\binsert into public\./)
  return kapi < 0 || (ilk >= 0 && ilk < kapi)
}

// Tek sınama işlevi: sabotaj testleri de AYNI işlevi kullanır.
function ihlaller(metin: string): string[] {
  const out: string[] = []
  const temiz = yorumsuz(metin)
  const gs = parcala(temiz).filter((g) => g.startsWith('public.iade_gecis('))
  if (gs.length !== 1) return ['islev-yok']
  const g = gs[0]
  if (!/security definer/i.test(g)) out.push('definer-yok')
  if (kapiSirasiBozuk(g)) out.push('kapi-sirasi')
  if (!/set search_path = ''/i.test(g)) out.push('search-path')
  if (!/v_kiraci uuid := public\.panel_yonetici_kiracisi\(\)/.test(g)) out.push('kiraci-kaynagi')
  if (!/if v_kiraci is null then\s+raise exception 'yetkisiz' using errcode = '42501';\s+end if;/.test(g)) out.push('yonetici-kapisi')
  if (!/insert into public\.admin_audit_log/.test(g)) out.push('denetim-satiri')
  if (/p_tenant|p_kiraci/i.test(g)) out.push('kiraci-parametresi')
  if (/net\.http_|pg_notify|http_post/i.test(g)) out.push('dis-cagri')
  if (!/r\.tenant_id = v_kiraci for update/.test(g)) out.push('kiraci-suzgeci-kilit')
  if (!/errcode = 'P0409'/.test(g) || !/\.updated_at is distinct from p_beklenen_guncelleme then/.test(g)) out.push('iyimser-kilit')
  if (!/errcode = 'P0422'/.test(g)) out.push('gecis-reddi')
  if (/completed_at\s*=/.test(g)) out.push('completed-at-yazimi')
  if (/refund_amount\s*=/.test(g)) out.push('tutar-yazimi')
  const harita = haritayiOku(g)
  if (!harita) out.push('harita-okunamadi')
  else if (JSON.stringify(Object.keys(harita).sort()) !== JSON.stringify(Object.keys(BEKLENEN).sort())) out.push('harita-durumlari')
  else
    for (const [k, v] of Object.entries(BEKLENEN)) {
      if (JSON.stringify([...(harita[k] ?? [])].sort()) !== JSON.stringify([...v].sort())) out.push(`harita-satiri:${k}`)
    }
  const grants = temiz.match(/\bgrant\b[^;]*;/gi) ?? []
  const revokes = temiz.match(/\brevoke\b[^;]*;/gi) ?? []
  if (grants.length !== 1 || !/^grant execute on function public\.iade_gecis\([^)]*\) to authenticated;$/i.test(grants[0]?.trim() ?? '')) out.push('grant')
  if (revokes.length !== 1 || !/from public, anon;$/i.test(revokes[0]?.trim() ?? '')) out.push('revoke')
  if (/create\s+trigger/i.test(temiz)) out.push('yeni-tetik')
  return out
}

describe('INV-PANEL-IADE-GECIS-1: iade durum geçişi (ALT-444 D3)', () => {
  it('migration bekçiden temiz geçer', () => {
    expect(ihlaller(sql)).toEqual([])
  })

  it('imza sabit ve yalnız authenticated çağırır', () => {
    expect(govde.includes(`revoke all on function public.${IMZA} from public, anon;`)).toBe(true)
    expect(govde.includes(`grant execute on function public.${IMZA} to authenticated;`)).toBe(true)
  })

  it('geçiş haritası yalnız ileri: received -> refunded yok, son durumlardan çıkış yok', () => {
    const harita = haritayiOku(govde)
    expect(harita).toEqual(BEKLENEN)
    expect(harita?.received).toEqual([])
  })

  describe('sabotaj: aynı ihlaller() işlevi bozulmuş metinde kırmızı verir', () => {
    it('received -> refunded eklenirse', () => {
      expect(ihlaller(sql.replace('"received":   []', '"received":   ["refunded"]')).length).toBeGreaterThan(0)
    })
    it('geri geçiş (in_transit -> approved) eklenirse', () => {
      expect(ihlaller(sql.replace('"in_transit": ["received", "cancelled"]', '"in_transit": ["received", "cancelled", "approved"]')).length).toBeGreaterThan(0)
    })
    it('son durumdan çıkış (cancelled -> approved) eklenirse', () => {
      expect(ihlaller(sql.replace('"cancelled":  []', '"cancelled":  ["approved"]')).length).toBeGreaterThan(0)
    })
    it('yönetici kapısı silinirse', () => {
      expect(ihlaller(sql.replace('if v_kiraci is null then', 'if false then')).length).toBeGreaterThan(0)
    })
    it('completed_at yazılırsa', () => {
      expect(ihlaller(sql.replace('set status = p_hedef,', 'set status = p_hedef, completed_at = now(),')).length).toBeGreaterThan(0)
    })
    it('anon revoke eksilirse', () => {
      expect(ihlaller(sql.replace(/from public, anon;/, 'from public;')).length).toBeGreaterThan(0)
    })
    it("denetim insert'ü düşerse", () => {
      expect(ihlaller(sql.replace('insert into public.admin_audit_log', 'select 1 /* x */, public.admin_audit_log')).length).toBeGreaterThan(0)
    })
    it('iade tablosuna tetik eklenirse', () => {
      expect(ihlaller(`${sql}\ncreate trigger t after update on public.venthub_returns for each row execute function public.denetim_izi_yaz();`).length).toBeGreaterThan(0)
    })
  })

  it('geri alma işlevi düşürür, iade tablosuna dokunmaz', () => {
    const g = yorumsuz(geri)
    expect(g.includes(`drop function if exists public.${IMZA};`)).toBe(true)
    expect(/drop table|alter table|delete from|truncate/i.test(g)).toBe(false)
  })
})
