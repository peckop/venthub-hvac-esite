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
    tablo('admin_audit_log'),
    ifade('ALTER TABLE ONLY "public"."admin_audit_log"\n    ADD CONSTRAINT "admin_audit_log_pkey"'),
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
/** `bul` metninin n'inci (1'den) geçişini değiştirir. */
function degistirN(sql: string, bul: string, yerine: string, n: number): string {
  let i = -1
  for (let k = 0; k < n; k += 1) {
    i = sql.indexOf(bul, i + 1)
    if (i < 0) throw new Error(`sabotaj kalibi ${n}. kez bulunamadi: ${bul.slice(0, 60)}`)
  }
  return sql.slice(0, i) + yerine + sql.slice(i + bul.length)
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
      dogrulamasiz(degistir(s, 'revoke all on function public.teklif_kabul_kod_ver(uuid, text, text, text, text) from public, anon, authenticated;', '')),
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
  {
    ad: 'kol 1: user_id dolu iken kanal link_code kanit istemez',
    hedef: 'muhatap_kilidi_kollari',
    yama: (s) =>
      degistir(
        s,
        "or new.user_id is null or new.accept_channel is not distinct from 'link_code') then",
        'or new.user_id is null) then',
      ),
  },
  {
    ad: 'kol 2: dolu user_id bosaltilabilir',
    hedef: 'muhatap_kilidi_kollari',
    yama: (s) => degistir(s, 'if old.user_id is not null and new.user_id is null then  -- [KAPI:user_bosalt]', 'if false then  -- [KAPI:user_bosalt]'),
  },
  {
    ad: 'kol 3: durum ve user_id ayni guncellemede degisebilir',
    hedef: 'muhatap_kilidi_kollari',
    yama: (s) => degistir(s, 'and old.user_id is distinct from new.user_id then  -- [KAPI:user_ayni_update]', 'and false then  -- [KAPI:user_ayni_update]'),
  },
  {
    ad: 'ek teyit blogu kalkar',
    hedef: 'teyit_user_bagimsiz',
    yama: (s) => degistir(s, "if new.status = 'accepted' and exists (\n       select 1\n         from public.teklif_kabul_kaniti k\n        where k.eylem = 'kabul'  -- [KAPI:teyit]", "if false and exists (\n       select 1\n         from public.teklif_kabul_kaniti k\n        where k.eylem = 'kabul'  -- [KAPI:teyit]"),
  },
  {
    ad: 'ek teyitte teyit eden aranmaz',
    hedef: 'teyit_user_bagimsiz',
    yama: (s) => degistir(s, 'and not (new.accept_confirmed_at is not null and new.accept_confirmed_by is not null', 'and not (new.accept_confirmed_at is not null'),
  },
  {
    ad: 'ek teyitte damga kanittan once olabilir',
    hedef: 'teyit_user_bagimsiz',
    yama: (s) => degistir(s, 'and new.accept_confirmed_at >= k.sunucu_damgasi)', 'and true)'),
  },
  {
    ad: 'belirtec yenilenince sayaclar sifirlanir',
    hedef: 'belirtec_sayaclar_devreder',
    yama: (s) => degistir(s, 'v_yanlis, v_gonderim, v_son, v_onceki);  -- [KAPI:devir]', '0, 0, null, v_onceki);  -- [KAPI:devir]'),
  },
  {
    ad: 'kilitli revizyon yeni belirtec alir',
    hedef: 'belirtec_sayaclar_devreder',
    yama: (s) => degistir(s, "if v_kilit or v_yanlis >= public.teklif_kabul_sinir('yanlis_esik') then  -- [KAPI:kilitli]", 'if false then  -- [KAPI:kilitli]'),
  },
  {
    ad: 'belirtec ver: karar kanitina bakmaz',
    hedef: 'karar_verilmis_kapilari',
    yama: (s) => degistir(s, "k.revision_no = q.revision_no and k.eylem in ('kabul', 'ret')) then\n    return 'karar_verilmis';", "k.revision_no = q.revision_no and k.eylem in ('kabul', 'ret')) then\n    null;"),
  },
  {
    ad: 'kod ver: karar kanitina bakmaz',
    hedef: 'karar_verilmis_kapilari',
    yama: (s) => degistir(s, 'k.revision_no = b.revision_no and k.eylem in', 'k.revision_no = -1 and k.eylem in'),
  },
  {
    ad: 'kod ver: kiraci karsilastirilmaz',
    hedef: 'kiraci_ve_kanal',
    yama: (s) => degistirN(s, 'if not found or b.tenant_id is distinct from p_tenant_id then', 'if not found then', 1),
  },
  {
    ad: 'eylem kaydet: kiraci karsilastirilmaz',
    hedef: 'kiraci_ve_kanal',
    yama: (s) => degistirN(s, 'if not found or b.tenant_id is distinct from p_tenant_id then', 'if not found then', 2),
  },
  {
    ad: 'kod ver: sms kanali gecer',
    hedef: 'kiraci_ve_kanal',
    yama: (s) => degistir(s, "or p_kanal is distinct from 'eposta' then", 'or p_kanal is null then'),
  },
  {
    ad: 'tuketici onayi fonksiyonda aranmaz (tablo CHECK da kalkar)',
    hedef: 'tuketici_onaylari',
    yama: (s) =>
      degistir(
        degistir(s, "and not coalesce((p_onaylar -> 'onBilgi') = 'true'::jsonb and (p_onaylar -> 'mesafeli') = 'true'::jsonb, false) then", 'and false then'),
        "and (buyer_kind <> 'tuketici' or coalesce((onaylar -> 'onBilgi') = 'true'::jsonb and (onaylar -> 'mesafeli') = 'true'::jsonb, false))",
        '',
      ),
  },
  {
    ad: 'tuketici onayi tabloda aranmaz (fonksiyon kontrolu durur)',
    hedef: 'tuketici_onaylari',
    yama: (s) =>
      degistir(s, "and (buyer_kind <> 'tuketici' or coalesce((onaylar -> 'onBilgi') = 'true'::jsonb and (onaylar -> 'mesafeli') = 'true'::jsonb, false))", ''),
  },
  {
    ad: 'kanit belirtece yalniz belirtec kimligiyle baglanir',
    hedef: 'kanit_baglanti_bilesik',
    yama: (s) =>
      degistir(
        s,
        '  constraint teklif_kabul_kaniti_belirtec_fk foreign key (belirtec_id, tenant_id, quote_id, revision_no)\n    references public.teklif_kabul_belirteci (id, tenant_id, quote_id, revision_no) on delete restrict,',
        '  constraint teklif_kabul_kaniti_belirtec_fk foreign key (belirtec_id) references public.teklif_kabul_belirteci (id) on delete restrict,',
      ),
  },
  {
    ad: 'service_role kanita INSERT alir',
    hedef: 'acl',
    yama: (s) => dogrulamasiz(degistir(s, 'grant select on public.teklif_kabul_kaniti to service_role;', 'grant select, insert on public.teklif_kabul_kaniti to service_role;')),
  },
  {
    ad: 'maskele: quoted teklifte de calisir',
    hedef: 'maskele_kurallari',
    yama: (s) => degistir(s, "if q.status = 'quoted' then  -- [KAPI:maske_durum]", 'if false then  -- [KAPI:maske_durum]'),
  },
  {
    ad: 'maskele: denetim izi yazilmaz',
    hedef: 'maskele_kurallari',
    yama: (s) =>
      degistir(
        s,
        '  insert into public.admin_audit_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)\n  values (p_aktor,',
        '  create temp table if not exists yok_log (actor uuid, table_name text, row_pk text, action text, before jsonb, after jsonb, comment text, tenant_id uuid) on commit drop;\n  insert into yok_log (actor, table_name, row_pk, action, before, after, comment, tenant_id)\n  values (p_aktor,',
      ),
  },
  {
    ad: 'maskele: kod satirlari silinmez',
    hedef: 'maskele_kurallari',
    yama: (s) => degistir(s, 'where c.belirtec_id = b.id and b.tenant_id = p_tenant_id', 'where false and c.belirtec_id = b.id and b.tenant_id = p_tenant_id'),
  },
  {
    ad: 'maskele: accept_ip temizlenmez',
    hedef: 'maskele_kurallari',
    yama: (s) => degistir(s, "if q.accept_channel = 'link_code' and q.accept_ip is not null then", 'if false then'),
  },
  {
    ad: 'kabul sonrasi kabul alanlari degisebilir',
    hedef: 'kabul_alanlari_donar',
    yama: (s) => degistir(s, 'new.currency) then  -- [KAPI:dondur]', 'new.currency) and false then  -- [KAPI:dondur]'),
  },
  {
    ad: 'dondurma ve converted kanal/kanit bakisi kalkar (siralama saldirisi)',
    hedef: 'converted_siralamasi',
    yama: (s) =>
      degistir(
        degistir(s, 'new.currency) then  -- [KAPI:dondur]', 'new.currency) and false then  -- [KAPI:dondur]'),
        "if new.status = 'converted' and (\n       old.accept_channel is not distinct from 'link_code'  -- [KAPI:converted_kanit]",
        "if false and (\n       old.accept_channel is not distinct from 'link_code'  -- [KAPI:converted_kanit]",
      ),
  },
  {
    ad: 'kod ver: kullanilmis belirtec belirtec_yok doner',
    hedef: 'olumlu_kol',
    yama: (s) => degistirN(s, "if found and b.iptal_neden = 'kullanildi' then  -- [KAPI:kullanildi]", 'if false then  -- [KAPI:kullanildi]', 1),
  },
  {
    ad: 'eylem kaydet: kullanilmis belirtec belirtec_yok doner',
    hedef: 'olumlu_kol',
    yama: (s) => degistirN(s, "if found and b.iptal_neden = 'kullanildi' then  -- [KAPI:kullanildi]", 'if false then  -- [KAPI:kullanildi]', 2),
  },
  {
    ad: 'belirtec tavani kalkar',
    hedef: 'belirtec_sayaclar_devreder',
    yama: (s) => degistir(s, "if v_onceki >= public.teklif_kabul_sinir('belirtec_en_cok') then  -- [KAPI:tavan]", 'if false then  -- [KAPI:tavan]'),
  },
  {
    ad: 'maskele: kod satirlari yalniz kanit varsa silinir',
    hedef: 'maskele_kurallari',
    yama: (s) =>
      degistir(
        s,
        'where c.belirtec_id = b.id and b.tenant_id = p_tenant_id and b.quote_id = p_quote_id;\n  get diagnostics v_kod',
        'where exists (select 1 from public.teklif_kabul_kaniti z where z.quote_id = p_quote_id and z.tenant_id = p_tenant_id) and c.belirtec_id = b.id and b.tenant_id = p_tenant_id and b.quote_id = p_quote_id;\n  get diagnostics v_kod',
      ),
  },
  {
    ad: 'kod ver: belirteci once kilitler (kilit sirasi ters)',
    hedef: 'kilit_sirasi',
    yama: (s) =>
      degistir(
        s,
        "select * into b from public.teklif_kabul_belirteci where belirtec_ozeti = p_belirtec_ozeti;\n  if not found or b.tenant_id is distinct from p_tenant_id then\n    return query select 'belirtec_yok'::text, null::text;",
        "select * into b from public.teklif_kabul_belirteci where belirtec_ozeti = p_belirtec_ozeti for update;\n  if not found or b.tenant_id is distinct from p_tenant_id then\n    return query select 'belirtec_yok'::text, null::text;",
      ),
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

const kodVer = async (c: Client, t: Teklif, amac: string, kod: string, o: { tenant?: string; kanal?: string } = {}): Promise<{ sonuc: string; adres: string | null }> =>
  (
    await servis<{ sonuc: string; adres: string | null }>(c, 'select * from public.teklif_kabul_kod_ver($1, $2, $3, $4, $5)', [
      o.tenant ?? T1, t.belirtec, amac, sha(`kod:${kod}`), o.kanal ?? 'eposta',
    ])
  )[0]

interface EylemGirdi {
  eylem: string
  kod: string
  tenant?: string
  ip?: string | null
  revizyon?: number
  toplam?: number
  metin?: string | null
  onaylar?: Record<string, unknown>
  beyanOzeti?: string
}
const eylem = async (c: Client, t: Teklif, g: EylemGirdi): Promise<Eylem> =>
  (
    await servis<Eylem & Record<string, unknown>>(
      c,
      'select * from public.teklif_kabul_eylem_kaydet($1, $2, $3, $4, $5::inet, $6::int, $7::numeric, $8, $9, $10::jsonb, $11, $12, $13)',
      [
        g.tenant ?? T1, g.eylem, t.belirtec, sha(`kod:${g.kod}`), g.ip === undefined ? IP : g.ip, g.revizyon ?? 1, g.toplam ?? 1000,
        g.eylem === 'kabul' ? 'Test Kisi' : null, g.eylem === 'kabul' ? 'Test Sirketi' : null,
        g.eylem === 'kabul' ? JSON.stringify(g.onaylar ?? { onBilgi: true, mesafeli: true }) : null,
        g.eylem === 'kabul' ? 'beyan-test-1' : null, g.eylem === 'kabul' ? (g.beyanOzeti ?? sha('beyan metni')) : null, g.metin === undefined ? null : g.metin,
      ],
    )
  )[0]

const bekle = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const hataKodu = (e: unknown): string | undefined => (e as { code?: string }).code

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
    // aynı belirteç ikinci kez kullanılamaz: karar verilmiş olarak döner (belirtec_yok DEĞİL)
    expect((await eylem(c, t, { eylem: 'kabul', kod: '123456' })).sonuc).toBe('karar_verilmis')
    expect((await kodVer(c, t, 'kabul', '999000')).sonuc).toBe('karar_verilmis')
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
    await c.query(
      `update public.venthub_quotes set status = 'accepted', accepted_at = now(), accept_channel = 'link_code', accepted_revision_no = 1, accept_confirmed_at = now(), accept_confirmed_by = $2 where id = $1`,
      [t.id, crypto.randomUUID()],
    )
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
    // service_role yalnız SELECT: INSERT/UPDATE/DELETE yetki hatası verir
    expect((await hata(() => servis(c, 'update public.teklif_kabul_kaniti set ad = $1', ['x'])))?.kod).toBe('42501')
    expect((await hata(() => servis(c, 'delete from public.teklif_kabul_kaniti')))?.kod).toBe('42501')
  },

  async maskeleme_istisnasi({ c }) {
    const t = await hazir(c, {}, '909090')
    expect((await eylem(c, t, { eylem: 'kabul', kod: '909090' })).sonuc).toBe('tamam')
    const once = (await c.query('select * from public.teklif_kabul_kaniti where quote_id = $1', [t.id])).rows[0]
    const s1 = (await servis<{ s: string }>(c, 'select public.teklif_kabul_kaniti_maskele($1, $2, $3, $4) as s', [T1, t.id, 'saklama suresi doldu', crypto.randomUUID()]))[0].s
    expect(s1).toBe('tamam')
    const sonra = (await c.query('select * from public.teklif_kabul_kaniti where quote_id = $1', [t.id])).rows[0]
    expect(sonra).toMatchObject({ ad: 'maskelendi', unvan: null, istek_ip: null, gonderilen_adres: null, metin: null })
    expect(sonra.maske_at).toBeInstanceOf(Date)
    for (const kolon of ['id', 'eylem', 'revision_no', 'kod_ozeti', 'kalem_ozeti', 'toplam_kdv_haric', 'para_birimi', 'buyer_kind', 'onaylar', 'beyan_ozeti', 'sunucu_damgasi']) {
      expect(sonra[kolon], kolon).toEqual(once[kolon])
    }
    // ikinci maskeleme satır bulmaz; bayrak elle kurulsa bile maskelenmiş satır geri alınamaz (maske_at yalnız null -> dolu geçer)
    expect((await servis<{ s: string }>(c, 'select public.teklif_kabul_kaniti_maskele($1, $2, $3, $4) as s', [T1, t.id, 'ikinci deneme', crypto.randomUUID()]))[0].s).toBe('maske_yok')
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
      expect((await hata(() => rolOlarak(c, rol, 'select * from public.teklif_kabul_kod_ver($1, $2, $3, $4, $5)', [T1, sha('a'), 'kabul', sha('b'), 'eposta'])))?.kod, rol).toBe('42501')
      expect((await hata(() => rolOlarak(c, rol, 'select * from public.teklif_kabul_kaniti_maskele($1, $2, $3, $4)', [T1, t.id, 'deneme neden', crypto.randomUUID()])))?.kod, rol).toBe('42501')
      for (const tablo of ['teklif_kabul_belirteci', 'teklif_kabul_kod', 'teklif_kabul_kaniti']) {
        expect((await hata(() => rolOlarak(c, rol, `select * from public.${tablo}`)))?.kod, `${rol} ${tablo}`).toBe('42501')
      }
    }
    const ac = await c.query<{ r: string; p: string; v: boolean }>(
      `select r, p, has_table_privilege('service_role', 'public.teklif_kabul_kaniti', p) as v from (values ('service_role')) a(r), unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','TRIGGER','REFERENCES']) p`,
    )
    expect(Object.fromEntries(ac.rows.map((x) => [x.p, x.v]))).toEqual({ SELECT: true, INSERT: false, UPDATE: false, DELETE: false, TRUNCATE: false, TRIGGER: false, REFERENCES: false })
    // service_role kanıt tablosuna doğrudan yazamaz (yazım yalnız teklif_kabul_eylem_kaydet üzerinden)
    expect(
      (
        await hata(() =>
          servis(
            c,
            `insert into public.teklif_kabul_kaniti (tenant_id, quote_id, revision_no, eylem, belirtec_id, istek_ip, kod_ozeti, kod_kanali, gonderilen_adres, kalem_ozeti, toplam_kdv_haric, para_birimi)
             values ($1, $2, 1, 'istek', $3, '203.0.113.9', $4, 'eposta', 'a@example.invalid', $4, 1, 'TRY')`,
            [T1, t.id, crypto.randomUUID(), sha('x')],
          ),
        )
      )?.kod,
    ).toBe('42501')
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

  async muhatap_kilidi_kollari({ c }) {
    const kabul = (id: string, kanal: string, ek = ''): Promise<unknown> =>
      c.query(`update public.venthub_quotes set status = 'accepted', accepted_at = now(), accept_channel = '${kanal}', accepted_revision_no = 1${ek} where id = $1`, [id])
    const reddedildi = async (f: () => Promise<unknown>, parca: string): Promise<void> => {
      const e = await hata(f)
      expect(e?.kod).toBe('P0001')
      expect(e?.mesaj).toContain(parca)
    }
    // kol 1: user_id DOLU iken kanal link_code ise de kanit satiri aranir (kanitsiz kabul yok)
    const t1 = await teklifAc(c, { user: crypto.randomUUID() })
    await reddedildi(() => kabul(t1.id, 'link_code'), 'muhatap kilidi')
    expect((await durum(c, t1.id)).status).toBe('quoted')
    // hesapli, kanalsiz-link_code olagan yol (login'li kullanici) acik kalir
    await kabul(t1.id, 'site')
    expect((await durum(c, t1.id)).status).toBe('accepted')
    // kol 2: dolu user_id bosaltilamaz (kabul sonrasi da, once de)
    await reddedildi(() => c.query('update public.venthub_quotes set user_id = null where id = $1', [t1.id]), 'user_id bosaltilamaz')
    const t2 = await teklifAc(c, { user: crypto.randomUUID() })
    await reddedildi(() => c.query('update public.venthub_quotes set user_id = null where id = $1', [t2.id]), 'user_id bosaltilamaz')
    // kol 3: hesapsiz teklifte durum ve user_id AYNI guncellemede degisemez (kanal ne olursa olsun)
    const t3 = await teklifAc(c)
    await reddedildi(() => kabul(t3.id, 'site', `, user_id = '${crypto.randomUUID()}'`), 'ayni guncellemede')
    await reddedildi(() => kabul(t3.id, 'link_code', `, user_id = '${crypto.randomUUID()}'`), 'ayni guncellemede')
    expect((await durum(c, t3.id)).status).toBe('quoted')
    // iki adimli yol: user_id once yazilir (durum ayni), sonra kabul acik yolla gecer; ama user_id geri bosaltilamaz
    const t4 = await teklifAc(c)
    await c.query('update public.venthub_quotes set user_id = $2 where id = $1', [t4.id, crypto.randomUUID()])
    await kabul(t4.id, 'site')
    await reddedildi(() => c.query('update public.venthub_quotes set user_id = null where id = $1', [t4.id]), 'user_id bosaltilamaz')
    expect((await durum(c, t4.id)).status).toBe('accepted')
  },

  async teyit_user_bagimsiz({ c }) {
    const t = await hazir(c, { toplam: 200000 }, '212121')
    expect((await eylem(c, t, { eylem: 'kabul', kod: '212121', toplam: 200000 })).sonuc).toBe('beklemede')
    // teklife sonradan user_id yazilir (durum ayni): teyit kapisi user_id'den bagimsiz kalmali
    await c.query('update public.venthub_quotes set user_id = $2 where id = $1', [t.id, crypto.randomUUID()])
    const yaz = (ek: string): Promise<unknown> =>
      c.query(`update public.venthub_quotes set status = 'accepted', accepted_at = now(), accept_channel = 'link_code', accepted_revision_no = 1${ek} where id = $1`, [t.id])
    const e0 = await hata(() => yaz(''))
    expect(e0?.kod).toBe('P0001')
    expect(e0?.mesaj).toContain('teyidi')
    // teyit eden yoksa gecmez
    expect((await hata(() => yaz(', accept_confirmed_at = now()')))?.kod).toBe('P0001')
    // damga kanittan once ise gecmez
    expect((await hata(() => yaz(`, accept_confirmed_at = now() - interval '1 day', accept_confirmed_by = '${crypto.randomUUID()}'`)))?.kod).toBe('P0001')
    expect((await durum(c, t.id)).status).toBe('quoted')
    // damga + teyit eden + kanittan sonra: gecer
    await yaz(`, accept_confirmed_at = now(), accept_confirmed_by = '${crypto.randomUUID()}'`)
    expect((await durum(c, t.id)).status).toBe('accepted')
  },

  async belirtec_sayaclar_devreder({ c }) {
    const t = await hazir(c, {}, '111222')
    expect((await eylem(c, t, { eylem: 'kabul', kod: '000001' })).sonuc).toBe('kod_yanlis')
    expect((await eylem(c, t, { eylem: 'kabul', kod: '000002' })).sonuc).toBe('kod_yanlis')
    const ikinci: Teklif = { ...t, belirtec: sha(`belirtec-b:${t.id}`) }
    expect(await belirtecVer(c, ikinci)).toBe('tamam')
    const b2 = (await c.query('select yanlis_deneme, gonderim_sayisi, yenileme_sayisi, son_gonderim from public.teklif_kabul_belirteci where belirtec_ozeti = $1', [ikinci.belirtec])).rows[0]
    expect(b2).toMatchObject({ yanlis_deneme: 2, gonderim_sayisi: 1, yenileme_sayisi: 1 })
    expect(b2.son_gonderim).toBeInstanceOf(Date)
    // gönderim aralığı yenilemeyle sıfırlanmaz
    expect((await kodVer(c, ikinci, 'kabul', '222333')).sonuc).toBe('cok_sik')
    await c.query("update public.teklif_kabul_belirteci set son_gonderim = now() - interval '5 minutes' where belirtec_ozeti = $1", [ikinci.belirtec])
    expect((await kodVer(c, ikinci, 'kabul', '222333')).sonuc).toBe('tamam')
    // kümülatif eşik: 2 + 3 = 5 → belirteç iptal, revizyon kilitli
    for (const k of ['000003', '000004', '000005']) expect((await eylem(c, ikinci, { eylem: 'kabul', kod: k })).sonuc).toBe('kod_yanlis')
    expect((await c.query('select iptal_neden from public.teklif_kabul_belirteci where belirtec_ozeti = $1', [ikinci.belirtec])).rows[0].iptal_neden).toBe('deneme_siniri')
    expect(await belirtecVer(c, { ...t, belirtec: sha(`belirtec-c:${t.id}`) })).toBe('kilitli')
    expect((await c.query('select count(*)::int as n from public.teklif_kabul_belirteci where quote_id = $1 and iptal_at is null', [t.id])).rows[0].n).toBe(0)
    // yenileme üst sınırı: beşinci belirteçten sonra reddedilir
    const u = await teklifAc(c)
    for (let i = 0; i < 5; i += 1) expect(await belirtecVer(c, { ...u, belirtec: sha(`dongu-${i}:${u.id}`) })).toBe('tamam')
    expect(await belirtecVer(c, { ...u, belirtec: sha(`dongu-5:${u.id}`) })).toBe('sinir')
    // tavan doluyken kilitli olsa da 'sinir' döner (tavan önce bakılır)
    await c.query("update public.teklif_kabul_belirteci set iptal_at = now(), iptal_neden = 'deneme_siniri' where quote_id = $1 and iptal_at is null", [u.id])
    expect(await belirtecVer(c, { ...u, belirtec: sha(`dongu-6:${u.id}`) })).toBe('sinir')
  },

  async karar_verilmis_kapilari({ c }) {
    const t = await hazir(c, {}, '232323')
    const bid = (await c.query<{ id: string }>('select id from public.teklif_kabul_belirteci where belirtec_ozeti = $1', [t.belirtec])).rows[0].id
    // karar kanıtı (ret) var ama teklif hâlâ quoted ve belirteç canlı: belirteç ve kod verilmez, eylem karar_verilmis döner
    await c.query(
      `insert into public.teklif_kabul_kaniti (tenant_id, quote_id, revision_no, eylem, belirtec_id, istek_ip, kod_ozeti, kod_kanali, gonderilen_adres, kalem_ozeti, toplam_kdv_haric, para_birimi)
       values ($1, $2, 1, 'ret', $3, $4, $5, 'eposta', 'a@example.invalid', $5, 1000, 'TRY')`,
      [T1, t.id, bid, IP, sha('k')],
    )
    expect(await belirtecVer(c, { ...t, belirtec: sha(`yeni:${t.id}`) })).toBe('karar_verilmis')
    expect((await kodVer(c, t, 'kabul', '242424')).sonuc).toBe('karar_verilmis')
    expect((await eylem(c, t, { eylem: 'kabul', kod: '232323' })).sonuc).toBe('karar_verilmis')
    expect((await durum(c, t.id)).status).toBe('quoted')
  },

  async kiraci_ve_kanal({ c }) {
    const t = await hazir(c, {}, '252525')
    await c.query("update public.teklif_kabul_belirteci set son_gonderim = now() - interval '5 minutes' where belirtec_ozeti = $1", [t.belirtec])
    expect((await kodVer(c, t, 'kabul', '262626', { tenant: T2 })).sonuc).toBe('belirtec_yok')
    expect((await eylem(c, t, { eylem: 'kabul', kod: '252525', tenant: T2 })).sonuc).toBe('belirtec_yok')
    // yalnız e-posta kanalı
    expect((await kodVer(c, t, 'kabul', '262626', { kanal: 'sms' })).sonuc).toBe('girdi_gecersiz')
    expect((await kodVer(c, t, 'kabul', '262626', { kanal: 'whatsapp' })).sonuc).toBe('girdi_gecersiz')
    // doğru kiracı ve kanalda çalışır ve kabul tamamlanır
    expect((await kodVer(c, t, 'kabul', '262626')).sonuc).toBe('tamam')
    expect((await eylem(c, t, { eylem: 'kabul', kod: '262626' })).sonuc).toBe('tamam')
  },

  async tuketici_onaylari({ c }) {
    const t = await hazir(c, { buyer: 'tuketici' }, '272727')
    expect((await eylem(c, t, { eylem: 'kabul', kod: '272727', onaylar: { onBilgi: true } })).sonuc).toBe('girdi_gecersiz')
    expect((await eylem(c, t, { eylem: 'kabul', kod: '272727', onaylar: { onBilgi: true, mesafeli: false } })).sonuc).toBe('girdi_gecersiz')
    expect((await eylem(c, t, { eylem: 'kabul', kod: '272727', onaylar: { onBilgi: 'true', mesafeli: 'true' } })).sonuc).toBe('girdi_gecersiz')
    expect((await durum(c, t.id)).status).toBe('quoted')
    // reddedilen denemeler kodu tüketmedi
    expect((await c.query('select count(*)::int as n from public.teklif_kabul_kod where kod_ozeti = $1', [sha('kod:272727')])).rows[0].n).toBe(1)
    // tablo CHECK'i aynı kuralı taşır (fonksiyonun dışından yazan da geçemez)
    const bid = (await c.query<{ id: string }>('select id from public.teklif_kabul_belirteci where belirtec_ozeti = $1', [t.belirtec])).rows[0].id
    const dogrudan = await hata(() =>
      c.query(
        `insert into public.teklif_kabul_kaniti (tenant_id, quote_id, revision_no, eylem, belirtec_id, istek_ip, kod_ozeti, kod_kanali, gonderilen_adres, ad, onaylar, beyan_surumu, beyan_ozeti, kalem_ozeti, toplam_kdv_haric, para_birimi, buyer_kind)
         values ($1, $2, 1, 'kabul', $3, $4, $5, 'eposta', 'a@example.invalid', 'Ad', '{"onBilgi": true}'::jsonb, 'v1', $5, $5, 1000, 'TRY', 'tuketici')`,
        [T1, t.id, bid, IP, sha('z')],
      ),
    )
    expect(dogrudan?.kod).toBe('23514')
    expect((await eylem(c, t, { eylem: 'kabul', kod: '272727' })).sonuc).toBe('tamam')
    // boyut ve biçim sınırları
    const u = await hazir(c, {}, '282828')
    expect((await eylem(c, u, { eylem: 'kabul', kod: '282828', onaylar: { onBilgi: true, uzun: 'x'.repeat(2100) } })).sonuc).toBe('girdi_gecersiz')
    expect((await eylem(c, u, { eylem: 'kabul', kod: '282828', beyanOzeti: 'xyz' })).sonuc).toBe('girdi_gecersiz')
    expect((await eylem(c, u, { eylem: 'kabul', kod: '282828' })).sonuc).toBe('tamam')
  },

  async kanit_baglanti_bilesik({ c }) {
    const a = await hazir(c, {}, '292929')
    const b = await hazir(c, {}, '303030')
    const bidA = (await c.query<{ id: string }>('select id from public.teklif_kabul_belirteci where belirtec_ozeti = $1', [a.belirtec])).rows[0].id
    const ekle = (quote: string, belirtecId: string): Promise<unknown> =>
      c.query(
        `insert into public.teklif_kabul_kaniti (tenant_id, quote_id, revision_no, eylem, belirtec_id, istek_ip, kod_ozeti, kod_kanali, gonderilen_adres, metin, kalem_ozeti, toplam_kdv_haric, para_birimi)
         values ($1, $2, 1, 'istek', $3, $4, $5, 'eposta', 'a@example.invalid', 'not', $5, 1000, 'TRY')`,
        [T1, quote, belirtecId, IP, sha('q')],
      )
    // başka teklifin belirteciyle kanıt yazılamaz
    expect((await hata(() => ekle(b.id, bidA)))?.kod).toBe('23503')
    // kendi belirteciyle yazılır
    await ekle(a.id, bidA)
    // başka kiracı kimliğiyle de yazılamaz
    const e = await hata(() =>
      c.query(
        `insert into public.teklif_kabul_kaniti (tenant_id, quote_id, revision_no, eylem, belirtec_id, istek_ip, kod_ozeti, kod_kanali, gonderilen_adres, metin, kalem_ozeti, toplam_kdv_haric, para_birimi)
         values ($1, $2, 1, 'istek', $3, $4, $5, 'eposta', 'a@example.invalid', 'not', $5, 1000, 'TRY')`,
        [T2, a.id, bidA, IP, sha('q')],
      ),
    )
    expect(e?.kod).toBe('23503')
  },

  async maskele_kurallari({ c }) {
    const maskele = async (tenant: string, quote: string, neden: string | null, aktor: string | null): Promise<string> =>
      (await servis<{ s: string }>(c, 'select public.teklif_kabul_kaniti_maskele($1, $2, $3, $4) as s', [tenant, quote, neden, aktor]))[0].s
    const aktor = crypto.randomUUID()
    // quoted (kabul beklemede) teklifte kanıt maskelenmez
    const q = await hazir(c, { toplam: 200000 }, '313131')
    expect((await eylem(c, q, { eylem: 'kabul', kod: '313131', toplam: 200000 })).sonuc).toBe('beklemede')
    expect(await maskele(T1, q.id, 'saklama suresi doldu', aktor)).toBe('maske_reddedildi')
    expect((await c.query('select count(*)::int as n from public.teklif_kabul_kaniti where quote_id = $1 and maske_at is null', [q.id])).rows[0].n).toBe(1)
    // kabul edilmiş teklif
    const t = await hazir(c, {}, '323232')
    expect((await eylem(c, t, { eylem: 'kabul', kod: '323232' })).sonuc).toBe('tamam')
    const bid = (await c.query<{ id: string }>('select id from public.teklif_kabul_belirteci where belirtec_ozeti = $1', [t.belirtec])).rows[0].id
    await c.query(
      `insert into public.teklif_kabul_kod (tenant_id, belirtec_id, amac, kod_ozeti, kanal, gonderilen_adres, son_kullanma) values ($1, $2, 'ret', $3, 'eposta', 'a@example.invalid', now() + interval '1 hour')`,
      [T1, bid, sha('r')],
    )
    expect((await c.query('select accept_ip from public.venthub_quotes where id = $1', [t.id])).rows[0].accept_ip).toBe(IP)
    // geçersiz girdi ve yanlış kiracı
    expect(await maskele(T1, t.id, 'x', aktor)).toBe('girdi_gecersiz')
    expect(await maskele(T1, t.id, 'gecerli neden', null)).toBe('girdi_gecersiz')
    expect(await maskele(T2, t.id, 'gecerli neden', aktor)).toBe('teklif_yok')
    expect(await maskele(T1, t.id, 'saklama suresi doldu', aktor)).toBe('tamam')
    const k = (await c.query('select ad, istek_ip, gonderilen_adres, maske_at from public.teklif_kabul_kaniti where quote_id = $1', [t.id])).rows[0]
    expect(k).toMatchObject({ ad: 'maskelendi', istek_ip: null, gonderilen_adres: null })
    expect(k.maske_at).toBeInstanceOf(Date)
    expect((await c.query('select count(*)::int as n from public.teklif_kabul_kod where belirtec_id = $1', [bid])).rows[0].n).toBe(0)
    expect((await c.query('select accept_ip from public.venthub_quotes where id = $1', [t.id])).rows[0].accept_ip).toBeNull()
    const iz = (await c.query('select actor, comment, after, tenant_id from public.admin_audit_log where table_name = $1 and row_pk = $2', ['teklif_kabul_kaniti', t.id])).rows
    expect(iz).toHaveLength(1)
    expect(iz[0]).toMatchObject({ actor: aktor, comment: 'saklama suresi doldu', tenant_id: T1 })
    expect(iz[0].after).toEqual({ maskelenen_kanit: 1, silinen_kod: 1, accept_ip_temizlendi: true })
    // ikinci çağrı iz yazmaz
    expect(await maskele(T1, t.id, 'saklama suresi doldu', aktor)).toBe('maske_yok')
    expect((await c.query('select count(*)::int as n from public.admin_audit_log where row_pk = $1', [t.id])).rows[0].n).toBe(1)
    // kanıt YOKKEN kod satırındaki adres yine temizlenir (hesaplı kabul, kanıtsız)
    const h = await teklifAc(c, { user: crypto.randomUUID() })
    expect(await belirtecVer(c, h)).toBe('tamam')
    expect((await kodVer(c, h, 'ret', '333999')).sonuc).toBe('tamam')
    await c.query(`update public.venthub_quotes set status = 'accepted', accepted_at = now(), accept_channel = 'site', accepted_revision_no = 1 where id = $1`, [h.id])
    expect(await maskele(T1, h.id, 'saklama suresi doldu', aktor)).toBe('tamam')
    expect((await c.query('select count(*)::int as n from public.teklif_kabul_kod where kod_ozeti = $1', [sha('kod:333999')])).rows[0].n).toBe(0)
    expect((await c.query('select after from public.admin_audit_log where row_pk = $1', [h.id])).rows[0].after).toEqual({ maskelenen_kanit: 0, silinen_kod: 1, accept_ip_temizlendi: false })
  },

  async kabul_alanlari_donar({ c }) {
    const dene = async (id: string, set: string): Promise<void> => {
      const e = await hata(() => c.query(`update public.venthub_quotes set ${set} where id = $1`, [id]))
      expect(e?.kod, set).toBe('P0001')
      expect(e?.mesaj, set).toContain('kabul alanlari')
    }
    // bağlantı + kod ile kabul edilmiş teklif
    const t = await hazir(c, {}, '414141')
    expect((await eylem(c, t, { eylem: 'kabul', kod: '414141' })).sonuc).toBe('tamam')
    await dene(t.id, "accept_channel = 'site'")
    await dene(t.id, 'accepted_revision_no = 2')
    await dene(t.id, "accepted_at = now() - interval '1 day'")
    await dene(t.id, 'total_amount = 1')
    await dene(t.id, "currency = 'USD'")
    // hesaplı (login) kabulde de donar: kanalı sonradan link_code yapmak ya da tutarı değiştirmek olmaz
    const u = await teklifAc(c, { user: crypto.randomUUID() })
    await c.query(`update public.venthub_quotes set status = 'accepted', accepted_at = now(), accept_channel = 'site', accepted_revision_no = 1 where id = $1`, [u.id])
    await dene(u.id, "accept_channel = 'link_code'")
    await dene(u.id, 'total_amount = 5')
    // kabul alanlarına dokunmayan güncelleme (accept_ip temizliği gibi) serbest kalır
    await c.query('update public.venthub_quotes set accept_ip = null where id = $1', [t.id])
    expect((await durum(c, t.id)).status).toBe('accepted')
  },

  async converted_siralamasi({ c }) {
    const donusum = (id: string, ek = ''): Promise<unknown> =>
      c.query(`update public.venthub_quotes set status = 'converted', converted_order_id = $2${ek} where id = $1`, [id, crypto.randomUUID()])
    // sıra 1: bağlantı + kod ile kabul → user_id doldur → converted'i kanalı 'site' yazarak dene
    const t = await hazir(c, {}, '515000')
    expect((await eylem(c, t, { eylem: 'kabul', kod: '515000' })).sonuc).toBe('tamam')
    await c.query('update public.venthub_quotes set user_id = $2 where id = $1', [t.id, crypto.randomUUID()])
    expect((await hata(() => donusum(t.id, ", accept_channel = 'site'")))?.kod).toBe('P0001')
    expect((await hata(() => donusum(t.id)))?.kod).toBe('P0001')
    expect((await durum(c, t.id)).status).toBe('accepted')
    // sıra 2: site ile kabul (hesaplı) → kanalı link_code yaz (accepted → accepted) → converted
    const u = await teklifAc(c, { user: crypto.randomUUID() })
    await c.query(`update public.venthub_quotes set status = 'accepted', accepted_at = now(), accept_channel = 'site', accepted_revision_no = 1 where id = $1`, [u.id])
    expect((await hata(() => c.query("update public.venthub_quotes set accept_channel = 'link_code' where id = $1", [u.id])))?.kod).toBe('P0001')
    // olumlu kol: hesaplı site kabulü converted'e geçer
    await donusum(u.id)
    expect((await durum(c, u.id)).status).toBe('converted')
  },

  async kilit_sirasi({ c, yeni }) {
    const t = await hazir(c, {}, '343535')
    await c.query("update public.teklif_kabul_belirteci set son_gonderim = now() - interval '5 minutes' where belirtec_ozeti = $1", [t.belirtec])
    const bid = (await c.query<{ id: string }>('select id from public.teklif_kabul_belirteci where belirtec_ozeti = $1', [t.belirtec])).rows[0].id
    const a = await yeni()
    const b = await yeni()
    try {
      // A teklif satırını tutar; B kod gönderir (teklifi bekler); A sonra belirteç satırına yazar. Doğru sırada (önce teklif) kilitlenme olmaz.
      await a.query('begin')
      await a.query('select 1 from public.venthub_quotes where id = $1 for update', [t.id])
      const bIs = (async (): Promise<string | undefined> => {
        try {
          await b.query('begin')
          await b.query('set local role service_role')
          await b.query('select * from public.teklif_kabul_kod_ver($1, $2, $3, $4, $5)', [T1, t.belirtec, 'kabul', sha('kod:363636'), 'eposta'])
          await b.query('commit')
          return undefined
        } catch (e) {
          await b.query('rollback').catch(() => undefined)
          return hataKodu(e) ?? 'bilinmiyor'
        }
      })()
      await bekle(500)
      let aHata: string | undefined
      try {
        await a.query('update public.teklif_kabul_belirteci set olusturuldu = olusturuldu where id = $1', [bid])
        await a.query('commit')
      } catch (e) {
        aHata = hataKodu(e) ?? 'bilinmiyor'
        await a.query('rollback').catch(() => undefined)
      }
      const bHata = await bIs
      expect({ a: aHata, b: bHata }).toEqual({ a: undefined, b: undefined })
    } finally {
      await a.end().catch(() => undefined)
      await b.end().catch(() => undefined)
    }
  },

  async yaris_iki_oturum({ c, yeni }) {
    const t = await hazir(c, {}, '131313')
    const c2 = await yeni()
    try {
      await c.query('begin')
      await c.query('set local role service_role')
      const ilk = (
        await c.query<Eylem>('select * from public.teklif_kabul_eylem_kaydet($1, $2, $3, $4, $5::inet, $6::int, $7::numeric, $8, $9, $10::jsonb, $11, $12, $13)', [
          T1, 'kabul', t.belirtec, sha('kod:131313'), IP, 1, 1000, 'Test Kisi', null, '{"onBilgi":true}', 'beyan-test-1', sha('b'), null,
        ])
      ).rows[0]
      // ikinci oturum aynı belirteçle başlar ve ilk işlem bitene dek BEKLER
      const ikinci = (async () => {
        await c2.query('begin')
        await c2.query('set local role service_role')
        const r = await c2.query<Eylem>('select * from public.teklif_kabul_eylem_kaydet($1, $2, $3, $4, $5::inet, $6::int, $7::numeric, $8, $9, $10::jsonb, $11, $12, $13)', [
          T1, 'kabul', t.belirtec, sha('kod:131313'), IP, 1, 1000, 'Baska Kisi', null, '{"onBilgi":true}', 'beyan-test-1', sha('b'), null,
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
      // kanıt satırı varken onayla bile reddeder
      const onayli = lf(YOL.geri).replace(/^begin;/m, '').replace(/^commit;\s*$/m, '')
      await x.c.query(`begin; select set_config('sts61.geri_alma_veri_silme_onayi', 'evet', true);`)
      const k = await hata(() => x.c.query(onayli))
      await x.c.query('rollback').catch(() => undefined)
      expect(k?.mesaj).toContain('kanit tablosunda')
      // kanıt boşaltılınca (depo dışı arşivden sonra, değişmezlik tetikleri bilerek devre dışı) link_code satırı varken onayla bile reddeder
      await x.c.query('alter table public.teklif_kabul_kaniti disable trigger user')
      await x.c.query('delete from public.teklif_kabul_kaniti')
      await x.c.query('alter table public.teklif_kabul_kaniti enable trigger user')
      await x.c.query(`begin; select set_config('sts61.geri_alma_veri_silme_onayi', 'evet', true);`)
      const e = await hata(() => x.c.query(onayli))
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
