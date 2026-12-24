// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-ALT430-PANEL-OKUMA-1 · ALT-430 (M0b panel okuma yetkisi) migration'ının METİN değişmezleri (veritabanı gerektirmez).
 * Davranış kanıtı (reddeden + geçiren 35 satır) `scripts/db/alt430-golge-sinama.sql`'dedir ve yerel PG17 gölgesinde koşar; bu dosya o davranışın
 * dayandığı metin bağlarını sabitler. Metin eşlemesi semantik kanıt DEĞİLDİR: kural gelen kapıyı gevşeten bir düzenleme önce gölge sınamasında kırılmalıdır.
 */

const KOK = path.resolve(__dirname, '../../..')
const DAMGA = '20261224220000'
const AD = `${DAMGA}_panel_okuma_yetkisi`
const MIGRASYON = path.join(KOK, `supabase/migrations/${AD}.sql`)
const GERI_ALMA = path.join(KOK, `scripts/db/geri-alma/${AD}.geri-al.sql`)

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')
const kod = (sql: string): string => sql.replace(/--[^\n]*/g, '')

const MIG = kod(lf(MIGRASYON))
const GERI = kod(lf(GERI_ALMA))

const TABLOLAR = [
  'katalog_model',
  'katalog_aile',
  'katalog_marka',
  'katalog_ozellik',
  'katalog_ozellik_grup',
  'katalog_ozellik_deger',
  'vitrin_ayari',
  'katalog_model_gorsel',
  'katalog_model_stok',
  'katalog_model_fiyat',
  'katalog_fiyat_listesi',
]

describe('INV-ALT430-PANEL-OKUMA-1 · migration dosyası', () => {
  it('geri alma dosyası aynı damgayla var ve damga tek', () => {
    expect(fs.existsSync(MIGRASYON)).toBe(true)
    expect(fs.existsSync(GERI_ALMA)).toBe(true)
    const ayni = fs.readdirSync(path.join(KOK, 'supabase/migrations')).filter((a) => a.startsWith(`${DAMGA}_`))
    expect(ayni).toEqual([`${AD}.sql`])
  })

  it('kalıp: zaman aşımları işlemden önce, tek begin/commit', () => {
    expect(MIG).toMatch(/set lock_timeout = '5s';\s*set statement_timeout = '60s';\s*begin;/)
    expect((MIG.match(/^\s*begin;/gm) ?? []).length).toBe(1)
    expect((MIG.match(/^\s*commit;/gm) ?? []).length).toBe(1)
  })

  it('yönetici politikası: 11 tablo, açık drop+create çifti (DO/format DEĞİL), yalnız select, yalnız authenticated, sarmalı is_admin_user + erp_kiracim (jwt_tenant_id KULLANILMAZ)', () => {
    expect(MIG).not.toMatch(/\bdo \$/) // politikalar DO döngüsüyle değil açık yazılır (güvenlik okuması O2); dinamik SQL yalnız liste RPC'sinde
    for (const t of TABLOLAR) {
      expect(MIG).toContain(`drop policy if exists ${t}_okuma_yonetici on public.${t};`)
      expect(MIG).toContain(
        `create policy ${t}_okuma_yonetici on public.${t} for select to authenticated using ((select public.is_admin_user()) and tenant_id = (select public.panel_yonetici_kiracisi()));`,
      )
      expect(GERI).toContain(`drop policy if exists ${t}_okuma_yonetici on public.${t};`)
    }
    expect((MIG.match(/create policy /g) ?? []).length).toBe(11)
    // Bayat rol: kiracı canlı profil rolünden gelir (jeton claim'i tek başına yetmez); erp_kiracim() politikada KULLANILMAZ
    expect(MIG).not.toMatch(/using \([^;]*erp_kiracim/)
    expect(MIG).toMatch(/create or replace function public\.panel_yonetici_kiracisi\(\)[\s\S]*?security definer\s+set search_path = ''[\s\S]*?up\.role in \('admin', 'super_admin'\)/)
    expect(MIG).toContain('revoke all on function public.panel_yonetici_kiracisi() from public, anon;')
    expect(GERI).toContain('drop function if exists public.panel_yonetici_kiracisi();')
    expect(MIG).not.toMatch(/jwt_tenant_id/)
    expect(MIG).not.toMatch(/for (insert|update|delete|all)\b/)
    expect(MIG).not.toMatch(/\bto anon\b/)
  })

  it('fiyat/liste/stok: kolon yetkisi yalnız authenticated SELECT, kaynak kolonu HARİÇ; tablo düzeyi grant ve yazma yok; geri alma tablo düzeyinde revoke eder', () => {
    const kolonGrantlari = [...MIG.matchAll(/grant select \(([^)]*)\)\s+on table public\.(\w+) to (\w+);/g)]
    expect(kolonGrantlari.map((m) => m[2]).sort()).toEqual(['katalog_fiyat_listesi', 'katalog_model_fiyat', 'katalog_model_stok'])
    for (const m of kolonGrantlari) {
      expect(m[3]).toBe('authenticated')
      expect(m[1]).not.toMatch(/\bkaynak\b/)
    }
    expect(MIG).not.toMatch(/grant select on table/)
    expect(MIG).not.toMatch(/grant (insert|update|delete|all)/)
    for (const t of ['katalog_model_fiyat', 'katalog_fiyat_listesi', 'katalog_model_stok']) {
      expect(GERI).toContain(`revoke select on table public.${t} from authenticated;`)
      expect(MIG).toMatch(new RegExp(`comment on table public\\.${t} is '`))
      expect(GERI).toMatch(new RegExp(`comment on table public\\.${t} is '`))
    }
  })

  it('RPC güvenliği: SECURITY DEFINER, boş search_path, katalog_yetki_coz kapısı, anon ve PUBLIC yok', () => {
    for (const f of ['katalog_panel_model_liste', 'katalog_panel_model_oku']) {
      const govde = MIG.slice(MIG.indexOf(`function public.${f}(`))
      const bitis = govde.indexOf('$fn$;')
      const parca = govde.slice(0, bitis === -1 ? undefined : bitis)
      expect(parca).toMatch(/security definer/)
      expect(parca).toMatch(/set search_path = ''/)
      expect(parca).toContain("perform public.katalog_yetki_coz(p_tenant, 'panel');")
      expect(MIG).toMatch(new RegExp(`revoke all on function public\\.${f}\\([^)]*\\) from public, anon;`))
      expect(MIG).toMatch(new RegExp(`grant execute on function public\\.${f}\\([^)]*\\) to authenticated, service_role;`))
    }
  })

  it('liste RPC: sıralama beyaz liste, arama parametre (sorgu metnine gömülmez), LIKE özel karakterleri kaçırılır', () => {
    expect(MIG).toMatch(/when 'ad' then 'm\.ad_tr'/)
    expect(MIG).toMatch(/when 'stok' then 'm\.stok_adedi'/) // s.* takma adı yalnız iç CTE'de var (güvenlik okuması E1)
    expect(MIG).toMatch(/else null/)
    expect(MIG).toMatch(/p_sayfa > 100000/)
    expect(MIG).toContain("replace(replace(replace(v_ara, '\\', '\\\\'), '%', '\\%'), '_', '\\_')")
    expect(MIG).toContain("ilike $2 escape '\\'")
    expect(MIG).not.toMatch(/format\([^)]*p_ara/)
  })

  it('gizli kolonlar tablo yetkisiyle açılmaz: kaynak/hiz_profili_kaynak/isi_egrisi_kaynak için grant yok, oku RPC to_jsonb döner', () => {
    expect(MIG).not.toMatch(/grant select \([^)]*kaynak/)
    expect(MIG).toContain('to_jsonb(m)')
  })

  it('geri alma: iki fonksiyon, üç grant ve 11 politika düşer; mevcut okuma_yayinda politikalarına dokunulmaz', () => {
    expect(GERI).toContain('drop function if exists public.katalog_panel_model_oku(uuid, uuid);')
    expect(GERI).toContain('drop function if exists public.katalog_panel_model_liste(')
    expect(GERI).not.toContain('okuma_yayinda')
    expect(MIG).not.toContain('okuma_yayinda')
  })
})
