// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-ALT409-IADE-KOLON-1 · ALT-409 PR-1 migration'ının (venthub_returns kolon yetkisi + view_admin_returns) METİN değişmezleri (veritabanı gerektirmez).
 * Davranış (müşteri iki kolonu okuyamaz, yönetici görünümden okur, ikinci kiracının yöneticisi 0 satır, anon yok, security_barrier sızdırmaz, geri alma ve yeniden ileri)
 * yerel PostgreSQL 17 gölge sınamasında ölçüldü; bu dosya "kiracı süzgeci düştü", "is_admin_user kapısı düştü", "security_barrier kapandı", "tablo SELECT geri geldi"
 * sabotajlarını CI'da kırmızıya çevirir. Emsal: db-view-grant-hygiene.test.ts.
 */
const KOK = path.resolve(__dirname, '../../..')
const AD = '20261224180000_iade_kolon_yetki_daraltma'
const MIGRASYON = path.join(KOK, `supabase/migrations/${AD}.sql`)
const GERI_ALMA = path.join(KOK, `scripts/db/geri-alma/${AD}.geri-al.sql`)

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')
const kodMetni = (sql: string): string => sql.replace(/--[^\n]*/g, '')
const bosluksuz = (s: string): string => s.replace(/\s+/g, ' ')

const KOD = kodMetni(lf(MIGRASYON))
const GERI = kodMetni(lf(GERI_ALMA))
const MUSTERI_KOLONLARI = ['id', 'user_id', 'order_id', 'status', 'reason', 'description', 'requested_at', 'approved_at', 'processed_at', 'completed_at', 'created_at', 'updated_at', 'tenant_id']

describe('INV-ALT409-IADE-KOLON-1 · migration', () => {
  it('14 haneli damga, geri alma aynı damgayla var, zaman aşımları begin öncesinde', () => {
    expect(fs.existsSync(MIGRASYON)).toBe(true)
    expect(fs.existsSync(GERI_ALMA)).toBe(true)
    expect(KOD).toMatch(/set lock_timeout = '5s';\s*set statement_timeout = '60s';\s*begin;/)
    expect((KOD.match(/^\s*commit;/gm) ?? []).length).toBe(1)
    expect(KOD).toContain('$guard$')
  })

  it('tablo: authenticated tablo düzeyi SELECT kaldırılır; kolon düzeyi SELECT yalnız yönetici dışı 13 kolon; admin_notes ve refund_amount YOK', () => {
    expect(KOD).toContain('revoke select on table public.venthub_returns from authenticated;')
    const m = /grant select \(([^)]*)\)\s*on table public\.venthub_returns to authenticated;/.exec(bosluksuz(KOD))
    expect(m).not.toBeNull()
    const kolonlar = (m?.[1] ?? '').split(',').map((k) => k.trim())
    expect(kolonlar.sort()).toEqual([...MUSTERI_KOLONLARI].sort())
    expect(kolonlar).not.toContain('admin_notes')
    expect(kolonlar).not.toContain('refund_amount')
    expect(KOD).not.toMatch(/grant select on table public\.venthub_returns/i)
    expect(KOD).not.toMatch(/\bto anon\b/i)
  })

  it('görünüm: kiracı süzgeci ve yönetici kapısı İÇERİDE, kiracı eşleşmeli birleşim', () => {
    const gorunum = bosluksuz(KOD.slice(KOD.indexOf('create or replace view'), KOD.indexOf('alter view')))
    expect(gorunum).toContain('where r.tenant_id = public.jwt_tenant_id() and (select public.is_admin_user())')
    expect(gorunum).toContain('left join public.venthub_orders o on o.id = r.order_id and o.tenant_id = r.tenant_id')
    expect(gorunum).toContain('r.admin_notes')
    expect(gorunum).toContain('r.refund_amount')
    expect(gorunum).not.toMatch(/\br\.\*/)
  })

  it('görünüm seçenekleri: security_invoker=false VE security_barrier=true birlikte', () => {
    expect(bosluksuz(KOD)).toContain('alter view public.view_admin_returns set (security_invoker = false, security_barrier = true);')
    expect(KOD).toMatch(/'security_barrier=true' = any \(v_secenek\)/)
    expect(KOD).toMatch(/'security_invoker=false' = any \(v_secenek\)/)
  })

  it('görünüm yetkisi: önce hepsi kaldırılır (CREATE sonrası), sonra yalnız authenticated ve service_role SELECT; anon ve PUBLIC yok', () => {
    const olustur = KOD.indexOf('create or replace view')
    const revoke = KOD.indexOf('revoke all on public.view_admin_returns from public, anon, authenticated, service_role;')
    const grant = KOD.indexOf('grant select on public.view_admin_returns to authenticated, service_role;')
    expect(olustur).toBeGreaterThan(0)
    expect(revoke).toBeGreaterThan(olustur)
    expect(grant).toBeGreaterThan(revoke)
    expect(KOD).toMatch(/has_table_privilege\('anon', 'public\.view_admin_returns', 'select'\)/)
  })

  it('doğrulama bloğu: yönetici kolonları, tablo SELECT, görünüm seçenekleri ve anon okuması denetlenir', () => {
    for (const parca of ["'admin_notes', 'select'", "'refund_amount', 'select'", "has_table_privilege('authenticated', 'public.venthub_returns', 'select')", 'ALT-409 guard']) {
      expect(KOD).toContain(parca)
    }
  })

  it('neden listesi CHECK ve yönetici yazımı bu migration kapsamında DEĞİL', () => {
    expect(KOD).not.toMatch(/add constraint/i)
    expect(KOD).not.toMatch(/\bgrant\s+(insert|update|delete)\b/i)
    expect(KOD).not.toMatch(/create (or replace )?function/i)
  })

  it('görünümü tanımlayan SON migration bu dosyadır (sonradan WHERE\'siz yeniden yazılırsa kiracı ve yönetici kapısı düşer: kapı artık yalnız görünümün WHERE\'idir)', () => {
    const dizin = path.join(KOK, 'supabase/migrations')
    const tanimlayanlar = fs
      .readdirSync(dizin)
      .filter((a) => a.endsWith('.sql'))
      .filter((a) => /create\s+(or\s+replace\s+)?view\s+(public\.)?view_admin_returns\b/i.test(kodMetni(lf(path.join(dizin, a)))))
      .sort()
    expect(tanimlayanlar.length).toBeGreaterThan(0)
    const son = tanimlayanlar[tanimlayanlar.length - 1]
    expect(son, 'view_admin_returns daha sonra yeniden tanımlandı: yeni tanım kiracı + is_admin_user() + security_barrier korumalı ve bu bekçi o dosyaya güncellenmeli').toBe(`${AD}.sql`)
  })
})

describe('INV-ALT409-IADE-KOLON-1 · geri alma', () => {
  it('tablo SELECT geri verilir, görünüm eski seçeneğe döner, anon yok, guard var', () => {
    expect(GERI).toContain('grant select on table public.venthub_returns to authenticated;')
    expect(bosluksuz(GERI)).toContain('alter view public.view_admin_returns set (security_invoker = true);')
    expect(GERI).toContain('alter view public.view_admin_returns reset (security_barrier);')
    expect(GERI).toContain('revoke all on public.view_admin_returns from public, anon, authenticated, service_role;')
    expect(GERI).toContain('grant select on public.view_admin_returns to authenticated, service_role;')
    expect(GERI).toContain('$guard$')
    expect(GERI).toMatch(/set lock_timeout = '5s';\s*set statement_timeout = '60s';\s*begin;/)
  })
})
