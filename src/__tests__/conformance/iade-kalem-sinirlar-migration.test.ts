// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-ALT410-IADE-KALEM-1 · ALT-410 migration'ının (iade kalemi/miktarı + sipariş başına tek açık talep + sınır tetiği + iade_no yetki daraltma) METİN değişmezleri
 * (veritabanı gerektirmez). Davranış (tek açık talep 23505, kalem miktarı aşımı, başka siparişin kalemi, kullanıcı başına tavan, iade_no yazım yetkisi, ikinci
 * uygulamada hata yok) tek kullanımlık yerel PostgreSQL 17 kümesinde fikstürle ölçüldü (29 Aralık); bu dosya sabotajları CI'da kırmızıya çevirir:
 * "tavan iki yerde yazıldı", "iade_no yazma yetkisi geri geldi", "NOT VALID düştü", "açık durum kümesi çoğaldı".
 */
const KOK = path.resolve(__dirname, '../../..')
const AD = '20261229120000_iade_kalem_ve_sinirlar'
const MIGRASYON = path.join(KOK, `supabase/migrations/${AD}.sql`)
const GERI_ALMA = path.join(KOK, `scripts/db/geri-alma/${AD}.geri-al.sql`)

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')
const kodMetni = (sql: string): string => sql.replace(/--[^\n]*/g, '')
const bosluksuz = (s: string): string => s.replace(/\s+/g, ' ')

const KOD = bosluksuz(kodMetni(lf(MIGRASYON)))
const GERI = bosluksuz(kodMetni(lf(GERI_ALMA)))

describe('INV-ALT410-IADE-KALEM-1 · migration', () => {
  it('geri alma aynı damgayla var; zaman aşımları begin öncesinde; tek commit', () => {
    expect(fs.existsSync(GERI_ALMA)).toBe(true)
    expect(KOD).toMatch(/set lock_timeout = '5s'; set statement_timeout = '60s'; begin;/)
    expect((KOD.match(/commit;/g) ?? []).length).toBe(1)
  })

  it('kalem ve miktar kolonları NULLABLE eklenir; FK ve CHECK NOT VALID eklenir, doğrulama ayrı ifadede', () => {
    expect(KOD).toContain('add column if not exists order_item_id uuid;')
    expect(KOD).toContain('add column if not exists quantity integer;')
    expect(KOD).not.toMatch(/order_item_id uuid not null|quantity integer not null/)
    expect(KOD).toMatch(/venthub_returns_order_item_id_fkey foreign key \(order_item_id\) references public\.venthub_order_items \(id\) not valid;/)
    expect(KOD).not.toContain('(id) on delete cascade not valid')
    expect(KOD).toMatch(/venthub_returns_kalem_miktar check \(\(order_item_id is null\) = \(quantity is null\) and \(quantity is null or quantity > 0\)\) not valid;/)
    expect(KOD).toContain('validate constraint venthub_returns_order_item_id_fkey;')
    expect(KOD).toContain('validate constraint venthub_returns_kalem_miktar;')
  })

  it('KALEM başına tek AÇIK talep (kalemsizde sipariş başına): kısmi tekil indeksler açık durum işleviyle; açık küme TEK tanımda', () => {
    expect(KOD).toMatch(/create unique index if not exists uq_venthub_returns_kalem_acik\s+on public\.venthub_returns \(tenant_id, order_item_id\)\s+where order_item_id is not null and public\.iade_durumu_acik\(status\);/)
    expect(KOD).toMatch(/create unique index if not exists uq_venthub_returns_siparis_acik_kalemsiz\s+on public\.venthub_returns \(tenant_id, order_id\)\s+where order_item_id is null and public\.iade_durumu_acik\(status\);/)
    // Eski sipariş-başına indeks (kalem ayrımı yok) geri gelmemeli.
    expect(KOD).not.toMatch(/uq_venthub_returns_siparis_acik\s+on /)
    const tanim = /create or replace function public\.iade_durumu_acik\(p_durum text\).*?select p_durum in \(([^)]*)\)/.exec(KOD)
    expect(tanim).not.toBeNull()
    const kume = (tanim?.[1] ?? '').split(',').map((s) => s.trim().replace(/'/g, '')).sort()
    expect(kume).toEqual(['approved', 'in_transit', 'received', 'requested'])
    // Durum kümesi başka yerde yazılı olmamalı (tek tanım).
    expect((KOD.match(/'in_transit'/g) ?? []).length).toBe(1)
  })

  it('kullanıcı başına açık tavan TEK yerde (iade_acik_talep_tavani) ve tetik onu çağırır; sayı tetikte yazılı değil', () => {
    expect((KOD.match(/create or replace function public\.iade_acik_talep_tavani\(\)/g) ?? []).length).toBe(1)
    expect(KOD).toMatch(/iade_acik_talep_tavani\(\)\s*returns integer.*?as \$f\$ select 5 \$f\$;/)
    const tetik = /create or replace function public\.iade_talep_sinirlari\(\).*?\$f\$;/.exec(KOD)?.[0] ?? ''
    expect(tetik).toContain('public.iade_acik_talep_tavani()')
    expect(tetik).not.toMatch(/>= \d/)
  })

  it('sınır tetiği: DEFINER, sabit search_path, kullanıcı ve kalem için advisory kilit, kalem siparişe/kiracıya ait, miktar toplamı; RPC yüzeyi kapalı', () => {
    const tetik = /create or replace function public\.iade_talep_sinirlari\(\).*?\$f\$;/.exec(KOD)?.[0] ?? ''
    expect(tetik).toContain('security definer')
    expect(tetik).toContain('set search_path = pg_catalog, public, pg_temp')
    expect(tetik).toContain("pg_advisory_xact_lock(hashtextextended('iade-kullanici:'")
    expect(tetik).toContain("pg_advisory_xact_lock(hashtextextended('iade-kalem:'")
    expect(tetik).toContain('v_kalem.order_id is distinct from new.order_id')
    expect(tetik).toContain('v_kalem.tenant_id is distinct from new.tenant_id')
    expect(tetik).toContain('IADE_ACIK_TAVAN')
    expect(tetik).toContain('IADE_KALEM_SIPARIS')
    expect(tetik).toContain('IADE_KALEM_MIKTAR')
    expect(KOD).toContain('revoke all on function public.iade_talep_sinirlari() from public, anon, authenticated;')
    // AFTER INSERT: RLS WITH CHECK'ten sonra koşar (BEFORE olsaydı DEFINER sayım başkasının kimliğiyle sorgulanıp hata metninden okunurdu).
    expect(KOD).toMatch(/create trigger iade_talep_sinirlari after insert or update of status on public\.venthub_returns for each row execute function public\.iade_talep_sinirlari\(\);/)
    // Hata metinleri sayı/başkasının verisini taşımaz.
    expect(tetik).not.toMatch(/raise exception '[^']*%/)
    expect(KOD).toContain('revoke all on function public.iade_acik_talep_tavani() from public, anon, authenticated;')
  })

  it('iade_no: authenticated tablo düzeyi INSERT/UPDATE kaldırılır; kolon düzeyi listelerde iade_no YOK; SELECT yalnız yeni iki kolon eklenir', () => {
    expect(KOD).toContain('revoke insert, update on table public.venthub_returns from authenticated;')
    for (const islem of ['insert', 'update']) {
      const m = new RegExp(`grant ${islem} \\(([^)]*)\\) on table public\\.venthub_returns to authenticated;`).exec(KOD)
      expect(m, islem).not.toBeNull()
      const kolonlar = (m?.[1] ?? '').split(',').map((k) => k.trim())
      expect(kolonlar, islem).not.toContain('iade_no')
      expect(kolonlar, islem).toContain('status')
      // Kalem/miktar ve kimlik kolonları yalnız açılışta yazılır: UPDATE listesinde YOK, INSERT listesinde VAR.
      if (islem === 'insert') expect(kolonlar).toEqual(expect.arrayContaining(['order_item_id', 'quantity', 'tenant_id', 'user_id', 'order_id']))
      else for (const k of ['order_item_id', 'quantity', 'id', 'user_id', 'order_id', 'tenant_id', 'created_at', 'requested_at']) expect(kolonlar, `update ${k}`).not.toContain(k)
    }
    expect(KOD).toContain('grant select (order_item_id, quantity) on table public.venthub_returns to authenticated;')
    // Yönetici alanları müşteriye okunmaya geri AÇILMAZ.
    expect(KOD).not.toMatch(/grant select \([^)]*(admin_notes|refund_amount)/)
  })

  it('iade_no biçim kısıtı ve damgalama tetiği BU migration\'da değişmez (cetvel §2.2: biçim genişletme insan kararı)', () => {
    expect(KOD).not.toContain('venthub_returns_iade_no_bicim')
    expect(KOD).not.toContain('create or replace function public.iade_no_damgala')
  })

  it('INSERT politikası: iki kol da siparişin AYNI kiracıda olduğunu açıkça arar (yönetici kolu dahil); geri alma eski politikayı kurar', () => {
    const m = /create policy "returns_insert_policy" on public\.venthub_returns for insert to authenticated with check \((.*?)\);/.exec(KOD)
    expect(m, 'politika').not.toBeNull()
    const kosul = (m?.[1] ?? '').trim()
    // TAM eşitlik: sipariş denetimi yönetici koluna da uygulanır (kiracı şartı VE kendi siparişi YA DA yönetici, AYNI exists içinde); sona çıplak `or yönetici`
    // eklemek (eski delik) ya da kiracı şartını düşürmek bu karşılaştırmada kırmızı verir.
    expect(kosul).toBe(
      'tenant_id = public.jwt_tenant_id() and exists ( select 1 from public.venthub_orders o where o.id = order_id and o.tenant_id = public.jwt_tenant_id() and (o.user_id = (select auth.uid()) or (select public.is_admin_user())) ) and (user_id = (select auth.uid()) or (select public.is_admin_user()))',
    )
    // Geri alma: eski politikanın gövdesi birebir (yönetici kolu çıplak; bilinen kiracı deliğini geri açtığı geri alma yorumunda yazılı).
    const g = /create policy "returns_insert_policy" on public\.venthub_returns for insert to authenticated with check \((.*?)\);/.exec(GERI)
    expect((g?.[1] ?? '').trim()).toBe(
      'tenant_id = public.jwt_tenant_id() and ( ( user_id = (select auth.uid()) and exists ( select 1 from public.venthub_orders o where o.id = order_id and o.user_id = (select auth.uid()) and o.tenant_id = public.jwt_tenant_id() ) ) or (select public.is_admin_user()) )',
    )
    // Doğrulama bloğu eski politikayı geçirmez: saklanan metinde `is_admin_user()` tam iki kez aranır.
    expect(KOD).toContain("= 2) then raise exception 'ALT-410: iade INSERT politikasi siparis kiracisini denetlemiyor';")
  })

  it('geri alma tetiği, indeksi, kısıtları, kolonları ve işlevleri düşürür; tablo düzeyi yetkiyi geri verir', () => {
    for (const parca of [
      'drop trigger if exists iade_talep_sinirlari on public.venthub_returns;',
      'drop function if exists public.iade_talep_sinirlari();',
      'drop index if exists public.uq_venthub_returns_kalem_acik;',
      'drop index if exists public.uq_venthub_returns_siparis_acik_kalemsiz;',
      'drop column if exists order_item_id;',
      'drop column if exists quantity;',
      'drop function if exists public.iade_acik_talep_tavani();',
      'drop function if exists public.iade_durumu_acik(text);',
      'grant insert, update on table public.venthub_returns to authenticated;',
    ]) {
      expect(GERI, parca).toContain(parca)
    }
  })
})
