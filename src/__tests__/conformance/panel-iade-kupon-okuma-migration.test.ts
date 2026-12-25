import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

// ALT-442 A1: panel iade ve kupon geçmişi okuma işlevleri migration'ının metin bekçisi
// (davranış sınaması: scripts/db/alt442a-golge-sinama.sql).
const ADI = '20261225110000_panel_iade_kupon_okuma'
const kok = process.cwd()
const sql = fs.readFileSync(path.join(kok, 'supabase/migrations', `${ADI}.sql`), 'utf8')
const geri = fs.readFileSync(path.join(kok, 'scripts/db/geri-alma', `${ADI}.geri-al.sql`), 'utf8')
const yorumsuz = (s: string) => s.replace(/--.*$/gm, '')
const govde = yorumsuz(sql)

const ISLEVLER = [
  'admin_iade_listesi(text, integer, integer)',
  'admin_iade_detay(uuid)',
  'admin_kupon_gecmisi(text, integer, integer)',
]

describe('INV-PANEL-IADE-KUPON-1: iade ve kupon geçmişi okuma işlevleri (ALT-442 A1)', () => {
  it('üç işlev de SECURITY DEFINER, boş search_path, kiracıyı canlı profilden alır', () => {
    expect((govde.match(/security definer/gi) ?? []).length).toBe(3)
    expect((govde.match(/set search_path = ''/gi) ?? []).length).toBe(3)
    expect((govde.match(/public\.panel_yonetici_kiracisi\(\)/g) ?? []).length).toBe(3)
    expect((govde.match(/errcode = '42501'/g) ?? []).length).toBe(3)
  })

  it('kiracı istemciden alınmaz: işlevlerde tenant parametresi yok', () => {
    expect(/p_tenant/i.test(govde)).toBe(false)
  })

  it('anon ve PUBLIC kapalı, yalnız authenticated açık', () => {
    for (const f of ISLEVLER) {
      const e = f.replace(/[()]/g, '\\$&')
      expect(new RegExp(`revoke all on function public\\.${e} from public, anon;`, 'i').test(govde), f).toBe(true)
      expect(new RegExp(`grant execute on function public\\.${e} to authenticated;`, 'i').test(govde), f).toBe(true)
    }
  })

  it('iade tablosuna kolon izni AÇILMAZ (müşteri kendi iadesinin iç notunu okurdu)', () => {
    expect(/grant\s+select\s*\(/i.test(govde)).toBe(false)
    expect(/grant\s+select\s+on\s+(table\s+)?public\.venthub_returns/i.test(govde)).toBe(false)
  })

  it('kupon geçmişi yalnız coupons denetim satırlarını döner', () => {
    expect(/a\.table_name = 'coupons'/.test(govde)).toBe(true)
  })

  // Her işlev gövdesi ayrı ayrı: yönetici kapısı (null → 42501) ve kiracı süzgeci SİLİNİRSE test kırmızı olmalı.
  const gövdeler = govde.split(/create or replace function /i).slice(1)
  const kapiVarMi = (g: string) => /if v_kiraci is null then\s+raise exception 'yetkisiz' using errcode = '42501';\s+end if;/.test(g)
  const kiraciSuzgeciVarMi = (g: string) => /\b[ra]\.tenant_id = v_kiraci/.test(g)

  it('her işlevde yönetici kapısı ve kiracı süzgeci ayrı ayrı var', () => {
    expect(gövdeler.length).toBe(3)
    for (const g of gövdeler) {
      expect(kapiVarMi(g), g.slice(0, 40)).toBe(true)
      expect(kiraciSuzgeciVarMi(g), g.slice(0, 40)).toBe(true)
    }
  })

  it('izin kümesi tam: yalnız üç grant execute, hiçbiri anon/public/service_role/tablo grant\'i değil', () => {
    const grants = govde.match(/\bgrant\b[^;]*;/gi) ?? []
    expect(grants.length).toBe(3)
    for (const g of grants) expect(/^grant execute on function public\.admin_(iade_listesi|iade_detay|kupon_gecmisi)\([^)]*\) to authenticated;$/i.test(g.trim()), g).toBe(true)
  })

  it('kupon geçmişi yalnız panelin yazdığı anahtarları döner', () => {
    expect(/v_izinli constant text\[\] := array\['code', 'type', 'value', 'is_active', 'ids'\]/.test(govde)).toBe(true)
  })

  describe('sabotaj: kapı ve süzgeç bozulursa bekçi yakalar', () => {
    it('null kapısı if false olursa', () => {
      expect(kapiVarMi(gövdeler[0].replace('if v_kiraci is null then', 'if false then'))).toBe(false)
    })
    it('kiracı süzgeci silinirse', () => {
      expect(kiraciSuzgeciVarMi(gövdeler[1].replace(/and r\.tenant_id = v_kiraci/, ''))).toBe(false)
    })
  })

  it('geri alma üç işlevi düşürür, tabloya dokunmaz', () => {
    const g = yorumsuz(geri)
    for (const f of ISLEVLER) expect(g.includes(`drop function if exists public.${f};`), f).toBe(true)
    expect(/drop table|alter table|delete from/i.test(g)).toBe(false)
  })
})
