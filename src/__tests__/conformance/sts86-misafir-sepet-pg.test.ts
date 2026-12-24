// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'

import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-STS86-P1-PG-1 · STS-86 P1: misafir sepet + katalog kalemi migration'ının DAVRANIŞI gerçek Postgres'te.
 *
 * `sts86-misafir-sepet-migration.test.ts` migration METNİNİ okur; bu dosya TAM şema tabanını (2026-12-24) yükler, eski veriyi (ürün, eski sipariş) ve
 * katalog fixture'ını yazar, sonra STS-86 migration'ını uygular ve ölçer. Şartlar (plan v7 §2 "P1 PR'ına girenler"): Y1 stok, Y2 vitrin_fiyat, Y3 kalem
 * kolonları, Y4 fiyat karşılaştırması, Y5 geri alma, M5 bileşik FK; OPS eki ONAY. Her şartın adıyla kimlenebilen testi vardır (test adı etikete başlar).
 *
 * KOŞUM: `VENTHUB_TEST_PG_URL` (CREATEDB + süper kullanıcı). Test URL deki veritabanına YAZMAZ; geçici şablon ve kopya veritabanları açar ve siler
 * (adlarında "golge" geçer). Adres yoksa DB kolları ATLANIR ve atlanmış kol YEŞİL DEĞİLDİR; CI: `VENTHUB_TEST_PG_ZORUNLU=1`.
 * ⚠SINIRLAR: Supabase taklidi: auth.uid()/auth.role() `request.jwt.claims` okur (rol claim'i yoksa service_role sayılır: adjust_stock yetki kapısı için);
 * pg_cron yok (zamanlama koruması sahte `cron` şemasıyla ayrıca sınanır); vault/net taklit; tablo sahibi süper kullanıcı (FORCE RLS ölçülmez);
 * fixture katalog satırları tetikler kapalı (session_replication_role = replica) yazılır, katalog doğrulama RPC'si bu işin konusu değildir;
 * tabanın pgroonga/pg_net/supabase_vault gibi uzantı ifadeleri bu ortamda düşer (beklenen, anahtar nesneler ayrıca denetlenir).
 */

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()
const ZORUNLU = process.env.VENTHUB_TEST_PG_ZORUNLU === '1'

const KOK = path.resolve(__dirname, '../../..')
const DAMGA = '20261224210000'
const YOL = {
  onsoz: path.join(KOK, 'supabase/baselines/00_golge_onsoz.sql'),
  taban: path.join(KOK, 'supabase/baselines/2026-12-24_public_schema.sql'),
  alt419: path.join(KOK, 'supabase/migrations/20261224200000_siparis_kolon_yetki_daraltma.sql'),
  mig: path.join(KOK, `supabase/migrations/${DAMGA}_sts86_misafir_sepet_katalog_kalem.sql`),
  geri: path.join(KOK, `scripts/db/geri-alma/${DAMGA}_sts86_misafir_sepet_katalog_kalem.geri-al.sql`),
}
const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')

/** Tek dosyalık dökümü ifadelere böler (dizge, dolar-tırnak, yorum ve tırnaklı tanımlayıcı farkındalığıyla). */
function ifadelereBol(sql: string): string[] {
  const cikti: string[] = []
  const n = sql.length
  let bas = 0
  let i = 0
  while (i < n) {
    const ch = sql[i]
    if (ch === '-' && sql[i + 1] === '-') {
      const j = sql.indexOf('\n', i)
      i = j < 0 ? n : j
      continue
    }
    if (ch === '/' && sql[i + 1] === '*') {
      const j = sql.indexOf('*/', i + 2)
      i = j < 0 ? n : j + 2
      continue
    }
    if (ch === "'") {
      i++
      while (i < n) {
        if (sql[i] === "'") {
          if (sql[i + 1] === "'") {
            i += 2
            continue
          }
          break
        }
        i++
      }
      i++
      continue
    }
    if (ch === '"') {
      const j = sql.indexOf('"', i + 1)
      i = j < 0 ? n : j + 1
      continue
    }
    if (ch === '$') {
      const m = /^\$[A-Za-z_]*\$/.exec(sql.slice(i, i + 64))
      if (m) {
        const j = sql.indexOf(m[0], i + m[0].length)
        i = j < 0 ? n : j + m[0].length
        continue
      }
    }
    if (ch === ';') {
      cikti.push(sql.slice(bas, i + 1))
      bas = i + 1
    }
    i++
  }
  if (sql.slice(bas).trim() !== '') cikti.push(sql.slice(bas))
  return cikti.filter((s) => s.replace(/--[^\n]*/g, '').trim() !== '')
}

// ───────── sabitler (uuid biçimi: yalnız onaltılık) ─────────
const U = (s: string): string => `00000000-0000-4000-8000-0000000086${s}`
const T1 = U('a1')
const T2 = U('a2')
const VARSAYILAN_KIRACI = 'd3b07384-d113-495f-a558-8c38634e0000'
const KULLANICI = U('a9')
const KAT1 = U('b1')
const KAT2 = U('b2')
const MARKA1 = U('c1')
const MARKA2 = U('c2')
const AILE1 = U('d1')
const AILE2 = U('d2')
const M1 = U('e1') // satışta, net 1000.50 + %20
const M2 = U('e2') // satışta, net 500 + %20, stok 1
const M3 = U('e3') // teklif modu
const M4 = U('e4') // T2 kiracısının modeli
const LISTE1 = U('f1')
const LISTE2 = U('f2')
const URUN1 = U('e9') // eski products satırı
const ESKI_SIPARIS = U('ab')

/** Şablon (eski dünya): taban + taklitler + eski veri + katalog fixture'ı. STS-86 migration'ından ÖNCE. */
const TAKLIT_SQL = `
grant usage on schema auth to anon, authenticated, service_role;
create or replace function auth.uid() returns uuid language sql stable as $f$
  select nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'sub', '')::uuid
$f$;
create or replace function auth.role() returns text language sql stable as $f$
  select coalesce(nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'role', ''), 'service_role')
$f$;
create or replace view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets;
insert into vault.secrets (name, secret) values ('supabase_webhook_secret', 'sts86-test') on conflict do nothing;
`

const ESKI_DUNYA_SQL = `
insert into public.tenants (id, name) values ('${VARSAYILAN_KIRACI}', 'varsayilan'), ('${T1}', 'sts86-t1'), ('${T2}', 'sts86-t2') on conflict do nothing;
insert into auth.users (id, email) values ('${KULLANICI}', 'kullanici@golge.invalid');

set session_replication_role = replica;
insert into public.site_settings (key, value) values ('satis_kipi', '{"acik": true}'::jsonb) on conflict (key) do update set value = excluded.value;
-- O2: seri zincirinin (kategori, marka, aile) HEPSİ yayında olmalı: vitrin_fiyat_kiraci zinciri RLS modeliyle (katalog_aile_okuma_yayinda) aynı okur
insert into public.katalog_kategori (id, tenant_id, kademe, kod, baslik, ad_tr, ad_en, slug_tr, slug_en, durum) values
  ('${KAT1}', '${T1}', 1, 'kat-a', false, 'Kat A', 'Cat A', 'kat-a', 'kat-a', 'yayinda'),
  ('${KAT2}', '${T2}', 1, 'kat-b', false, 'Kat B', 'Cat B', 'kat-b', 'kat-b', 'yayinda');
insert into public.katalog_marka (id, tenant_id, kod, ad, slug, durum) values
  ('${MARKA1}', '${T1}', 'mk-a', 'Marka A', 'marka-a', 'yayinda'),
  ('${MARKA2}', '${T2}', 'mk-b', 'Marka B', 'marka-b', 'yayinda');
insert into public.katalog_aile (id, tenant_id, marka_id, kategori_id, kod, ad_tr, ad_en, slug_tr, slug_en, durum) values
  ('${AILE1}', '${T1}', '${MARKA1}', '${KAT1}', 'aile-a', 'Aile A', 'Family A', 'aile-a', 'aile-a', 'yayinda'),
  ('${AILE2}', '${T2}', '${MARKA2}', '${KAT2}', 'aile-b', 'Aile B', 'Family B', 'aile-b', 'aile-b', 'yayinda');
insert into public.katalog_model (id, tenant_id, aile_id, sku, model_kodu, ad_tr, ad_en, slug_tr, slug_en, teklif_modu, kdv_orani, durum) values
  ('${M1}', '${T1}', '${AILE1}', 'SKU-A1', 'MK-A1', 'Model A1', 'Model A1 en', 'model-a1', 'model-a1', false, 20, 'yayinda'),
  ('${M2}', '${T1}', '${AILE1}', 'SKU-A2', 'MK-A2', 'Model A2', 'Model A2 en', 'model-a2', 'model-a2', false, 20, 'yayinda'),
  ('${M3}', '${T1}', '${AILE1}', 'SKU-A3', 'MK-A3', 'Model A3', 'Model A3 en', 'model-a3', 'model-a3', true, 20, 'yayinda'),
  ('${M4}', '${T2}', '${AILE2}', 'SKU-B1', 'MK-B1', 'Model B1', 'Model B1 en', 'model-b1', 'model-b1', false, 20, 'yayinda');
insert into public.katalog_fiyat_listesi (id, tenant_id, kod, para_birimi, aktif, durum) values
  ('${LISTE1}', '${T1}', 'standart', 'TRY', true, 'yayinda'),
  ('${LISTE2}', '${T2}', 'standart', 'TRY', true, 'yayinda');
insert into public.katalog_model_fiyat (tenant_id, model_id, liste_id, para_birimi, net, kdv_orani, gecerli_bas, durum) values
  ('${T1}', '${M1}', '${LISTE1}', 'TRY', 1000.5000, 20, now() - interval '1 day', 'yayinda'),
  ('${T1}', '${M2}', '${LISTE1}', 'TRY', 500.0000, 20, now() - interval '1 day', 'yayinda'),
  ('${T1}', '${M3}', '${LISTE1}', 'TRY', 700.0000, 20, now() - interval '1 day', 'yayinda'),
  ('${T2}', '${M4}', '${LISTE2}', 'TRY', 100.0000, 20, now() - interval '1 day', 'yayinda');
insert into public.katalog_model_stok (model_id, tenant_id, stok_adedi) values ('${M1}', '${T1}', 5), ('${M2}', '${T1}', 1), ('${M3}', '${T1}', 9), ('${M4}', '${T2}', 5);
-- D8: yalnız 'yayinda' görsel sipariş anlık görüntüsüne girer; M2'nin tek görseli taslak
insert into public.katalog_model_gorsel (tenant_id, model_id, yol, foto_turu, durum) values
  ('${T1}', '${M1}', 'https://medya.venthub.com.tr/a1.jpg', 'model', 'yayinda'),
  ('${T1}', '${M2}', 'https://medya.venthub.com.tr/a2-taslak.jpg', 'model', 'taslak');
reset session_replication_role;

insert into public.products (id, name, brand, sku, stock_qty, tenant_id) values ('${URUN1}', 'Eski Urun', 'B', 'OLD-1', 5, '${T1}');
insert into public.venthub_orders (id, order_number, user_id, status, payment_status, total_amount, shipping_address, billing_address, tenant_id)
  values ('${ESKI_SIPARIS}', 'OLD-ORD-1', '${KULLANICI}', 'confirmed', 'paid', 200, '{}', '{}', '${T1}');
insert into public.venthub_order_items (order_id, product_id, product_name, unit_price, quantity, total_price, product_snapshot, unit_price_snapshot, product_name_snapshot, product_sku_snapshot, tax_rate_snapshot, tenant_id)
  values ('${ESKI_SIPARIS}', '${URUN1}', 'Eski Urun', 100, 2, 200, '{}', 100, 'Eski Urun', 'OLD-1', 20, '${T1}');
`

interface Kalem {
  model: string
  sku: string
  adet: number
  net: number
  brut: number
  kdv?: number
  liste?: string
  ad?: string
}
const K1: Kalem = { model: M1, sku: 'SKU-A1', adet: 2, net: 100050, brut: 120060, liste: LISTE1, ad: 'Model A1' }
const K2: Kalem = { model: M2, sku: 'SKU-A2', adet: 1, net: 50000, brut: 60000, liste: LISTE1, ad: 'Model A2' }

interface Hata {
  kod: string
  mesaj: string
  detay: string | null
}

describe.skipIf(!URL_)("INV-STS86-P1-PG-1 · misafir sepet ve katalog kalemi gerçek Postgres'te", () => {
  let yonetim: Client
  let c: Client
  const ONEK = `vh_golge_sts86_${Date.now().toString(36)}_${process.pid}`
  const adlar = { pre: `${ONEK}_pre`, mig: `${ONEK}_mig`, a: `${ONEK}_a`, onc: `${ONEK}_onc`, yaris: `${ONEK}_yaris`, cron: `${ONEK}_cron`, ikinci: `${ONEK}_ikinci` }
  const acilanlar: string[] = []
  let sepetSayaci = 0

  function urlDb(ad: string): string {
    const u = new URL(URL_)
    u.pathname = `/${ad}`
    return u.toString()
  }

  async function baglan(ad: string): Promise<Client> {
    const x = new Client({ connectionString: urlDb(ad) })
    await x.connect()
    return x
  }

  async function veritabaniAc(ad: string, sablon?: string): Promise<void> {
    await yonetim.query(sablon ? `create database "${ad}" template "${sablon}"` : `create database "${ad}"`)
    acilanlar.push(ad)
  }

  /** İfadeyi çalıştırır; hata yakalanırsa ayrıntısını döner (işlem açıksa savepoint ile işlemi korur). */
  async function dene(x: Client, f: () => Promise<unknown>): Promise<Hata | null> {
    await x.query('savepoint dene_sp')
    try {
      await f()
      await x.query('release savepoint dene_sp')
      return null
    } catch (e) {
      await x.query('rollback to savepoint dene_sp')
      const h = e as { code?: string; message?: string; detail?: string }
      return { kod: h.code ?? 'bilinmiyor', mesaj: h.message ?? '', detay: h.detail ?? null }
    }
  }

  /** Tek işlemlik çalıştırma; her zaman geri alınır. */
  async function tx<T>(f: () => Promise<T>): Promise<T> {
    await c.query('begin')
    try {
      return await f()
    } finally {
      await c.query('rollback')
    }
  }

  /** Rol ve claim ile (işlem içinde) çalıştırma; sonda rol sıfırlanır. */
  async function olarak<T>(rol: 'anon' | 'authenticated' | 'service_role', claims: Record<string, unknown> | null, f: () => Promise<T>): Promise<T> {
    await c.query(`set local role ${rol}`)
    if (claims) await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: rol, ...claims })])
    try {
      return await f()
    } finally {
      await c.query('reset role')
      await c.query("select set_config('request.jwt.claims', '', true)")
    }
  }

  const kiraciClaim = (t: string) => ({ app_metadata: { tenant_id: t } })

  async function kipAyarla(acik: boolean): Promise<void> {
    await c.query('set local session_replication_role = replica')
    await c.query("update public.site_settings set value = $1::jsonb where key = 'satis_kipi'", [JSON.stringify({ acik })])
    await c.query('set local session_replication_role = origin')
  }

  /** Dondurulmuş sepet yazar; toplamlar kalemlerden hesaplanır (kargo net + kargo kdv). */
  async function sepetYaz(
    x: Client,
    kalemler: Kalem[],
    o: { id?: string; tenant?: string; kargoNet?: number; kargoKdv?: number; sonKullanma?: string; durum?: string; teslim?: string } = {},
  ): Promise<string> {
    sepetSayaci += 1
    const id = o.id ?? `00000000-0000-4000-8000-${(0x860000000000 + 0x1000 + sepetSayaci).toString(16).padStart(12, '0')}`
    const kargoNet = o.kargoNet ?? 0
    const kargoKdv = o.kargoKdv ?? 0
    const arka = kalemler.reduce((t, k) => t + k.net * k.adet, 0)
    const kdv = kalemler.reduce((t, k) => t + (k.brut - k.net) * k.adet, 0) + kargoKdv
    const genel = arka + kdv + kargoNet
    const j = kalemler.map((k) => ({
      katalog_model_id: k.model,
      sku: k.sku,
      model_kodu: 'MK',
      ad: k.ad ?? k.sku,
      adet: k.adet,
      birim_brut_kurus: k.brut,
      birim_net_kurus: k.net,
      kdv_orani: k.kdv ?? 20,
      fiyat_listesi_id: k.liste ?? LISTE1,
    }))
    const hex = (n: number): string => (n + 0x1000000).toString(16).padStart(64, 'a')
    await x.query(
      `insert into public.misafir_sepet (id, tenant_id, belirtec_ozeti, sir_surumu, istek_anahtari, govde_ozeti, son_kullanma, durum, kalemler,
         ara_toplam_net_kurus, kdv_kurus, kargo_kurus, kargo_kdv_kurus, genel_toplam_kurus, teslim_yontemi)
       values ($1, $2, $3, 1, gen_random_uuid(), $4, coalesce($5::timestamptz, now() + interval '30 minutes'), $6, $7::jsonb, $8, $9, $10, $11, $12, $13)`,
      [id, o.tenant ?? T1, hex(sepetSayaci), hex(sepetSayaci + 7000), o.sonKullanma ?? null, o.durum ?? 'hazir', JSON.stringify(j), arka, kdv, kargoNet, kargoKdv, genel, o.teslim ?? 'kargo'],
    )
    return id
  }

  /** misafir_siparis_olustur çağrısı; yalnız verilen alanlar değişir. */
  function siparisSql(sepet: string, ek: Partial<Record<string, unknown>> = {}, belirtec: string | null = 'f'.repeat(64)): { sql: string; args: unknown[] } {
    const a = {
      sepet,
      tenant: T1,
      belirtec,
      user: null,
      ad: 'Ali Veli',
      eposta: 'misafir@golge.invalid',
      tel: '5551112233',
      teslimat: { adres: 'x' },
      fatura: null,
      faturaBilgi: null,
      faturaTip: 'bireysel',
      yasal: null,
      onBilgi: null,
      conv: 'conv-1',
      dil: 'tr',
      ...ek,
    }
    const js = (v: unknown): string | null => (v === null ? null : JSON.stringify(v))
    return {
      sql: 'select public.misafir_siparis_olustur($1::uuid, $2::uuid, $3::text, $4::uuid, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb, $11, $12::jsonb, $13, $14, $15) as r',
      args: [a.sepet, a.tenant, a.belirtec, a.user, a.ad, a.eposta, a.tel, js(a.teslimat), js(a.fatura), js(a.faturaBilgi), a.faturaTip, js(a.yasal), a.onBilgi, a.conv, a.dil],
    }
  }

  /** D3: belirteç özeti ek.belirtec ile verilmedikçe sepet satırındaki gerçek özet kullanılır. */
  async function siparisVer(x: Client, sepet: string, ek: Partial<Record<string, unknown>> = {}): Promise<Record<string, unknown>> {
    const belirtec = 'belirtec' in ek ? (ek.belirtec as string | null) : ((await x.query<{ b: string }>('select belirtec_ozeti as b from public.misafir_sepet where id = $1', [sepet])).rows[0]?.b ?? null)
    const { sql, args } = siparisSql(sepet, ek, belirtec)
    return (await x.query<{ r: Record<string, unknown> }>(sql, args)).rows[0].r
  }

  async function say(x: Client, sql: string): Promise<number> {
    return Number((await x.query<{ n: string }>(sql)).rows[0].n)
  }

  async function fiyatGuncelle(model: string, net: number): Promise<void> {
    await c.query('set local session_replication_role = replica')
    await c.query('update public.katalog_model_fiyat set net = $1 where model_id = $2', [net, model])
    await c.query('set local session_replication_role = origin')
  }

  beforeAll(async () => {
    yonetim = new Client({ connectionString: URL_ })
    await yonetim.connect()
    const k = await yonetim.query<{ a: string | null; b: string | null; c: boolean }>(
      "select to_regclass('public.tenants')::text as a, to_regclass('public.venthub_orders')::text as b, exists (select 1 from pg_namespace where nspname = 'auth') as c",
    )
    if (k.rows[0].a || k.rows[0].b || k.rows[0].c) throw new Error('VENTHUB_TEST_PG_URL gercek bir veritabanina benziyor: hicbir sey yazilmadi')

    // 1) ESKİ DÜNYA şablonu: önsöz + tam taban (beklenen uzantı hataları yutulur) + taklitler + eski veri + katalog fixture'ı
    await veritabaniAc(adlar.pre)
    const p = await baglan(adlar.pre)
    await p.query(lf(YOL.onsoz))
    let hata = 0
    for (const ifade of ifadelereBol(lf(YOL.taban))) {
      try {
        await p.query(ifade)
      } catch {
        hata += 1
      }
    }
    await p.query('reset search_path')
    // beklenen: yalnız eksik uzantılar/erişim yöntemleri/yayın (~11); tabanın tamamen bozuk yüklenmesi sessiz geçmesin
    if (hata > 40) throw new Error(`taban yuklemesinde beklenenden cok hata: ${hata}`)
    const anahtar = await p.query<{ n: string }>(
      `select count(*) as n from (values ('public.venthub_orders'), ('public.venthub_order_items'), ('public.katalog_model'), ('public.katalog_model_fiyat'),
         ('public.katalog_model_stok'), ('public.products'), ('public.inventory_movements'), ('public.site_settings')) v(t) where to_regclass(t) is not null`,
    )
    if (anahtar.rows[0].n !== '8') throw new Error('taban anahtar tablolari eksik yuklendi')
    await p.query(TAKLIT_SQL)
    // ALT-419 (20261224200000) tabandan sonra gelir ve canlıda STS-86'dan ÖNCE uygulanır: authenticated tablo SELECT'i kalkar, kolon grant'ı kalır
    await p.query(lf(YOL.alt419))
    await p.query('reset statement_timeout; reset lock_timeout')
    await p.query(ESKI_DUNYA_SQL)
    await p.end()

    // 2) MİGRATION UYGULANMIŞ şablon: eski dünya + STS-86
    await veritabaniAc(adlar.mig, adlar.pre)
    const m = await baglan(adlar.mig)
    await m.query(lf(YOL.mig))
    await m.query('reset statement_timeout; reset lock_timeout')
    await m.end()

    // 3) çalışma kopyaları
    await veritabaniAc(adlar.a, adlar.mig)
    await veritabaniAc(adlar.onc, adlar.pre)
    c = await baglan(adlar.a)
  }, 300_000)

  afterAll(async () => {
    await c?.end().catch(() => undefined)
    for (const ad of acilanlar.reverse()) await yonetim?.query(`drop database if exists "${ad}" with (force)`).catch(() => undefined)
    await yonetim?.end().catch(() => undefined)
  })

  // ═════════════ migration, şema, yetki ═════════════
  it('migration ikinci kez uygulanır (idempotent); kısıtlar doğrulanmış; eski sipariş ve kalem geçerli kalır', async () => {
    await veritabaniAc(adlar.ikinci, adlar.mig)
    const x = await baglan(adlar.ikinci)
    try {
      await x.query(lf(YOL.mig))
      await x.query('reset statement_timeout; reset lock_timeout')
      const r = await x.query<{ conname: string; convalidated: boolean }>(
        `select conname, convalidated from pg_constraint where conname in ('venthub_orders_sahip_ck', 'venthub_orders_kargo_tutari_ck', 'venthub_orders_yasal_onay_kaydi_ck',
           'venthub_orders_misafir_sepet_fk', 'venthub_order_items_kaynak_ck', 'venthub_order_items_katalog_model_fk') order by 1`,
      )
      expect(r.rows).toHaveLength(6)
      expect(r.rows.every((s) => s.convalidated)).toBe(true)
      expect(await say(x, "select count(*) as n from public.venthub_orders where id = '" + ESKI_SIPARIS + "' and user_id is not null and not misafir")).toBe(1)
      expect(await say(x, "select count(*) as n from public.venthub_order_items where order_id = '" + ESKI_SIPARIS + "' and product_id is not null and katalog_model_id is null")).toBe(1)
    } finally {
      await x.end()
    }
  })

  it('kolonlar: plan §4 ve OPS eki (tip, boşluk, varsayılan); user_id ve product_id NULLABLE', async () => {
    const r = await c.query<{ table_name: string; column_name: string; data_type: string; is_nullable: string; column_default: string | null }>(
      `select table_name, column_name, data_type, is_nullable, column_default from information_schema.columns
        where table_schema = 'public' and table_name in ('venthub_orders', 'venthub_order_items')
          and column_name in ('misafir', 'misafir_sepet_id', 'kargo_tutari', 'anonimlestirildi_at', 'checkout_form_url', 'form_acildi_at', 'form_kilidi_at',
                              'form_kilidi_sahibi', 'onceki_odeme_tokenlari', 'on_bilgi_kopyasi', 'yasal_onay_kaydi', 'user_id', 'katalog_model_id', 'product_id')
        order by table_name, column_name`,
    )
    const harita = Object.fromEntries(r.rows.map((s) => [`${s.table_name}.${s.column_name}`, s]))
    expect(Object.keys(harita)).toHaveLength(14)
    expect(harita['venthub_orders.misafir']).toMatchObject({ data_type: 'boolean', is_nullable: 'NO', column_default: 'false' })
    expect(harita['venthub_orders.onceki_odeme_tokenlari']).toMatchObject({ data_type: 'ARRAY', is_nullable: 'NO' })
    expect(harita['venthub_orders.onceki_odeme_tokenlari'].column_default).toContain("'{}'")
    expect(harita['venthub_orders.form_kilidi_sahibi']).toMatchObject({ data_type: 'uuid', is_nullable: 'YES' })
    expect(harita['venthub_orders.yasal_onay_kaydi']).toMatchObject({ data_type: 'jsonb', is_nullable: 'YES' })
    expect(harita['venthub_orders.on_bilgi_kopyasi']).toMatchObject({ data_type: 'text', is_nullable: 'YES' })
    expect(harita['venthub_orders.kargo_tutari']).toMatchObject({ data_type: 'numeric', is_nullable: 'YES' })
    expect(harita['venthub_orders.user_id'].is_nullable).toBe('YES')
    expect(harita['venthub_order_items.product_id'].is_nullable).toBe('YES')
    expect(harita['venthub_order_items.katalog_model_id']).toMatchObject({ data_type: 'uuid', is_nullable: 'YES' })
  })

  it('misafir_sepet: RLS açık, politika yok; anon/authenticated hiçbir hak, service_role tam; istemci erişimi 42501', async () => {
    const r = await c.query<{ rls: boolean; pol: string }>(
      "select relrowsecurity as rls, (select count(*) from pg_policies where tablename = 'misafir_sepet')::text as pol from pg_class where oid = 'public.misafir_sepet'::regclass",
    )
    expect(r.rows[0]).toEqual({ rls: true, pol: '0' })
    for (const rol of ['anon', 'authenticated']) {
      for (const hak of ['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger']) {
        expect((await c.query<{ v: boolean }>('select has_table_privilege($1, $2, $3) as v', [rol, 'public.misafir_sepet', hak])).rows[0].v, `${rol} ${hak}`).toBe(false)
      }
    }
    for (const hak of ['select', 'insert', 'update', 'delete']) {
      expect((await c.query<{ v: boolean }>('select has_table_privilege($1, $2, $3) as v', ['service_role', 'public.misafir_sepet', hak])).rows[0].v).toBe(true)
    }
    await tx(async () => {
      const h = await olarak('anon', null, () => dene(c, () => c.query('select count(*) from public.misafir_sepet')))
      expect(h?.kod).toBe('42501')
      const h2 = await olarak('authenticated', { sub: KULLANICI }, () => dene(c, () => c.query('select count(*) from public.misafir_sepet')))
      expect(h2?.kod).toBe('42501')
    })
  })

  it('misafir_sepet kısıtları: toplam CHECK, kullanildi CHECK, iki UNIQUE, kalem sayısı, özet biçimi', async () => {
    await tx(async () => {
      const id = await sepetYaz(c, [K1])
      // toplam CHECK: genel = ara_net + kdv + kargo
      expect((await dene(c, () => c.query('update public.misafir_sepet set genel_toplam_kurus = genel_toplam_kurus + 1 where id = $1', [id])))?.kod).toBe('23514')
      // kullanildi CHECK: kullanildi_at ve siparis_id zorunlu
      expect((await dene(c, () => c.query("update public.misafir_sepet set durum = 'kullanildi' where id = $1", [id])))?.kod).toBe('23514')
      expect((await dene(c, () => c.query("update public.misafir_sepet set durum = 'bilinmeyen' where id = $1", [id])))?.kod).toBe('23514')
      // UNIQUE (tenant_id, istek_anahtari) ve (tenant_id, belirtec_ozeti)
      const r = await c.query<{ istek_anahtari: string; belirtec_ozeti: string }>('select istek_anahtari, belirtec_ozeti from public.misafir_sepet where id = $1', [id])
      const ayni = (kolon: string, deger: string) =>
        c.query(
          `insert into public.misafir_sepet (tenant_id, belirtec_ozeti, sir_surumu, istek_anahtari, govde_ozeti, son_kullanma, kalemler, ara_toplam_net_kurus, kdv_kurus, genel_toplam_kurus, teslim_yontemi)
           values ($1, ${kolon === 'belirtec_ozeti' ? '$2' : "repeat('c', 64)"}, 1, ${kolon === 'istek_anahtari' ? '$2::uuid' : 'gen_random_uuid()'}, repeat('d', 64), now() + interval '1 hour', '[{}]'::jsonb, 0, 0, 0, 'kargo')`,
          [T1, deger],
        )
      expect((await dene(c, () => ayni('istek_anahtari', r.rows[0].istek_anahtari)))?.kod).toBe('23505')
      expect((await dene(c, () => ayni('belirtec_ozeti', r.rows[0].belirtec_ozeti)))?.kod).toBe('23505')
      // başka kiracıda aynı istek anahtarı serbest
      await c.query(
        `insert into public.misafir_sepet (tenant_id, belirtec_ozeti, sir_surumu, istek_anahtari, govde_ozeti, son_kullanma, kalemler, ara_toplam_net_kurus, kdv_kurus, genel_toplam_kurus, teslim_yontemi)
         values ($1, $2, 1, $3::uuid, repeat('d', 64), now() + interval '1 hour', '[{}]'::jsonb, 0, 0, 0, 'kargo')`,
        [T2, r.rows[0].belirtec_ozeti, r.rows[0].istek_anahtari],
      )
      // kalem sayısı 1-50, özet biçimi
      const ekle = (kalemler: string, ozet = 'a'.repeat(64)) =>
        c.query(
          `insert into public.misafir_sepet (tenant_id, belirtec_ozeti, sir_surumu, istek_anahtari, govde_ozeti, son_kullanma, kalemler, ara_toplam_net_kurus, kdv_kurus, genel_toplam_kurus, teslim_yontemi)
           values ($1, $3, 1, gen_random_uuid(), repeat('d', 64), now() + interval '1 hour', $2::jsonb, 0, 0, 0, 'kargo')`,
          [T1, kalemler, ozet],
        )
      expect((await dene(c, () => ekle('[]', 'e'.repeat(64))))?.kod).toBe('23514')
      expect((await dene(c, () => ekle(JSON.stringify(Array.from({ length: 51 }, () => ({}))), 'f'.repeat(64))))?.kod).toBe('23514')
      expect((await dene(c, () => ekle('[{}]', 'XYZ')))?.kod).toBe('23514')
      expect(await dene(c, () => ekle(JSON.stringify(Array.from({ length: 50 }, () => ({}))), '1'.repeat(64)))).toBeNull()
    })
  })

  it('ACL: yeni işlevler anon ve authenticated e KAPALI (vitrin_fiyat hariç, kasıtlı); iç çekirdek hiçbir role açık değil', async () => {
    const imzalar = {
      misafir_siparis_olustur: 'public.misafir_siparis_olustur(uuid,uuid,text,uuid,text,text,text,jsonb,jsonb,jsonb,text,jsonb,text,text,text)',
      misafir_sepet_temizle: 'public.misafir_sepet_temizle(integer,integer)',
      misafir_kurus: 'public.misafir_kurus(numeric)',
      misafir_kargo_kurus_ayir: 'public.misafir_kargo_kurus_ayir(bigint,numeric)',
      vitrin_fiyat_kiraci: 'public.vitrin_fiyat_kiraci(uuid,uuid[])',
      process_order_stock_reduction: 'public.process_order_stock_reduction(text)',
    }
    const izin = async (rol: string, imza: string): Promise<boolean> =>
      (await c.query<{ v: boolean }>('select has_function_privilege($1, $2, $3) as v', [rol, imza, 'execute'])).rows[0].v
    for (const [ad, imza] of Object.entries(imzalar)) {
      expect(await izin('anon', imza), `${ad} anon`).toBe(false)
      expect(await izin('authenticated', imza), `${ad} authenticated`).toBe(false)
      expect(await izin('service_role', imza), `${ad} service_role`).toBe(ad !== 'vitrin_fiyat_kiraci')
    }
    // vitrin_fiyat: KASITLI açık
    for (const rol of ['anon', 'authenticated', 'service_role']) expect(await izin(rol, 'public.vitrin_fiyat(uuid[])')).toBe(true)
    // arama yolu sabit ve DEFINER
    const r = await c.query<{ proname: string; prosecdef: boolean; ayar: string[] | null }>(
      "select proname, prosecdef, proconfig as ayar from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array['misafir_siparis_olustur','misafir_sepet_temizle','vitrin_fiyat','vitrin_fiyat_kiraci','misafir_kurus','misafir_kargo_kurus_ayir']) order by 1",
    )
    expect(r.rows).toHaveLength(6)
    for (const s of r.rows) expect(s.ayar, s.proname).toContain('search_path=""')
    // istemci rolüyle çağrı 42501
    await tx(async () => {
      const h = await olarak('anon', null, () => dene(c, () => c.query('select public.misafir_sepet_temizle()')))
      expect(h?.kod).toBe('42501')
      const h2 = await olarak('authenticated', { sub: KULLANICI }, () => dene(c, () => siparisSqlCalistir(U('00'))))
      expect(h2?.kod).toBe('42501')
    })
    async function siparisSqlCalistir(sepet: string) {
      const { sql, args } = siparisSql(sepet)
      return c.query(sql, args)
    }
  })

  // ═════════════ sipariş / kalem şeması ═════════════
  it('sipariş sahibi CHECK: user_id, anonimleştirme ya da (misafir + e-posta) gerekir; eski tip sipariş eklenebilir; misafir sipariş istemci politikasına görünmez', async () => {
    await tx(async () => {
      const ekle = (alanlar: string, deger: string) =>
        c.query(
          `insert into public.venthub_orders (order_number, status, total_amount, shipping_address, billing_address, tenant_id${alanlar})
           values ('SAHIP-' || gen_random_uuid(), 'pending', 1, '{}', '{}', '${T1}'${deger})`,
        )
      expect((await dene(c, () => ekle('', '')))?.kod).toBe('23514') // kimsesiz
      expect((await dene(c, () => ekle(', misafir', ', true')))?.kod).toBe('23514') // misafir ama e-posta yok
      expect((await dene(c, () => ekle(', customer_email', ", 'a@b.invalid'")))?.kod).toBe('23514') // e-posta var ama misafir değil
      expect(await dene(c, () => ekle(', misafir, customer_email', ", true, 'a@b.invalid'"))).toBeNull()
      expect(await dene(c, () => ekle(', anonimlestirildi_at', ', now()'))).toBeNull()
      expect(await dene(c, () => ekle(', user_id', `, '${KULLANICI}'`))).toBeNull()
      // RLS: user_id NULL satır, oturumlu istemciye eşleşmez ve hata da vermez
      const gor = await olarak('authenticated', { sub: KULLANICI, ...kiraciClaim(T1) }, () => c.query<{ n: string }>('select count(*) as n from public.venthub_orders where user_id is null'))
      expect(gor.rows[0].n).toBe('0')
      const kendi = await olarak('authenticated', { sub: KULLANICI, ...kiraciClaim(T1) }, () => c.query<{ n: string }>('select count(*) as n from public.venthub_orders where user_id is not null'))
      expect(Number(kendi.rows[0].n)).toBeGreaterThanOrEqual(1)
    })
  })

  it('M5: katalog_model_id kiracılı bileşik FK (tenant_id, model_id) RESTRICT; kalem kaynağı TAM biri (product_id XOR katalog_model_id)', async () => {
    await tx(async () => {
      const sip = (
        await c.query<{ id: string }>(
          `insert into public.venthub_orders (order_number, status, total_amount, shipping_address, billing_address, tenant_id, misafir, customer_email)
           values ('M5-' || gen_random_uuid(), 'pending', 1, '{}', '{}', '${T1}', true, 'm5@golge.invalid') returning id`,
        )
      ).rows[0].id
      const kalem = (tenant: string, model: string | null, urun: string | null) =>
        c.query(
          `insert into public.venthub_order_items (order_id, tenant_id, product_id, katalog_model_id, product_name, unit_price, quantity, total_price, product_snapshot,
             unit_price_snapshot, product_name_snapshot, product_sku_snapshot, tax_rate_snapshot)
           values ($1, $2, $3, $4, 'x', 1, 1, 1, '{}', 1, 'x', 'x', 20)`,
          [sip, tenant, urun, model],
        )
      // M5: T1 modeli, T2 kiracısıyla yazılırsa tek kolonlu FK olsaydı geçerdi; bileşik FK reddeder
      expect((await dene(c, () => kalem(T2, M1, null)))?.kod).toBe('23503')
      expect((await dene(c, () => kalem(T1, U('77'), null)))?.kod).toBe('23503') // olmayan model
      expect(await dene(c, () => kalem(T1, M1, null))).toBeNull()
      // TAM biri: ikisi de dolu / ikisi de boş
      expect((await dene(c, () => kalem(T1, M1, URUN1)))?.kod).toBe('23514')
      expect((await dene(c, () => kalem(T1, null, null)))?.kod).toBe('23514')
      expect(await dene(c, () => kalem(T1, null, URUN1))).toBeNull()
      // RESTRICT: kalem taşıyan model silinemez
      // (replica rolü FK tetiklerini de kapatır; katalog doğrulama tetiği ise yazımı kapatır: yalnız KULLANICI tetikleri devre dışı, FK sistem tetikleri açık)
      await c.query('alter table public.katalog_model disable trigger user')
      const sil = await dene(c, () => c.query('delete from public.katalog_model where id = $1', [M1]))
      expect(sil?.kod).toBe('23503')
      const fk = await c.query<{ def: string }>("select pg_get_constraintdef(oid) as def from pg_constraint where conname = 'venthub_order_items_katalog_model_fk'")
      expect(fk.rows[0].def).toContain('FOREIGN KEY (tenant_id, katalog_model_id) REFERENCES katalog_model(tenant_id, id) ON DELETE RESTRICT')
    })
  })

  // ═════════════ Y2: vitrin_fiyat ═════════════
  it('Y2: vitrin_fiyat: model başına en çok bir satır {model_id, net, brut, para_birimi, kdv_orani, liste_id}; kiracı çağıranınki', async () => {
    await tx(async () => {
      const sorgu = (ids: string[]) => c.query<{ model_id: string; net: string; brut: string; para_birimi: string; kdv_orani: string; liste_id: string }>('select * from public.vitrin_fiyat($1::uuid[])', [ids])
      // oturum claim'i T1: anon de, service_role de aynı kiracıyı görür
      const anon = await olarak('anon', kiraciClaim(T1), () => sorgu([M1, M1, M2]))
      expect(anon.rows).toHaveLength(2)
      const m1 = anon.rows.find((s) => s.model_id === M1)!
      expect(Object.keys(m1).sort()).toEqual(['brut', 'kdv_orani', 'liste_id', 'model_id', 'net', 'para_birimi'])
      expect(Number(m1.net)).toBeCloseTo(1000.5, 4)
      expect(Number(m1.brut)).toBeCloseTo(1200.6, 4)
      expect(m1.para_birimi).toBe('TRY')
      expect(Number(m1.kdv_orani)).toBe(20)
      expect(m1.liste_id).toBe(LISTE1)
      // model başına EN ÇOK BİR satır: aynı liste için iki geçerli fiyat satırı olsa da tek satır (en yeni gecerli_bas)
      await c.query('set local session_replication_role = replica')
      await c.query(
        `insert into public.katalog_model_fiyat (tenant_id, model_id, liste_id, para_birimi, net, kdv_orani, gecerli_bas, durum)
         values ('${T1}', '${M1}', '${LISTE1}', 'TRY', 900, 20, now() - interval '1 hour', 'yayinda')`,
      )
      await c.query('set local session_replication_role = origin')
      const iki = await olarak('service_role', kiraciClaim(T1), () => sorgu([M1]))
      expect(iki.rows).toHaveLength(1)
      expect(Number(iki.rows[0].net)).toBeCloseTo(900, 4)
      // KİRACI: claim yoksa jwt_tenant_id() gömülü varsayılana düşer: T1 modeli DÖNMEZ
      const claimsiz = await olarak('service_role', null, () => sorgu([M1, M4]))
      expect(claimsiz.rows).toHaveLength(0)
      // claim T2: yalnız T2 modeli
      const t2 = await olarak('anon', kiraciClaim(T2), () => sorgu([M1, M4]))
      expect(t2.rows.map((s) => s.model_id)).toEqual([M4])
      // en çok 100 kimlik
      const cok = await dene(c, () => sorgu(Array.from({ length: 101 }, (_, i) => `00000000-0000-4000-8000-${(i + 1).toString(16).padStart(12, '0')}`)))
      expect(cok?.kod).toBe('22023')
      expect((await sorgu([])).rows).toHaveLength(0)
    })
  })

  it('Y2: vitrin_fiyat satır DÖNMEZ: teklif modu, yayında değil, satış kipi kapalı, TRY dışı, standart dışı liste, pasif/süresi geçmiş liste ve fiyat', async () => {
    const goster = async (): Promise<string[]> =>
      (await olarak('anon', kiraciClaim(T1), () => c.query<{ model_id: string }>('select model_id from public.vitrin_fiyat($1::uuid[])', [[M1, M2, M3]]))).rows.map((s) => s.model_id).sort()
    const degistir = async (sql: string): Promise<void> => {
      await c.query('set local session_replication_role = replica')
      await c.query(sql)
      await c.query('set local session_replication_role = origin')
    }
    await tx(async () => {
      expect(await goster()).toEqual([M1, M2].sort()) // M3 teklif modunda
    })
    await tx(async () => {
      await kipAyarla(false)
      expect(await goster()).toEqual([])
    })
    await tx(async () => {
      await degistir(`update public.katalog_model set durum = 'taslak' where id = '${M2}'`)
      expect(await goster()).toEqual([M1])
    })
    await tx(async () => {
      await degistir(`update public.katalog_model set teklif_modu = true where id = '${M1}'`)
      expect(await goster()).toEqual([M2])
    })
    await tx(async () => {
      // başka liste kodu (bayi) yalnız bayi fiyatı varsa satır yok
      await degistir(`update public.katalog_fiyat_listesi set kod = 'bayi' where id = '${LISTE1}'`)
      expect(await goster()).toEqual([])
    })
    await tx(async () => {
      await degistir(`update public.katalog_fiyat_listesi set aktif = false where id = '${LISTE1}'`)
      expect(await goster()).toEqual([])
    })
    await tx(async () => {
      await degistir(`update public.katalog_fiyat_listesi set gecerli_bit = now() - interval '1 minute', gecerli_bas = now() - interval '1 day' where id = '${LISTE1}'`)
      expect(await goster()).toEqual([])
    })
    await tx(async () => {
      await degistir(`update public.katalog_model_fiyat set gecerli_bit = now() - interval '1 minute' where model_id = '${M1}'`)
      expect(await goster()).toEqual([M2])
    })
    await tx(async () => {
      await degistir(`update public.katalog_model_fiyat set gecerli_bas = now() + interval '1 day' where model_id = '${M1}'`)
      expect(await goster()).toEqual([M2])
    })
    await tx(async () => {
      await degistir(`update public.katalog_model_fiyat set durum = 'taslak' where model_id = '${M1}'`)
      expect(await goster()).toEqual([M2])
    })
    await tx(async () => {
      // TRY dışı: M1 için YALNIZ USD fiyat satırı kalırsa M1 fiyatı yok (liste TRY kalır; bileşik FK tetikleri replica rolünde kapalıdır)
      await degistir(`update public.katalog_model_fiyat set para_birimi = 'USD' where model_id = '${M1}'`)
      expect(await goster()).toEqual([M2])
    })
  })

  it('Y2: anon vitrin_fiyat çağırabilir; çekirdek vitrin_fiyat_kiraci hiçbir istemci rolüyle çağrılamaz (42501)', async () => {
    await tx(async () => {
      expect(await dene(c, () => olarak('anon', kiraciClaim(T1), () => c.query('select * from public.vitrin_fiyat($1::uuid[])', [[M1]])))).toBeNull()
      const h = await olarak('anon', kiraciClaim(T1), () => dene(c, () => c.query('select * from public.vitrin_fiyat_kiraci($1::uuid, $2::uuid[])', [T1, [M1]])))
      expect(h?.kod).toBe('42501')
      const h2 = await olarak('service_role', null, () => dene(c, () => c.query('select * from public.vitrin_fiyat_kiraci($1::uuid, $2::uuid[])', [T1, [M1]])))
      expect(h2?.kod).toBe('42501')
    })
  })

  // ═════════════ kuruş yardımcıları ═════════════
  it('Y4: tek kuruş kuralı misafir_kurus: round(tutar*100), yarım yukarı, net ve brüt ayrı', async () => {
    const r = await c.query<{ a: string; b: string; d: string; e: string; f: string | null }>(
      'select public.misafir_kurus(1000.5000)::text as a, public.misafir_kurus(0.005)::text as b, public.misafir_kurus(1200.60588)::text as d, public.misafir_kurus(0.004)::text as e, public.misafir_kurus(null)::text as f',
    )
    expect(r.rows[0]).toEqual({ a: '100050', b: '1', d: '120061', e: '0', f: null })
  })

  it('kargo: kuruş ayırma saf işlev: net + KDV her zaman brüt; ±2 kuruş araması; tam eşleşme bayrağı; geçersiz girdi 22023', async () => {
    const ayir = async (brut: number, oran: number) =>
      (await c.query<{ r: { net_kurus: number; kdv_kurus: number; tam_eslesme: boolean } }>('select public.misafir_kargo_kurus_ayir($1::bigint, $2::numeric) as r', [brut, oran])).rows[0].r
    expect(await ayir(12000, 20)).toEqual({ net_kurus: 10000, kdv_kurus: 2000, tam_eslesme: true })
    expect(await ayir(10000, 20)).toEqual({ net_kurus: 8333, kdv_kurus: 1667, tam_eslesme: true })
    expect(await ayir(0, 20)).toEqual({ net_kurus: 0, kdv_kurus: 0, tam_eslesme: true })
    expect(await ayir(5000, 0)).toEqual({ net_kurus: 5000, kdv_kurus: 0, tam_eslesme: true })
    // hiçbir netin yuvarlanmış KDV'siyle üretilemeyen brüt (9 kuruş, %20): net+KDV yine tam brüt
    const zor = await ayir(9, 20)
    expect(zor.tam_eslesme).toBe(false)
    expect(zor.net_kurus + zor.kdv_kurus).toBe(9)
    // tarama: 0..6000 kuruş x beş oran; net+kdv=brüt HER ZAMAN, net adaydan en çok 2 kuruş sapar
    const ihlal = await c.query<{ n: string; sapma: string }>(
      `with o (oran) as (values (0), (1), (8), (10), (20)),
            b (brut) as (select generate_series(0, 6000)),
            s as (select b.brut, o.oran, (public.misafir_kargo_kurus_ayir(b.brut, o.oran)) as r from b cross join o)
       select count(*) filter (where (r->>'net_kurus')::bigint + (r->>'kdv_kurus')::bigint <> brut or (r->>'net_kurus')::bigint < 0 or (r->>'kdv_kurus')::bigint < 0)::text as n,
              coalesce(max(abs((r->>'net_kurus')::bigint - round(brut / (1 + oran / 100.0)))), 0)::text as sapma
         from s`,
    )
    expect(ihlal.rows[0].n).toBe('0')
    expect(Number(ihlal.rows[0].sapma)).toBeLessThanOrEqual(2)
    await tx(async () => {
      expect((await dene(c, () => ayir(-1, 20)))?.kod).toBe('22023')
      expect((await dene(c, () => ayir(100, 101)))?.kod).toBe('22023')
      expect((await dene(c, () => ayir(100, -1)))?.kod).toBe('22023')
    })
  })

  // ═════════════ Y3 + ONAY: sipariş yazımı ═════════════
  it('Y3: misafir_siparis_olustur kalemin NOT NULL kolonlarını, snapshot alanlarını ve tutarları doldurur (unit_price BRÜT)', async () => {
    await tx(async () => {
      const id = await sepetYaz(c, [K1, K2], { kargoNet: 8333, kargoKdv: 1667 })
      const r = await siparisVer(c, id)
      expect(r).toMatchObject({ misafir: true, kalem_sayisi: 2 })
      // sipariş
      const o = (await c.query('select * from public.venthub_orders where id = $1', [r.siparis_id])).rows[0]
      expect(o.user_id).toBeNull()
      expect(o.misafir).toBe(true)
      expect(o.misafir_sepet_id).toBe(id)
      expect(o.status).toBe('pending')
      expect(o.payment_status).toBe('pending')
      expect(o.customer_email).toBe('misafir@golge.invalid')
      expect(o.order_number).toMatch(/^VH-\d{8}-\d{4}$/)
      expect(o.currency).toBe('TRY')
      expect(o.tenant_id).toBe(T1)
      // toplam: Σ brüt×adet + kargo brüt = 2*1200.60 + 600 + 100 = 3100.20; subtotal kargosuz = 3001.20 (artık yok), kargo_tutari 100
      expect(Number(o.total_amount)).toBeCloseTo(3101.2, 2)
      expect(Number(o.subtotal_snapshot)).toBeCloseTo(3001.2, 2)
      expect(Number(o.kargo_tutari)).toBeCloseTo(100, 2)
      expect(Number(o.total_amount)).toBeCloseTo(Number(o.subtotal_snapshot) + Number(o.kargo_tutari), 2)
      // kalemler
      const it_ = (await c.query('select * from public.venthub_order_items where order_id = $1 order by product_sku', [r.siparis_id])).rows
      expect(it_).toHaveLength(2)
      const a = it_[0]
      expect(a.product_id).toBeNull()
      expect(a.katalog_model_id).toBe(M1)
      expect(a.tenant_id).toBe(T1)
      expect(a.product_name).toBe('Model A1')
      expect(a.product_sku).toBe('SKU-A1')
      expect(a.product_brand).toBe('Marka A')
      expect(Number(a.unit_price)).toBeCloseTo(1200.6, 2) // BRÜT
      expect(a.quantity).toBe(2)
      expect(Number(a.total_price)).toBeCloseTo(2401.2, 2)
      expect(Number(a.price_at_time)).toBeCloseTo(1200.6, 2)
      expect(Number(a.unit_price_snapshot)).toBeCloseTo(1200.6, 2)
      expect(a.price_list_id_snapshot).toBe(LISTE1)
      expect(a.product_name_snapshot).toBe('Model A1')
      expect(a.product_sku_snapshot).toBe('SKU-A1')
      expect(Number(a.tax_rate_snapshot)).toBe(20)
      expect(a.display_currency.trim()).toBe('TRY')
      expect(Number(a.display_rate)).toBe(1)
      expect(a.rate_effective_date).toBeInstanceOf(Date)
      expect(a.product_snapshot).toMatchObject({
        sku: 'SKU-A1',
        model_kodu: 'MK-A1',
        ad_tr: 'Model A1',
        aile: { kod: 'aile-a', ad_tr: 'Aile A' },
        marka: { kod: 'mk-a', ad: 'Marka A' },
        gorsel_yol: 'https://medya.venthub.com.tr/a1.jpg',
        liste_id: LISTE1,
        net_kurus: 100050,
        brut_kurus: 120060,
        kdv_orani: 20,
        para_birimi: 'TRY',
      })
      // sepet tüketildi
      const s = (await c.query('select durum, siparis_id, kullanildi_at from public.misafir_sepet where id = $1', [id])).rows[0]
      expect(s.durum).toBe('kullanildi')
      expect(s.siparis_id).toBe(r.siparis_id)
      expect(s.kullanildi_at).toBeInstanceOf(Date)
      // kargosuz sepette kargo_tutari NULL
      const id2 = await sepetYaz(c, [K2])
      const r2 = await siparisVer(c, id2)
      expect((await c.query('select kargo_tutari from public.venthub_orders where id = $1', [r2.siparis_id])).rows[0].kargo_tutari).toBeNull()
    })
  })

  it('Y3: oturumlu müşteri (p_user_id) katalog kalemini sepet yolundan yazar: misafir=false, user_id dolu', async () => {
    await tx(async () => {
      const id = await sepetYaz(c, [K2])
      const r = await siparisVer(c, id, { user: KULLANICI, eposta: null })
      expect(r.misafir).toBe(false)
      const o = (await c.query('select user_id, misafir, customer_email from public.venthub_orders where id = $1', [r.siparis_id])).rows[0]
      expect(o).toEqual({ user_id: KULLANICI, misafir: false, customer_email: null })
    })
  })

  it('ONAY: yasal_onay_kaydi ve on_bilgi_kopyasi yazılır; sunucu saati DB den, istemci ts atılır; boşsa NULL (RAISE yok); legal_consents e dokunulmaz', async () => {
    await tx(async () => {
      // D1: izinli alanlardan YENİ nesne kurulur: anahtar başına yalnız accepted + metinSurumu; iç içe ts/ip/özet/bilinmeyen anahtar ve üst düzey ts düşer
      const kayit = {
        onBilgi: { accepted: true, metinSurumu: '2026-12-01', ozet: 'abc', ts: '1999-01-01T00:00:00Z', ip: '1.2.3.4' },
        mesafeli: { accepted: true, metinSurumu: '2026-12-01', ozet: 'def', ts: '1999-01-02T00:00:00Z' },
        ts: '1999-01-01T00:00:00Z',
        baska: { x: 1 },
      }
      const id = await sepetYaz(c, [K2])
      const r = await siparisVer(c, id, { yasal: kayit, onBilgi: 'Siparişe özgü ön bilgilendirme metni' })
      const o = (await c.query<{ yasal_onay_kaydi: Record<string, unknown>; on_bilgi_kopyasi: string; legal_consents: unknown; sn: string }>(
        'select yasal_onay_kaydi, on_bilgi_kopyasi, legal_consents, now()::text as sn from public.venthub_orders where id = $1',
        [r.siparis_id],
      )).rows[0]
      expect(o.on_bilgi_kopyasi).toBe('Siparişe özgü ön bilgilendirme metni')
      expect(o.yasal_onay_kaydi.onBilgi).toEqual({ accepted: true, metinSurumu: '2026-12-01' })
      expect(o.yasal_onay_kaydi.mesafeli).toEqual({ accepted: true, metinSurumu: '2026-12-01' })
      expect(Object.keys(o.yasal_onay_kaydi).sort()).toEqual(['mesafeli', 'onBilgi', 'sunucu_zamani'])
      expect(JSON.stringify(o.yasal_onay_kaydi)).not.toMatch(/1999|1\.2\.3\.4|abc/)
      expect(o.yasal_onay_kaydi).not.toHaveProperty('ts')
      expect(typeof o.yasal_onay_kaydi.sunucu_zamani).toBe('string')
      expect(new Date(o.yasal_onay_kaydi.sunucu_zamani as string).getFullYear()).toBeGreaterThanOrEqual(2026)
      expect(o.legal_consents).toBeNull()
      // boş kalırsa RAISE değil NULL
      const id2 = await sepetYaz(c, [K2])
      const r2 = await siparisVer(c, id2)
      const o2 = (await c.query('select yasal_onay_kaydi, on_bilgi_kopyasi from public.venthub_orders where id = $1', [r2.siparis_id])).rows[0]
      expect(o2).toEqual({ yasal_onay_kaydi: null, on_bilgi_kopyasi: null })
      // nesne olmayan kayıt reddedilir
      const id3 = await sepetYaz(c, [K2])
      const h = await dene(c, () => siparisVer(c, id3, { yasal: ['x'] }))
      expect(h?.mesaj).toBe('KALEM_BOZUK')
    })
  })

  // ═════════════ ANONIM: KVKK ═════════════
  const PII_KOLONLARI = ['customer_name', 'customer_email', 'customer_phone', 'shipping_address', 'billing_address', 'invoice_info', 'invoice_profile', 'on_bilgi_kopyasi', 'yasal_onay_kaydi', 'checkout_form_url', 'onceki_odeme_tokenlari', 'payment_token', 'legal_consents'] as const

  /** O4: ödeme sağlayıcı kaydının (iyzico-callback) gerçek biçimine yakın örnek; kart ve kişi alanları içerir. */
  const ODEME_KAYDI = {
    paymentStatus: 'SUCCESS', mdStatus: '1', errorCode: null, errorMessage: 'hata metni', paymentId: 'pay-1', cardFamily: 'Bonus', binNumber: '454360', lastFourDigits: '0004',
    stock_processed: true, stock_processed_at: '2026-01-01T00:00:00Z', stock_rpc_result: { success: true, failed_products: ['x'] },
    refunded_total: 50, partial_refunds: [{ amount: 50, at: 't' }], refunds: [{ amount: 50, at: 't', payment_transaction_id: 'tx-1' }],
    raw: {
      paymentId: 'pay-1', price: 100, paidPrice: 120, currency: 'TRY', installment: 1, cardToken: 'ct', cardUserKey: 'uk', binNumber: '454360', lastFourDigits: '0004', cardAssociation: 'MASTER_CARD',
      itemTransactions: [{ itemId: 'i1', paymentTransactionId: 'tx-1', transactionStatus: 2, price: 100, paidPrice: 120, merchantPayoutAmount: 90, iyziCommissionFee: 1, ipAddress: '1.2.3.4' }],
    },
  }
  const ODEME_KAYDI_IZINLI = {
    paymentStatus: 'SUCCESS', mdStatus: '1', errorCode: null, paymentId: 'pay-1', stock_processed: true, stock_processed_at: '2026-01-01T00:00:00Z',
    refunded_total: 50, partial_refunds: [{ amount: 50, at: 't' }], refunds: [{ amount: 50, at: 't', payment_transaction_id: 'tx-1' }],
    raw: {
      paymentId: 'pay-1', price: 100, paidPrice: 120, currency: 'TRY', installment: 1,
      itemTransactions: [{ itemId: 'i1', paymentTransactionId: 'tx-1', transactionStatus: 2, price: 100, paidPrice: 120, merchantPayoutAmount: 90, iyziCommissionFee: 1 }],
    },
  }

  /** service_role + kiracı claim'iyle tek ifade; hata ve sonuç döner (savepoint içinde). */
  async function srCagri(sql: string, kiraci: string = T1): Promise<{ hata: Hata | null; sonuc: Record<string, unknown> | null }> {
    let sonuc: Record<string, unknown> | null = null
    const hata = await dene(c, async () => {
      await c.query('set local role service_role')
      await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: 'service_role', ...kiraciClaim(kiraci) })])
      sonuc = (await c.query<{ r: Record<string, unknown> }>(sql)).rows[0]?.r ?? null
      await c.query('reset role')
    })
    return { hata, sonuc }
  }

  /** Dolu kişisel veriyle sipariş yazar, yaşını yıl olarak geriye çeker. */
  async function yasliSiparis(yil: number, ek: Partial<Record<string, unknown>> = {}): Promise<string> {
    const id = await sepetYaz(c, [K2])
    const r = await siparisVer(c, id, { yasal: { onBilgi: { accepted: true } }, onBilgi: 'Ön bilgi kopyası', ...ek })
    await c.query('set local session_replication_role = replica')
    await c.query(
      `update public.venthub_orders
          set created_at = now() - make_interval(years => $2::int, days => 1), invoice_profile = '{"vergi_no":"123"}'::jsonb,
              checkout_form_url = 'https://odeme.invalid/form/x', onceki_odeme_tokenlari = array['tok-1','tok-2'],
              payment_token = 'tok-sir', payment_debug = $3::jsonb, legal_consents = '{"kvkk":{"accepted":true,"ts":"2026-01-01T00:00:00Z"}}'::jsonb
        where id = $1`,
      [r.siparis_id, yil, JSON.stringify(ODEME_KAYDI)],
    )
    await c.query("update public.misafir_sepet set istemci_ozeti = $2 where id = $1", [id, 'a'.repeat(64)])
    await c.query("insert into public.order_email_events (order_id, email_to, subject, error) values ($1, 'kisi@golge.invalid', 'Siparis', 'smtp kisi@golge.invalid reddetti')", [r.siparis_id])
    // B1/B4: kargo e-posta olayı (T1) + AYNI siparişe başka kiracı satırı (dokunulmamalı), iade denemesi (ham PSP cevabı, serbest metin neden), sipariş notu
    await c.query("insert into public.shipping_email_events (order_id, email_to, subject, carrier, tracking_number, tenant_id) values ($1, 'kisi@golge.invalid', 'Kargo', 'Yurtici', 'TRK-1', $2)", [r.siparis_id, T1])
    await c.query("insert into public.shipping_email_events (order_id, email_to, subject, carrier, tracking_number, tenant_id) values ($1, 'baska@golge.invalid', 'Kargo', 'Yurtici', 'TRK-2', $2)", [r.siparis_id, T2])
    await c.query(
      "insert into public.refund_attempts (order_id, idempotency_key, kind, amount, state, psp_reference, psp_result, reason, tenant_id) values ($1, 'k1', 'refund', 10, 'succeeded', 'ref-1', $2::jsonb, 'Ali Veli aradi 5551112233', $3)",
      [r.siparis_id, JSON.stringify(ODEME_KAYDI.raw), T1],
    )
    await c.query("insert into public.order_notes (order_id, note, is_internal, tenant_id) values ($1, 'musteri Ali 5551112233 istedi', true, $2)", [r.siparis_id, T1])
    await c.query('set local session_replication_role = origin')
    return r.siparis_id as string
  }

  /** O4: eşlik eden tablolar da kimliksizleşti mi (e-posta olayları, sepet IP özeti). */
  async function eslikTemiz(id: string): Promise<boolean> {
    const e = (await c.query<{ email_to: string; error: string | null }>('select email_to, error from public.order_email_events where order_id = $1', [id])).rows[0]
    const s = (await c.query<{ istemci_ozeti: string | null }>('select s.istemci_ozeti from public.misafir_sepet s where s.siparis_id = $1', [id])).rows[0]
    const sh = (await c.query<{ email_to: string; tracking_number: string; tenant_id: string }>('select email_to, tracking_number, tenant_id from public.shipping_email_events where order_id = $1 order by tenant_id', [id])).rows
    const ra = (await c.query<{ psp_result: unknown; reason: string | null; psp_reference: string }>('select psp_result, reason, psp_reference from public.refund_attempts where order_id = $1', [id])).rows[0]
    const nt = (await c.query<{ note: string }>('select note from public.order_notes where order_id = $1', [id])).rows[0]
    const baskaKiraci = sh.find((x) => x.tenant_id === T2)
    return (
      e.email_to === `anonim+${id}@kvkk.local` && e.error === null && (s === undefined || s.istemci_ozeti === null) &&
      // B1: T1 satırı kimliksiz (takip no KALIR, gerekçe migration başlığında), T2 satırına DOKUNULMADI
      sh.find((x) => x.tenant_id === T1)?.email_to === `anonim+${id}@kvkk.local` && sh.find((x) => x.tenant_id === T1)?.tracking_number === 'TRK-1' &&
      baskaKiraci?.email_to === 'baska@golge.invalid' &&
      // B4: ham PSP cevabı izin listesine iner, serbest metin sabitlenir, psp_reference kalır
      isDeepStrictEqual(ra.psp_result, ODEME_KAYDI_IZINLI.raw) && ra.reason === 'anonimlestirildi' && ra.psp_reference === 'ref-1' && nt.note === 'anonimlestirildi'
    )
  }

  async function piiTemiz(id: string): Promise<boolean> {
    const o = (await c.query<Record<string, unknown>>(`select ${PII_KOLONLARI.join(', ')}, anonimlestirildi_at, payment_debug from public.venthub_orders where id = $1`, [id])).rows[0]
    return (
      o.customer_name === '[ANONİMLEŞTİRİLDİ]' &&
      o.customer_email === null && o.customer_phone === null && o.invoice_profile === null && o.on_bilgi_kopyasi === null &&
      o.payment_token === null && o.legal_consents === null && isDeepStrictEqual(o.payment_debug, ODEME_KAYDI_IZINLI) &&
      o.yasal_onay_kaydi === null && o.checkout_form_url === null &&
      JSON.stringify(o.onceki_odeme_tokenlari) === '[]' &&
      JSON.stringify(o.shipping_address) === '{"anonim":true}' && JSON.stringify(o.billing_address) === '{"anonim":true}' &&
      JSON.stringify(o.invoice_info) === '{"anonim":true}' && o.anonimlestirildi_at !== null
    )
  }

  it('ANONIM: misafir_siparis_anonimlestir yalnız süresi dolan misafir siparişi temizler; kuru kip yazmaz; kiracı süzgeçli; süre sınırları 22023', async () => {
    await tx(async () => {
      const eski = await yasliSiparis(11)
      const orta = await yasliSiparis(5, { eposta: 'orta@golge.invalid' })
      const yeni = await yasliSiparis(0, { eposta: 'yeni@golge.invalid' })
      const hepsi = [eski, orta, yeni]
      const cagri = (a: string, b: string) => `select public.misafir_siparis_anonimlestir(${a}, ${b}) as r`
      const sc = async <R>(f: () => Promise<R>): Promise<R> => olarak('service_role', null, f)
      // kuru kip (varsayılan): hiçbir şey yazılmaz
      const kuru = await sc(async () => (await c.query<{ r: Record<string, unknown> }>(cagri(`'${T1}'`, `'${eski}'`))).rows[0].r)
      expect(kuru).toMatchObject({ dry_run: true, eslesen: 1, saklama_suresi_dolan: 1, saklanan: 0, anonimlestirilen: 0, saklama_yil: 10 })
      for (const id of hepsi) expect(await piiTemiz(id)).toBe(false)
      // ölçüt yok / ikisi birden / süre sınırı / silme talebi olmadan kısaltma → 22023
      const hata = async (sql: string) =>
        (await dene(c, async () => {
          await c.query('set local role service_role')
          await c.query(sql)
        }))?.kod
      expect(await hata(`select public.misafir_siparis_anonimlestir('${T1}')`)).toBe('22023')
      expect(await hata(`select public.misafir_siparis_anonimlestir('${T1}', '${eski}', 'a@b.c')`)).toBe('22023')
      expect(await hata(`select public.misafir_siparis_anonimlestir('${T1}', '${eski}', null, true, 2)`)).toBe('22023')
      expect(await hata(`select public.misafir_siparis_anonimlestir('${T1}', '${eski}', null, true, 11)`)).toBe('22023')
      expect(await hata(`select public.misafir_siparis_anonimlestir('${T1}', '${eski}', null, false, 5, false)`)).toBe('22023')
      expect(await hata(`select public.misafir_siparis_anonimlestir(null, '${eski}')`)).toBe('22023')
      // başka kiracı eşleşmez
      const t2 = await sc(async () => (await c.query<{ r: Record<string, unknown> }>(`select public.misafir_siparis_anonimlestir('${T2}', '${eski}', null, false, 10, false) as r`)).rows[0].r)
      expect(t2).toMatchObject({ eslesen: 0, anonimlestirilen: 0 })
      expect(await piiTemiz(eski)).toBe(false)
      // yazma: 10 yıl, yalnız en eski
      const yaz = await sc(async () => (await c.query<{ r: Record<string, unknown> }>(`select public.misafir_siparis_anonimlestir('${T1}', '${eski}', null, false, 10, false) as r`)).rows[0].r)
      expect(yaz).toMatchObject({ dry_run: false, eslesen: 1, anonimlestirilen: 1 })
      expect(await piiTemiz(eski)).toBe(true)
      expect(await eslikTemiz(eski)).toBe(true)
      expect(await piiTemiz(orta)).toBe(false)
      expect(await eslikTemiz(orta)).toBe(false)
      expect(await piiTemiz(yeni)).toBe(false)
      // ikinci koşu: zaten anonim, eşleşme yok
      const iki = await sc(async () => (await c.query<{ r: Record<string, unknown> }>(`select public.misafir_siparis_anonimlestir('${T1}', '${eski}', null, false, 10, false) as r`)).rows[0].r)
      expect(iki).toMatchObject({ eslesen: 0, anonimlestirilen: 0 })
      // e-posta ölçütü + silme talebi + 3 yıl: 5 yıllık temizlenir, yeni (0 yıl) saklanır ve sayılır
      const ep = await sc(async () => (await c.query<{ r: Record<string, unknown> }>(`select public.misafir_siparis_anonimlestir('${T1}', null, '  ORTA@golge.invalid ', true, 3, false, 'yonetici-1', 'KVKK-2026-7') as r`)).rows[0].r)
      expect(ep).toMatchObject({ eslesen: 1, anonimlestirilen: 1, saklama_yil: 3 })
      expect(await piiTemiz(orta)).toBe(true)
      expect(await eslikTemiz(orta)).toBe(true)
      const yeniRapor = await sc(async () => (await c.query<{ r: Record<string, unknown> }>(`select public.misafir_siparis_anonimlestir('${T1}', '${yeni}', null, true, 3, false, 'yonetici-1', 'KVKK-2026-7') as r`)).rows[0].r)
      expect(yeniRapor).toMatchObject({ eslesen: 1, saklama_suresi_dolan: 0, saklanan: 1, anonimlestirilen: 0 })
      expect(await piiTemiz(yeni)).toBe(false)
      // denetim izi var, kişisel veri taşımaz
      const log = (await c.query<{ after: Record<string, unknown>; comment: string }>("select after, comment from public.admin_audit_log where table_name = 'venthub_orders' and action = 'anonymize'")).rows
      expect(log.length).toBe(2)
      expect(JSON.stringify(log)).not.toMatch(/golge\.invalid|Ali Veli|tok-1/)
      // D6: süre kısaltan çağrının denetim satırı yapanı ve talebi taşır
      expect(log.some((l) => l.after.yapan === 'yonetici-1' && l.after.talep_id === 'KVKK-2026-7')).toBe(true)
    })
  })

  it('ANONIM: misafir_siparis_anonimlestir yalnız service_role (anon ve authenticated EXECUTE yok); oturumlu siparişe dokunmaz', async () => {
    await tx(async () => {
      const f = "public.misafir_siparis_anonimlestir(uuid, uuid, text, boolean, integer, boolean, text, text)"
      const acl = (await c.query<{ a: boolean; u: boolean; s: boolean }>(
        `select has_function_privilege('anon', '${f}', 'execute') a, has_function_privilege('authenticated', '${f}', 'execute') u, has_function_privilege('service_role', '${f}', 'execute') s`,
      )).rows[0]
      expect(acl).toEqual({ a: false, u: false, s: true })
      const id = await sepetYaz(c, [K2])
      const r = await siparisVer(c, id, { user: KULLANICI, eposta: null })
      await c.query('set local session_replication_role = replica')
      await c.query("update public.venthub_orders set created_at = now() - interval '12 years' where id = $1", [r.siparis_id])
      await c.query('set local session_replication_role = origin')
      const out = await olarak('service_role', null, async () =>
        (await c.query<{ r: Record<string, unknown> }>(`select public.misafir_siparis_anonimlestir('${T1}', '${r.siparis_id}', null, false, 10, false) as r`)).rows[0].r)
      expect(out).toMatchObject({ eslesen: 0, anonimlestirilen: 0 })
      expect((await c.query('select anonimlestirildi_at from public.venthub_orders where id = $1', [r.siparis_id])).rows[0].anonimlestirildi_at).toBeNull()
    })
  })

  it('ANONIM: anonymize_user_personal_data süresi dolmuş oturumlu siparişte yeni kişisel veri kolonlarını da temizler; süresi dolmamışa dokunmaz; imza ve ACL korunur', async () => {
    await tx(async () => {
      const f = 'public.anonymize_user_personal_data(uuid, uuid, boolean)'
      const acl = (await c.query<{ a: boolean; u: boolean; s: boolean }>(
        `select has_function_privilege('anon', '${f}', 'execute') a, has_function_privilege('authenticated', '${f}', 'execute') u, has_function_privilege('service_role', '${f}', 'execute') s`,
      )).rows[0]
      expect(acl).toEqual({ a: false, u: false, s: true })
      const eski = await yasliSiparis(11, { user: KULLANICI, eposta: null })
      const yeni = await yasliSiparis(1, { user: KULLANICI, eposta: null })
      const h = await dene(c, async () => {
        await c.query('set local role service_role')
        await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: 'service_role', ...kiraciClaim(T1) })])
        const r = (await c.query<{ r: Record<string, unknown> }>(`select public.anonymize_user_personal_data('${KULLANICI}', null, false) as r`)).rows[0].r
        expect(r.uygulandi).toBe(true)
        await c.query('reset role')
      })
      expect(h).toBeNull()
      expect(await piiTemiz(eski)).toBe(true)
      expect(await eslikTemiz(eski)).toBe(true)
      expect(await piiTemiz(yeni)).toBe(false)
      expect(await eslikTemiz(yeni)).toBe(false)
      const yn =(await c.query('select on_bilgi_kopyasi, yasal_onay_kaydi is not null as y from public.venthub_orders where id = $1', [yeni])).rows[0]
      expect(yn).toEqual({ on_bilgi_kopyasi: 'Ön bilgi kopyası', y: true })
    })
  })

  // ═════════════ TUR 3: O1-O4, D1-D9 ═════════════
  it('O1: NULL p_dry_run YAZMAZ: misafir işlev 22023, anonymize_user_personal_data 22023; satırlar değişmez; rapordaki dry_run aynı koşuldan', async () => {
    await tx(async () => {
      const eski = await yasliSiparis(11)
      const m = await srCagri(`select public.misafir_siparis_anonimlestir('${T1}', '${eski}', null, false, 10, null) as r`)
      expect(m.hata?.kod).toBe('22023')
      expect(await piiTemiz(eski)).toBe(false)
      const kuru = await srCagri(`select public.misafir_siparis_anonimlestir('${T1}', '${eski}') as r`)
      expect(kuru.sonuc).toMatchObject({ dry_run: true, anonimlestirilen: 0 })
      const yaz = await srCagri(`select public.misafir_siparis_anonimlestir('${T1}', '${eski}', null, false, 10, false) as r`)
      expect(yaz.sonuc).toMatchObject({ dry_run: false, anonimlestirilen: 1 })
      // oturumlu yol: NULL dry_run eskiden YAZIYORDU (if p_dry_run then return NULL'da düşer)
      const o = await yasliSiparis(11, { user: KULLANICI, eposta: null })
      const a = await srCagri(`select public.anonymize_user_personal_data('${KULLANICI}', null, null) as r`)
      expect(a.hata?.kod).toBe('22023')
      expect((await c.query('select anonimlestirildi_at from public.venthub_orders where id = $1', [o])).rows[0].anonimlestirildi_at).toBeNull()
      const k = await srCagri(`select public.anonymize_user_personal_data('${KULLANICI}') as r`)
      expect(k.sonuc).toMatchObject({ uygulandi: false })
      expect((await c.query('select anonimlestirildi_at from public.venthub_orders where id = $1', [o])).rows[0].anonimlestirildi_at).toBeNull()
    })
  })

  it('O2: seri zincirinde yayında olmayan aile, marka, kategori ya da üst aile varsa vitrin_fiyat satır dönmez ve misafir_siparis_olustur URUN_SATILAMAZ der', async () => {
    const satirlar = (): Promise<unknown[]> => olarak('service_role', kiraciClaim(T1), async () => (await c.query('select * from public.vitrin_fiyat(array[$1::uuid])', [M2])).rows)
    const durumYaz = async (tablo: string, id: string, durum: string): Promise<void> => {
      await c.query('set local session_replication_role = replica')
      await c.query(`update public.${tablo} set durum = $1 where id = $2`, [durum, id])
      await c.query('set local session_replication_role = origin')
    }
    for (const [tablo, id, durum] of [['katalog_aile', AILE1, 'arsiv'], ['katalog_marka', MARKA1, 'taslak'], ['katalog_kategori', KAT1, 'arsiv']] as const) {
      await tx(async () => {
        const sepet = await sepetYaz(c, [K2])
        expect(await satirlar(), `${tablo} olumlu kontrol`).toHaveLength(1)
        await durumYaz(tablo, id, durum)
        expect(await satirlar(), `${tablo} ${durum}`).toHaveLength(0)
        expect((await dene(c, () => siparisVer(c, sepet)))?.mesaj, `${tablo} ${durum}`).toBe('URUN_SATILAMAZ')
      })
    }
    await tx(async () => {
      const sepet = await sepetYaz(c, [K2])
      const UA = U('d9')
      await c.query('set local session_replication_role = replica')
      await c.query("insert into public.katalog_ust_aile (id, tenant_id, marka_id, kod, ad, slug_tr, slug_en, durum) values ($1, $2, $3, 'ua-a', 'Ust A', 'ust-a', 'ust-a', 'arsiv')", [UA, T1, MARKA1])
      await c.query('update public.katalog_aile set ust_aile_id = $1 where id = $2', [UA, AILE1])
      await c.query('set local session_replication_role = origin')
      expect(await satirlar(), 'üst aile arşiv').toHaveLength(0)
      expect((await dene(c, () => siparisVer(c, sepet)))?.mesaj).toBe('URUN_SATILAMAZ')
      await durumYaz('katalog_ust_aile', UA, 'yayinda')
      expect(await satirlar(), 'üst aile yayında').toHaveLength(1)
    })
  })

  it('O3: STS-86 iç kolonları authenticated için OKUNAMAZ (kolon düzeyi SELECT yok), service_role okur; misafir_sepet hiçbir istemci rolüne açık değil', async () => {
    const kolonlar = ['misafir', 'misafir_sepet_id', 'kargo_tutari', 'anonimlestirildi_at', 'checkout_form_url', 'form_acildi_at', 'form_kilidi_at', 'form_kilidi_sahibi', 'onceki_odeme_tokenlari', 'on_bilgi_kopyasi', 'yasal_onay_kaydi']
    for (const k of kolonlar) {
      const r = (await c.query<{ a: boolean; u: boolean; s: boolean }>(
        `select has_column_privilege('anon', 'public.venthub_orders', $1, 'select') a, has_column_privilege('authenticated', 'public.venthub_orders', $1, 'select') u,
                has_column_privilege('service_role', 'public.venthub_orders', $1, 'select') s`,
        [k],
      )).rows[0]
      expect(r, k).toEqual({ a: false, u: false, s: true })
    }
    expect((await c.query<{ v: boolean }>("select has_table_privilege('authenticated', 'public.venthub_orders', 'select') v")).rows[0].v).toBe(false)
    expect((await c.query<{ v: boolean }>("select has_table_privilege('authenticated', 'public.misafir_sepet', 'select') or has_table_privilege('anon', 'public.misafir_sepet', 'select') v")).rows[0].v).toBe(false)
  })

  it('O4: payment_debug izin listesi: iadenin ihtiyacı (paymentId, itemTransactions, muhasebe toplamları, iade defteri) kalır; kart ve kişi alanları, raw ve belirteçler silinir', async () => {
    const f = async (j: unknown): Promise<unknown> => (await c.query<{ r: unknown }>('select public.payment_debug_izin_listesi($1::jsonb) as r', [JSON.stringify(j)])).rows[0].r
    expect(await f(ODEME_KAYDI)).toEqual(ODEME_KAYDI_IZINLI)
    expect(await f({})).toEqual({})
    expect(await f({ raw: 'metin', refunds: [] })).toEqual({ refunds: [] })
    expect(await f({ raw: { itemTransactions: 'x', paymentId: 'p' } })).toEqual({ raw: { paymentId: 'p' } })
    expect((await c.query<{ r: unknown }>('select public.payment_debug_izin_listesi(null) as r')).rows[0].r).toBeNull()
    expect(await f([1, 2])).toBeNull()
    // sipariş kalemleri sırası korunur
    const sira = (await f({ raw: { itemTransactions: [{ itemId: 'a', cardToken: 'x' }, { itemId: 'b' }, 7] } })) as { raw: { itemTransactions: Array<{ itemId: string }> } }
    expect(sira.raw.itemTransactions.map((i) => i.itemId)).toEqual(['a', 'b'])
  })

  it('O4: anonimleştirme payment_token, legal_consents, order_email_events.email_to ve misafir_sepet.istemci_ozeti alanlarını da kimliksizleştirir (iki işlev); payment_debug izin listesine iner', async () => {
    await tx(async () => {
      const g = await yasliSiparis(11)
      expect(await piiTemiz(g)).toBe(false)
      const s = await srCagri(`select public.misafir_siparis_anonimlestir('${T1}', '${g}', null, false, 10, false) as r`)
      expect(s.hata).toBeNull()
      expect(await piiTemiz(g)).toBe(true)
      expect(await eslikTemiz(g)).toBe(true)
      const u = await yasliSiparis(11, { user: KULLANICI, eposta: null })
      const a = await srCagri(`select public.anonymize_user_personal_data('${KULLANICI}', null, false) as r`)
      expect(a.hata).toBeNull()
      expect(await piiTemiz(u)).toBe(true)
      expect(await eslikTemiz(u)).toBe(true)
    })
  })

  it('D1: yasal onay kaydı izinli alanlardan yeniden kurulur (iç içe ts, ip, özet, bilinmeyen anahtar düşer); sunucu_zamani DB saati', async () => {
    await tx(async () => {
      const id = await sepetYaz(c, [K2])
      const r = await siparisVer(c, id, {
        yasal: { onBilgi: { accepted: true, metinSurumu: 'v1', ts: '1999-01-01', evil: '<script>' }, mesafeli: { accepted: 'evet', metinSurumu: 5 }, ts: 'x', baska: 1 },
      })
      const k = (await c.query<{ y: Record<string, unknown> }>('select yasal_onay_kaydi y from public.venthub_orders where id = $1', [r.siparis_id])).rows[0].y
      expect(k.onBilgi).toEqual({ accepted: true, metinSurumu: 'v1' })
      expect(k.mesafeli).toEqual({ accepted: false })
      expect(Object.keys(k).sort()).toEqual(['mesafeli', 'onBilgi', 'sunucu_zamani'])
    })
  })

  it('D2: kuruşa yuvarlanınca 0 olan net ya da brüt FIYAT_YOK (kayıtlı kalem ve taze fiyat)', async () => {
    await tx(async () => {
      const a = await sepetYaz(c, [{ ...K2, net: 0, brut: 0 }])
      expect((await dene(c, () => siparisVer(c, a)))?.mesaj).toBe('FIYAT_YOK')
      const b = await sepetYaz(c, [K2])
      await fiyatGuncelle(M2, 0.004)
      expect((await dene(c, () => siparisVer(c, b)))?.mesaj).toBe('FIYAT_YOK')
    })
  })

  it('D3: p_belirtec_ozeti zorunlu: yanlış ya da NULL özet SEPET_BULUNAMADI; sepet hazir kalır; doğru özetle çalışır', async () => {
    await tx(async () => {
      const id = await sepetYaz(c, [K2])
      expect((await dene(c, () => siparisVer(c, id, { belirtec: 'e'.repeat(64) })))?.mesaj).toBe('SEPET_BULUNAMADI')
      expect((await dene(c, () => siparisVer(c, id, { belirtec: null })))?.mesaj).toBe('SEPET_BULUNAMADI')
      expect((await c.query('select durum from public.misafir_sepet where id = $1', [id])).rows[0].durum).toBe('hazir')
      expect((await siparisVer(c, id)).siparis_id).toBeTruthy()
    })
  })

  it('D4: hedef kullanıcının profil kiracısı çağıranın kiracısı değilse anonymize_user_personal_data REDDEDER (forbidden) ve hiçbir şey yazmaz', async () => {
    await tx(async () => {
      const o = await yasliSiparis(11, { user: KULLANICI, eposta: null })
      await c.query('insert into public.user_profiles (id, tenant_id) values ($1, $2)', [KULLANICI, T2])
      const a = await srCagri(`select public.anonymize_user_personal_data('${KULLANICI}', null, false) as r`)
      expect(a.hata?.mesaj).toMatch(/^forbidden/)
      expect((await c.query('select anonimlestirildi_at from public.venthub_orders where id = $1', [o])).rows[0].anonimlestirildi_at).toBeNull()
    })
  })

  it('D5: misafir_sepet UNIQUE (tenant_id, id); sipariş bileşik FK (tenant_id, misafir_sepet_id): başka kiracının sepetine bağlanamaz; sepet kilidi kiracı süzgeçli', async () => {
    await tx(async () => {
      const u = (await c.query<{ n: string }>("select count(*) n from pg_constraint where conname = 'misafir_sepet_tenant_id_id_uq' and contype = 'u'")).rows[0].n
      expect(u).toBe('1')
      const fk = (await c.query<{ d: string }>("select pg_get_constraintdef(oid) d from pg_constraint where conname = 'venthub_orders_misafir_sepet_fk'")).rows[0].d
      expect(fk).toContain('FOREIGN KEY (tenant_id, misafir_sepet_id)')
      const id = await sepetYaz(c, [K2])
      const r = await siparisVer(c, id)
      const baska = await sepetYaz(c, [K1], { tenant: T2 })
      const h = await dene(c, () => c.query('update public.venthub_orders set misafir_sepet_id = $1 where id = $2', [baska, r.siparis_id]))
      expect(h?.kod).toBe('23503')
      // yanlış kiracıyla çağrı: sepet satırı kilitlenmeden SEPET_BULUNAMADI
      const id2 = await sepetYaz(c, [K1])
      expect((await dene(c, () => siparisVer(c, id2, { tenant: T2 })))?.mesaj).toBe('SEPET_BULUNAMADI')
    })
  })

  it('D6: süre kısaltan silme talebinde p_yapan ve p_talep_id zorunlu (yoksa 22023); 10 yıllık çağrıda zorunlu değil; denetim satırı ikisini taşır', async () => {
    await tx(async () => {
      const eski = await yasliSiparis(11)
      const eksik = [`'${T1}', '${eski}', null, true, 3, false`, `'${T1}', '${eski}', null, true, 3, false, 'yonetici-1'`, `'${T1}', '${eski}', null, true, 3, false, null, 'KVKK-1'`, `'${T1}', '${eski}', null, true, 3, false, '  ', 'KVKK-1'`]
      for (const arg of eksik) expect((await srCagri(`select public.misafir_siparis_anonimlestir(${arg}) as r`)).hata?.kod, arg).toBe('22023')
      expect(await piiTemiz(eski)).toBe(false)
      const ok = await srCagri(`select public.misafir_siparis_anonimlestir('${T1}', '${eski}', null, true, 10, false) as r`)
      expect(ok.hata).toBeNull()
      expect(ok.sonuc).toMatchObject({ anonimlestirilen: 1 })
    })
  })

  it('D8: sipariş anlık görüntüsüne yalnız yayinda görsel girer (taslak görsel girmez)', async () => {
    await tx(async () => {
      const a = await siparisVer(c, await sepetYaz(c, [K2]))
      const b = await siparisVer(c, await sepetYaz(c, [K1]))
      const g = async (sip: unknown): Promise<string | null> =>
        (await c.query<{ g: string | null }>("select product_snapshot ->> 'gorsel_yol' g from public.venthub_order_items where order_id = $1", [sip])).rows[0].g
      expect(await g(a.siparis_id)).toBeNull()
      expect(await g(b.siparis_id)).toBe('https://medya.venthub.com.tr/a1.jpg')
    })
  })

  it('D9: son_kullanma en çok created_at + 60 dakika (aynı DB saati); 61 dakika 23514, 59 dakika geçer', async () => {
    await tx(async () => {
      expect((await dene(c, () => sepetYaz(c, [K1], { sonKullanma: new Date(Date.now() + 61 * 60_000).toISOString() })))?.kod).toBe('23514')
      expect(await dene(c, () => sepetYaz(c, [K1], { sonKullanma: new Date(Date.now() + 59 * 60_000).toISOString() }))).toBeNull()
    })
  })

  it('B3: izin listesinde refunds/partial_refunds öğe başına yalnız amount, at, payment_transaction_id; tekil alanlarda nesne/dizi değer düşer; dizi olmayan defter düşer', async () => {
    const f = async (j: unknown): Promise<unknown> => (await c.query<{ r: unknown }>('select public.payment_debug_izin_listesi($1::jsonb) as r', [JSON.stringify(j)])).rows[0].r
    expect(
      await f({
        refunds: [{ amount: 5, at: 't', payment_transaction_id: 'tx', ip: '1.2.3.4', buyer: { email: 'a@b.invalid' }, note: 'x', meta: { a: 1 } }, 'metin', [1], { amount: { toplam: 5 } }],
        partial_refunds: [{ amount: 1, at: 't2', email: 'k@golge.invalid' }],
      }),
    ).toEqual({ refunds: [{ amount: 5, at: 't', payment_transaction_id: 'tx' }, {}], partial_refunds: [{ amount: 1, at: 't2' }] })
    expect(await f({ refunds: { amount: 5 }, partial_refunds: 'x' })).toEqual({})
    // tekil alanlar: yalnız skaler
    expect(await f({ paymentId: { email: 'a@b.invalid' }, paymentStatus: ['x'], mdStatus: '1', errorCode: null, refunded_total: 7, stock_processed: true })).toEqual({
      mdStatus: '1', errorCode: null, refunded_total: 7, stock_processed: true,
    })
    expect(await f({ raw: { paymentId: { x: 1 }, price: 5, itemTransactions: [{ itemId: 'a', price: { x: 1 }, paidPrice: 3 }] } })).toEqual({ raw: { price: 5, itemTransactions: [{ itemId: 'a', paidPrice: 3 }] } })
  })

  it('B8: iptal ve süresi dolmuş AMA siparişe bağlı sepet silinmez (günlük iş 23503 ile düşmez); bağsız iptal silinir', async () => {
    await tx(async () => {
      const bagli = await sepetYaz(c, [K2])
      await siparisVer(c, bagli)
      await c.query("update public.misafir_sepet set durum = 'iptal', son_kullanma = now() - interval '48 hours', kullanildi_at = null, siparis_id = null where id = $1", [bagli])
      const bagsiz = await sepetYaz(c, [K1], { sonKullanma: new Date(Date.now() - 30 * 3600_000).toISOString(), durum: 'iptal' })
      const hata = await dene(c, async () => {
        const r = (await c.query<{ r: { silinen: number; kalan: number } }>('select public.misafir_sepet_temizle(10, 5) as r')).rows[0].r
        expect(r).toMatchObject({ silinen: 1, kalan: 0 })
      })
      expect(hata).toBeNull()
      const kalan = (await c.query<{ id: string }>('select id from public.misafir_sepet')).rows.map((s) => s.id)
      expect(kalan).toContain(bagli)
      expect(kalan).not.toContain(bagsiz)
    })
  })

  // ═════════════ Y4: ret yolları, atomiklik ═════════════
  it('Y4: önce NULL/eksik satır (URUN_SATILAMAZ), sonra IS DISTINCT FROM (FIYAT_DEGISTI); her ret RAISE, sipariş ve kalem YOK, sepet hazir kalır', async () => {
    const hazirKal = async (id: string): Promise<void> => {
      expect((await c.query('select durum from public.misafir_sepet where id = $1', [id])).rows[0].durum).toBe('hazir')
    }
    const siparisSayisi = () => say(c, 'select count(*) as n from public.venthub_orders where misafir')
    const kalemSayisi = () => say(c, 'select count(*) as n from public.venthub_order_items where katalog_model_id is not null')

    await tx(async () => {
      const once = [await siparisSayisi(), await kalemSayisi()]
      // FIYAT_DEGISTI: net değişti
      const a = await sepetYaz(c, [K1])
      await fiyatGuncelle(M1, 1100)
      const h1 = await dene(c, () => siparisVer(c, a))
      expect(h1).toMatchObject({ kod: 'PT409', mesaj: 'FIYAT_DEGISTI' })
      expect(h1?.detay).toBe('sku=SKU-A1')
      await hazirKal(a)
      await fiyatGuncelle(M1, 1000.5)

      // kuruş tek kuralı: net 1000.5049 -> 100050 (aynı), brüt 1200.60588 -> 1200.6059 -> 120061
      await fiyatGuncelle(M1, 1000.5049)
      const b = await sepetYaz(c, [{ ...K1, brut: 120061 }])
      expect(await dene(c, () => siparisVer(c, b))).toBeNull()
      const b2 = await sepetYaz(c, [K1]) // brüt 120060 artık farklı
      expect((await dene(c, () => siparisVer(c, b2)))?.mesaj).toBe('FIYAT_DEGISTI')
      await fiyatGuncelle(M1, 1000.5)

      // KDV oranı değişti
      await c.query('set local session_replication_role = replica')
      await c.query("update public.katalog_model_fiyat set kdv_orani = 10 where model_id = $1", [M2])
      await c.query('set local session_replication_role = origin')
      const kdvS = await sepetYaz(c, [K2])
      expect((await dene(c, () => siparisVer(c, kdvS)))?.mesaj).toBe('FIYAT_DEGISTI')
      await c.query('set local session_replication_role = replica')
      await c.query("update public.katalog_model_fiyat set kdv_orani = 20 where model_id = $1", [M2])
      await c.query('set local session_replication_role = origin')

      // URUN_SATILAMAZ: teklif modundaki model; fiyatı da değişmiş başka kalemle birlikte: ÖNCE URUN_SATILAMAZ
      const teklif = await sepetYaz(c, [K1, { model: M3, sku: 'SKU-A3', adet: 1, net: 70000, brut: 84000, liste: LISTE1 }])
      await fiyatGuncelle(M1, 1100)
      const h2 = await dene(c, () => siparisVer(c, teklif))
      expect(h2).toMatchObject({ kod: 'PT422', mesaj: 'URUN_SATILAMAZ' })
      expect(h2?.detay).toBe('sku=SKU-A3')
      await hazirKal(teklif)
      await fiyatGuncelle(M1, 1000.5)

      // satış kipi kapalı -> URUN_SATILAMAZ
      await kipAyarla(false)
      const kapali = await sepetYaz(c, [K2])
      expect((await dene(c, () => siparisVer(c, kapali)))?.mesaj).toBe('URUN_SATILAMAZ')
      await kipAyarla(true)

      // olmayan model -> URUN_SATILAMAZ
      const yok = await sepetYaz(c, [{ model: U('78'), sku: 'YOK-1', adet: 1, net: 100, brut: 120 }])
      expect((await dene(c, () => siparisVer(c, yok)))?.mesaj).toBe('URUN_SATILAMAZ')

      // STOK_YETERSIZ: M2 stoku 1, sepette 2; satırı olmayan model de yetersiz
      const stok = await sepetYaz(c, [{ ...K2, adet: 2 }])
      const h3 = await dene(c, () => siparisVer(c, stok))
      expect(h3).toMatchObject({ kod: 'PT409', mesaj: 'STOK_YETERSIZ' })
      await c.query('set local session_replication_role = replica')
      await c.query('delete from public.katalog_model_stok where model_id = $1', [M2])
      await c.query('set local session_replication_role = origin')
      const stoksuz = await sepetYaz(c, [K2])
      expect((await dene(c, () => siparisVer(c, stoksuz)))?.mesaj).toBe('STOK_YETERSIZ')

      // FIYAT_YOK: net eksik
      const fy = await sepetYaz(c, [K1])
      await c.query("update public.misafir_sepet set kalemler = jsonb_set(kalemler, '{0,birim_net_kurus}', 'null'::jsonb) where id = $1", [fy])
      expect((await dene(c, () => siparisVer(c, fy)))?.mesaj).toBe('FIYAT_YOK')

      // sepet durumları, süre, kiracı
      const sure = await sepetYaz(c, [K1], { sonKullanma: new Date(Date.now() - 60_000).toISOString() })
      expect((await dene(c, () => siparisVer(c, sure)))).toMatchObject({ kod: 'PT409', mesaj: 'SEPET_SURESI_DOLDU' })
      const iptal = await sepetYaz(c, [K1], { durum: 'iptal' })
      expect((await dene(c, () => siparisVer(c, iptal)))?.mesaj).toBe('SEPET_IPTAL')
      const baska = await sepetYaz(c, [K1])
      expect((await dene(c, () => siparisVer(c, baska, { tenant: T2 })))).toMatchObject({ kod: 'PT404', mesaj: 'SEPET_BULUNAMADI' })
      expect((await dene(c, () => siparisVer(c, U('76'))))?.mesaj).toBe('SEPET_BULUNAMADI')
      // girdi
      const eposta = await sepetYaz(c, [K1])
      expect((await dene(c, () => siparisVer(c, eposta, { eposta: '  ' })))?.mesaj).toBe('MUSTERI_EPOSTA_YOK')
      expect((await dene(c, () => siparisVer(c, eposta, { teslimat: null })))?.mesaj).toBe('ADRES_YOK')
      // tutarsız sepet
      const bozuk = await sepetYaz(c, [K1])
      await c.query('update public.misafir_sepet set ara_toplam_net_kurus = ara_toplam_net_kurus + 1, genel_toplam_kurus = genel_toplam_kurus + 1 where id = $1', [bozuk])
      expect((await dene(c, () => siparisVer(c, bozuk)))?.mesaj).toBe('SEPET_TUTAR_TUTARSIZ')
      // yinelenen model kalemi
      const kopya = await sepetYaz(c, [K2, K2])
      expect((await dene(c, () => siparisVer(c, kopya)))?.mesaj).toBe('KALEM_BOZUK')

      // sahipsiz sipariş / kalem kalmadı; reddedilen sepetler hazir
      // yazılan tek sipariş: bilerek geçerli bırakılan kuruş-kuralı sepeti (b); diğer HİÇBİR ret sipariş ya da kalem bırakmadı
      expect([await siparisSayisi(), await kalemSayisi()]).toEqual([once[0] + 1, once[1] + 1])
      for (const s of [kapali, stoksuz, fy, eposta]) await hazirKal(s)
    })
  })

  it('B7: SEPET_KULLANILDI: ikinci çağrı reddedilir; sepet_id UNIQUE ihlali de SEPET_KULLANILDI e çevrilir (sepet durumu elle sıfırlansa bile)', async () => {
    await tx(async () => {
      const id = await sepetYaz(c, [K2])
      const r = await siparisVer(c, id)
      expect((await dene(c, () => siparisVer(c, id)))).toMatchObject({ kod: 'PT409', mesaj: 'SEPET_KULLANILDI' })
      // sepet satırı yanlışlıkla hazir a döndürülse bile UNIQUE ikinci siparişi engeller
      await c.query("update public.misafir_sepet set durum = 'hazir', siparis_id = null, kullanildi_at = null where id = $1", [id])
      expect((await dene(c, () => siparisVer(c, id)))).toMatchObject({ kod: 'PT409', mesaj: 'SEPET_KULLANILDI' })
      expect(await say(c, `select count(*) as n from public.venthub_orders where misafir_sepet_id = '${id}'`)).toBe(1)
      expect(r.siparis_id).toBeTruthy()
    })
  })

  it('B7: iki eşzamanlı çağrı → tek başarı, tek sipariş (FOR UPDATE)', async () => {
    await veritabaniAc(adlar.yaris, adlar.mig)
    const x1 = await baglan(adlar.yaris)
    const x2 = await baglan(adlar.yaris)
    const x3 = await baglan(adlar.yaris)
    try {
      const id = await sepetYaz(x3, [K2])
      const sonuc = await Promise.allSettled([siparisVer(x1, id), siparisVer(x2, id)])
      expect(sonuc.filter((s) => s.status === 'fulfilled')).toHaveLength(1)
      const red = sonuc.find((s) => s.status === 'rejected') as PromiseRejectedResult
      expect((red.reason as { message: string }).message).toBe('SEPET_KULLANILDI')
      expect(await say(x3, 'select count(*) as n from public.venthub_orders where misafir')).toBe(1)
      expect(await say(x3, 'select count(*) as n from public.venthub_order_items where katalog_model_id is not null')).toBe(1)
      expect((await x3.query('select durum from public.misafir_sepet where id = $1', [id])).rows[0].durum).toBe('kullanildi')
    } finally {
      await Promise.all([x1.end(), x2.end(), x3.end()])
    }
  })

  // ═════════════ Y1: stok düşümü ═════════════
  /** Eski sipariş senaryosu: aynı betik eski (şablon pre) ve yeni (migration) veritabanında koşar; sonuçlar BİREBİR aynı olmalı. */
  async function eskiSenaryo(x: Client): Promise<Record<string, unknown>> {
    const sonuc: Record<string, unknown> = {}
    await x.query('begin')
    try {
      const s = (id: string) => x.query<{ r: unknown }>('select public.process_order_stock_reduction($1) as r', [id])
      sonuc.gecersizKimlik = (await s('degil')).rows[0].r
      sonuc.yok = (await s(U('7f'))).rows[0].r
      sonuc.birinci = (await s(ESKI_SIPARIS)).rows[0].r
      sonuc.ikinci = (await s(ESKI_SIPARIS)).rows[0].r
      sonuc.stok = (await x.query("select stock_qty from public.products where sku = 'OLD-1'")).rows[0]
      // yetersiz stok: ikinci eski sipariş
      await x.query(
        `insert into public.venthub_orders (id, order_number, user_id, status, payment_status, total_amount, shipping_address, billing_address, tenant_id)
         values ('${U('ac')}', 'OLD-ORD-2', '${KULLANICI}', 'confirmed', 'paid', 900, '{}', '{}', '${T1}')`,
      )
      await x.query(
        `insert into public.venthub_order_items (order_id, product_id, product_name, unit_price, quantity, total_price, product_snapshot, unit_price_snapshot, product_name_snapshot, product_sku_snapshot, tax_rate_snapshot, tenant_id)
         values ('${U('ac')}', '${URUN1}', 'Eski Urun', 100, 9, 900, '{}', 100, 'Eski Urun', 'OLD-1', 20, '${T1}')`,
      )
      sonuc.yetersiz = (await s(U('ac'))).rows[0].r
      // bekleyen sipariş (ödenmemiş)
      await x.query(
        `insert into public.venthub_orders (id, order_number, user_id, status, payment_status, total_amount, shipping_address, billing_address, tenant_id)
         values ('${U('ad')}', 'OLD-ORD-3', '${KULLANICI}', 'pending', 'pending', 1, '{}', '{}', '${T1}')`,
      )
      sonuc.bekleyen = (await s(U('ad'))).rows[0].r
      sonuc.iade = (await x.query<{ r: unknown }>("select public.process_order_stock_restore($1, 'order_cancel') as r", [ESKI_SIPARIS])).rows[0].r
    } finally {
      await x.query('rollback')
    }
    return sonuc
  }

  it('Y1: ESKİ siparişin stok düşümü ve geri verme sonucu migration öncesi ve sonrası BİREBİR aynı (regresyon)', async () => {
    const onc = await baglan(adlar.onc)
    try {
      const once = await eskiSenaryo(onc)
      const sonra = await eskiSenaryo(c)
      expect(sonra).toEqual(once)
      // senaryo gerçekten bir şey ölçüyor: başarı, idempotent, yetersiz stok ve geri verme farklı sonuçlar üretti
      expect((once.birinci as { success: boolean; processed_count: number }).success).toBe(true)
      expect((once.birinci as { processed_count: number }).processed_count).toBe(1)
      expect((once.ikinci as { message: string }).message).toBe('Stock already reduced for this order')
      expect((once.yetersiz as { success: boolean; failed_products: string[] }).success).toBe(false)
      expect((once.yetersiz as { failed_products: string[] }).failed_products).toEqual(['Eski Urun'])
      expect((once.iade as { restored_units: number }).restored_units).toBe(2)
    } finally {
      await onc.end()
    }
  })

  /** Ödenmiş (confirmed/paid) katalog siparişi: misafir_siparis_olustur ile yazılır, durum tetikler kapalıyken ilerletilir. */
  async function odenmisKatalogSiparisi(kalemler: Kalem[]): Promise<string> {
    const id = await sepetYaz(c, kalemler)
    const r = await siparisVer(c, id)
    await c.query('set local session_replication_role = replica')
    await c.query("update public.venthub_orders set status = 'confirmed', payment_status = 'paid' where id = $1", [r.siparis_id])
    await c.query('set local session_replication_role = origin')
    return r.siparis_id as string
  }

  it('Y1: katalog (product_id NULL) kalemi success:false ve failed_products e yazılır; karma siparişte ürün kalemi yine düşer; yeniden çağrı da false; restore e etkisi yok', async () => {
    await tx(async () => {
      // yalnız katalog kalemi
      const sip = await odenmisKatalogSiparisi([K2])
      const r1 = (await c.query<{ r: { success: boolean; processed_count: number; failed_products: string[]; order_id: string } }>('select public.process_order_stock_reduction($1) as r', [sip])).rows[0].r
      expect(r1.success).toBe(false)
      expect(r1.processed_count).toBe(0)
      expect(r1.failed_products).toHaveLength(1)
      expect(r1.failed_products[0]).toContain('Model A2')
      expect(r1.failed_products[0]).toContain('CATALOG_ITEM')
      expect(r1.order_id).toBe(sip)
      // restore: envanter hareketinden yürür, katalog kalemi hareket üretmez: hata yok, hiçbir şey geri verilmez
      const iade = (await c.query<{ r: { success: boolean; restored_count: number } }>("select public.process_order_stock_restore($1, 'order_cancel') as r", [sip])).rows[0].r
      expect(iade).toMatchObject({ success: true, restored_count: 0 })

      // karma sipariş: eski ürün kalemi + katalog kalemi
      const id = await sepetYaz(c, [K2])
      const k = await siparisVer(c, id)
      await c.query('set local session_replication_role = replica')
      await c.query(
        `insert into public.venthub_order_items (order_id, product_id, product_name, unit_price, quantity, total_price, product_snapshot, unit_price_snapshot, product_name_snapshot, product_sku_snapshot, tax_rate_snapshot, tenant_id)
         values ($1, '${URUN1}', 'Eski Urun', 100, 2, 200, '{}', 100, 'Eski Urun', 'OLD-1', 20, '${T1}')`,
        [k.siparis_id],
      )
      await c.query("update public.venthub_orders set status = 'confirmed', payment_status = 'paid' where id = $1", [k.siparis_id])
      await c.query('set local session_replication_role = origin')
      const karma = (await c.query<{ r: { success: boolean; processed_count: number; failed_products: string[] } }>('select public.process_order_stock_reduction($1) as r', [k.siparis_id])).rows[0].r
      expect(karma.success).toBe(false)
      expect(karma.processed_count).toBe(1) // ürün kalemi düştü
      expect(karma.failed_products).toHaveLength(1)
      expect((await c.query("select stock_qty from public.products where sku = 'OLD-1'")).rows[0].stock_qty).toBe(3)
      // ikinci çağrı (idempotent dal): ürün tekrar düşmez, katalog kalemi YİNE başarısızlık sayılır
      const tekrar = (await c.query<{ r: { success: boolean; processed_count: number; failed_products: string[] } }>('select public.process_order_stock_reduction($1) as r', [k.siparis_id])).rows[0].r
      expect(tekrar.success).toBe(false)
      expect(tekrar.processed_count).toBe(0)
      expect(tekrar.failed_products).toHaveLength(1)
      expect((await c.query("select stock_qty from public.products where sku = 'OLD-1'")).rows[0].stock_qty).toBe(3)
    })
  })

  // ═════════════ temizleme ve zamanlama ═════════════
  it('temizleme: hazir ve iptal kayıtlar 24 saat önce dolmuşsa silinir (O4: iptal birikmez); kullanildi silinmez, yakın iptal kalır; sınırlar 22023', async () => {
    await tx(async () => {
      const eski = await sepetYaz(c, [K1], { sonKullanma: new Date(Date.now() - 25 * 3600_000).toISOString() })
      const eski2 = await sepetYaz(c, [K1], { sonKullanma: new Date(Date.now() - 26 * 3600_000).toISOString() })
      const yakin = await sepetYaz(c, [K1], { sonKullanma: new Date(Date.now() - 23 * 3600_000).toISOString() })
      const gelecek = await sepetYaz(c, [K1])
      const iptal = await sepetYaz(c, [K1], { sonKullanma: new Date(Date.now() - 30 * 3600_000).toISOString(), durum: 'iptal' })
      const iptalYakin = await sepetYaz(c, [K1], { sonKullanma: new Date(Date.now() - 23 * 3600_000).toISOString(), durum: 'iptal' })
      const k = await sepetYaz(c, [K2])
      await siparisVer(c, k)
      await c.query("update public.misafir_sepet set son_kullanma = now() - interval '48 hours' where id = $1", [k])
      const r = (await c.query<{ r: { silinen: number; kalan: number; parti_sayisi: number } }>('select public.misafir_sepet_temizle(1, 5) as r')).rows[0].r
      expect(r).toEqual({ silinen: 3, kalan: 0, parti_sayisi: 3 })
      const kalan = (await c.query<{ id: string }>('select id from public.misafir_sepet order by id')).rows.map((s) => s.id)
      expect(kalan.sort()).toEqual([yakin, gelecek, iptalYakin, k].sort())
      expect(kalan).not.toContain(eski)
      expect(kalan).not.toContain(eski2)
      expect(kalan).not.toContain(iptal)
      expect((await dene(c, () => c.query('select public.misafir_sepet_temizle(0, 1)')))?.kod).toBe('22023')
      expect((await dene(c, () => c.query('select public.misafir_sepet_temizle(10, 101)')))?.kod).toBe('22023')
    })
  })

  it('zamanlama: cron.schedule varsa iş kurulur ve cron.job da oluşur; ikinci uygulama işi çoğaltmaz (unschedule + schedule)', async () => {
    await veritabaniAc(adlar.cron, adlar.pre)
    const x = await baglan(adlar.cron)
    try {
      // önsöz cron.job ve cron.schedule saplamasını verir; gerçek pg_cron'daki unschedule burada eklenir
      await x.query('create function cron.unschedule(job_name text) returns boolean language sql as $f$ delete from cron.job where jobname = job_name returning true $f$')
      await x.query(lf(YOL.mig))
      await x.query('reset statement_timeout; reset lock_timeout')
      await x.query(lf(YOL.mig))
      await x.query('reset statement_timeout; reset lock_timeout')
      const r = await x.query<{ jobname: string; schedule: string; command: string }>("select jobname, schedule, command from cron.job where jobname = 'misafir-sepet-temizle'")
      expect(r.rows).toEqual([{ jobname: 'misafir-sepet-temizle', schedule: '41 3 * * *', command: 'select public.misafir_sepet_temizle()' }])
    } finally {
      await x.end()
    }
  })

  // ═════════════ Y5: geri alma ═════════════
  const geriBetik = (): string => lf(YOL.geri).replace(/^begin;\s*$/m, '').replace(/^commit;\s*$/m, '')
  const migBetik = (): string => lf(YOL.mig).replace(/^begin;\s*$/m, '').replace(/^commit;\s*$/m, '')

  it('Y5: veri yokken geri alma tam çalışır (tablo, kolon, kısıt, işlev gider; NOT NULL döner; eski stok gövdesi gelir) ve yeniden uygulanır', async () => {
    await tx(async () => {
      expect(await dene(c, () => c.query(geriBetik()))).toBeNull()
      expect((await c.query("select to_regclass('public.misafir_sepet')::text as t")).rows[0].t).toBeNull()
      const kol = await c.query<{ n: string }>(
        `select count(*) as n from information_schema.columns where table_schema = 'public'
           and ((table_name = 'venthub_orders' and column_name in ('misafir', 'misafir_sepet_id', 'kargo_tutari', 'anonimlestirildi_at', 'checkout_form_url', 'form_acildi_at',
                  'form_kilidi_at', 'form_kilidi_sahibi', 'onceki_odeme_tokenlari', 'on_bilgi_kopyasi', 'yasal_onay_kaydi'))
             or (table_name = 'venthub_order_items' and column_name = 'katalog_model_id'))`,
      )
      expect(kol.rows[0].n).toBe('0')
      const nn = await c.query<{ t: string; k: string; n: string }>(
        "select table_name as t, column_name as k, is_nullable as n from information_schema.columns where table_schema = 'public' and ((table_name = 'venthub_orders' and column_name = 'user_id') or (table_name = 'venthub_order_items' and column_name = 'product_id')) order by 1",
      )
      expect(nn.rows.map((s) => s.n)).toEqual(['NO', 'NO'])
      expect((await c.query("select to_regprocedure('public.vitrin_fiyat(uuid[])')::text as t")).rows[0].t).toBeNull()
      expect((await c.query<{ d: string }>("select pg_get_functiondef('public.process_order_stock_reduction(text)'::regprocedure) as d")).rows[0].d).not.toContain('CATALOG_ITEM')
      expect((await c.query<{ v: boolean }>("select has_function_privilege('anon', 'public.process_order_stock_reduction(text)', 'execute') as v")).rows[0].v).toBe(false)
      // KVKK: yeni işlev gider, anonymize eski gövdesine döner (STS-86 kolonlarına değmez), ACL korunur
      expect((await c.query("select to_regprocedure('public.misafir_siparis_anonimlestir(uuid,uuid,text,boolean,integer,boolean,text,text)')::text as t")).rows[0].t).toBeNull()
      expect((await c.query("select to_regprocedure('public.payment_debug_izin_listesi(jsonb)')::text as t")).rows[0].t).toBeNull()
      const an = (await c.query<{ d: string }>("select pg_get_functiondef('public.anonymize_user_personal_data(uuid,uuid,boolean)'::regprocedure) as d")).rows[0].d
      expect(an).not.toContain('anonimlestirildi_at')
      expect(an).not.toContain('on_bilgi_kopyasi')
      expect(an).toContain('invoice_info')
      expect((await c.query<{ a: boolean; s: boolean }>("select has_function_privilege('anon', 'public.anonymize_user_personal_data(uuid,uuid,boolean)', 'execute') a, has_function_privilege('service_role', 'public.anonymize_user_personal_data(uuid,uuid,boolean)', 'execute') s")).rows[0]).toEqual({ a: false, s: true })
      // yeniden uygulanır
      expect(await dene(c, () => c.query(migBetik()))).toBeNull()
      expect((await c.query("select to_regclass('public.misafir_sepet')::text as t")).rows[0].t).toBe('misafir_sepet')
    })
  })

  it('Y5: misafir sipariş varsa geri alma DURUR (veri ve tablolar yerinde)', async () => {
    await tx(async () => {
      const id = await sepetYaz(c, [K2])
      await siparisVer(c, id)
      const h = await dene(c, () => c.query(geriBetik()))
      expect(h?.mesaj).toMatch(/STS-86 geri alma DURDU: 1 misafir siparisi var/)
      expect(await say(c, 'select count(*) as n from public.misafir_sepet')).toBe(1)
      expect(await say(c, 'select count(*) as n from public.venthub_orders where misafir')).toBe(1)
      expect((await c.query("select to_regprocedure('public.misafir_siparis_olustur(uuid,uuid,text,uuid,text,text,text,jsonb,jsonb,jsonb,text,jsonb,text,text,text)')::text as t")).rows[0].t).not.toBeNull()
    })
  })

  it('Y5: OTURUMLU müşterinin katalog kalemli siparişi de geri almayı DURDURUR (katalog_model_id dolu kalem sayılır)', async () => {
    await tx(async () => {
      const id = await sepetYaz(c, [K2])
      await siparisVer(c, id, { user: KULLANICI })
      // misafir=false: yalnız kalem ve misafir_sepet_id sayacı yakalar; misafir sayacı 0
      expect(await say(c, 'select count(*) as n from public.venthub_orders where misafir')).toBe(0)
      const h = await dene(c, () => c.query(geriBetik()))
      expect(h?.mesaj).toMatch(/STS-86 geri alma DURDU/)
      expect(await say(c, 'select count(*) as n from public.venthub_order_items where katalog_model_id is not null')).toBe(1)
    })
  })

  it('Y5: yalnız katalog kalemi (misafir_sepet_id ve misafir bayrağı olmadan) ya da yalnız yasal onay kaydı taşıyan sipariş de geri almayı DURDURUR', async () => {
    await tx(async () => {
      const sip = (
        await c.query<{ id: string }>(
          `insert into public.venthub_orders (order_number, status, total_amount, shipping_address, billing_address, tenant_id, user_id)
           values ('Y5-' || gen_random_uuid(), 'pending', 1, '{}', '{}', '${T1}', '${KULLANICI}') returning id`,
        )
      ).rows[0].id
      await c.query(
        `insert into public.venthub_order_items (order_id, tenant_id, katalog_model_id, product_name, unit_price, quantity, total_price, product_snapshot, unit_price_snapshot, product_name_snapshot, product_sku_snapshot, tax_rate_snapshot)
         values ($1, '${T1}', '${M1}', 'x', 1, 1, 1, '{}', 1, 'x', 'x', 20)`,
        [sip],
      )
      const h = await dene(c, () => c.query(geriBetik()))
      expect(h?.mesaj).toMatch(/katalog_model_id dolu/)
      await c.query('delete from public.venthub_order_items where order_id = $1', [sip])
      await c.query(`update public.venthub_orders set yasal_onay_kaydi = '{"onBilgi":{}}'::jsonb where id = $1`, [sip])
      const h2 = await dene(c, () => c.query(geriBetik()))
      expect(h2?.mesaj).toMatch(/yasal onay kaydi/)
    })
  })

  it('B6: onceki_odeme_tokenlari, checkout_form_url ya da anonimlestirildi_at dolu sipariş de geri almayı DURDURUR (kolonla birlikte silinirdi)', async () => {
    const kolonlar: Array<[string, string]> = [
      ["onceki_odeme_tokenlari = array['t1']", 'onceki_odeme_tokenlari'],
      ["checkout_form_url = 'https://odeme.invalid/f'", 'checkout_form_url'],
      ['anonimlestirildi_at = now()', 'anonimlestirildi_at'],
    ]
    for (const [set, ad] of kolonlar) {
      await tx(async () => {
        const sip = (
          await c.query<{ id: string }>(
            `insert into public.venthub_orders (order_number, status, total_amount, shipping_address, billing_address, tenant_id, user_id)
             values ('B6-' || gen_random_uuid(), 'pending', 1, '{}', '{}', '${T1}', '${KULLANICI}') returning id`,
          )
        ).rows[0].id
        expect(await dene(c, () => c.query(geriBetik())), `${ad} yokken geri alma çalışır`).toBeNull()
        await c.query(migBetik())
        await c.query(`update public.venthub_orders set ${set} where id = $1`, [sip])
        const h = await dene(c, () => c.query(geriBetik()))
        expect(h?.mesaj, ad).toMatch(/onceki_odeme_tokenlari \/ checkout_form_url \/ anonimlestirildi_at/)
      })
    }
  })
})

describe('INV-STS86-P1-PG-1 · koşul', () => {
  it.skipIf(!ZORUNLU)('VENTHUB_TEST_PG_ZORUNLU=1 iken adres tanımlı olmalı (atlanmış kol yeşil sayılmaz)', () => {
    expect(URL_.length).toBeGreaterThan(0)
  })
})
