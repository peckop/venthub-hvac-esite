// @vitest-environment node
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-TEKLIF-KABUL-PG-1 · STS-61: hesapsız teklif kabulünün (bağlantı belirteci + 6 haneli kod + değişmez kanıt) DAVRANIŞI gerçek Postgres'te.
 *
 * `sts61-teklif-kabul-migration.test.ts` migration METNİNİ okur; bu dosya migration'ı şema tabanından çekilen teklif tablolarının üstüne OLDUĞU GİBİ
 * uygular ve rol/claim ile ölçer. Senaryolar bir isimli listedir; ayrıca bilerek bozulmuş migration kopyaları ayrı veritabanlarında uygulanır ve HEDEF
 * senaryonun KIRMIZI olduğu gösterilir (geçmesi çalıştığını kanıtlamaz; sabotaj eski testle sağ kalanı gösterir).
 *
 * ÖLÇÜLENLER: kanıt olmadan hesapsız kabul reddi (yalnız kanal yetmez) · olumlu kol (geçerli kod + kanıt → kabul) · istek kodu kabul kilidini açmaz ·
 * kodlar amaca bağlı · NULL accepted_revision_no ve geçmiş valid_until her çağıran için reddi · yanlış kodda RETURN (sayaç kalır) ve kümülatif sayaç ·
 * yeni kod sayacı sıfırlamaz · eşikte belirteç iptal · kanıt UPDATE/DELETE/TRUNCATE reddi + maskeleme istisnası · ACL (anon/authenticated kapalı,
 * service_role yalnız kanıtta SELECT+INSERT) · surum_uyusmadi · yüksek tutar fail-closed (beklemede) · IP yedeksiz ret · iki oturumlu yarış.
 *
 * KOŞUM: `VENTHUB_TEST_PG_URL` (CREATEDB + süper kullanıcı). Geçici veritabanları açar ve siler; adres yoksa DB kolları ATLANIR ve atlanmış kol YEŞİL
 * DEĞİLDİR (`VENTHUB_TEST_PG_ZORUNLU=1` ile kırmızı).
 * ⚠SINIRLAR: Supabase taklidi (rol + claim; PostgREST ve JWT kancası yok); tabandan yalnız teklif tabloları çekilir (stamp_quote_published, bildirim
 * tetikleri ve RLS politikaları yok: kapı tetiktedir); tablo sahibi süper kullanıcı (FORCE RLS ölçülemez); sunucu sürümü CI'da farklı olabilir.
 */

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()
const ZORUNLU = process.env.VENTHUB_TEST_PG_ZORUNLU === '1'

const KOK = path.resolve(__dirname, '../../..')
const YOL = {
  onsoz: path.join(KOK, 'supabase/baselines/00_golge_onsoz.sql'),
  taban: path.join(KOK, 'supabase/baselines/2026-12-23_public_schema.sql'),
  mig: path.join(KOK, 'supabase/migrations/20261223200000_sts61_teklif_kabul_belirtec_kanit.sql'),
  geri: path.join(KOK, 'scripts/db/geri-alma/20261223200000_sts61_teklif_kabul_belirtec_kanit.geri-al.sql'),
}
const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')
const sha = (s: string): string => crypto.createHash('sha256').update(s).digest('hex')

const T1 = '00000000-0000-4000-8000-0000000000c1'
const T2 = '00000000-0000-4000-8000-0000000000c2'
const IP = '203.0.113.7'

function tabandanBlok(taban: string, bas: string, bitis: string): string {
  const i = taban.indexOf(bas)
  if (i < 0) throw new Error(`taban beklenen ifadeyi icermiyor: ${bas}`)
  const j = taban.indexOf(bitis, i)
  if (j < 0) throw new Error(`taban blogu kapanmiyor: ${bas}`)
  return taban.slice(i, j + bitis.length)
}

function kurulumSql(): string {
  const taban = lf(YOL.taban)
  const varsayilanYetkiler = taban
    .split('\n')
    .filter((s) => s.startsWith('ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public"'))
    .map((s) => s.replace(' FOR ROLE "postgres"', ''))
  if (varsayilanYetkiler.length !== 12) throw new Error(`taban 12 varsayilan yetki icermeli, bulunan ${varsayilanYetkiler.length}`)
  const tablo = (ad: string) => tabandanBlok(taban, `CREATE TABLE IF NOT EXISTS "public"."${ad}" (`, '\n);')
  const ifade = (bas: string) => tabandanBlok(taban, bas, ';\n')
  const kolonYetkileri = taban
    .split('\n')
    .filter((s) => /^GRANT .* ON TABLE "public"\."venthub_quotes" TO "(anon|authenticated|service_role)";$/.test(s))
    // MAINTAIN yalnız PostgreSQL 17+ (CI postgres:16 tanımaz); bu testin ölçtüğü yetkilerle ilgisi yok
    .map((s) => s.replace(',MAINTAIN', ''))
  return [
    lf(YOL.onsoz),
    'grant usage on schema auth, public to anon, authenticated, service_role;',
    varsayilanYetkiler.join('\n'),
    tablo('tenants'),
    tablo('firma_ayar'),
    tablo('venthub_quotes'),
    tablo('venthub_quote_items'),
    tablo('quote_email_events'),
    ifade('ALTER TABLE ONLY "public"."tenants"\n    ADD CONSTRAINT "tenants_pkey"'),
    ifade('ALTER TABLE ONLY "public"."firma_ayar"\n    ADD CONSTRAINT "firma_ayar_pkey"'),
    ifade('ALTER TABLE ONLY "public"."venthub_quotes"\n    ADD CONSTRAINT "venthub_quotes_pkey"'),
    ifade('ALTER TABLE ONLY "public"."venthub_quote_items"\n    ADD CONSTRAINT "venthub_quote_items_pkey"'),
    ifade('ALTER TABLE ONLY "public"."quote_email_events"\n    ADD CONSTRAINT "quote_email_events_pkey"'),
    ifade('ALTER TABLE ONLY "public"."venthub_quotes"\n    ADD CONSTRAINT "venthub_quotes_tenant_id_fkey"'),
    ifade('ALTER TABLE ONLY "public"."quote_email_events"\n    ADD CONSTRAINT "quote_email_events_quote_id_fkey"'),
    tabandanBlok(taban, 'CREATE OR REPLACE FUNCTION "public"."enforce_quote_status_transition"(', '\n$$;'),
    ifade('CREATE OR REPLACE TRIGGER "trg_enforce_quote_status_transition"'),
    // yeni tablolar varsayılan yetkilerle doğar (tablo düzeyi ALL); canlı yetki tabanda yazılıdır: önce sıfırla, sonra tabandaki GRANT'ler
    'revoke all on public.venthub_quotes from anon, authenticated;',
    kolonYetkileri.join('\n'),
    `insert into public.tenants (id, name) values ('${T1}', 'sts61-pg-t1'), ('${T2}', 'sts61-pg-t2');`,
    `insert into public.firma_ayar (tenant_id, alan, deger) values ('${T1}', 'teklif', '{"kabul_ek_teyit_esigi": 100000, "kabul_ek_teyit_para_birimi": "TRY"}'::jsonb);`,
  ].join('\n')
}

// ───────────────────────────── sabotaj yardımcıları ─────────────────────────────

function degistir(sql: string, bul: string, yerine: string): string {
  if (!sql.includes(bul)) throw new Error(`sabotaj kalibi bulunamadi: ${bul.slice(0, 60)}`)
  return sql.replace(bul, () => yerine)
}
/** Migration'ın kendi işlem içi doğrulama bloğunu çıkarır (ACL/tetik sabotajları kendi bekçisine takılıp uygulanamaz olmasın). */
function dogrulamasiz(sql: string): string {
  const i = sql.indexOf('-- ───────── 9)')
  const j = sql.lastIndexOf('commit;')
  if (i < 0 || j < i) throw new Error('dogrulama blogu bulunamadi')
  return sql.slice(0, i) + sql.slice(j)
}

type Sabotaj = { ad: string; hedef: string; yama: (sql: string) => string }
const MIG = lf(YOL.mig)
const SABOTAJLAR: Sabotaj[] = [
  {
    ad: 'kanit sarti kalkar, yalniz accept_channel kalir',
    hedef: 'kanit_olmadan_kabul_reddedilir',
    yama: (s) => degistir(s, 'or not exists (\n         -- [KAPI:kanit]', 'or false and not exists (\n         -- [KAPI:kanit]'),
  },
  {
    ad: 'tetikten valid_until kapisi silinir',
    hedef: 'sure_kapisi',
    yama: (s) => degistir(s, 'or public.teklif_suresi_doldu(new.valid_until)  -- [KAPI:sure]', ''),
  },
  {
    ad: 'kod fonksiyonunda RETURN yerine RAISE',
    hedef: 'yanlis_kod_return_ve_sayac',
    yama: (s) => degistir(s, "return 'kod_yanlis';  -- [KAPI:return]", "raise exception 'kod yanlis' using errcode = 'P0001';"),
  },
  {
    ad: 'service_role fonksiyonunda REVOKE silinir',
    hedef: 'acl',
    yama: (s) =>
      dogrulamasiz(degistir(s, 'revoke all on function public.teklif_kabul_kod_ver(text, text, text, text) from public, anon, authenticated;', '')),
  },
  {
    ad: 'authenticated accepted_at kolon yetkisi geri konur',
    hedef: 'kolon_yetkisi',
    yama: (s) =>
      dogrulamasiz(degistir(s, 'revoke update (accepted_at, accept_channel, accepted_revision_no) on public.venthub_quotes from authenticated;', '')),
  },
  {
    ad: 'istek kodu kabul kilidini acar (eylem suzgeci yok)',
    hedef: 'istek_kodu_kilit_acmaz',
    yama: (s) => degistir(s, "where k.eylem = 'kabul'\n            and k.quote_id = new.id", 'where k.quote_id = new.id'),
  },
  {
    ad: 'NULL accepted_revision_no gecer (is distinct from yerine <>)',
    hedef: 'revizyon_null_reddedilir',
    yama: (s) => degistir(s, 'or new.accepted_revision_no is distinct from new.revision_no then', 'or new.accepted_revision_no <> new.revision_no then'),
  },
  {
    ad: 'kanit degismezlik tetikleri kaldirilir',
    hedef: 'kanit_degismez',
    yama: (s) =>
      dogrulamasiz(
        degistir(
          degistir(
            s,
            'create trigger trg_teklif_kabul_kaniti_degismez\n  before update or delete on public.teklif_kabul_kaniti\n  for each row execute function public.teklif_kabul_kaniti_degismez();',
            '',
          ),
          'create trigger trg_teklif_kabul_kaniti_truncate\n  before truncate on public.teklif_kabul_kaniti\n  for each statement execute function public.teklif_kabul_kaniti_degismez();',
          '',
        ),
      ),
  },
  {
    ad: 'yeni kod yanlis deneme sayacini sifirlar',
    hedef: 'yeni_kod_sayaci_sifirlamaz',
    yama: (s) =>
      degistir(s, 'set gonderim_sayisi = gonderim_sayisi + 1, son_gonderim = clock_timestamp()', 'set gonderim_sayisi = gonderim_sayisi + 1, yanlis_deneme = 0, son_gonderim = clock_timestamp()'),
  },
  {
    ad: 'surum karsilastirmasi kalkar',
    hedef: 'surum_uyusmadi',
    yama: (s) => degistir(s, 'if p_gorulen_revizyon is distinct from q.revision_no or p_gorulen_toplam is distinct from q.total_amount then', 'if false then'),
  },
  {
    ad: 'IP yedegi: gecersiz IP reddedilmez',
    hedef: 'ip_gecersiz_reddedilir',
    yama: (s) => degistir(s, 'if p_istek_ip is null then', 'if false then'),
  },
  {
    ad: 'esik tanimsizken kabul gecer (fail-open)',
    hedef: 'yuksek_tutar_fail_closed',
    yama: (s) =>
      degistir(
        s,
        "v_teyit := v_esik is null or v_esik_para is null or v_esik_para is distinct from q.currency::text or q.total_amount is null or q.total_amount > v_esik;",
        'v_teyit := false;',
      ),
  },
  {
    ad: 'onceki belirtec iptal edilmez (tek aktif belirtec bozulur)',
    hedef: 'tek_aktif_belirtec',
    yama: (s) => degistir(s, "set iptal_at = clock_timestamp(), iptal_neden = 'yenilendi'", "set iptal_at = null, iptal_neden = null"),
  },
]

// ───────────────────────────── senaryolar ─────────────────────────────

type Ctx = { c: Client; yeni: () => Promise<Client> }
type Senaryo = (x: Ctx) => Promise<void>

interface Teklif { id: string; belirtec: string }
interface Eylem { sonuc: string; guncel_toplam: string | null; para_birimi: string | null }

async function hata(f: () => Promise<unknown>): Promise<{ kod: string; mesaj: string } | null> {
  try {
    await f()
    return null
  } catch (e) {
    const x = e as { code?: string; message?: string }
    return { kod: x.code ?? 'bilinmiyor', mesaj: x.message ?? '' }
  }
}

async function servis<T extends Record<string, unknown>>(c: Client, sql: string, params: unknown[] = []): Promise<T[]> {
  await c.query('begin')
  try {
    await c.query('set local role service_role')
    const r = await c.query<T>(sql, params)
    await c.query('commit')
    return r.rows
  } catch (e) {
    await c.query('rollback').catch(() => undefined)
    throw e
  }
}

async function rolOlarak(c: Client, rol: 'anon' | 'authenticated' | 'service_role', sql: string, params: unknown[] = []): Promise<unknown> {
  await c.query('begin')
  try {
    await c.query(`set local role ${rol}`)
    return (await c.query(sql, params)).rows
  } finally {
    await c.query('rollback')
  }
}

async function teklifAc(c: Client, o: { user?: string | null; buyer?: 'tuketici' | 'ticari' | null; toplam?: number } = {}): Promise<Teklif> {
  const id = crypto.randomUUID()
  const user = o.user === undefined ? null : o.user
  const buyer = o.buyer === undefined ? 'ticari' : o.buyer
  const toplam = o.toplam ?? 1000
  await c.query(
    `insert into public.venthub_quotes (id, user_id, source, status, tenant_id, contact_name, contact_email, contact_phone)
     values ($1, $2, 'pdp', 'draft', $3, 'Test Kisi', 'kabul-test@example.invalid', '0000000000')`,
    [id, user, T1],
  )
  await c.query(
    `insert into public.venthub_quote_items (quote_id, product_id, product_name, qty, unit_price, currency, tenant_id, line_no)
     values ($1, $2, 'Test urunu', 2, $3, 'TRY', $4, 1)`,
    [id, crypto.randomUUID(), toplam / 2, T1],
  )
  await c.query(
    `update public.venthub_quotes set status = 'quoted', valid_until = now() + interval '10 days', currency = 'TRY', total_amount = $2, buyer_kind = $3 where id = $1`,
    [id, toplam, buyer],
  )
  return { id, belirtec: sha(`belirtec:${id}`) }
}

const belirtecVer = async (c: Client, t: Teklif, tenant = T1): Promise<string> =>
  (await servis<{ s: string }>(c, "select public.teklif_kabul_belirtec_ver($1, $2, $3, now() + interval '5 days') as s", [tenant, t.id, t.belirtec]))[0].s

const kodVer = async (c: Client, t: Teklif, amac: string, kod: string): Promise<{ sonuc: string; adres: string | null }> =>
  (await servis<{ sonuc: string; adres: string | null }>(c, 'select * from public.teklif_kabul_kod_ver($1, $2, $3, $4)', [t.belirtec, amac, sha(`kod:${kod}`), 'eposta']))[0]

interface EylemGirdi { eylem: string; kod: string; ip?: string | null; revizyon?: number; toplam?: number; metin?: string | null }
const eylem = async (c: Client, t: Teklif, g: EylemGirdi): Promise<Eylem> =>
  (
    await servis<Eylem & Record<string, unknown>>(
      c,
      'select * from public.teklif_kabul_eylem_kaydet($1, $2, $3, $4::inet, $5::int, $6::numeric, $7, $8, $9::jsonb, $10, $11, $12)',
      [
        g.eylem, t.belirtec, sha(`kod:${g.kod}`), g.ip === undefined ? IP : g.ip, g.revizyon ?? 1, g.toplam ?? 1000,
        g.eylem === 'kabul' ? 'Test Kisi' : null, g.eylem === 'kabul' ? 'Test Sirketi' : null,
        g.eylem === 'kabul' ? JSON.stringify({ onBilgi: true, mesafeli: true }) : null,
        g.eylem === 'kabul' ? 'beyan-test-1' : null, g.eylem === 'kabul' ? sha('beyan metni') : null, g.metin === undefined ? null : g.metin,
      ],
    )
  )[0]

const KABULE_YAZ = `update public.venthub_quotes set status = 'accepted', accepted_at = now(), accept_channel = 'link_code', accepted_revision_no = $2 where id = $1`

/** Belirteç + kabul kodu gönderilmiş hazır teklif. */
async function hazir(c: Client, o: Parameters<typeof teklifAc>[1] = {}, kod = '123456'): Promise<Teklif> {
  const t = await teklifAc(c, o)
  expect(await belirtecVer(c, t)).toBe('tamam')
  const k = await kodVer(c, t, 'kabul', kod)
  expect(k.sonuc).toBe('tamam')
  return t
}

const durum = async (c: Client, id: string): Promise<{ status: string; accept_channel: string | null; accepted_revision_no: number | null; accepted_at: Date | null }> =>
  (await c.query('select status, accept_channel, accepted_revision_no, accepted_at from public.venthub_quotes where id = $1', [id])).rows[0]

const SENARYO: Record<string, Senaryo> = {
  async kanit_olmadan_kabul_reddedilir({ c }) {
    const t = await teklifAc(c)
    // kanal, damga ve revizyon tek başına yetmez: kanıt satırı yok
    const e = await hata(() => c.query(KABULE_YAZ, [t.id, 1]))
    expect(e?.kod).toBe('P0001')
    expect(e?.mesaj).toContain('muhatap kilidi')
    expect((await durum(c, t.id)).status).toBe('quoted')
    // alıcı türü yoksa kapı kapalıdır
    const t2 = await teklifAc(c, { buyer: null })
    expect((await hata(() => c.query(KABULE_YAZ, [t2.id, 1])))?.kod).toBe('P0001')
  },

  async olumlu_kol({ c }) {
    const t = await hazir(c)
    const r = await eylem(c, t, { eylem: 'kabul', kod: '123456' })
    expect(r.sonuc).toBe('tamam')
    const d = await durum(c, t.id)
    expect(d.status).toBe('accepted')
    expect(d.accept_channel).toBe('link_code')
    expect(d.accepted_revision_no).toBe(1)
    expect(d.accepted_at).not.toBeNull()
    const k = (await c.query('select * from public.teklif_kabul_kaniti where quote_id = $1', [t.id])).rows
    expect(k).toHaveLength(1)
    expect(k[0]).toMatchObject({ eylem: 'kabul', revision_no: 1, istek_ip: IP, kod_ozeti: sha('kod:123456'), kod_kanali: 'eposta', ad: 'Test Kisi', unvan: 'Test Sirketi', buyer_kind: 'ticari', para_birimi: 'TRY', teyit_gerekli: false, beyan_surumu: 'beyan-test-1' })
    expect(k[0].toplam_kdv_haric).toBe('1000.00')
    expect(k[0].kalem_ozeti).toMatch(/^[0-9a-f]{64}$/)
    expect(k[0].gonderilen_adres).toBe('kabul-test@example.invalid')
    expect(k[0].sunucu_damgasi).toBeInstanceOf(Date)
    expect(k[0].onaylar).toEqual({ onBilgi: true, mesafeli: true })
    // kod satırı silindi, belirteç kullanıldı olarak kapandı
    expect((await c.query('select count(*)::int as n from public.teklif_kabul_kod where belirtec_id = $1', [k[0].belirtec_id])).rows[0].n).toBe(0)
    expect((await c.query('select iptal_neden from public.teklif_kabul_belirteci where id = $1', [k[0].belirtec_id])).rows[0].iptal_neden).toBe('kullanildi')
    // aynı belirteç ikinci kez kullanılamaz
    expect((await eylem(c, t, { eylem: 'kabul', kod: '123456' })).sonuc).toBe('belirtec_yok')
    // converted hesapsız için kapalı kalır
    const e = await hata(() => c.query(`update public.venthub_quotes set status = 'converted', converted_order_id = $2 where id = $1`, [t.id, crypto.randomUUID()]))
    expect(e?.kod).toBe('P0001')
  },

  async istek_kodu_kilit_acmaz({ c }) {
    const t = await teklifAc(c)
    expect(await belirtecVer(c, t)).toBe('tamam')
    expect((await kodVer(c, t, 'istek', '111111')).sonuc).toBe('tamam')
    const r = await eylem(c, t, { eylem: 'istek', kod: '111111', metin: 'termin degisikligi isteniyor' })
    expect(r.sonuc).toBe('tamam')
    expect((await c.query("select count(*)::int as n from public.teklif_kabul_kaniti where quote_id = $1 and eylem = 'istek'", [t.id])).rows[0].n).toBe(1)
    // istek kanıtı + tüketilmiş istek kodu varken kabul yazımı REDDEDİLİR (kabul kanıtı yok)
    const e = await hata(() => c.query(KABULE_YAZ, [t.id, 1]))
    expect(e?.kod).toBe('P0001')
    expect((await durum(c, t.id)).status).toBe('quoted')
    // istek kodu kabulde geçmez: kabul kodu hiç gönderilmedi
    expect((await eylem(c, t, { eylem: 'kabul', kod: '111111' })).sonuc).toBe('kod_yok')
  },

  async kodlar_amaca_baglidir({ c }) {
    const t = await hazir(c, {}, '333333')
    expect((await kodVer(c, t, 'ret', '444444')).sonuc).toBe('cok_sik')
    await c.query("update public.teklif_kabul_belirteci set son_gonderim = now() - interval '5 minutes' where belirtec_ozeti = $1", [t.belirtec])
    expect((await kodVer(c, t, 'ret', '444444')).sonuc).toBe('tamam')
    // ret kodu kabulde geçmez
    expect((await eylem(c, t, { eylem: 'kabul', kod: '444444' })).sonuc).toBe('kod_yanlis')
    // kabul kodu retde geçmez
    expect((await eylem(c, t, { eylem: 'ret', kod: '333333' })).sonuc).toBe('kod_yanlis')
    expect((await durum(c, t.id)).status).toBe('quoted')
  },

  async revizyon_null_reddedilir({ c }) {
    // hesaplı teklif: muhatap kilidi devre dışı; kapıyı yalnız süre/sürüm kapısı tutar
    const t = await teklifAc(c, { user: crypto.randomUUID() })
    const bos = await hata(() => c.query(`update public.venthub_quotes set status = 'accepted', accepted_at = now() where id = $1`, [t.id]))
    expect(bos?.kod).toBe('P0001')
    expect(bos?.mesaj).toContain('kabul kapisi')
    // olumlu kol: revizyon pinli hesaplı kabul geçer (kapı fazla sıkı değil)
    await c.query(`update public.venthub_quotes set status = 'accepted', accepted_at = now(), accepted_revision_no = 1 where id = $1`, [t.id])
    expect((await durum(c, t.id)).status).toBe('accepted')
  },

  async sure_kapisi({ c }) {
    const t = await teklifAc(c, { user: crypto.randomUUID() })
    await c.query(`update public.venthub_quotes set valid_until = now() - interval '1 hour' where id = $1`, [t.id])
    const e = await hata(() => c.query(`update public.venthub_quotes set status = 'accepted', accepted_at = now(), accepted_revision_no = 1 where id = $1`, [t.id]))
    expect(e?.kod).toBe('P0001')
    expect(e?.mesaj).toContain('kabul kapisi')
    // yenisi çıkan teklif de kabul edilemez
    const t2 = await teklifAc(c, { user: crypto.randomUUID() })
    await c.query(`update public.venthub_quotes set superseded_by = $2 where id = $1`, [t2.id, t.id])
    expect((await hata(() => c.query(`update public.venthub_quotes set status = 'accepted', accepted_at = now(), accepted_revision_no = 1 where id = $1`, [t2.id])))?.kod).toBe('P0001')
  },

  async yanlis_kod_return_ve_sayac({ c }) {
    const t = await hazir(c, {}, '654321')
    const r = await eylem(c, t, { eylem: 'kabul', kod: '000000' })
    expect(r.sonuc).toBe('kod_yanlis')
    const b = (await c.query('select yanlis_deneme, iptal_at from public.teklif_kabul_belirteci where belirtec_ozeti = $1', [t.belirtec])).rows[0]
    expect(b.yanlis_deneme).toBe(1)
    expect(b.iptal_at).toBeNull()
    expect((await durum(c, t.id)).status).toBe('quoted')
    // süresi geçen kod
    await c.query("update public.teklif_kabul_kod set son_kullanma = now() - interval '1 second' where belirtec_id = (select id from public.teklif_kabul_belirteci where belirtec_ozeti = $1)", [t.belirtec])
    expect((await eylem(c, t, { eylem: 'kabul', kod: '654321' })).sonuc).toBe('kod_sure')
  },

  async yeni_kod_sayaci_sifirlamaz({ c }) {
    const t = await hazir(c, {}, '111222')
    expect((await eylem(c, t, { eylem: 'kabul', kod: '000001' })).sonuc).toBe('kod_yanlis')
    expect((await eylem(c, t, { eylem: 'kabul', kod: '000002' })).sonuc).toBe('kod_yanlis')
    await c.query("update public.teklif_kabul_belirteci set son_gonderim = now() - interval '5 minutes' where belirtec_ozeti = $1", [t.belirtec])
    expect((await kodVer(c, t, 'kabul', '333444')).sonuc).toBe('tamam')
    expect((await c.query('select yanlis_deneme from public.teklif_kabul_belirteci where belirtec_ozeti = $1', [t.belirtec])).rows[0].yanlis_deneme).toBe(2)
    // eşikte (5) belirteç iptal olur; doğru kod bile artık geçmez
    for (const k of ['000003', '000004', '000005']) expect((await eylem(c, t, { eylem: 'kabul', kod: k })).sonuc).toBe('kod_yanlis')
    const b = (await c.query('select yanlis_deneme, iptal_neden from public.teklif_kabul_belirteci where belirtec_ozeti = $1', [t.belirtec])).rows[0]
    expect(b).toMatchObject({ yanlis_deneme: 5, iptal_neden: 'deneme_siniri' })
    expect((await eylem(c, t, { eylem: 'kabul', kod: '333444' })).sonuc).toBe('belirtec_yok')
    expect((await durum(c, t.id)).status).toBe('quoted')
  },

  async gonderim_sinirlari({ c }) {
    const t = await hazir(c, {}, '100001')
    expect((await kodVer(c, t, 'kabul', '100002')).sonuc).toBe('cok_sik')
    for (let i = 0; i < 4; i += 1) {
      await c.query("update public.teklif_kabul_belirteci set son_gonderim = now() - interval '5 minutes' where belirtec_ozeti = $1", [t.belirtec])
      const s = (await kodVer(c, t, 'kabul', `20000${i}`)).sonuc
      expect(s).toBe(i < 4 ? 'tamam' : 'sinir')
    }
    await c.query("update public.teklif_kabul_belirteci set son_gonderim = now() - interval '5 minutes' where belirtec_ozeti = $1", [t.belirtec])
    expect((await kodVer(c, t, 'kabul', '300000')).sonuc).toBe('sinir')
  },

  async tek_aktif_belirtec({ c }) {
    const t = await teklifAc(c)
    expect(await belirtecVer(c, t)).toBe('tamam')
    const ikinci: Teklif = { ...t, belirtec: sha(`belirtec2:${t.id}`) }
    expect(await belirtecVer(c, ikinci)).toBe('tamam')
    expect((await c.query('select count(*)::int as n from public.teklif_kabul_belirteci where quote_id = $1 and iptal_at is null', [t.id])).rows[0].n).toBe(1)
    expect((await kodVer(c, t, 'kabul', '555555')).sonuc).toBe('belirtec_yok')
    expect((await kodVer(c, ikinci, 'kabul', '555555')).sonuc).toBe('tamam')
    // başka kiracı kimliğiyle belirteç üretilemez
    expect(await belirtecVer(c, { ...t, belirtec: sha('x') }, T2)).toBe('teklif_yok')
  },

  async surum_uyusmadi({ c }) {
    const t = await hazir(c, {}, '777777')
    const r = await eylem(c, t, { eylem: 'kabul', kod: '777777', toplam: 999 })
    expect(r.sonuc).toBe('surum_uyusmadi')
    expect(r.guncel_toplam).toBe('1000.00')
    expect(r.para_birimi).toBe('TRY')
    expect((await eylem(c, t, { eylem: 'kabul', kod: '777777', revizyon: 2 })).sonuc).toBe('surum_uyusmadi')
    // uyuşmazlıkta kod tüketilmez ve kabul yazılmaz
    expect((await durum(c, t.id)).status).toBe('quoted')
    expect((await c.query('select count(*)::int as n from public.teklif_kabul_kod where kod_ozeti = $1', [sha('kod:777777')])).rows[0].n).toBe(1)
    expect((await eylem(c, t, { eylem: 'kabul', kod: '777777' })).sonuc).toBe('tamam')
  },

  async ip_gecersiz_reddedilir({ c }) {
    const t = await hazir(c, {}, '888888')
    expect((await eylem(c, t, { eylem: 'kabul', kod: '888888', ip: null })).sonuc).toBe('ip_gecersiz')
    expect((await durum(c, t.id)).status).toBe('quoted')
    expect((await c.query('select count(*)::int as n from public.teklif_kabul_kaniti where quote_id = $1', [t.id])).rows[0].n).toBe(0)
  },

  async alici_turu_yok_reddedilir({ c }) {
    const t = await hazir(c, { buyer: null }, '999999')
    expect((await eylem(c, t, { eylem: 'kabul', kod: '999999' })).sonuc).toBe('alici_turu_yok')
    expect((await durum(c, t.id)).status).toBe('quoted')
  },

  async yuksek_tutar_fail_closed({ c }) {
    // eşik üstü: kabul beklemede, teklif quoted kalır, kanıt teyit_gerekli
    const t = await hazir(c, { toplam: 200000 }, '121212')
    const r = await eylem(c, t, { eylem: 'kabul', kod: '121212', toplam: 200000 })
    expect(r.sonuc).toBe('beklemede')
    expect((await durum(c, t.id)).status).toBe('quoted')
    const k = (await c.query('select teyit_gerekli from public.teklif_kabul_kaniti where quote_id = $1', [t.id])).rows
    expect(k).toEqual([{ teyit_gerekli: true }])
    // satıcı teyidi olmadan kabul yazılamaz; teyitle yazılır
    expect((await hata(() => c.query(KABULE_YAZ, [t.id, 1])))?.kod).toBe('P0001')
    await c.query(`update public.venthub_quotes set status = 'accepted', accepted_at = now(), accept_channel = 'link_code', accepted_revision_no = 1, accept_confirmed_at = now() where id = $1`, [t.id])
    expect((await durum(c, t.id)).status).toBe('accepted')
    // eşik tanımsız: FAIL-CLOSED (küçük tutar da beklemede)
    await c.query("delete from public.firma_ayar where tenant_id = $1 and alan = 'teklif'", [T1])
    try {
      const u = await hazir(c, { toplam: 10 }, '343434')
      expect((await eylem(c, u, { eylem: 'kabul', kod: '343434', toplam: 10 })).sonuc).toBe('beklemede')
      expect((await durum(c, u.id)).status).toBe('quoted')
    } finally {
      await c.query(
        `insert into public.firma_ayar (tenant_id, alan, deger) values ($1, 'teklif', '{"kabul_ek_teyit_esigi": 100000, "kabul_ek_teyit_para_birimi": "TRY"}'::jsonb) on conflict (tenant_id, alan) do update set deger = excluded.deger`,
        [T1],
      )
    }
    // para birimi uyuşmuyorsa da fail-closed
    await c.query(`update public.firma_ayar set deger = '{"kabul_ek_teyit_esigi": 100000, "kabul_ek_teyit_para_birimi": "USD"}'::jsonb where tenant_id = $1 and alan = 'teklif'`, [T1])
    try {
      const v = await hazir(c, { toplam: 10 }, '565656')
      expect((await eylem(c, v, { eylem: 'kabul', kod: '565656', toplam: 10 })).sonuc).toBe('beklemede')
    } finally {
      await c.query(`update public.firma_ayar set deger = '{"kabul_ek_teyit_esigi": 100000, "kabul_ek_teyit_para_birimi": "TRY"}'::jsonb where tenant_id = $1 and alan = 'teklif'`, [T1])
    }
  },

  async ret_ve_karar_tekligi({ c }) {
    const t = await teklifAc(c)
    expect(await belirtecVer(c, t)).toBe('tamam')
    expect((await kodVer(c, t, 'ret', '676767')).sonuc).toBe('tamam')
    expect((await eylem(c, t, { eylem: 'ret', kod: '676767', metin: 'fiyat yuksek' })).sonuc).toBe('tamam')
    expect((await durum(c, t.id)).status).toBe('rejected')
    // aynı revizyona ikinci karar kanıtı yazılamaz (kısmi tekil dizin)
    const e = await hata(() =>
      c.query(
        `insert into public.teklif_kabul_kaniti (tenant_id, quote_id, revision_no, eylem, belirtec_id, istek_ip, kod_ozeti, kod_kanali, gonderilen_adres, kalem_ozeti, toplam_kdv_haric, para_birimi)
         select tenant_id, quote_id, revision_no, 'ret', belirtec_id, istek_ip, kod_ozeti, kod_kanali, gonderilen_adres, kalem_ozeti, toplam_kdv_haric, para_birimi from public.teklif_kabul_kaniti where quote_id = $1`,
        [t.id],
      ),
    )
    expect(e?.kod).toBe('23505')
  },

  async kanit_degismez({ c }) {
    const t = await hazir(c, {}, '787878')
    expect((await eylem(c, t, { eylem: 'kabul', kod: '787878' })).sonuc).toBe('tamam')
    expect((await hata(() => c.query("update public.teklif_kabul_kaniti set toplam_kdv_haric = 1 where quote_id = $1", [t.id])))?.kod).toBe('P0001')
    expect((await hata(() => c.query('update public.teklif_kabul_kaniti set ad = $2 where quote_id = $1', [t.id, 'baska'])))?.kod).toBe('P0001')
    expect((await hata(() => c.query('delete from public.teklif_kabul_kaniti where quote_id = $1', [t.id])))?.kod).toBe('P0001')
    expect((await hata(() => c.query('truncate public.teklif_kabul_kaniti')))?.kod).toBe('P0001')
    expect((await c.query('select count(*)::int as n from public.teklif_kabul_kaniti where quote_id = $1', [t.id])).rows[0].n).toBe(1)
    // service_role yalnız SELECT + INSERT: UPDATE/DELETE yetki hatası verir
    expect((await hata(() => servis(c, 'update public.teklif_kabul_kaniti set ad = $1', ['x'])))?.kod).toBe('42501')
    expect((await hata(() => servis(c, 'delete from public.teklif_kabul_kaniti')))?.kod).toBe('42501')
  },

  async maskeleme_istisnasi({ c }) {
    const t = await hazir(c, {}, '909090')
    expect((await eylem(c, t, { eylem: 'kabul', kod: '909090' })).sonuc).toBe('tamam')
    const once = (await c.query('select * from public.teklif_kabul_kaniti where quote_id = $1', [t.id])).rows[0]
    const n = (await servis<{ n: number }>(c, 'select public.teklif_kabul_kaniti_maskele($1, $2) as n', [T1, t.id]))[0].n
    expect(n).toBe(1)
    const sonra = (await c.query('select * from public.teklif_kabul_kaniti where quote_id = $1', [t.id])).rows[0]
    expect(sonra).toMatchObject({ ad: 'maskelendi', unvan: null, istek_ip: null, gonderilen_adres: null, metin: null })
    expect(sonra.maske_at).toBeInstanceOf(Date)
    for (const kolon of ['id', 'eylem', 'revision_no', 'kod_ozeti', 'kalem_ozeti', 'toplam_kdv_haric', 'para_birimi', 'buyer_kind', 'onaylar', 'beyan_ozeti', 'sunucu_damgasi']) {
      expect(sonra[kolon], kolon).toEqual(once[kolon])
    }
    // ikinci maskeleme satır bulmaz; bayrak elle kurulsa bile maskelenmiş satır geri alınamaz (maske_at yalnız null -> dolu geçer)
    expect((await servis<{ n: number }>(c, 'select public.teklif_kabul_kaniti_maskele($1, $2) as n', [T1, t.id]))[0].n).toBe(0)
    await c.query('begin')
    await c.query("select set_config('venthub.kanit_maske', 'on', true)")
    const e = await hata(() => c.query("update public.teklif_kabul_kaniti set maske_at = null where quote_id = $1", [t.id]))
    await c.query('rollback')
    expect(e?.kod).toBe('P0001')
  },

  async acl({ c }) {
    const t = await teklifAc(c)
    for (const rol of ['anon', 'authenticated'] as const) {
      expect((await hata(() => rolOlarak(c, rol, "select public.teklif_kabul_belirtec_ver($1, $2, $3, now() + interval '1 day')", [T1, t.id, sha('x')])))?.kod, rol).toBe('42501')
      expect((await hata(() => rolOlarak(c, rol, 'select * from public.teklif_kabul_kod_ver($1, $2, $3, $4)', [sha('a'), 'kabul', sha('b'), 'eposta'])))?.kod, rol).toBe('42501')
      expect((await hata(() => rolOlarak(c, rol, 'select * from public.teklif_kabul_kaniti_maskele($1, $2)', [T1, t.id])))?.kod, rol).toBe('42501')
      for (const tablo of ['teklif_kabul_belirteci', 'teklif_kabul_kod', 'teklif_kabul_kaniti']) {
        expect((await hata(() => rolOlarak(c, rol, `select * from public.${tablo}`)))?.kod, `${rol} ${tablo}`).toBe('42501')
      }
    }
    const ac = await c.query<{ r: string; p: string; v: boolean }>(
      `select r, p, has_table_privilege('service_role', 'public.teklif_kabul_kaniti', p) as v from (values ('service_role')) a(r), unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER','REFERENCES']) p`,
    )
    expect(Object.fromEntries(ac.rows.map((x) => [x.p, x.v]))).toEqual({ SELECT: true, INSERT: true, UPDATE: false, DELETE: false, TRUNCATE: false, TRIGGER: false, REFERENCES: false })
    // iç yardımcılar service_role için bile kapalı
    expect((await hata(() => rolOlarak(c, 'service_role', "select public.teklif_kabul_kod_kontrol($1, 'kabul', $2)", [crypto.randomUUID(), sha('x')])))?.kod).toBe('42501')
    // service_role çağırabilir
    expect(await belirtecVer(c, t)).toBe('tamam')
  },

  async kolon_yetkisi({ c }) {
    for (const kolon of ['accepted_at', 'accept_channel', 'accepted_revision_no']) {
      const r = await c.query<{ v: boolean }>("select has_column_privilege('authenticated', 'public.venthub_quotes', $1, 'UPDATE') as v", [kolon])
      expect(r.rows[0].v, kolon).toBe(false)
    }
    // ret yolu (status) açık kalır
    expect((await c.query("select has_column_privilege('authenticated', 'public.venthub_quotes', 'status', 'UPDATE') as v")).rows[0].v).toBe(true)
  },

  async yaris_iki_oturum({ c, yeni }) {
    const t = await hazir(c, {}, '131313')
    const c2 = await yeni()
    try {
      await c.query('begin')
      await c.query('set local role service_role')
      const ilk = (
        await c.query<Eylem>('select * from public.teklif_kabul_eylem_kaydet($1, $2, $3, $4::inet, $5::int, $6::numeric, $7, $8, $9::jsonb, $10, $11, $12)', [
          'kabul', t.belirtec, sha('kod:131313'), IP, 1, 1000, 'Test Kisi', null, '{"onBilgi":true}', 'beyan-test-1', sha('b'), null,
        ])
      ).rows[0]
      // ikinci oturum aynı belirteçle başlar ve ilk işlem bitene dek BEKLER
      const ikinci = (async () => {
        await c2.query('begin')
        await c2.query('set local role service_role')
        const r = await c2.query<Eylem>('select * from public.teklif_kabul_eylem_kaydet($1, $2, $3, $4::inet, $5::int, $6::numeric, $7, $8, $9::jsonb, $10, $11, $12)', [
          'kabul', t.belirtec, sha('kod:131313'), IP, 1, 1000, 'Baska Kisi', null, '{"onBilgi":true}', 'beyan-test-1', sha('b'), null,
        ])
        await c2.query('commit')
        return r.rows[0]
      })()
      await new Promise((r) => setTimeout(r, 400))
      await c.query('commit')
      const son = await ikinci
      expect(ilk.sonuc).toBe('tamam')
      expect(son.sonuc).not.toBe('tamam')
      const k = (await c.query("select ad from public.teklif_kabul_kaniti where quote_id = $1 and eylem in ('kabul', 'ret')", [t.id])).rows
      expect(k).toEqual([{ ad: 'Test Kisi' }])
    } finally {
      await c2.query('rollback').catch(() => undefined)
      await c2.end().catch(() => undefined)
    }
  },
}

// ───────────────────────────── harness ─────────────────────────────

describe.skipIf(!URL_)('INV-TEKLIF-KABUL-PG-1 · hesapsız teklif kabulü gerçek Postgres\'te', () => {
  let yonetim: Client
  const adlar: string[] = []

  function urlDb(ad: string): string {
    const u = new URL(URL_)
    u.pathname = `/${ad}`
    return u.toString()
  }

  async function veritabani(migSql: string): Promise<Ctx & { ad: string }> {
    const ad = `vh_golge_sts61_${Date.now().toString(36)}_${adlar.length}`
    adlar.push(ad)
    await yonetim.query(`create database "${ad}"`)
    const c = new Client({ connectionString: urlDb(ad) })
    await c.connect()
    c.on('error', () => undefined)
    try {
      await c.query(kurulumSql())
      await c.query(migSql)
      await c.query('reset statement_timeout; reset lock_timeout')
    } catch (e) {
      await c.end().catch(() => undefined)
      throw e
    }
    const yeni = async (): Promise<Client> => {
      const x = new Client({ connectionString: urlDb(ad) })
      x.on('error', () => undefined)
      await x.connect()
      return x
    }
    return { c, yeni, ad }
  }

  async function kos(ctx: Ctx): Promise<Record<string, string>> {
    const kirik: Record<string, string> = {}
    for (const [ad, f] of Object.entries(SENARYO)) {
      try {
        await f(ctx)
      } catch (e) {
        kirik[ad] = (e as Error).message.split('\n')[0].slice(0, 160)
      }
    }
    return kirik
  }

  beforeAll(async () => {
    yonetim = new Client({ connectionString: URL_ })
    await yonetim.connect()
    const k = await yonetim.query<{ a: string | null; c: boolean }>(
      "select to_regclass('public.tenants')::text as a, exists (select 1 from pg_namespace where nspname = 'auth') as c",
    )
    if (k.rows[0].a || k.rows[0].c) throw new Error('VENTHUB_TEST_PG_URL gercek bir veritabanina benziyor: hicbir sey yazilmadi')
  }, 60_000)

  afterAll(async () => {
    for (const ad of adlar) await yonetim?.query(`drop database if exists "${ad}" with (force)`).catch(() => undefined)
    await yonetim?.end().catch(() => undefined)
  }, 60_000)

  it('migration olduğu gibi uygulanır; TÜM senaryolar yeşil; migration ikinci kez hatasız ve senaryolar yine yeşil', async () => {
    const x = await veritabani(MIG)
    try {
      expect(await kos(x)).toEqual({})
      await x.c.query(MIG)
      expect(await kos(x)).toEqual({})
    } finally {
      await x.c.end().catch(() => undefined)
    }
  }, 120_000)

  it('geri alma: veri varken onaysız reddeder; onayla siler; eski tetik döner; yeniden uygulanır', async () => {
    const x = await veritabani(MIG)
    try {
      const t = await hazir(x.c, {}, '246810')
      expect((await eylem(x.c, t, { eylem: 'kabul', kod: '246810' })).sonuc).toBe('tamam')
      expect((await hata(() => x.c.query(lf(YOL.geri))))?.kod).toBe('P0001')
      await x.c.query('rollback').catch(() => undefined)
      // link_code satırı varken onayla bile reddeder
      await x.c.query(`begin; select set_config('sts61.geri_alma_veri_silme_onayi', 'evet', true);`)
      const e = await hata(() => x.c.query(lf(YOL.geri).replace(/^begin;/m, '').replace(/^commit;\s*$/m, '')))
      await x.c.query('rollback').catch(() => undefined)
      expect(e?.mesaj).toContain('link_code')
      await x.c.query("update public.venthub_quotes set accept_channel = null where id = $1", [t.id]).catch(async () => {
        await x.c.query("alter table public.venthub_quotes disable trigger trg_enforce_quote_status_transition")
        await x.c.query("update public.venthub_quotes set accept_channel = null where id = $1", [t.id])
        await x.c.query("alter table public.venthub_quotes enable trigger trg_enforce_quote_status_transition")
      })
      await x.c.query(`begin; select set_config('sts61.geri_alma_veri_silme_onayi', 'evet', true);`)
      await x.c.query(lf(YOL.geri).replace(/^begin;/m, '').replace(/^commit;\s*$/m, ''))
      await x.c.query('commit')
      expect((await x.c.query("select to_regclass('public.teklif_kabul_kaniti')::text as t")).rows[0].t).toBeNull()
      expect((await x.c.query("select prosecdef from pg_proc where oid = 'public.enforce_quote_status_transition()'::regprocedure")).rows[0].prosecdef).toBe(false)
      expect((await x.c.query("select has_column_privilege('authenticated', 'public.venthub_quotes', 'accepted_at', 'UPDATE') as v")).rows[0].v).toBe(true)
      await x.c.query(MIG)
      expect(await kos(x)).toEqual({})
    } finally {
      await x.c.end().catch(() => undefined)
    }
  }, 120_000)

  it.each(SABOTAJLAR)('SABOTAJ ($ad): hedef senaryo $hedef KIRMIZI olur', async (s) => {
    const x = await veritabani(s.yama(MIG))
    try {
      const kirik = await kos(x)
      expect(Object.keys(kirik), JSON.stringify(kirik)).toContain(s.hedef)
    } finally {
      await x.c.end().catch(() => undefined)
    }
  }, 120_000)

  it('sabotaj listesi hedefleri gerçek senaryo adlarıdır', () => {
    for (const s of SABOTAJLAR) expect(Object.keys(SENARYO), s.ad).toContain(s.hedef)
  })
})

describe('INV-TEKLIF-KABUL-PG-1 · koşul', () => {
  it.skipIf(!ZORUNLU)('VENTHUB_TEST_PG_ZORUNLU=1 iken adres tanımlı olmalı (atlanmış kol yeşil sayılmaz)', () => {
    expect(URL_.length).toBeGreaterThan(0)
  })
})
