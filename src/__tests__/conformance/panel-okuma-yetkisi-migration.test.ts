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

  it('politika listesi hem migration hem geri almada aynı 11 tablo', () => {
    for (const t of TABLOLAR) {
      expect(MIG).toContain(`'${t}'`)
      expect(GERI).toContain(`'${t}'`)
    }
  })

  it('yönetici politikası: yalnız select, yalnız authenticated, is_admin_user + erp_kiracim (jwt_tenant_id KULLANILMAZ)', () => {
    expect(MIG).toMatch(/for select to authenticated using \(public\.is_admin_user\(\) and tenant_id = \(select public\.erp_kiracim\(\)\)\)/)
    expect(MIG).not.toMatch(/jwt_tenant_id/)
    expect(MIG).not.toMatch(/for (insert|update|delete|all)\b/)
    expect(MIG).not.toMatch(/to anon/)
  })

  it('fiyat/liste/stok: yalnız authenticated SELECT; anon ve yazma yetkisi verilmez', () => {
    for (const t of ['katalog_model_fiyat', 'katalog_fiyat_listesi', 'katalog_model_stok']) {
      expect(MIG).toContain(`grant select on table public.${t} to authenticated;`)
      expect(GERI).toContain(`revoke select on table public.${t} from authenticated;`)
    }
    expect(MIG).not.toMatch(/grant (insert|update|delete|all)/)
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
    expect(MIG).toMatch(/else null/)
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
    expect(GERI).toContain("t || '_okuma_yonetici'")
    expect(GERI).not.toContain('okuma_yayinda')
    expect(MIG).not.toContain('okuma_yayinda')
  })
})
