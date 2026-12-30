// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-TEKLIF-SORUMLU-1 · STS-154: `20261229124600_teklif_sorumlu.sql` migration'ının METİN değişmezleri (veritabanı gerektirmez).
 * Davranış (kapı, kiracı, RLS, updated_at'e dokunmama, denetim) gerçek Postgres'te `teklif-sorumlu-pg.test.ts` ile ölçülür; bu dosya
 * "kapı düştü", "tablo yazma yetkisi açıldı", "tenant_id'ye varsayılan geldi", "teklif satırına yazıldı" sabotajlarını CI'da DB olmadan da kırmızıya çevirir.
 * Yorumlar sıyrılır ([^\r\n] ile, CRLF güvenli); dizge içindeki `--` bu migration'da yoktur.
 */
const KOK = path.resolve(__dirname, '../../..')
const AD = '20261229124600_teklif_sorumlu'
const MIGRASYON = path.join(KOK, `supabase/migrations/${AD}.sql`)
const GERI_ALMA = path.join(KOK, `scripts/db/geri-alma/${AD}.geri-al.sql`)

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')
const kodMetni = (sql: string): string => sql.replace(/--[^\r\n]*/g, '')
const bosluksuz = (s: string): string => s.replace(/\s+/g, ' ')

const HAM = lf(MIGRASYON)
const KOD = bosluksuz(kodMetni(HAM)).toLowerCase()
const GOVDE = /as \$f\$([\s\S]*?)\$f\$/.exec(bosluksuz(kodMetni(HAM)).toLowerCase())?.[1] ?? ''

describe('INV-TEKLIF-SORUMLU-1 · migration', () => {
  it('14 haneli damga, geri alma aynı damgayla var, zaman aşımları begin öncesinde, tek commit, kural 13 uyarısı başlıkta', () => {
    expect(AD).toMatch(/^\d{14}_/)
    expect(fs.existsSync(MIGRASYON)).toBe(true)
    expect(fs.existsSync(GERI_ALMA)).toBe(true)
    expect(kodMetni(HAM)).toMatch(/set lock_timeout = '5s';\s*set statement_timeout = '60s';\s*begin;/)
    expect((kodMetni(HAM).match(/^\s*commit;/gm) ?? []).length).toBe(1)
    expect(HAM).toContain('⚠ MIGRATION İÇERİR')
    expect(HAM).toMatch(/GERİ ALMA:/)
  })

  it('tablo: tenant_id NOT NULL ve DEFAULT YOK; bileşik yabancı anahtar (tenant_id, quote_id) → venthub_quotes(tenant_id, id) cascade; kullanıcı kolonları SET NULL', () => {
    const tablo = /create table if not exists public\.venthub_quote_assignments \(([\s\S]*?)\);/.exec(KOD)?.[1] ?? ''
    expect(tablo).not.toBe('')
    expect(tablo).toMatch(/tenant_id uuid not null,/)
    expect(tablo).not.toMatch(/tenant_id[^,]*default/)
    expect(tablo).toContain('primary key (quote_id)')
    expect(tablo).toContain('foreign key (tenant_id, quote_id) references public.venthub_quotes (tenant_id, id) on delete cascade')
    expect(tablo).toMatch(/user_id uuid null references auth\.users \(id\) on delete set null/)
    expect(tablo).toMatch(/atayan uuid null references auth\.users \(id\) on delete set null/)
  })

  it('RLS açık; authenticated yalnız SELECT; anon ve PUBLIC hiçbir şey; tek politika SELECT/authenticated ve kiracı (jwt + canlı profil) + ERP teklif alanı gor kapılı (müşteri kolu yok)', () => {
    expect(KOD).toContain('alter table public.venthub_quote_assignments enable row level security;')
    expect(KOD).toContain('revoke all on table public.venthub_quote_assignments from public, anon, authenticated;')
    expect(KOD).toContain('grant select on table public.venthub_quote_assignments to authenticated;')
    expect(KOD).not.toMatch(/grant (?!select on table public\.venthub_quote_assignments to authenticated)[^;]*on table public\.venthub_quote_assignments/)
    expect(KOD).toContain('revoke insert, update, delete, truncate on table public.venthub_quote_assignments from service_role;')
    expect(KOD).toContain('create index if not exists venthub_quote_assignments_user_idx on public.venthub_quote_assignments (user_id);')
    expect(KOD).toContain('create index if not exists venthub_quote_assignments_atayan_idx on public.venthub_quote_assignments (atayan);')
    // Bilinçli sınırlar başlıkta yazılı kalır (rol sonradan düşerse atama kalır; KVKK anonimleştirme bu tabloyu bilmez).
    expect(HAM).toMatch(/\(5\) Hedef rol YALNIZ atama anında doğrulanır/)
    expect(HAM).toMatch(/\(6\) KVKK anonimleştirme: anonymize_user_personal_data bu tabloyu bilmiyor/)
    const politikalar = KOD.match(/create policy [^;]*;/g) ?? []
    expect(politikalar).toHaveLength(1)
    expect(politikalar[0]).toContain('for select to authenticated')
    expect(politikalar[0]).toContain('tenant_id = (select public.jwt_tenant_id()) and tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_alan_k(\'teklif\', \'gor\'))')
    expect(politikalar[0]).not.toMatch(/is_admin_user|panel_yonetici_kiracisi/)
    expect(politikalar[0]).not.toMatch(/auth\.uid\(\)|user_id/)
  })

  it('işlev: SECURITY DEFINER, search_path boş, anon ve PUBLIC kapalı, authenticated açık (imza tipleriyle)', () => {
    expect(KOD).toMatch(/create or replace function public\.quote_sorumlu_ata\(p_quote uuid, p_user uuid\) returns jsonb language plpgsql volatile security definer set search_path = ''/)
    expect(KOD).toContain('revoke all on function public.quote_sorumlu_ata(uuid, uuid) from public, anon, service_role;')
    expect(KOD).toContain('grant execute on function public.quote_sorumlu_ata(uuid, uuid) to authenticated;')
    expect(KOD).not.toMatch(/grant execute on function public\.quote_sorumlu_ata\(uuid, uuid\) to anon/)
  })

  it('işlev kapısı: kiracı canlı profilden (erp_kiracim) ve erp_yetki_alan_k(teklif, degistir); yönetici şartı yok; kiracı parametresi yok; gövdede yalnız nitelikli adlar', () => {
    expect(GOVDE).toContain('v_kiraci uuid := public.erp_kiracim()')
    expect(GOVDE).toMatch(/if v_aktor is null or v_kiraci is null or not coalesce\(public\.erp_yetki_alan_k\('teklif', 'degistir'\), false\) then raise exception 'yetkisiz' using errcode = '42501'/)
    expect(GOVDE).not.toMatch(/is_admin_user|panel_yonetici_kiracisi/)
    expect(KOD).not.toMatch(/(?<![a-z])p_(?:tenant|kiraci)/)
    // Çıplak tablo adı yok: from/into/update/delete sonrası her ad `public.` ile başlar (search_path boş).
    for (const m of GOVDE.matchAll(/\b(?:from|join|update|into) ([a-z_][a-z0-9_.]*)/g)) {
      const ad = m[1] ?? ''
      // Değişkenler (v_, p_), `is distinct from p_user` karşılaştırması ve `do update set` ifadesi tablo adı değildir.
      if (ad.startsWith('v_') || ad.startsWith('p_') || ad === 'set') continue
      expect(ad.startsWith('public.'), `nitelikSiz ad: ${ad}`).toBe(true)
    }
  })

  it('işlev teklif satırına YAZMAZ (updated_at hareket etmez): yalnız kilit; hedef personel rolleri müşteri rolünü içermez; kiracı hedefte de şart', () => {
    expect(GOVDE).not.toMatch(/update public\.venthub_quotes|insert into public\.venthub_quotes|delete from public\.venthub_quotes/)
    expect(GOVDE).toContain('for no key update')
    expect(GOVDE).toContain("up.role in ('super_admin', 'admin', 'moderator', 'warehouse', 'sales', 'viewer')")
    expect(GOVDE).not.toMatch(/up\.role in \([^)]*'user'/)
    expect(GOVDE).toContain('up.tenant_id = v_kiraci')
    expect(GOVDE).toContain("errcode = 'p0422'")
    expect(GOVDE).toContain("errcode = 'p0002'")
  })

  it('denetim: tenant_id AÇIK, tablo adı ve satır anahtarı sabit; before/after yalnız user_id; e-posta/ad yok; cagiran_kaynak yazılmaz', () => {
    const ekle = /insert into public\.admin_audit_log \(([^)]*)\) values \(([\s\S]*?)\);\s*return/.exec(GOVDE)
    expect(ekle).not.toBeNull()
    expect(ekle?.[1]).toBe('actor, table_name, row_pk, action, before, after, comment, tenant_id')
    expect(ekle?.[2]).toContain("'venthub_quote_assignments'")
    expect(ekle?.[2]).toContain("'quote_unassign'")
    expect(ekle?.[2]).toContain("'quote_assign'")
    expect(ekle?.[2]).toMatch(/v_kiraci\)?$/)
    expect(ekle?.[2]).toContain("jsonb_build_object('user_id', v_eski), jsonb_build_object('user_id', p_user)")
    expect(ekle?.[2]).not.toMatch(/email|full_name|contact_/)
    expect(KOD).not.toContain('cagiran_kaynak')
  })

  it('geri alma yalnız işlevi ve tabloyu düşürür; denetim satırlarına dokunmaz', () => {
    const geri = bosluksuz(kodMetni(lf(GERI_ALMA))).toLowerCase()
    expect(geri).toContain('drop function if exists public.quote_sorumlu_ata(uuid, uuid);')
    expect(geri).toContain('drop table if exists public.venthub_quote_assignments;')
    expect(geri).not.toMatch(/admin_audit_log/)
    // Dolu tabloda onay ayarı olmadan durur (veri silme onayı).
    expect(geri).toContain("current_setting('sts154.geri_alma_veri_silme_onayi', true)")
    expect(geri).toContain('lock table public.venthub_quote_assignments in access exclusive mode')
    expect(geri).toMatch(/raise exception 'sts-154 geri alma/)
    expect(geri).toMatch(/begin;[\s\S]*commit;/)
  })
})
