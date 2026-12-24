// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-ALT419-SIPARIS-KOLON-1 · ALT-419 migration'ının (venthub_orders kolon yetkisi + view_admin_orders) METİN değişmezleri (veritabanı gerektirmez).
 * Davranış (müşteri iki kolonu okuyamaz, yönetici görünümden okur, kiracı süzgeci, anon yok, service_role etkilenmez, geri alma ve yeniden ileri) yerel PostgreSQL 17
 * gölge sınamasında ölçüldü; bu dosya "tablo SELECT geri geldi", "iç kolon listeye girdi", "görünüm iç kolonu yeniden taşıdı", "görünüm invoker'dan çıktı"
 * sabotajlarını CI'da kırmızıya çevirir. Emsal: iade-kolon-yetki-migration.test.ts.
 *
 * YENİ KOLON KURALI: venthub_orders'a eklenen kolon authenticated için varsayılan olarak OKUNAMAZ kalır. Tablo Row tipi ile kolon-SELECT listesi eşitlenir
 * (aşağıdaki 'tablo kolonları' testi): kolon eklenince bu test kırmızı olur ve yeni migration'ın kolonu açıkça listeye eklemesini (ya da bilerek dışarıda
 * bırakmasını) zorlar.
 */
const KOK = path.resolve(__dirname, '../../..')
const AD = '20261224200000_siparis_kolon_yetki_daraltma'
const MIGRASYON = path.join(KOK, `supabase/migrations/${AD}.sql`)
const GERI_ALMA = path.join(KOK, `scripts/db/geri-alma/${AD}.geri-al.sql`)
const TIPLER = path.join(KOK, 'src/types/database.types.ts')

const IC_KOLONLAR = ['payment_token', 'payment_debug'] as const

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')
const kodMetni = (sql: string): string => sql.replace(/--[^\n]*/g, '')
const bosluksuz = (s: string): string => s.replace(/\s+/g, ' ')

const KOD = kodMetni(lf(MIGRASYON))
const GERI = kodMetni(lf(GERI_ALMA))

/** `grant select ( ... ) on table public.venthub_orders to authenticated;` kolon listesi. */
function grantKolonlari(sql: string): string[] {
  const m = /grant select \(([^)]*)\)\s*on table public\.venthub_orders to authenticated;/.exec(bosluksuz(sql))
  expect(m, 'kolon düzeyi grant select bulunamadı').not.toBeNull()
  return (m?.[1] ?? '').split(',').map((k) => k.trim())
}

/** `database.types.ts` içinde `<ad>: {` ile açılan bloğun `Row: { ... }` kolon adları. */
function rowKolonlari(ad: string): string[] {
  const tipler = lf(TIPLER)
  const bas = tipler.indexOf(`      ${ad}: {\n        Row: {`)
  expect(bas, `${ad} Row tipi bulunamadı`).toBeGreaterThan(-1)
  const govdeBas = tipler.indexOf('Row: {', bas) + 'Row: {'.length
  const govde = tipler.slice(govdeBas, tipler.indexOf('\n        }', govdeBas))
  return [...govde.matchAll(/^\s+([a-z_0-9]+)\??:/gm)].map((m) => m[1])
}

/** Migration'daki `create view ... ;` gövdesi (yorumsuz). */
function gorunumGovdesi(sql: string): string {
  const bas = sql.indexOf('create view public.view_admin_orders')
  expect(bas, 'create view bulunamadı').toBeGreaterThan(-1)
  return bosluksuz(sql.slice(bas, sql.indexOf('left join public.user_profiles', bas)))
}

describe('INV-ALT419-SIPARIS-KOLON-1 · migration', () => {
  it('14 haneli damga, geri alma aynı damgayla var, zaman aşımları begin öncesinde, tek commit, guard bloğu', () => {
    expect(fs.existsSync(MIGRASYON)).toBe(true)
    expect(fs.existsSync(GERI_ALMA)).toBe(true)
    expect(KOD).toMatch(/set lock_timeout = '5s';\s*set statement_timeout = '60s';\s*begin;/)
    expect((KOD.match(/^\s*commit;/gm) ?? []).length).toBe(1)
    expect(KOD).toContain('$guard$')
    expect(AD).toMatch(/^\d{14}_/)
  })

  it('tablo: authenticated tablo düzeyi SELECT kaldırılır; kolon düzeyi SELECT yalnız iç ödeme kolonları DIŞINDAKİ kolonlara', () => {
    expect(KOD).toContain('revoke select on table public.venthub_orders from authenticated;')
    const kolonlar = grantKolonlari(KOD)
    for (const ic of IC_KOLONLAR) expect(kolonlar).not.toContain(ic)
    expect(new Set(kolonlar).size, 'kolon listesinde tekrar var').toBe(kolonlar.length)
    expect(KOD).not.toMatch(/grant select on table public\.venthub_orders/i)
    expect(KOD).not.toMatch(/\bto anon\b/i)
  })

  it('tablo kolonları: kolon-SELECT listesi = tablo Row tipi eksi iç ödeme kolonları (yeni kolon eklenince bu test KIRMIZI olur: listeye ekle ya da bilerek dışarıda bırak)', () => {
    const tablo = rowKolonlari('venthub_orders')
    expect(tablo.length).toBeGreaterThan(30)
    for (const ic of IC_KOLONLAR) expect(tablo, `${ic} tabloda yok: bekçi bayat`).toContain(ic)
    expect(grantKolonlari(KOD).sort()).toEqual(tablo.filter((k) => !(IC_KOLONLAR as readonly string[]).includes(k)).sort())
  })

  it('görünüm: DROP + CREATE, security_invoker=true korunur, iç ödeme kolonları görünümde YOK', () => {
    expect(KOD).toContain('drop view public.view_admin_orders;')
    expect(KOD.indexOf('drop view public.view_admin_orders;')).toBeLessThan(KOD.indexOf('create view public.view_admin_orders'))
    const govde = gorunumGovdesi(KOD)
    expect(govde).toContain('create view public.view_admin_orders with (security_invoker = true) as')
    for (const ic of IC_KOLONLAR) expect(govde).not.toContain(ic)
    expect(govde).not.toMatch(/\bo\.\*/)
    expect(KOD).not.toMatch(/security_invoker\s*=\s*false/i)
  })

  it('görünüm kolonları: her o.<kolon> tabloda var; tablodan yalnız iç ödeme kolonları (ve görünümde zaten olmayan üçü) eksik; Row tipi aynı kolonları taşır', () => {
    const tablo = rowKolonlari('venthub_orders')
    const govde = gorunumGovdesi(KOD)
    const kullanilan = [...new Set([...govde.matchAll(/\bo\.([a-z_0-9]+)/g)].map((m) => m[1]))]
    for (const k of kullanilan) expect(tablo, `görünüm tabloda olmayan kolon kullanıyor: ${k}`).toContain(k)
    const eksik = tablo.filter((k) => !kullanilan.includes(k)).sort()
    expect(eksik).toEqual(['currency', 'paid_at', 'paid_email_sent_at', 'payment_debug', 'payment_token'].sort())
    const tip = rowKolonlari('view_admin_orders')
    // Tipler migration canlıya inene dek eski hâlde kalır (tip-drift kapısı "canlıda var, tiplerde yok" yönünde bekleyen migration istisnası tanımaz);
    // birleşince `pnpm supabase:gen` tipleri iki kolonsuz üretir. Bu yüzden Row tipi İKİ HÂLDEN biri olabilir: iç kolonlu (inmeden önce) ya da iç kolonsuz.
    expect(tip).toEqual(expect.arrayContaining(['id_text', 'conversation_id_text', 'search_text', ...kullanilan]))
    const icSayisi = IC_KOLONLAR.filter((ic) => tip.includes(ic)).length
    expect([0, IC_KOLONLAR.length], 'iç kolonların yalnız biri tipte: tipler yarım güncellenmiş').toContain(icSayisi)
    expect(tip.length).toBe(kullanilan.length + 3 + icSayisi)
  })

  it('görünüm yetkisi: CREATE sonrası hepsi kaldırılır, sonra yalnız authenticated ve service_role SELECT; anon ve PUBLIC yok', () => {
    const olustur = KOD.indexOf('create view public.view_admin_orders')
    const revoke = KOD.indexOf('revoke all on public.view_admin_orders from public, anon, authenticated, service_role;')
    const grant = KOD.indexOf('grant select on public.view_admin_orders to authenticated, service_role;')
    expect(olustur).toBeGreaterThan(0)
    expect(revoke).toBeGreaterThan(olustur)
    expect(grant).toBeGreaterThan(revoke)
    expect(KOD).toMatch(/has_table_privilege\('anon', 'public\.view_admin_orders', 'select'\)/)
  })

  it('doğrulama bloğu: iç kolonlar, tablo SELECT, her diğer kolon, service_role, anon, görünüm seçeneği ve görünümdeki iç kolon denetlenir', () => {
    for (const parca of [
      "'payment_token', 'select'",
      "'payment_debug', 'select'",
      "has_table_privilege('authenticated', 'public.venthub_orders', 'select')",
      "has_table_privilege('service_role', 'public.venthub_orders', 'select')",
      "has_table_privilege('anon', 'public.venthub_orders', 'select')",
      "'security_invoker=true' = any (v_secenek)",
      "a.attname in ('payment_token', 'payment_debug')",
      'ALT-419 guard',
    ]) {
      expect(KOD).toContain(parca)
    }
  })

  it('kapsam: yalnız SELECT daralır; yazma yetkisi, neden/kısıt ve işlev değişikliği bu migration\'da DEĞİL', () => {
    expect(KOD).not.toMatch(/add constraint/i)
    expect(KOD).not.toMatch(/\bgrant\s+(insert|update|delete)\b/i)
    expect(KOD).not.toMatch(/revoke\s+(insert|update|delete)\b/i)
    expect(KOD).not.toMatch(/create (or replace )?function/i)
  })

  it('görünümü tanımlayan SON migration bu dosyadır (sonradan iç kolonlu yeniden yazılırsa invoker görünüm yetkisiz kalır ve yönetici listesi kırılır)', () => {
    const dizin = path.join(KOK, 'supabase/migrations')
    const tanimlayanlar = fs
      .readdirSync(dizin)
      .filter((a) => a.endsWith('.sql'))
      .filter((a) => /create\s+(or\s+replace\s+)?view\s+(public\.)?view_admin_orders\b/i.test(kodMetni(lf(path.join(dizin, a)))))
      .sort()
    expect(tanimlayanlar.length).toBeGreaterThan(0)
    const son = tanimlayanlar[tanimlayanlar.length - 1]
    expect(son, 'view_admin_orders daha sonra yeniden tanımlandı: yeni tanım payment_token ve payment_debug taşımamalı ve bu bekçi o dosyaya güncellenmeli').toBe(`${AD}.sql`)
  })

  it('okuyucular: yönetici ekranlarının görünümden seçtiği kolonlar yeni görünümde duruyor', () => {
    const gorunum = new Set(rowKolonlari('view_admin_orders'))
    const okuyucular: Array<[string, RegExp]> = [
      ['src/views/admin/OrdersTableBody.tsx', /const ORDER_SELECT =\s*'([^']+)'/],
      ['src/views/admin/AdminLogisticsTableBody.tsx', /const LOGISTICS_SELECT = '([^']+)'/],
      ['src/views/admin/AdminOrdersBoard.tsx', /from\('view_admin_orders'\)\s*\.select\('([^']+)'/],
      ['src/lib/admin/search/resourceSearchers.ts', /from\('view_admin_orders'\)\s*\.select\('([^']+)'/],
    ]
    for (const [dosya, desen] of okuyucular) {
      const m = desen.exec(lf(path.join(KOK, dosya)))
      expect(m, `${dosya}: select dizgisi bulunamadı`).not.toBeNull()
      const kolonlar = (m?.[1] ?? '').split(',').map((k) => k.trim())
      expect(kolonlar.length).toBeGreaterThan(2)
      for (const k of kolonlar) {
        expect(gorunum.has(k), `${dosya}: ${k} görünümde yok`).toBe(true)
        expect((IC_KOLONLAR as readonly string[]).includes(k), `${dosya}: ${k} iç kolon`).toBe(false)
      }
    }
  })
})

describe('INV-ALT419-SIPARIS-KOLON-1 · geri alma', () => {
  it('tablo SELECT geri verilir, görünüm eski tanıma (iç kolonlu, invoker) döner, anon yok, guard var', () => {
    expect(GERI).toContain('grant select on table public.venthub_orders to authenticated;')
    expect(grantKolonlari(GERI.replace('revoke select (', 'grant select (').replace(/from authenticated;/, 'to authenticated;')).sort()).toEqual(grantKolonlari(KOD).sort())
    const govde = gorunumGovdesi(GERI)
    expect(govde).toContain('create view public.view_admin_orders with (security_invoker = true) as')
    for (const ic of IC_KOLONLAR) expect(govde).toContain(`o.${ic}`)
    expect(GERI).toContain('revoke all on public.view_admin_orders from public, anon, authenticated, service_role;')
    expect(GERI).toContain('grant select on public.view_admin_orders to authenticated, service_role;')
    expect(GERI).toContain('$guard$')
    expect(GERI).toMatch(/set lock_timeout = '5s';\s*set statement_timeout = '60s';\s*begin;/)
  })
})
