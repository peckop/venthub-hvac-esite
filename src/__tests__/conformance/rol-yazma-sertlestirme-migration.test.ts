import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

// ALT-445: rol yazma sertleştirme migration'ının metin bekçisi (davranış: scripts/db/alt445-golge-sinama.sql, 30 sınama).
const ADI = '20261225170000_rol_yazma_sertlestirme'
const kok = process.cwd()
// Windows çalışma kopyasında satır sonu CRLF olabilir; desenler LF varsayar.
const sql = fs.readFileSync(path.join(kok, 'supabase/migrations', `${ADI}.sql`), 'utf8').replace(/\r/g, '')
const geri = fs.readFileSync(path.join(kok, 'scripts/db/geri-alma', `${ADI}.geri-al.sql`), 'utf8').replace(/\r/g, '')
const yorumsuz = (s: string) => s.replace(/--.*$/gm, '')

// Kullanıcının düzenleyebildiği metaveri kaynakları (yetki kararında YASAK).
const KULLANICI_METAVERISI = /user_meta/i
const JETON_OKUMA = /auth\.jwt\(\)|app_metadata|user_meta/i

const parcala = (s: string) => s.split(/create or replace function /i).slice(1)
const islev = (metin: string, ad: string): string | null => parcala(metin).find((g) => g.startsWith(`public.${ad}(`)) ?? null

// Tek sınama işlevi: sabotaj testleri de AYNI işlevi kullanır.
function ihlaller(metin: string): string[] {
  const out: string[] = []
  const temiz = yorumsuz(metin)

  // 1) is_admin_user: karar canlı profilden; jeton claim'i okunmaz.
  const admin = islev(temiz, 'is_admin_user')
  if (!admin) out.push('is-admin-user-yok')
  else {
    if (!/public\.panel_yonetici_kiracisi\(\)\s*=\s*public\.jwt_tenant_id\(\)/.test(admin)) out.push('canli-profil-karari')
    if (JETON_OKUMA.test(admin)) out.push('jeton-claim-okuma')
    if (!/auth\.uid\(\) is null then\s+return false;/.test(admin)) out.push('oturumsuz-false')
    if (!/auth\.role\(\) = 'service_role' then\s+return true;/.test(admin)) out.push('service-role-true')
  }

  // 1b) is_admin_claim ikinci karar mercii olmaz: is_admin_user'a bağlı.
  const claim = islev(temiz, 'is_admin_claim')
  if (!claim || !/public\.is_admin_user\(\)/.test(claim) || JETON_OKUMA.test(claim)) out.push('is-admin-claim-bagli-degil')

  // 2) Çıplak is_admin_user() çağrısı yok: her geçiş (select ...) sarmalı içinde (satır başına değil sorgu başına).
  for (const m of temiz.matchAll(/(.{0,10})\bis_admin_user\(\)/g)) {
    const once = m[1] ?? ''
    if (/public\.$/.test(once)) continue // şema-nitelikli işlev tanımı/çağrısı (politika sarmalı değil)
    if (!/\(select\s*$/.test(once)) out.push('ciplak-is-admin-user')
  }
  // Politikalar jeton tabanlı is_admin_claim'e geri dönmez (tanım dışında).
  if (/\bis_admin_claim\(\)/.test(temiz.replace(/create or replace function public\.is_admin_claim\(\)/i, ''))) out.push('politikada-is-admin-claim')

  // 3) Doğrudan yazma yolu kapalı.
  if (!/revoke insert, update, delete on public\.user_profiles from anon, authenticated;/.test(temiz)) out.push('istemci-yazma-revoke')
  if (!/revoke truncate on public\.user_profiles from service_role;/.test(temiz)) out.push('truncate-revoke')
  if (/grant\b[^;]*\bon public\.user_profiles\b[^;]*\bto (anon|authenticated|public)\b/i.test(temiz)) out.push('user-profiles-grant')

  // 4) enforce_role_change: kimlik değişmez; aktör canlı profilden, yönetici değilse 'not authorized'.
  const rol = islev(temiz, 'enforce_role_change')
  if (!rol) out.push('enforce-role-change-yok')
  else {
    if (!/new\.id is distinct from old\.id then\s+raise exception/.test(rol)) out.push('kimlik-degismez')
    if (!/select role into aktor from public\.user_profiles where id = auth\.uid\(\);/.test(rol)) out.push('aktor-canli-profil')
    if (!/aktor is null or aktor not in \('admin', 'super_admin'\) then\s+raise exception 'not authorized'/.test(rol)) out.push('aktor-yonetici-kapisi')
    if (!/son super_admin dusurulemez/.test(rol)) out.push('son-super-admin')
    if (!/only super_admin can grant super_admin/.test(rol)) out.push('super-admin-yukseltme')
    if (!/only super_admin can change a super_admin role/.test(rol)) out.push('super-admin-satiri')
    if (!/not authorized to change own role/.test(rol)) out.push('kendi-rolu')
    if (!/insert into public\.admin_audit_log/.test(rol)) out.push('rol-denetim-satiri')
    if (!/security definer/i.test(rol) || !/set search_path to 'pg_catalog', 'public'/.test(rol)) out.push('rol-definer-yol')
    if (KULLANICI_METAVERISI.test(rol)) out.push('kullanici-metaverisi')
  }

  // 5) Silme koruması: BEFORE DELETE tetiği, yönetici kapısı, son super_admin, aynı danışma kilidi, iz.
  const silme = islev(temiz, 'user_profiles_silme_korumasi')
  if (!silme) out.push('silme-islevi-yok')
  else {
    if (!/security definer/i.test(silme) || !/set search_path to 'pg_catalog', 'public'/.test(silme)) out.push('silme-definer-yol')
    if (!/aktor is null or aktor not in \('admin', 'super_admin'\) then\s+raise exception 'not authorized'/.test(silme)) out.push('silme-yonetici-kapisi')
    if (!/only super_admin can delete a super_admin/.test(silme)) out.push('silme-super-admin-yetkisi')
    if (!/son super_admin silinemez/.test(silme)) out.push('silme-son-super-admin')
    if (!/hashtextextended\('user_profiles:super_admin_sayisi', 0\)/.test(silme)) out.push('silme-ortak-kilit')
    if (!/'role_delete'/.test(silme)) out.push('silme-iz')
    if (!/return old;/.test(silme)) out.push('silme-return-old')
  }
  if (!/create trigger trg_user_profiles_silme_korumasi\s+before delete on public\.user_profiles\s+for each row execute function public\.user_profiles_silme_korumasi\(\);/.test(temiz)) out.push('silme-tetigi')
  if (!/revoke all on function public\.user_profiles_silme_korumasi\(\) from public, anon, authenticated;/.test(temiz)) out.push('silme-revoke')

  // 6) set_user_admin_role: çağıran kapısı, hedef kiracı iki yönlü, düz UPDATE, yalnız service_role INSERT.
  const atama = islev(temiz, 'set_user_admin_role')
  if (!atama) out.push('set-user-admin-role-yok')
  else {
    if (!/security definer/i.test(atama) || !/set search_path to 'pg_catalog', 'public'/.test(atama)) out.push('atama-definer-yol')
    if (!/up\.role in \('super_admin', 'admin'\)/.test(atama)) out.push('atama-cagiran-kapisi')
    if (!/v_hedef_tenant is distinct from public\.jwt_tenant_id\(\)/.test(atama) || !/v_hedef_tenant is distinct from public\.panel_yonetici_kiracisi\(\)/.test(atama)) out.push('atama-kiraci-kapisi')
    if (/on conflict \(id\) do update/i.test(atama)) out.push('atama-cift-denetim')
    if (!/update public\.user_profiles up\s+set role = new_role/.test(atama)) out.push('atama-duz-update')
    if (!/if coalesce\(auth\.role\(\), ''\) <> 'service_role' then\s+raise exception 'not authorized';\s+end if;\s+insert into public\.user_profiles/.test(atama)) out.push('atama-insert-yalniz-service-role')
  }

  if (KULLANICI_METAVERISI.test(temiz)) out.push('kullanici-metaverisi-genel')
  return out
}

describe('INV-ROL-YAZMA-1: yönetici yetkisi canlı profilden, rol yazma yüzeyi dar (ALT-445)', () => {
  it('migration bekçiden temiz geçer', () => {
    expect(ihlaller(sql)).toEqual([])
  })

  it('tek işlemde koşar ve kilit zaman aşımı koyar', () => {
    const g = yorumsuz(sql)
    expect(/set lock_timeout = '5s';/.test(g)).toBe(true)
    expect(/^\s*begin;/m.test(g) && /^\s*commit;/m.test(g)).toBe(true)
  })

  describe('sabotaj: aynı ihlaller() işlevi bozulmuş metinde kırmızı verir', () => {
    it('is_admin_user jeton claim okursa', () => {
      const bozuk = sql.replace('return coalesce(public.panel_yonetici_kiracisi() = public.jwt_tenant_id(), false);', "return coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);")
      expect(bozuk).not.toBe(sql)
      expect(ihlaller(bozuk).length).toBeGreaterThan(0)
    })
    it('oturumsuz FALSE dönüşü düşerse', () => {
      const bozuk = sql.replace('if auth.uid() is null then\n    return false;', 'if auth.uid() is null then\n    return true;')
      expect(bozuk).not.toBe(sql)
      expect(ihlaller(bozuk).length).toBeGreaterThan(0)
    })
    it('politika çıplak is_admin_user() çağırırsa', () => {
      const bozuk = sql.replace('using ((select is_admin_user()));', 'using (is_admin_user());')
      expect(bozuk).not.toBe(sql)
      expect(ihlaller(bozuk).length).toBeGreaterThan(0)
    })
    it('politika is_admin_claim kullanırsa', () => {
      const bozuk = sql.replace('using ((tenant_id = jwt_tenant_id()) and (select is_admin_user()));\n\n-- ─── 3)', 'using ((tenant_id = jwt_tenant_id()) and is_admin_claim());\n\n-- ─── 3)')
      expect(bozuk).not.toBe(sql)
      expect(ihlaller(bozuk).length).toBeGreaterThan(0)
    })
    it('istemci yazma revoke düşerse', () => {
      const bozuk = sql.replace('revoke insert, update, delete on public.user_profiles from anon, authenticated;', 'select 1;')
      expect(bozuk).not.toBe(sql)
      expect(ihlaller(bozuk).length).toBeGreaterThan(0)
    })
    it('truncate revoke düşerse', () => {
      const bozuk = sql.replace('revoke truncate on public.user_profiles from service_role;', 'select 1;')
      expect(bozuk).not.toBe(sql)
      expect(ihlaller(bozuk).length).toBeGreaterThan(0)
    })
    it('authenticated yeniden yazma grant alırsa', () => {
      expect(ihlaller(`${sql}\ngrant update on public.user_profiles to authenticated;`).length).toBeGreaterThan(0)
    })
    it('kimlik değişimi kapısı düşerse', () => {
      const bozuk = sql.replace("raise exception 'profile id cannot change';", 'null;')
      expect(bozuk).not.toBe(sql)
      expect(ihlaller(bozuk).length).toBeGreaterThan(0)
    })
    it('aktör yönetici kapısı düşerse (enforce_role_change)', () => {
      const bozuk = sql.replace("if aktor is null or aktor not in ('admin', 'super_admin') then\n    raise exception 'not authorized';\n  end if;\n\n  -- Kendi", "if false then\n    raise exception 'not authorized';\n  end if;\n\n  -- Kendi")
      expect(bozuk).not.toBe(sql)
      expect(ihlaller(bozuk).length).toBeGreaterThan(0)
    })
    it('silme tetiği düşerse', () => {
      const bozuk = sql.replace('before delete on public.user_profiles', 'before update on public.user_profiles')
      expect(bozuk).not.toBe(sql)
      expect(ihlaller(bozuk).length).toBeGreaterThan(0)
    })
    it('silmede son super_admin koruması düşerse', () => {
      const bozuk = sql.replace('son super_admin silinemez (en az bir super_admin kalmali)', 'x')
      expect(bozuk).not.toBe(sql)
      expect(ihlaller(bozuk).length).toBeGreaterThan(0)
    })
    it('silmede ortak danışma kilidi düşerse', () => {
      const bozuk = sql.replace("    perform pg_advisory_xact_lock(hashtextextended('user_profiles:super_admin_sayisi', 0));\n    if oturumlu then", '    if oturumlu then')
      expect(bozuk).not.toBe(sql)
      expect(ihlaller(bozuk).length).toBeGreaterThan(0)
    })
    it('silme izi düşerse', () => {
      const bozuk = sql.replace("'role_delete'", "'x'")
      expect(bozuk).not.toBe(sql)
      expect(ihlaller(bozuk).length).toBeGreaterThan(0)
    })
    it('set_user_admin_role çift denetime geri dönerse (ON CONFLICT DO UPDATE)', () => {
      const bozuk = sql.replace('on conflict (id) do nothing;', 'on conflict (id) do update set role = excluded.role;')
      expect(bozuk).not.toBe(sql)
      expect(ihlaller(bozuk).length).toBeGreaterThan(0)
    })
    it('set_user_admin_role hedef kiracı canlı eşleşmesi düşerse', () => {
      const bozuk = sql.replace('\n       or v_hedef_tenant is distinct from public.panel_yonetici_kiracisi()', '')
      expect(bozuk).not.toBe(sql)
      expect(ihlaller(bozuk).length).toBeGreaterThan(0)
    })
    it('set_user_admin_role oturumlu aktöre INSERT açarsa', () => {
      const bozuk = sql.replace("if coalesce(auth.role(), '') <> 'service_role' then\n      raise exception 'not authorized';\n    end if;\n    insert into", 'insert into')
      expect(bozuk).not.toBe(sql)
      expect(ihlaller(bozuk).length).toBeGreaterThan(0)
    })
    it('kullanıcı metaverisi okunursa', () => {
      expect(ihlaller(`${sql}\ncreate or replace function public.x() returns text language sql as $$ select auth.jwt() -> 'user_metadata' ->> 'role' $$;`).length).toBeGreaterThan(0)
    })
  })

  it('geri alma eski gövdeleri ve yetkileri geri kurar, tetiği ve işlevi düşürür', () => {
    const g = yorumsuz(geri)
    expect(/drop trigger if exists trg_user_profiles_silme_korumasi on public\.user_profiles;/i.test(g)).toBe(true)
    expect(/drop function if exists public\.user_profiles_silme_korumasi\(\);/i.test(g)).toBe(true)
    expect(/create or replace function public\.is_admin_user\(\)/i.test(g)).toBe(true)
    expect(/create or replace function public\.set_user_admin_role\(/i.test(g)).toBe(true)
    expect(/grant [^;]*on public\.user_profiles to/i.test(g)).toBe(true)
    expect(/drop table|delete from|truncate table/i.test(g)).toBe(false)
  })
})
