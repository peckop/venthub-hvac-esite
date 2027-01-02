// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * STS-67 · INV-TABLO-YETKI-DARALTMA-3 — kullanılmayan tablo yazma yetkileri kaldırılır (toplu: 19 tablo + 2 tablo + bir politika).
 *
 * KORUNAN DEĞİŞMEZ: `20261223190000_sts67_tablo_yetki_daraltma_toplu.sql`
 *   - 19 tablo için anon + authenticated yedi yazma yetkisini kaldırır (19 REVOKE ifadesi),
 *   - user_profiles ve venthub_orders için yalnız TRUNCATE, TRIGGER, REFERENCES, MAINTAIN kaldırır (2 REVOKE ifadesi; INSERT/UPDATE/DELETE kalır),
 *   - public.wizard_selections üzerindeki ws_anon_insert politikasını düşürür (tek DROP POLICY),
 *   - SELECT'e, service_role'e, kolon grant'lerine ve başka tabloya dokunmaz, kendi doğrulama bloğunu taşır;
 *   geri alma betiği aynı kümeyi ölçülen rollere GRANT eder ve politikayı yeniden yaratır.
 *
 * İKİ KATMAN:
 *   1) Statik: dosya metnini okur (her pakette koşar).
 *   2) Gerçek Postgres (VENTHUB_TEST_PG_URL): geçici veritabanında 21 tabloyu ölçülen önceki yetki kümesiyle kurar, migration'ı İKİ kez
 *      uygular, tablo×rol×yetki matrisini beklenen sonla karşılaştırır, anon/authenticated rolleriyle (set local role) SELECT'in sürdüğünü,
 *      yazmanın 42501 verdiğini, user_profiles/venthub_orders'ta INSERT/UPDATE/DELETE'in sürdüğünü ölçer; geri alma matrisi ve politikayı
 *      aynen döndürür; bozuk migration kopyalarının kendi doğrulama bloğunda reddedildiğini ölçer.
 *      Bu dosya CI'da yalnız statik katmanla koşar (veritabanı adresi yok); rol kolları yerel PostgreSQL 17'de
 *      VENTHUB_TEST_PG_ZORUNLU=1 ile koşulur. MAINTAIN yetkisi PostgreSQL 17'de vardır: sunucu 17'den eskiyse bu kollar ATLANIR ve
 *      atlandığı görünür; ATLANMIŞ KOL YEŞİL DEĞİLDİR. ZORUNLU=1 iken adres yokluğu ya da 17'den eski sunucu KIRMIZIDIR.
 *
 * SINIR (yazılı): statik kısım veritabanını okumaz; uygulandıktan sonraki etki has_table_privilege ile ayrıca ölçülür.
 */

const KOK = path.resolve(__dirname, '../../..')
const AD = '20261223190000_sts67_tablo_yetki_daraltma_toplu'
const MIGRASYON = path.join(KOK, `supabase/migrations/${AD}.sql`)
const GERI_ALMA = path.join(KOK, `scripts/db/geri-alma/${AD}.geri-al.sql`)
const MIG_DIZINI = path.join(KOK, 'supabase/migrations')

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r\n/g, '\n')
const kodMetni = (sql: string): string => sql.replace(/--[^\n]*/g, '')

const MIG = lf(MIGRASYON)
const GERI = lf(GERI_ALMA)

/** Yedi yazma yetkisi (19 tablo için anon + authenticated'tan kaldırılan küme). */
const YAZMA7 = ['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'TRIGGER', 'TRUNCATE', 'UPDATE']
/** user_profiles ve venthub_orders için kaldırılan dört yetki. */
const DORT = ['MAINTAIN', 'REFERENCES', 'TRIGGER', 'TRUNCATE']
const TUM_YETKI = ['DELETE', 'INSERT', 'MAINTAIN', 'REFERENCES', 'SELECT', 'TRIGGER', 'TRUNCATE', 'UPDATE']

const A19 = [
  'brands', 'category_mapping_rules', 'client_errors', 'currency_rates', 'inventory_movements', 'order_attachments',
  'order_email_events', 'order_refund_events', 'organizations', 'payment_transactions', 'price_lists', 'product_authorities',
  'refund_attempts', 'returns_webhook_events', 'shipping_email_events', 'shipping_idempotency', 'shipping_webhook_events',
  'venthub_order_items', 'wizard_selections',
]
const B2 = ['user_profiles', 'venthub_orders']
const TUM21 = [...A19, ...B2]
/** Önceki durumda anon'un SELECT yetkisi olan tablolar (canlı ölçüm). */
const ANON_SELECT = ['brands', 'currency_rates', 'price_lists', 'refund_attempts']
/** Önceki durumda anon'un HİÇ yetkisi olmayan tablolar (canlı ölçüm). */
const ANON_YOK = ['venthub_order_items', 'venthub_orders']
const YASAK_TABLOLAR = ['quote_email_events', 'venthub_quote_items', 'tenants', 'venthub_quotes']

type Ifade = { yetkiler: string[]; tablo: string; roller: string[] }

/**
 * `revoke|grant <yetkiler> on [table] [public.]<tablo> from|to <roller>;` ifadelerini ayrıştırır (yorumsuz metinde).
 * Tanıdığı biçimler: `on public.x`, `on table public.x`, `on "public"."x"`, şemasız `on x`. `on all tables in schema ...` biçimi
 * AYRIŞMAZ; onu `fiilSayisi` yakalar (ifade sayısı beklenenden fazla olur).
 */
function ifadeler(sql: string, fiil: 'revoke' | 'grant'): Ifade[] {
  const yon = fiil === 'revoke' ? 'from' : 'to'
  const kalip = new RegExp(
    `\\b${fiil}\\s+([\\w,\\s]+?)\\s+on\\s+(?:table\\s+)?(?:"?public"?\\s*\\.\\s*)?"?(\\w+)"?\\s+${yon}\\s+([\\w",\\s]+?);`,
    'gi',
  )
  return [...kodMetni(sql).matchAll(kalip)].map((m) => ({
    yetkiler: (m[1] ?? '').split(',').map((s) => s.trim().toUpperCase()).sort(),
    tablo: (m[2] ?? '').toLowerCase(),
    roller: (m[3] ?? '').split(',').map((s) => s.trim().replace(/"/g, '').toLowerCase()).sort(),
  }))
}

/** Yorumsuz metinde fiilin (revoke/grant) kaç kez geçtiği: ayrıştırılamayan biçimler de burada görünür. */
const fiilSayisi = (sql: string, fiil: 'revoke' | 'grant'): number => (kodMetni(sql).match(new RegExp(`\\b${fiil}\\b`, 'gi')) ?? []).length

const ROLLER2 = ['anon', 'authenticated']

const BEKLENEN_REVOKE: Ifade[] = [
  ...A19.map((tablo) => ({ yetkiler: YAZMA7, tablo, roller: ROLLER2 })),
  ...B2.map((tablo) => ({ yetkiler: DORT, tablo, roller: ROLLER2 })),
]
const BEKLENEN_GRANT: Ifade[] = [
  ...A19.map((tablo) => ({ yetkiler: YAZMA7, tablo, roller: ANON_YOK.includes(tablo) ? ['authenticated'] : ROLLER2 })),
  ...B2.map((tablo) => ({ yetkiler: DORT, tablo, roller: ANON_YOK.includes(tablo) ? ['authenticated'] : ROLLER2 })),
]
const REVOKE_SAYISI = BEKLENEN_REVOKE.length // 21
const GRANT_SAYISI = BEKLENEN_GRANT.length // 21

const POLITIKA_DUS = 'drop policy if exists ws_anon_insert on public.wizard_selections;'
const POLITIKA_YARAT = 'create policy ws_anon_insert on public.wizard_selections as permissive for insert to anon with check (tenant_id = public.jwt_tenant_id());'

/**
 * İzinli ifadeler çıkarıldıktan sonra kalan metin boş olmalı: yalnız set zaman aşımları, begin/commit, revoke/grant, izinli politika
 * ifadeleri ve TEK do bloğu. DO bloğunun gövdesinde (kesme işaretli metinler atıldıktan sonra) DDL/DML fiili bulunmamalı.
 * Döndürdüğü dizi izinsiz ifadelerdir (boş = temiz).
 */
function izinsizIfadeler(sql: string, izinliPolitikalar: string[]): string[] {
  const kod = kodMetni(sql)
  const doBloklari = kod.match(/\bdo\s+\$\$[\s\S]*?\bend\s+\$\$/gi) ?? []
  const h: string[] = []
  if (doBloklari.length !== 1) h.push(`do blogu sayisi 1 degil: ${doBloklari.length}`)
  for (const b of doBloklari) {
    const govde = b.replace(/'[^']*'/g, "''")
    const fiil = govde.match(/\b(insert|update|delete|alter|drop|create|truncate|grant|revoke|execute|copy|vacuum)\b/i)
    if (fiil) h.push(`do blogunda izinsiz fiil: ${fiil[0]}`)
  }
  const ifadeler_ = kod.replace(/\bdo\s+\$\$[\s\S]*?\bend\s+\$\$/gi, '').split(';').map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => s !== '')
  const izinli = izinliPolitikalar.map((p) => p.replace(/;$/, ''))
  for (const s of ifadeler_) {
    const tamam =
      /^set (lock_timeout|statement_timeout) = '\d+s'$/i.test(s) ||
      /^begin$/i.test(s) ||
      /^commit$/i.test(s) ||
      /^(revoke|grant) [a-z_, ]+ on (table )?public\.[a-z_]+ (from|to) [a-z_, ]+$/i.test(s) ||
      izinli.includes(s)
    if (!tamam) h.push(`izinsiz ifade: ${s.slice(0, 80)}`)
  }
  return h
}

/** Migration metninin kurallara aykırılıkları (boş liste = temiz). */
function migrasyonIhlalleri(sql: string): string[] {
  const h: string[] = []
  const kod = kodMetni(sql)
  if (fiilSayisi(sql, 'revoke') !== REVOKE_SAYISI) h.push(`revoke sayisi ${REVOKE_SAYISI} degil: ${fiilSayisi(sql, 'revoke')}`)
  if (JSON.stringify(ifadeler(sql, 'revoke')) !== JSON.stringify(BEKLENEN_REVOKE)) h.push('revoke ifadeleri beklenen kume degil')
  for (const i of ifadeler(sql, 'revoke')) {
    if (i.yetkiler.includes('SELECT')) h.push(`${i.tablo}: SELECT kaldirilmis`)
    if (i.roller.includes('service_role') || i.roller.includes('postgres')) h.push(`${i.tablo}: service_role/postgres kaldirilmis`)
    if (B2.includes(i.tablo) && (i.yetkiler.includes('INSERT') || i.yetkiler.includes('UPDATE') || i.yetkiler.includes('DELETE'))) {
      h.push(`${i.tablo}: INSERT/UPDATE/DELETE kaldirilmis`)
    }
  }
  if (/\brevoke\b[^;]*\([^)]*\)[^;]*\bon\b/i.test(kod)) h.push('kolon duzeyi revoke')
  // kesme işaretli metinler (doğrulama bloğundaki hata iletileri) elenir; kolon düzeyi `grant update (c) on` da yakalanır
  if (/\bgrant\s+[^;']*?\bon\b/i.test(kod)) h.push('grant yazilmis')
  const dusme = kod.split(POLITIKA_DUS).length - 1
  if (dusme !== 1) h.push(`ws_anon_insert dusurme ifadesi 1 degil: ${dusme}`)
  if ((kod.match(/\bdrop\s+policy\b/gi) ?? []).length !== 1) h.push('drop policy sayisi 1 degil')
  // tek izinli ifade (ws_anon_insert düşürme) çıkarıldıktan sonra politika/tetik/tablo değişikliği kalmamalı
  if (/\b(create|alter|drop)\s+(or\s+replace\s+)?(policy|trigger|function|table)\b/i.test(kod.replace(POLITIKA_DUS, ''))) h.push('politika/tetik/tablo degisikligi')
  const yasak = YASAK_TABLOLAR.filter((t) => new RegExp(`\\b${t}\\b`, 'i').test(sql))
  if (yasak.length > 0) h.push(`yasak tablo geciyor: ${yasak.join(', ')}`)
  h.push(...izinsizIfadeler(sql, [POLITIKA_DUS]))
  return h
}

/** Geri alma betiğinin kurallara aykırılıkları (boş liste = temiz). */
function geriAlmaIhlalleri(sql: string): string[] {
  const h: string[] = []
  const kod = kodMetni(sql)
  if (fiilSayisi(sql, 'grant') !== GRANT_SAYISI) h.push(`grant sayisi ${GRANT_SAYISI} degil: ${fiilSayisi(sql, 'grant')}`)
  if (JSON.stringify(ifadeler(sql, 'grant')) !== JSON.stringify(BEKLENEN_GRANT)) h.push('grant ifadeleri beklenen kume degil')
  if (fiilSayisi(sql, 'revoke') !== 0) h.push('geri almada revoke var')
  if (kod.split(POLITIKA_YARAT).length - 1 !== 1) h.push('ws_anon_insert yaratma ifadesi birebir degil')
  if ((kod.match(/\bcreate\s+policy\b/gi) ?? []).length !== 1) h.push('create policy sayisi 1 degil')
  if (!kod.includes(POLITIKA_DUS)) h.push('yaratmadan once drop policy if exists yok')
  const yasak = YASAK_TABLOLAR.filter((t) => new RegExp(`\\b${t}\\b`, 'i').test(sql))
  if (yasak.length > 0) h.push(`yasak tablo geciyor: ${yasak.join(', ')}`)
  h.push(...izinsizIfadeler(sql, [POLITIKA_DUS, POLITIKA_YARAT]))
  return h
}

const revokeSatiri = (t: string): string => `revoke insert, update, delete, truncate, trigger, references, maintain on public.${t} from anon, authenticated;\n`
const SON_REVOKE = 'revoke truncate, trigger, references, maintain on public.venthub_orders from anon, authenticated;\n'
const UP_REVOKE = 'revoke truncate, trigger, references, maintain on public.user_profiles from anon, authenticated;\n'

/** Sabotaj yardımcısı: kalıp bulunmazsa HATA verir (sahte "yakalanmadı" olmasın; CRLF dönüşümü lf() ile yapılmıştır). */
const boz = (kaynak: string, eski: string, yeni: string): string => {
  expect(kaynak, `sabotaj kalibi bulunamadi: ${eski}`).toContain(eski)
  return kaynak.replace(eski, () => yeni) // işlev biçimi: yeni metindeki `$$` özel desen sayılmaz
}

describe('INV-TABLO-YETKI-DARALTMA-3 · migration (statik)', () => {
  it('geri alma dosyası aynı damgayla var; damga 14 hane ve tek migration', () => {
    expect(fs.existsSync(GERI_ALMA), 'geri alma dosyasi yok').toBe(true)
    const damga = AD.split('_')[0] ?? ''
    expect(damga).toMatch(/^\d{14}$/)
    expect(fs.readdirSync(MIG_DIZINI).filter((a) => a.startsWith(`${damga}_`))).toEqual([`${AD}.sql`])
  })

  it('kalıp: zaman aşımları işlemden önce, tek begin/commit', () => {
    const kod = kodMetni(MIG)
    expect(kod).toMatch(/set lock_timeout = '5s';\s*set statement_timeout = '60s';\s*begin;/)
    expect((kod.match(/^\s*begin;/gm) ?? []).length).toBe(1)
    expect((kod.match(/^\s*commit;/gm) ?? []).length).toBe(1)
  })

  it('tablo listesi tam (19 + 2; ne eksik ne fazla) ve yorumsuz metinde `revoke` TAM 21 kez; doğru yetki kümesi, tablo ve roller', () => {
    expect(A19).toHaveLength(19)
    expect(new Set(TUM21).size).toBe(21)
    expect(fiilSayisi(MIG, 'revoke')).toBe(21)
    expect(ifadeler(MIG, 'revoke')).toEqual(BEKLENEN_REVOKE)
    expect(ifadeler(MIG, 'revoke').map((i) => i.tablo)).toEqual(TUM21)
  })

  it('SELECT, GRANT, kolon düzeyi REVOKE ve service_role REVOKE edilmez; tek politika düşürme dışında politika/tetik değişmez; yasak tablo yok', () => {
    expect(migrasyonIhlalleri(MIG)).toEqual([])
    expect(kodMetni(MIG)).toContain(POLITIKA_DUS)
  })

  it('doğrulama bloğu: kaldırılanlar kapalı, SELECT kalır, tablo listeleri ölçülenle AYNI, service_role ve politika denetlenir', () => {
    const kod = kodMetni(MIG)
    expect(kod).toMatch(/do \$\$/)
    // tablo dizileri: 19 tablo, anon SELECT'li dört tablo, iki tablo, service_role için 21 tablo
    const tabloDizileri = [...kod.matchAll(/foreach t in array array\[([^\]]*)\]/g)].map((m) =>
      (m[1] ?? '').split(',').map((s) => s.trim().replace(/'/g, '')),
    )
    expect(tabloDizileri).toEqual([A19, ANON_SELECT, TUM21.filter((t) => !ANON_SELECT.includes(t)), B2, TUM21])
    expect(TUM21.filter((t) => !ANON_SELECT.includes(t))).toHaveLength(17)
    // yetki dizileri
    expect(kod).toContain("foreach r in array array['anon', 'authenticated'] loop")
    expect(kod).toContain("array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER', 'REFERENCES', 'MAINTAIN']")
    expect(kod).toContain("array['TRUNCATE', 'TRIGGER', 'REFERENCES', 'MAINTAIN']")
    expect(kod).toContain("array['INSERT', 'UPDATE', 'DELETE']")
    expect(kod).toContain("array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER', 'REFERENCES', 'MAINTAIN']")
    expect(kod).toContain("has_table_privilege('anon', 'public.' || t, 'SELECT')")
    // koşullar
    expect(kod).toContain("has_table_privilege(r, 'public.' || t, p)")
    expect((kod.match(/if not has_table_privilege\('authenticated', 'public\.' \|\| t, 'SELECT'\)/g) ?? []).length).toBe(2)
    expect(kod).toContain("has_table_privilege('anon', 'public.' || t, 'SELECT')")
    expect(kod).toContain("has_table_privilege('service_role', 'public.' || t, p)")
    expect(kod).toContain("has_table_privilege('anon', 'public.user_profiles', p)")
    expect(kod).toContain("has_table_privilege('authenticated', 'public.user_profiles', p)")
    expect(kod).toContain("has_table_privilege('authenticated', 'public.venthub_orders', p)")
    expect(kod).toContain("has_table_privilege('anon', 'public.venthub_orders', p)")
    expect(kod).toMatch(/from pg_policies where schemaname = 'public' and tablename = 'wizard_selections' and policyname = 'ws_anon_insert'/)
    // her doğrulama bir hata ile biter
    expect((kod.match(/raise exception/g) ?? []).length).toBe(12)
    expect((kod.match(/if not has_table_privilege/g) ?? []).length).toBe(7)
    expect((kod.match(/if has_table_privilege/g) ?? []).length).toBe(4)
    expect(kod).toContain("raise exception '% SELECT anon icin ortaya cikti', t;")
  })

  it('geri alma: ölçülen kümeyi ölçülen rollere GRANT eder, politikayı birebir yeniden yaratır, REVOKE yazmaz, "yalnız acil geri dönüş" notu var', () => {
    expect(fiilSayisi(GERI, 'grant')).toBe(21)
    expect(ifadeler(GERI, 'grant')).toEqual(BEKLENEN_GRANT)
    expect(geriAlmaIhlalleri(GERI)).toEqual([])
    expect(GERI).toMatch(/YALNIZ ACİL GERİ DÖNÜŞ/)
    const kod = kodMetni(GERI)
    expect(kod).toMatch(/set lock_timeout = '5s';\s*set statement_timeout = '60s';\s*begin;/)
    expect((kod.match(/^\s*begin;/gm) ?? []).length).toBe(1)
    expect((kod.match(/^\s*commit;/gm) ?? []).length).toBe(1)
    // anon'un yetkisi olmayan iki tabloda anon'a GRANT yazılmaz
    for (const i of ifadeler(GERI, 'grant')) {
      if (ANON_YOK.includes(i.tablo)) expect(i.roller, i.tablo).toEqual(['authenticated'])
    }
    // sonda has_table_privilege denetim bloğu: geri verilen yetkiler ve politika gerçekten döndü mü
    const diziler = [...kod.matchAll(/foreach t in array array\[([^\]]*)\]/g)].map((m) => (m[1] ?? '').split(',').map((s) => s.trim().replace(/'/g, '')))
    expect(diziler).toEqual([A19.filter((t) => t !== 'venthub_order_items')])
    expect(kod).toContain("has_table_privilege(r, 'public.' || t, p)")
    expect(kod).toContain("has_table_privilege('authenticated', 'public.venthub_order_items', p)")
    expect(kod).toContain("has_table_privilege(r, 'public.user_profiles', p)")
    expect(kod).toContain("has_table_privilege('authenticated', 'public.venthub_orders', p)")
    expect(kod).toMatch(/from pg_policies where schemaname = 'public' and tablename = 'wizard_selections' and policyname = 'ws_anon_insert'/)
    expect((kod.match(/raise exception/g) ?? []).length).toBe(5)
    expect((kod.match(/if not has_table_privilege/g) ?? []).length).toBe(4)
    expect(kod.indexOf('create policy')).toBeLessThan(kod.indexOf('do $$'))
  })

  it('kendi kendini doğrular: sabotajlı kopyalar kırmızı verir (her sabotajın UYGULANDIĞI da doğrulanır)', () => {
    // her sabotaj: [bozuk metin, beklenen ihlal iletisinden parça]. "sayi 21 kalir" kolları REVOKE sayısını 21'de TUTAR (yalnız küme sınanır).
    const sabotajlar: Record<string, [string, string]> = {
      'brands REVOKE satiri silindi': [boz(MIG, revokeSatiri('brands'), ''), 'revoke sayisi 21 degil'],
      'venthub_order_items REVOKE satiri silindi': [boz(MIG, revokeSatiri('venthub_order_items'), ''), 'revoke sayisi 21 degil'],
      'wizard_selections REVOKE satiri silindi': [boz(MIG, revokeSatiri('wizard_selections'), ''), 'revoke sayisi 21 degil'],
      'user_profiles REVOKE satiri silindi': [boz(MIG, UP_REVOKE, ''), 'revoke sayisi 21 degil'],
      'venthub_orders REVOKE satiri silindi': [boz(MIG, SON_REVOKE, ''), 'revoke sayisi 21 degil'],
      'fazladan tekrar REVOKE satiri': [boz(MIG, revokeSatiri('brands'), `${revokeSatiri('brands')}${revokeSatiri('brands')}`), 'revoke sayisi 21 degil'],
      'organizations yetki listesinden maintain dustu': [boz(MIG, 'references, maintain on public.organizations from', 'references on public.organizations from'), 'revoke ifadeleri beklenen kume degil'],
      'shipping_idempotency rolu eksildi (yalniz anon)': [boz(MIG, 'on public.shipping_idempotency from anon, authenticated', 'on public.shipping_idempotency from anon'), 'revoke ifadeleri beklenen kume degil'],
      'user_profiles yetki listesinden truncate dustu': [boz(MIG, 'revoke truncate, trigger, references, maintain on public.user_profiles', 'revoke trigger, references, maintain on public.user_profiles'), 'revoke ifadeleri beklenen kume degil'],
      'user_profiles revoke insert/update/delete da kaldirir': [boz(MIG, 'revoke truncate, trigger, references, maintain on public.user_profiles', 'revoke insert, update, delete, truncate, trigger, references, maintain on public.user_profiles'), 'user_profiles: INSERT/UPDATE/DELETE kaldirilmis'],
      'venthub_orders revoke delete da kaldirir': [boz(MIG, 'revoke truncate, trigger, references, maintain on public.venthub_orders', 'revoke delete, truncate, trigger, references, maintain on public.venthub_orders'), 'venthub_orders: INSERT/UPDATE/DELETE kaldirilmis'],
      'fazladan on table biçiminde select revoke': [boz(MIG, SON_REVOKE, `${SON_REVOKE}revoke select on table public.brands from anon;\n`), 'SELECT kaldirilmis'],
      'fazladan service_role revoke (on table)': [boz(MIG, SON_REVOKE, `${SON_REVOKE}revoke delete on table public.organizations from service_role;\n`), 'service_role/postgres kaldirilmis'],
      'fazladan tirnakli sema ve tablo revoke': [boz(MIG, SON_REVOKE, `${SON_REVOKE}revoke update on "public"."brands" from service_role;\n`), 'service_role/postgres kaldirilmis'],
      'fazladan semasiz tablo revoke': [boz(MIG, SON_REVOKE, `${SON_REVOKE}revoke update on brands from authenticated;\n`), 'revoke sayisi 21 degil'],
      'fazladan on all tables in schema revoke': [boz(MIG, SON_REVOKE, `${SON_REVOKE}revoke select on all tables in schema public from anon;\n`), 'revoke sayisi 21 degil'],
      'fazladan kolon duzeyi revoke': [boz(MIG, SON_REVOKE, `${SON_REVOKE}revoke update (tenant_id) on public.venthub_orders from authenticated;\n`), 'kolon duzeyi revoke'],
      'fazladan kolon duzeyi insert revoke': [boz(MIG, SON_REVOKE, `${SON_REVOKE}revoke insert (tenant_id) on public.user_profiles from anon;\n`), 'kolon duzeyi revoke'],
      'fazladan grant': [boz(MIG, SON_REVOKE, `${SON_REVOKE}grant select on public.venthub_orders to anon;\n`), 'grant yazilmis'],
      'fazladan kolon duzeyi grant': [boz(MIG, SON_REVOKE, `${SON_REVOKE}grant update (tenant_id) on public.venthub_orders to authenticated;\n`), 'grant yazilmis'],
      'fazladan politika silme (baska politika)': [boz(MIG, SON_REVOKE, `${SON_REVOKE}drop policy ornek on public.wizard_selections;\n`), 'drop policy sayisi 1 degil'],
      'fazladan politika yaratma': [boz(MIG, SON_REVOKE, `${SON_REVOKE}create policy ornek on public.wizard_selections for select to anon using (true);\n`), 'politika/tetik/tablo degisikligi'],
      'fazladan RLS kapatma': [boz(MIG, SON_REVOKE, `${SON_REVOKE}alter table public.wizard_selections disable row level security;\n`), 'politika/tetik/tablo degisikligi'],
      'fazladan alter default privileges': [boz(MIG, SON_REVOKE, `${SON_REVOKE}alter default privileges in schema public revoke select on tables from anon;\n`), 'izinsiz ifade'],
      'fazladan update': [boz(MIG, SON_REVOKE, `${SON_REVOKE}update public.brands set name = 'x';\n`), 'izinsiz ifade'],
      'fazladan delete from': [boz(MIG, SON_REVOKE, `${SON_REVOKE}delete from public.brands;\n`), 'izinsiz ifade'],
      'fazladan insert into': [boz(MIG, SON_REVOKE, `${SON_REVOKE}insert into public.brands (name) values ('x');\n`), 'izinsiz ifade'],
      'fazladan drop view': [boz(MIG, SON_REVOKE, `${SON_REVOKE}drop view public.ornek;\n`), 'izinsiz ifade'],
      'fazladan alter role': [boz(MIG, SON_REVOKE, `${SON_REVOKE}alter role anon with bypassrls;\n`), 'izinsiz ifade'],
      'fazladan drop table': [boz(MIG, SON_REVOKE, `${SON_REVOKE}drop table public.brands;\n`), 'izinsiz ifade'],
      'fazladan RLS kapatma (izinsiz ifade)': [boz(MIG, SON_REVOKE, `${SON_REVOKE}alter table public.wizard_selections disable row level security;\n`), 'izinsiz ifade'],
      'dogrulama blogunda delete': [boz(MIG, "raise exception 'ws_anon_insert politikasi hala var';", 'delete from public.brands;'), 'do blogunda izinsiz fiil'],
      'ikinci do blogu': [boz(MIG, 'commit;', "do $$ begin perform 1; end $$;\ncommit;"), 'do blogu sayisi 1 degil'],
      'ws_anon_insert dusurme ifadesi silindi': [boz(MIG, `${POLITIKA_DUS}\n`, ''), 'ws_anon_insert dusurme ifadesi 1 degil'],
      'dusurulen politika adi degisti': [boz(MIG, 'drop policy if exists ws_anon_insert', 'drop policy if exists ws_baska'), 'ws_anon_insert dusurme ifadesi 1 degil'],
      'dusurulen politikanin tablosu degisti': [boz(MIG, 'drop policy if exists ws_anon_insert on public.wizard_selections;', 'drop policy if exists ws_anon_insert on public.brands;'), 'ws_anon_insert dusurme ifadesi 1 degil'],
      // REVOKE sayısı 21'de kalır: yalnız küme sınanır
      'sayi 21 kalir: brands yerine quote_email_events (yasak tablo)': [boz(MIG, 'maintain on public.brands from', 'maintain on public.quote_email_events from'), 'yasak tablo geciyor'],
      'sayi 21 kalir: tenants yasak tablo': [boz(MIG, 'maintain on public.client_errors from', 'maintain on public.tenants from'), 'yasak tablo geciyor'],
      'sayi 21 kalir: venthub_quote_items yasak tablo': [boz(MIG, 'maintain on public.currency_rates from', 'maintain on public.venthub_quote_items from'), 'yasak tablo geciyor'],
      'sayi 21 kalir: venthub_quotes yasak tablo': [boz(MIG, 'maintain on public.price_lists from', 'maintain on public.venthub_quotes from'), 'yasak tablo geciyor'],
      'sayi 21 kalir: brands yerine select': [boz(MIG, 'revoke insert, update, delete, truncate, trigger, references, maintain on public.brands', 'revoke select, update, delete, truncate, trigger, references, maintain on public.brands'), 'SELECT kaldirilmis'],
      'sayi 21 kalir: organizations authenticated yerine service_role': [boz(MIG, 'on public.organizations from anon, authenticated;', 'on public.organizations from anon, service_role;'), 'service_role/postgres kaldirilmis'],
      'sayi 21 kalir: tablo adi degisti (shipping_idempotency yerine brands)': [boz(MIG, 'maintain on public.shipping_idempotency from', 'maintain on public.brands from'), 'revoke ifadeleri beklenen kume degil'],
    }
    for (const [ad, [sql, beklenen]] of Object.entries(sabotajlar)) {
      expect(sql, ad).not.toBe(MIG)
      const ihlaller = migrasyonIhlalleri(sql)
      expect(ihlaller.length, `sabotaj yakalanmadi: ${ad}`).toBeGreaterThan(0)
      expect(ihlaller.join(' | '), `sabotaj yanlis gerekceyle yakalandi: ${ad}`).toContain(beklenen)
    }
    // sayıyı 21'de tutan kollar gerçekten 21 REVOKE içerir
    for (const ad of Object.keys(sabotajlar).filter((a) => a.startsWith('sayi 21 kalir'))) {
      expect(fiilSayisi(sabotajlar[ad]?.[0] ?? '', 'revoke'), ad).toBe(21)
    }
    // denkdeğer yazım (on table) ihlal DEĞİLDİR: ayrıştırıcı biçimi tanır
    const denk = boz(MIG, 'maintain on public.brands from', 'maintain on table public.brands from')
    expect(ifadeler(denk, 'revoke')).toEqual(BEKLENEN_REVOKE)
    expect(migrasyonIhlalleri(denk)).toEqual([])
    // geri alma sabotajları: [bozuk metin, beklenen ihlal iletisinden parça]
    const GRANT_OI = 'grant insert, update, delete, truncate, trigger, references, maintain on public.venthub_order_items to authenticated;\n'
    const geriSabotajlar: Array<[string, string, string]> = [
      ['venthub_order_items GRANT satiri silindi', boz(GERI, GRANT_OI, ''), 'grant sayisi 21 degil'],
      ['venthub_order_items anon da kazandi', boz(GERI, GRANT_OI, GRANT_OI.replace('to authenticated', 'to anon, authenticated')), 'grant ifadeleri beklenen kume degil'],
      ['venthub_orders anon da kazandi', boz(GERI, 'maintain on public.venthub_orders to authenticated', 'maintain on public.venthub_orders to anon, authenticated'), 'grant ifadeleri beklenen kume degil'],
      ['brands rolu eksildi', boz(GERI, 'on public.brands to anon, authenticated', 'on public.brands to authenticated'), 'grant ifadeleri beklenen kume degil'],
      ['user_profiles yetki dustu', boz(GERI, 'grant truncate, trigger, references, maintain on public.user_profiles', 'grant truncate, trigger, references on public.user_profiles'), 'grant ifadeleri beklenen kume degil'],
      ['fazladan revoke', boz(GERI, GRANT_OI, `${GRANT_OI}revoke select on public.brands from anon;\n`), 'geri almada revoke var'],
      ['fazladan select grant', boz(GERI, GRANT_OI, `${GRANT_OI}grant select on table public.brands to anon;\n`), 'grant sayisi 21 degil'],
      ['politika yaratma satiri silindi', boz(GERI, `${POLITIKA_YARAT}\n`, ''), 'ws_anon_insert yaratma ifadesi birebir degil'],
      ['politika kontrolu degisti', boz(GERI, 'with check (tenant_id = public.jwt_tenant_id())', 'with check (true)'), 'ws_anon_insert yaratma ifadesi birebir degil'],
      ['politika kontrolunde sema nitelemesi dustu', boz(GERI, 'with check (tenant_id = public.jwt_tenant_id())', 'with check (tenant_id = jwt_tenant_id())'), 'ws_anon_insert yaratma ifadesi birebir degil'],
      ['fazladan alter default privileges', boz(GERI, GRANT_OI, `${GRANT_OI}alter default privileges in schema public grant select on tables to anon;\n`), 'izinsiz ifade'],
      ['fazladan update', boz(GERI, GRANT_OI, `${GRANT_OI}update public.brands set name = 'x';\n`), 'izinsiz ifade'],
      ['fazladan delete from', boz(GERI, GRANT_OI, `${GRANT_OI}delete from public.brands;\n`), 'izinsiz ifade'],
      ['fazladan drop view', boz(GERI, GRANT_OI, `${GRANT_OI}drop view public.ornek;\n`), 'izinsiz ifade'],
      ['fazladan alter role', boz(GERI, GRANT_OI, `${GRANT_OI}alter role anon with bypassrls;\n`), 'izinsiz ifade'],
      ['fazladan drop table', boz(GERI, GRANT_OI, `${GRANT_OI}drop table public.brands;\n`), 'izinsiz ifade'],
      ['fazladan RLS kapatma', boz(GERI, GRANT_OI, `${GRANT_OI}alter table public.wizard_selections disable row level security;\n`), 'izinsiz ifade'],
      ['denetim blogu silindi', boz(GERI, /do \$\$[\s\S]*end \$\$;\n\n/.exec(GERI)?.[0] ?? '', ''), 'do blogu sayisi 1 degil'],
      ['denetim blogunda delete', boz(GERI, "raise exception 'geri alma: ws_anon_insert politikasi donmedi';", 'delete from public.brands;'), 'do blogunda izinsiz fiil'],
      ['politika rolu degisti', boz(GERI, 'for insert to anon with check', 'for insert to authenticated with check'), 'ws_anon_insert yaratma ifadesi birebir degil'],
      ['yaratmadan once drop yok', boz(GERI, `${POLITIKA_DUS}\n`, ''), 'yaratmadan once drop policy if exists yok'],
      ['yasak tablo grant', boz(GERI, 'maintain on public.brands to anon, authenticated', 'maintain on public.venthub_quotes to anon, authenticated'), 'yasak tablo geciyor'],
    ]
    for (const [ad, sql, beklenen] of geriSabotajlar) {
      expect(sql, ad).not.toBe(GERI)
      const ihlaller = geriAlmaIhlalleri(sql)
      expect(ihlaller.length, `geri alma sabotaji yakalanmadi: ${ad}`).toBeGreaterThan(0)
      expect(ihlaller.join(' | '), `geri alma sabotaji yanlis gerekceyle yakalandi: ${ad}`).toContain(beklenen)
    }
  })
})

// ───────────────────────────── gerçek Postgres ─────────────────────────────

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()
const ZORUNLU = process.env.VENTHUB_TEST_PG_ZORUNLU === '1'

/** Beklenen önceki yetki kümesi (canlı ölçüm): tablo×rol → yetkiler. */
function beklenenOnce(tablo: string, rol: string): string[] {
  if (rol !== 'anon') return TUM_YETKI
  if (ANON_YOK.includes(tablo)) return []
  return ANON_SELECT.includes(tablo) ? TUM_YETKI : YAZMA7
}

/** Beklenen sonraki yetki kümesi. */
function beklenenSonra(tablo: string, rol: string): string[] {
  const once = beklenenOnce(tablo, rol)
  if (rol === 'service_role') return once
  const kaldirilan = A19.includes(tablo) ? YAZMA7 : DORT
  return once.filter((p) => !kaldirilan.includes(p))
}

describe('INV-TABLO-YETKI-DARALTMA-3 · zorunlu kip', () => {
  it('ZORUNLU kipte veritabanı adresi VAR (yokluk "temiz" değil, "ölçülemedi"dir)', () => {
    if (ZORUNLU) expect(URL_, 'VENTHUB_TEST_PG_URL yok: STS-67 rol davranisi OLCULEMEDI').not.toBe('')
  })
})

describe.skipIf(!URL_)("INV-TABLO-YETKI-DARALTMA-3 · gerçek Postgres'te rol bazlı davranış", () => {
  const son = `${Date.now().toString(36)}_${process.pid}`
  const DB = `vh_golge_sts67b_${son}`
  let yonetim: Client
  let c: Client
  let surum17 = false

  const urlDb = (ad: string): string => {
    const u = new URL(URL_)
    u.pathname = `/${ad}`
    return u.toString()
  }

  /** tablo/rol → sıralı yetki listesi (postgres bağlantısından, has_table_privilege). */
  const matris = async (): Promise<Record<string, string>> => {
    const r = await c.query<{ k: string; y: string | null }>(
      `select t.tbl || '/' || r.rol as k,
              (select string_agg(p, ',' order by p) from unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER','REFERENCES','MAINTAIN']) p
                where has_table_privilege(r.rol, 'public.' || t.tbl, p)) as y
         from unnest($1::text[]) t(tbl) cross join unnest(array['anon','authenticated','service_role']) r(rol)`,
      [TUM21],
    )
    return Object.fromEntries(r.rows.map((x) => [x.k, x.y ?? '']))
  }

  const beklenenMatris = (f: (t: string, r: string) => string[]): Record<string, string> =>
    Object.fromEntries(TUM21.flatMap((t) => ['anon', 'authenticated', 'service_role'].map((r) => [`${t}/${r}`, [...f(t, r)].sort().join(',')])))

  const politikalar = async (): Promise<string[]> => {
    const r = await c.query<{ policyname: string }>("select policyname from pg_policies where schemaname = 'public' and tablename = 'wizard_selections' order by 1")
    return r.rows.map((x) => x.policyname)
  }

  /** `begin; set local role <rol>; <sorgu>; rollback` — hata kodunu ya da satır sayısını döner. */
  const rolIle = async (rol: 'anon' | 'authenticated', sorgu: string): Promise<{ kod: string | null; satir: number | null }> => {
    await c.query('begin')
    try {
      await c.query(`set local role ${rol}`)
      const r = await c.query(sorgu)
      return { kod: null, satir: r.rowCount }
    } catch (e) {
      return { kod: (e as { code?: string }).code ?? 'bilinmiyor', satir: null }
    } finally {
      await c.query('rollback')
    }
  }

  /** Rol olarak çalıştırılan sorgunun hata iletisi ('' = hata yok). Yetki reddi ile RLS reddini ayırt etmek için. */
  const rolHata = async (rol: 'anon' | 'authenticated', sorgu: string): Promise<string> => {
    await c.query('begin')
    try {
      await c.query(`set local role ${rol}`)
      await c.query(sorgu)
      return ''
    } catch (e) {
      return (e as Error).message
    } finally {
      await c.query('rollback')
    }
  }

  /** Bozuk migration kopyasını uygular; beklenen: doğrulama bloğu hata verir ve işlem geri alınır. Hata mesajını döner ('' = kabul edildi). */
  const reddedilir = async (sql: string): Promise<string> => {
    try {
      await c.query(sql)
    } catch (e) {
      await c.query('rollback')
      return (e as Error).message
    }
    return ''
  }

  beforeAll(async () => {
    yonetim = new Client({ connectionString: URL_ })
    await yonetim.connect()
    const k = await yonetim.query<{ s: number; t: string | null }>(
      "select current_setting('server_version_num')::int as s, to_regclass('public.venthub_orders')::text as t",
    )
    if (k.rows[0]?.t) throw new Error('VENTHUB_TEST_PG_URL gercek bir veritabanina benziyor (venthub_orders var): hicbir sey yazilmadi')
    surum17 = (k.rows[0]?.s ?? 0) >= 170000
    if (!surum17) {
      // Zorunlu kipte 17'den eski sunucu "temiz" sayılmaz: MAINTAIN yetkisi 17'de başlar, davranış ÖLÇÜLEMEDİ.
      if (ZORUNLU) throw new Error(`VENTHUB_TEST_PG_ZORUNLU=1 ama sunucu PostgreSQL 17'den eski (${k.rows[0]?.s}): STS-67 rol davranisi OLCULEMEDI`)
      return
    }
    await yonetim.query(`create database "${DB}"`)
    c = new Client({ connectionString: urlDb(DB) })
    await c.connect()
    const tablolar = TUM21.map((t) => `create table public.${t} (id uuid primary key default gen_random_uuid(), tenant_id uuid); insert into public.${t} (tenant_id) values ('11111111-1111-1111-1111-111111111111');`).join('\n')
    // önceki yetki kümesi (canlı ölçüm): anon yalnız ölçülen tablolarda SELECT'li; iki tabloda anon'un hiç yetkisi yok
    const yetkiler = TUM21.map((t) => {
      if (ANON_YOK.includes(t)) return `grant all on public.${t} to authenticated, service_role;`
      return ANON_SELECT.includes(t)
        ? `grant all on public.${t} to anon, authenticated, service_role;`
        : `grant all on public.${t} to anon, authenticated, service_role; revoke select on public.${t} from anon;`
    }).join('\n')
    await c.query(`
      do $$ begin
        if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
        if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
        if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
      end $$;
      grant usage on schema public to anon, authenticated, service_role;
      create function public.jwt_tenant_id() returns uuid language sql stable as $f$ select '11111111-1111-1111-1111-111111111111'::uuid $f$;
      ${tablolar}
      ${yetkiler}
      alter table public.wizard_selections enable row level security;
      create policy ws_anon_insert on public.wizard_selections as permissive for insert to anon with check (tenant_id = jwt_tenant_id());
      create policy ws_auth_select on public.wizard_selections as permissive for select to authenticated using (true);
    `)
  }, 120_000)

  afterAll(async () => {
    await c?.end().catch(() => undefined)
    if (yonetim) {
      await yonetim.query(`drop database if exists "${DB}" with (force)`).catch(() => undefined)
      await yonetim.end().catch(() => undefined)
    }
  }, 120_000)

  it('ÖNCE: tablo×rol×yetki matrisi ölçülen önceki kümeyle AYNI; ws_anon_insert var; anon wizard_selections INSERT çalışır', async (ctx) => {
    if (!surum17) ctx.skip()
    expect(await matris()).toEqual(beklenenMatris(beklenenOnce))
    expect(await politikalar()).toEqual(['ws_anon_insert', 'ws_auth_select'])
    expect(await rolIle('anon', "insert into public.wizard_selections (tenant_id) values ('11111111-1111-1111-1111-111111111111')")).toEqual({ kod: null, satir: 1 })
  })

  it('bozuk migration kopyaları KENDİ doğrulama bloğunda reddedilir ve işlem geri alınır (durum değişmez)', async (ctx) => {
    if (!surum17) ctx.skip()
    // her kol: [bozuk metin, doğrulama bloğunun vermesi beklenen hata iletisinden parça]
    const bozuklar: Record<string, [string, string]> = {
      'brands REVOKE satiri yok': [boz(MIG, revokeSatiri('brands'), ''), 'brands INSERT hala anon'],
      'venthub_order_items REVOKE satiri yok': [boz(MIG, revokeSatiri('venthub_order_items'), ''), 'venthub_order_items INSERT hala authenticated'],
      'wizard_selections REVOKE satiri yok': [boz(MIG, revokeSatiri('wizard_selections'), ''), 'wizard_selections INSERT hala anon'],
      'shipping_webhook_events rolu eksik (yalniz anon)': [boz(MIG, 'on public.shipping_webhook_events from anon, authenticated', 'on public.shipping_webhook_events from anon'), 'shipping_webhook_events INSERT hala authenticated'],
      'user_profiles REVOKE satiri yok': [boz(MIG, UP_REVOKE, ''), 'user_profiles TRUNCATE hala anon'],
      'venthub_orders REVOKE satiri yok': [boz(MIG, SON_REVOKE, ''), 'venthub_orders TRUNCATE hala authenticated'],
      'user_profiles INSERT anon icin de kaldirildi': [boz(MIG, SON_REVOKE, `${SON_REVOKE}revoke insert on public.user_profiles from anon;\n`), 'user_profiles INSERT anon icin kayboldu'],
      'venthub_orders DELETE authenticated icin de kaldirildi': [boz(MIG, SON_REVOKE, `${SON_REVOKE}revoke delete on public.venthub_orders from authenticated;\n`), 'venthub_orders DELETE authenticated icin kayboldu'],
      'venthub_orders anon icin INSERT acildi': [boz(MIG, SON_REVOKE, `${SON_REVOKE}grant insert on public.venthub_orders to anon;\n`), 'venthub_orders INSERT anon icin ortaya cikti'],
      'fazladan select revoke (brands authenticated)': [boz(MIG, SON_REVOKE, `${SON_REVOKE}revoke select on public.brands from authenticated;\n`), 'brands SELECT authenticated icin kayboldu'],
      'fazladan select revoke (price_lists anon)': [boz(MIG, SON_REVOKE, `${SON_REVOKE}revoke select on public.price_lists from anon;\n`), 'price_lists SELECT anon icin kayboldu'],
      'fazladan service_role revoke': [boz(MIG, SON_REVOKE, `${SON_REVOKE}revoke delete on public.organizations from service_role;\n`), 'service_role DELETE yetkisi organizations icin degisti'],
      'organizations icin anon SELECT acildi': [boz(MIG, SON_REVOKE, `${SON_REVOKE}grant select on public.organizations to anon;\n`), 'organizations SELECT anon icin ortaya cikti'],
      'user_profiles icin anon SELECT acildi': [boz(MIG, SON_REVOKE, `${SON_REVOKE}grant select on public.user_profiles to anon;\n`), 'user_profiles SELECT anon icin ortaya cikti'],
      'service_role TRUNCATE kaldirildi': [boz(MIG, SON_REVOKE, `${SON_REVOKE}revoke truncate on public.brands from service_role;\n`), 'service_role TRUNCATE yetkisi brands icin degisti'],
      'service_role MAINTAIN kaldirildi': [boz(MIG, SON_REVOKE, `${SON_REVOKE}revoke maintain on public.wizard_selections from service_role;\n`), 'service_role MAINTAIN yetkisi wizard_selections icin degisti'],
      'ws_anon_insert dusurme satiri yok': [boz(MIG, `${POLITIKA_DUS}\n`, ''), 'ws_anon_insert politikasi hala var'],
    }
    for (const [ad, [sql, beklenen]] of Object.entries(bozuklar)) {
      const hata = await reddedilir(sql)
      expect(hata, `bozuk migration KABUL EDILDI: ${ad}`).not.toBe('')
      expect(hata, `yanlis gerekceyle reddedildi: ${ad}`).toContain(beklenen)
    }
    // hiçbiri uygulanmadı: ön durum aynen
    expect(await matris()).toEqual(beklenenMatris(beklenenOnce))
    expect(await politikalar()).toEqual(['ws_anon_insert', 'ws_auth_select'])
  })

  it('migration OLDUĞU GİBİ uygulanır; İKİNCİ uygulama da hatasız (idempotent)', async (ctx) => {
    if (!surum17) ctx.skip()
    await c.query(MIG)
    await c.query(MIG)
  })

  it('SONRA: tablo×rol×yetki matrisi beklenen sonla AYNI; ws_anon_insert yok, diğer politika duruyor', async (ctx) => {
    if (!surum17) ctx.skip()
    expect(await matris()).toEqual(beklenenMatris(beklenenSonra))
    expect(await politikalar()).toEqual(['ws_auth_select'])
  })

  it('SONRA: 19 tabloda anon ve authenticated yazma/truncate 42501; authenticated SELECT çalışır; anon SELECT önceki gibi', async (ctx) => {
    if (!surum17) ctx.skip()
    for (const t of A19) {
      for (const rol of ['anon', 'authenticated'] as const) {
        expect((await rolIle(rol, `insert into public.${t} (tenant_id) values (null)`)).kod, `${rol} insert ${t}`).toBe('42501')
        expect((await rolIle(rol, `update public.${t} set tenant_id = null`)).kod, `${rol} update ${t}`).toBe('42501')
        expect((await rolIle(rol, `delete from public.${t}`)).kod, `${rol} delete ${t}`).toBe('42501')
        expect((await rolIle(rol, `truncate public.${t}`)).kod, `${rol} truncate ${t}`).toBe('42501')
      }
      expect(await rolIle('authenticated', `select id from public.${t}`), `authenticated select ${t}`).toEqual({ kod: null, satir: 1 })
      const anonSelect = await rolIle('anon', `select id from public.${t}`)
      if (ANON_SELECT.includes(t)) expect(anonSelect, `anon select ${t}`).toEqual({ kod: null, satir: 1 })
      else expect(anonSelect.kod, `anon select ${t} (onceden de yok)`).toBe('42501')
    }
  })

  it('SONRA: user_profiles ve venthub_orders — INSERT/UPDATE/DELETE önceki gibi çalışır, TRUNCATE 42501', async (ctx) => {
    if (!surum17) ctx.skip()
    for (const t of B2) {
      expect(await rolIle('authenticated', `insert into public.${t} (tenant_id) values (null)`), `authenticated insert ${t}`).toEqual({ kod: null, satir: 1 })
      expect(await rolIle('authenticated', `update public.${t} set tenant_id = null`), `authenticated update ${t}`).toEqual({ kod: null, satir: 1 })
      expect(await rolIle('authenticated', `delete from public.${t}`), `authenticated delete ${t}`).toEqual({ kod: null, satir: 1 })
      expect((await rolIle('authenticated', `truncate public.${t}`)).kod, `authenticated truncate ${t}`).toBe('42501')
      expect((await rolIle('anon', `truncate public.${t}`)).kod, `anon truncate ${t}`).toBe('42501')
    }
    // user_profiles: anon yazma yetkileri önceki gibi (SELECT yok; RLS'siz geçici tabloda yazma çalışır)
    expect(await rolIle('anon', "insert into public.user_profiles (tenant_id) values (null)")).toEqual({ kod: null, satir: 1 })
    expect(await rolIle('anon', 'update public.user_profiles set tenant_id = null')).toEqual({ kod: null, satir: 1 })
    expect(await rolIle('anon', 'delete from public.user_profiles')).toEqual({ kod: null, satir: 1 })
    // venthub_orders: anon'un önceden de hiçbir yetkisi yoktu
    expect((await rolIle('anon', "insert into public.venthub_orders (tenant_id) values (null)")).kod).toBe('42501')
    expect((await rolIle('anon', 'select id from public.venthub_orders')).kod).toBe('42501')
  })

  it('SONRA: anon wizard_selections INSERT artık 42501; service_role dört yetkiyle 21 tabloda duruyor', async (ctx) => {
    if (!surum17) ctx.skip()
    // yetki reddi (RLS reddi değil): ileti "permission denied for table", RLS iletisi "row-level security" olurdu
    const ret = await rolHata('anon', "insert into public.wizard_selections (tenant_id) values ('11111111-1111-1111-1111-111111111111')")
    expect(ret).toContain('permission denied for table wizard_selections')
    expect(ret).not.toContain('row-level security')
    expect((await rolIle('anon', "insert into public.wizard_selections (tenant_id) values ('11111111-1111-1111-1111-111111111111')")).kod).toBe('42501')
    const m = await matris()
    for (const t of TUM21) {
      for (const p of ['SELECT', 'INSERT', 'UPDATE', 'DELETE']) expect(m[`${t}/service_role`], `${t} ${p}`).toContain(p)
    }
  })

  it('bozuk geri alma kopyaları KENDİ denetim bloğunda reddedilir ve işlem geri alınır (durum değişmez)', async (ctx) => {
    if (!surum17) ctx.skip()
    const bozuklar: Record<string, [string, string]> = {
      'brands GRANT satiri yok': [boz(GERI, 'grant insert, update, delete, truncate, trigger, references, maintain on public.brands to anon, authenticated;\n', ''), 'brands INSERT anon icin donmedi'],
      'venthub_order_items GRANT satiri yok': [boz(GERI, 'grant insert, update, delete, truncate, trigger, references, maintain on public.venthub_order_items to authenticated;\n', ''), 'venthub_order_items INSERT authenticated icin donmedi'],
      'user_profiles GRANT satiri yok': [boz(GERI, 'grant truncate, trigger, references, maintain on public.user_profiles to anon, authenticated;\n', ''), 'user_profiles TRUNCATE anon icin donmedi'],
      'venthub_orders GRANT satiri yok': [boz(GERI, 'grant truncate, trigger, references, maintain on public.venthub_orders to authenticated;\n', ''), 'venthub_orders TRUNCATE authenticated icin donmedi'],
      'politika yaratma satiri yok': [boz(GERI, `${POLITIKA_YARAT}\n`, ''), 'ws_anon_insert politikasi donmedi'],
    }
    for (const [ad, [sql, beklenen]] of Object.entries(bozuklar)) {
      const hata = await reddedilir(sql)
      expect(hata, `bozuk geri alma KABUL EDILDI: ${ad}`).not.toBe('')
      expect(hata, `yanlis gerekceyle reddedildi: ${ad}`).toContain(beklenen)
    }
    expect(await matris()).toEqual(beklenenMatris(beklenenSonra))
    expect(await politikalar()).toEqual(['ws_auth_select'])
  })

  it('geri alma betiği matrisi ve politikayı AYNEN döndürür', async (ctx) => {
    if (!surum17) ctx.skip()
    await c.query(GERI)
    expect(await matris()).toEqual(beklenenMatris(beklenenOnce))
    expect(await politikalar()).toEqual(['ws_anon_insert', 'ws_auth_select'])
    const d = await c.query<{ cmd: string; roles: string; with_check: string }>(
      "select cmd, roles::text as roles, with_check from pg_policies where schemaname = 'public' and tablename = 'wizard_selections' and policyname = 'ws_anon_insert'",
    )
    expect(d.rows[0]?.cmd).toBe('INSERT')
    expect(d.rows[0]?.roles).toBe('{anon}')
    expect(d.rows[0]?.with_check).toContain('tenant_id = jwt_tenant_id()')
    expect(await rolIle('anon', "insert into public.wizard_selections (tenant_id) values ('11111111-1111-1111-1111-111111111111')")).toEqual({ kod: null, satir: 1 })
  })

  it('geri alma betiği ikinci kez de hatasız (idempotent), ardından migration yeniden uygulanır (tersinir)', async (ctx) => {
    if (!surum17) ctx.skip()
    await c.query(GERI)
    expect(await matris()).toEqual(beklenenMatris(beklenenOnce))
    await c.query(MIG)
    expect(await matris()).toEqual(beklenenMatris(beklenenSonra))
    expect(await politikalar()).toEqual(['ws_auth_select'])
  })
})
