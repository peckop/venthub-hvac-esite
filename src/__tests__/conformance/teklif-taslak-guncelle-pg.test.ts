// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { Client } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/**
 * INV-TEKLIF-TASLAK-GUNCELLE-PG-1 · STS-175 (Dosya 1a): `20270101115500_teklif_taslak_guncelle_teslim_resim.sql` DAVRANIŞI gerçek Postgres'te.
 *
 * Zincir: önsöz + 2026-12-31 şema tabanı (20261231150000'a kadar her şeyi içerir: eski quote_manual_taslak_olustur, ALT-496 tetikleri) + tohum + bu migration.
 * Ölçülenler:
 *   - kolonlar (3) NULL olabilir, kısıtlar doğrulanmış, istemciye yazma grant'ı yok; grant matrisi (işlev × rol) ve iç yardımcılar HİÇBİR role açık değil;
 *   - eski iki parametreli imza hâlâ çalışır (aşırı yükleme belirsizliği YOK); üçüncü parametreye `default null` koymak belirsizlik yaratırdı (ölçüldü: neden varsayılan yok);
 *   - yeni imza: yeni alanlar (teslim_tarihi, resimleri_gizle, group_label) yazılır; eski imzayla DİFERANSİYEL EŞLİK (satırlar, hata kodu ve iletisi aynı);
 *   - güncelle: yetki ('degistir', 'ekle' yetmez), sahiplik, durum (yalnız taslak), sınırlı alan listesi, kalemlerin yerinde güncellenmesi, para birimi eşitleme, denetim satırı (kişisel veri yok),
 *     hata hâlinde HİÇBİR iz kalmaz, başlık satırı kilidi (iki oturumlu yayım yarışı);
 *   - ön-guard: beklenen md5 bozuksa migration durur ve hiçbir şey değişmez; gövdeye boşluk / satır sonu eklenirse durur; CRLF'e çevrilmiş gövde geçer (CR karmaya girmez); ikinci uygulama hatasız;
 *   - geri alma: dolu satırda durur, boşta geri alır, ikinci koşu hatasız, migration yeniden uygulanır;
 *   - koşullu çözümleme: iletişim/yetkili/cari YALNIZ ilgili anahtar gönderilince yeniden çözülür; değişiklik yoksa updated_at ilerlemez ve denetim satırı düşmez;
 *   - BOZMA KOLLARI (kapı kör mü): FOR UPDATE kaldırılırsa yarış sınavı, for update + status koşulu birlikte kaldırılırsa veri kolu, 'degistir' yerine 'ekle' konursa yetki sınavı,
 *     ön-guard kaldırılırsa guard sınavı, yeniden türetme koşulsuz yapılırsa koşullu çözümleme sınavı KIRMIZI verir.
 * KOŞUM: `VENTHUB_TEST_PG_URL` (CREATEDB + süper kullanıcı); adres yoksa DB kolları ATLANIR ve atlanmış kol YEŞİL DEĞİLDİR (`VENTHUB_TEST_PG_ZORUNLU=1`).
 * ⚠SINIRLAR: Supabase taklidi (PostgREST ve jeton kancası yok; auth.uid() taklit); net.http_post/vault sahte; tablo sahibi süper kullanıcı (FORCE RLS ölçülemez); PostgREST'in aşırı yükleme çözümü ÖLÇÜLEMEZ (yalnız SQL çözümü).
 */

const URL_ = (process.env.VENTHUB_TEST_PG_URL ?? '').trim()
const ZORUNLU = process.env.VENTHUB_TEST_PG_ZORUNLU === '1'

const KOK = path.resolve(__dirname, '../../..')
const MIG_AD = '20270101115500_teklif_taslak_guncelle_teslim_resim'
const YOL = {
  onsoz: path.join(KOK, 'supabase/baselines/00_golge_onsoz.sql'),
  taban: path.join(KOK, 'supabase/baselines/2026-12-31_public_schema.sql'),
  mig: path.join(KOK, `supabase/migrations/${MIG_AD}.sql`),
  geri: path.join(KOK, `scripts/db/geri-alma/${MIG_AD}.geri-al.sql`),
}
const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r/g, '')

const ATLANAN = [
  /^CREATE EXTENSION IF NOT EXISTS "(?:pg_cron|pg_net|pgroonga|hypopg|index_advisor|supabase_vault)"[^\n;]*;$/gm,
  /^CREATE INDEX [^\n]* USING "pgroonga"[^\n]*;$/gm,
  /^ALTER PUBLICATION "supabase_realtime"[^\n]*;$/gm,
]
const MAINTAIN_SURUMU = 170000
const MAINTAIN_BELIRTECI = /^((?:GRANT|REVOKE) [^\n]*?)(?:,MAINTAIN|\bMAINTAIN,)([^\n]*)$/gm

function tabanSql(surum: number = MAINTAIN_SURUMU): string {
  let sql = lf(YOL.taban)
  for (const d of ATLANAN) sql = sql.replace(d, '')
  if (surum < MAINTAIN_SURUMU) sql = sql.replace(MAINTAIN_BELIRTECI, (_t, once: string, sonra: string) => `${once}${sonra}`)
  return sql
}

const AUTH_TAKLIDI = `
create or replace function auth.uid() returns uuid language sql stable as $f$
  select nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'sub', '')::uuid
$f$;
create or replace function auth.role() returns text language sql stable as $f$
  select nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'role', '')
$f$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid(), auth.role() to anon, authenticated;
`

const AG_TAKLIDI = `
create table net.cagri (id bigserial primary key, govde jsonb, at timestamptz default now());
create or replace function net.http_post(
  url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb,
  headers jsonb default '{}'::jsonb, timeout_milliseconds integer default 5000
) returns bigint language plpgsql as $f$
begin
  insert into net.cagri (govde) values (body);
  return 0;
end
$f$;
create view vault.decrypted_secrets as select name, secret as decrypted_secret from vault.secrets;
insert into vault.secrets (name, secret) values ('quote_webhook_secret', 'taklit-sir'), ('quote_webhook_url', 'https://ornek.invalid/quote');
`

const T_A = 'e1750000-0000-4000-8000-0000000000a1'
const T_B = 'e1750000-0000-4000-8000-0000000000b1'
const R_EKLE = 'f1750000-0000-4000-8000-00000000a001' // firma rolü: teklif g+e (degistir YOK)
const U = {
  yoneticiA: 'c1750000-0000-4000-8000-00000000a001',
  satisA: 'c1750000-0000-4000-8000-00000000a003',
  satisA2: 'c1750000-0000-4000-8000-00000000a004',
  depoA: 'c1750000-0000-4000-8000-00000000a005',
  musteriA: 'c1750000-0000-4000-8000-00000000a006',
  firmaEkleA: 'c1750000-0000-4000-8000-00000000a007',
  viewerA: 'c1750000-0000-4000-8000-00000000a008',
  yoneticiB: 'c1750000-0000-4000-8000-00000000b001',
  profilsiz: 'c1750000-0000-4000-8000-00000000f001',
}
const P_A1 = 'a1750000-0000-4000-8000-000000000001'
const P_A2 = 'a1750000-0000-4000-8000-000000000002'
const P_ARSIV = 'a1750000-0000-4000-8000-000000000003'
const P_B1 = 'a1750000-0000-4000-8000-0000000000b1'
const CARI_A = '71750000-0000-4000-8000-0000000000a1'
const CARI_A2 = '71750000-0000-4000-8000-0000000000a2'
const CARI_PASIF = '71750000-0000-4000-8000-0000000000a3'
const CARI_B = '71750000-0000-4000-8000-0000000000b1'
const Y1 = '81750000-0000-4000-8000-0000000000a1'
const Y2 = '81750000-0000-4000-8000-0000000000a2'
const Y_A2 = '81750000-0000-4000-8000-0000000000a3'
const Y_B = '81750000-0000-4000-8000-0000000000b1'
const PRJ_A = '91750000-0000-4000-8000-0000000000a1'
const PRJ_B = '91750000-0000-4000-8000-0000000000b1'
const YER_A1 = 'b1750000-0000-4000-8000-0000000000a1'
const YER_A2 = 'b1750000-0000-4000-8000-0000000000a2'
const YER_B = 'b1750000-0000-4000-8000-0000000000b1'
const Q_VITRIN = 'd1750000-0000-4000-8000-0000000000a1'
const YOK = '00000000-0000-4000-8000-000000000999'
const KISISEL = ['Ayse Yetkili', 'ayse.yetkili@example.invalid', '0532 111 22 33', 'Alfa Havalandirma', 'Gercek Urun Adi']

const TOHUM = `
set session_replication_role = replica;
insert into public.tenants (id, name) values ('d3b07384-d113-495f-a558-8c38634e0000', 'varsayilan'), ('${T_A}', 'guncelle-a'), ('${T_B}', 'guncelle-b') on conflict do nothing;
insert into auth.users (id) values ${Object.values(U).map((u) => `('${u}')`).join(', ')} on conflict do nothing;
insert into public.user_profiles (id, tenant_id, role, full_name) values
  ('${U.yoneticiA}', '${T_A}', 'admin', 'Yonetici A'), ('${U.satisA}', '${T_A}', 'sales', 'Satis A'), ('${U.satisA2}', '${T_A}', 'sales', 'Satis A2'),
  ('${U.depoA}', '${T_A}', 'warehouse', 'Depo A'), ('${U.musteriA}', '${T_A}', 'user', 'Musteri A'), ('${U.firmaEkleA}', '${T_A}', 'viewer', 'Firma E A'), ('${U.viewerA}', '${T_A}', 'viewer', 'Viewer A'),
  ('${U.yoneticiB}', '${T_B}', 'admin', 'Yonetici B');
insert into public.tenant_modules (tenant_id, modul) values ('${T_A}', 'satis'), ('${T_A}', 'cari'), ('${T_B}', 'satis'), ('${T_B}', 'cari');
insert into public.tenant_roles (tenant_id, kod, ad, sistem, moduller, eylemler)
select t.id, r.kod, r.kod, true, r.moduller, r.eylemler
  from (values ('${T_A}'::uuid), ('${T_B}'::uuid)) as t(id)
 cross join (values
  ('admin', array['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog']::text[], array['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'firma_ayar']::text[]),
  ('warehouse', array['stok']::text[], array['gor', 'ekle', 'degistir', 'ayar']::text[]),
  ('sales', array['satis', 'cari', 'servis']::text[], array['gor', 'ekle', 'degistir']::text[]),
  ('viewer', '{}'::text[], array['gor']::text[]),
  ('user', '{}'::text[], '{}'::text[])
 ) as r(kod, moduller, eylemler);
insert into public.tenant_roles (id, tenant_id, kod, ad, sistem, moduller, eylemler) values ('${R_EKLE}', '${T_A}', 'firma_ekle', 'Firma ekle', false, '{}', array['gor']::text[]);
insert into public.role_permissions (tenant_id, rol_id, rol_sistem, alan, g, e, d, s) values ('${T_A}', '${R_EKLE}', false, 'teklif', true, true, false, false);
insert into public.kullanici_rol (tenant_id, kullanici_id, rol_id) values ('${T_A}', '${U.firmaEkleA}', '${R_EKLE}');
insert into public.products (id, name, brand, sku, tenant_id, status) values
  ('${P_A1}', 'Gercek Urun Adi A1', 'Marka', 'SKU-A1', '${T_A}', 'active'), ('${P_A2}', 'Gercek Urun Adi A2', 'Marka', 'SKU-A2', '${T_A}', 'active'),
  ('${P_ARSIV}', 'Arsivli Urun', 'Marka', 'SKU-AR', '${T_A}', 'archived'), ('${P_B1}', 'Gercek Urun Adi B1', 'Marka', 'SKU-B1', '${T_B}', 'active');
insert into public.cari (id, tenant_id, kod, unvan, para, fatura_eposta, pasif) values
  ('${CARI_A}', '${T_A}', 'C-0001', 'Alfa Havalandirma AS', 'TRY', 'fatura@example.invalid', false),
  ('${CARI_A2}', '${T_A}', 'C-0002', 'Beta Export Ltd', 'EUR', null, false),
  ('${CARI_PASIF}', '${T_A}', 'C-0003', 'Pasif Cari', 'TRY', null, true),
  ('${CARI_B}', '${T_B}', 'C-0001', 'Baska Kiraci Cari', 'TRY', null, false);
insert into public.cari_yetkili (id, tenant_id, cari_id, ad, unvan, tel, eposta, birincil) values
  ('${Y1}', '${T_A}', '${CARI_A}', 'Ayse Yetkili', 'Satinalma', '0532 111 22 33', 'ayse.yetkili@example.invalid', true),
  ('${Y2}', '${T_A}', '${CARI_A}', 'Veli Yetkili', null, null, null, false),
  ('${Y_A2}', '${T_A}', '${CARI_A2}', 'Baska Cari Yetkilisi', null, null, null, true),
  ('${Y_B}', '${T_B}', '${CARI_B}', 'Baska Yetkili', null, '0532 999 88 77', 'b@example.invalid', true);
insert into public.erp_sayac (tenant_id, tur, son) values ('${T_A}', 'cari', 3), ('${T_B}', 'cari', 1);
insert into public.proje (id, tenant_id, kod, ad) values ('${PRJ_A}', '${T_A}', 'P-0001', 'Proje A'), ('${PRJ_B}', '${T_B}', 'P-0001', 'Proje B');
insert into public.yer (id, tenant_id, kod, ad) values ('${YER_A1}', '${T_A}', 'Y-0001', 'Yer A1'), ('${YER_A2}', '${T_A}', 'Y-0002', 'Yer A2'), ('${YER_B}', '${T_B}', 'Y-0001', 'Yer B');
insert into public.proje_yer (tenant_id, proje_id, yer_id) values ('${T_A}', '${PRJ_A}', '${YER_A1}');
insert into public.venthub_quotes (id, source, status, tenant_id, contact_name, contact_email, contact_phone, user_id) values ('${Q_VITRIN}', 'pdp', 'requested', '${T_A}', 'Vitrin Musteri', 'v@example.invalid', '0500', null);
set session_replication_role = origin;
`

const claims = (sub: string, tenant: string): string => JSON.stringify({ sub, role: 'authenticated', app_metadata: { tenant_id: tenant } })

type PgHata = { kod: string; mesaj: string }
type Nesne = Record<string, unknown>
const KALEM = (extra: Nesne = {}): Nesne => ({ product_id: P_A1, qty: 2, unit_price: 100, tax_rate: 20, ...extra })
const CARI_BASLIK = (extra: Nesne = {}): Nesne => ({ cari_id: CARI_A, ...extra })
const ESKI_BASLIK = (extra: Nesne = {}): Nesne => ({ contact_name: 'Ayse Musteri', contact_email: 'ayse@example.invalid', contact_phone: '0532 000 00 00', ...extra })

/** Bozma yardımcısı: metin bulunamazsa SESSİZ geçmez (sahte "yakalandı" vermesin). */
function boz(sql: string, bul: string | RegExp, yerine: string): string {
  const s = sql.replace(bul, () => yerine)
  if (s === sql) throw new Error(`bozma uygulanmadi: ${String(bul)}`)
  return s
}

function hataSonucu(e: unknown): PgHata {
  const x = e as { code?: string; message?: string }
  return { kod: x.code ?? 'bilinmiyor', mesaj: x.message ?? String(e) }
}

describe('INV-TEKLIF-TASLAK-GUNCELLE-PG-1 · koşum koşulu ve dosya biçimi', () => {
  it('ZORUNLU kipte veritabanı adresi VAR (yokluk "temiz" değil, "ölçülemedi"dir)', () => {
    if (ZORUNLU) expect(URL_, 'VENTHUB_TEST_PG_URL yok — teklif taslak guncelle davranisi OLCULEMEDI').not.toBe('')
  })

  it('girdi dosyaları var; migration damgası 14 hane ve 20261231150000 damgasından büyük; başlık MIGRATION İÇERİR, geri alma betiğini ve geri alma sırasını yazar', () => {
    for (const yol of Object.values(YOL)) expect(fs.existsSync(yol), `${yol} yok`).toBe(true)
    expect(MIG_AD).toMatch(/^\d{14}_/)
    expect(MIG_AD.slice(0, 14) > '20261231150000').toBe(true)
    const m = lf(YOL.mig)
    expect(m).toContain('MIGRATION İÇERİR')
    expect(m).toContain(`scripts/db/geri-alma/${MIG_AD}.geri-al.sql`)
    expect(m.toLowerCase()).toMatch(/geri\p{M}? alma/u)
    expect(m).toMatch(/Dosya 2 → 1b-2 → 1b-1 → 1a/)
    expect(m).toMatch(/^set lock_timeout = '5s';$/m)
    expect(m).not.toMatch(/exception\s+when\s+others/i)
  })

  it('her yeni işlev için revoke ... from public, anon AÇIK yazılı; iç yardımcılar authenticated ve service_role için de kapatılır; iki RPC yalnız authenticated a açılır', () => {
    const m = lf(YOL.mig)
    for (const imza of ['quote_manual_tarih_coz(jsonb, text, text)', 'quote_manual_baslik_dogrula(jsonb, uuid, uuid, text, boolean)', 'quote_manual_kalem_dogrula(jsonb, uuid, text)']) {
      expect(m, imza).toContain(`revoke all on function public.${imza} from public, anon, authenticated, service_role;`)
    }
    for (const imza of ['quote_manual_taslak_olustur(jsonb, jsonb, uuid)', 'quote_manual_taslak_guncelle(uuid, jsonb, jsonb, timestamptz, uuid)']) {
      expect(m, imza).toContain(`revoke all on function public.${imza} from public, anon, service_role;`)
      expect(m, imza).toContain(`grant execute on function public.${imza} to authenticated;`)
    }
  })

  it('kısıtlar NOT VALID eklenir; VALIDATE ayrı (ikinci) işlemdedir, ilk işlemde VALIDATE yok', () => {
    const m = lf(YOL.mig)
    expect(m.match(/not valid;/g)?.length ?? 0).toBeGreaterThanOrEqual(2)
    const ilkCommit = m.indexOf('\ncommit;\n')
    const validate = m.indexOf('validate constraint')
    expect(ilkCommit).toBeGreaterThan(0)
    expect(validate).toBeGreaterThan(ilkCommit)
    expect(m.slice(0, ilkCommit)).not.toMatch(/validate constraint/)
    expect(m.match(/^begin;$/gm)?.length).toBe(2)
    expect(m.match(/^commit;$/gm)?.length).toBe(2)
  })

  it('geri alma betiği: idempotent düşürmeler, dolu satırda durma, eski imza guard ı', () => {
    const g = lf(YOL.geri)
    expect(g).toMatch(/drop function if exists public\.quote_manual_taslak_guncelle/)
    expect(g).toMatch(/drop column if exists teslim_tarihi/)
    expect(g).toContain("errcode = 'P0001'")
    expect(g).toMatch(/eski quote_manual_taslak_olustur\(jsonb, jsonb\) yok/)
    expect(g.toLowerCase()).toMatch(/geri\p{M}? alma/u)
  })
})

describe.skipIf(!URL_)("INV-TEKLIF-TASLAK-GUNCELLE-PG-1 · teklif taslak güncelleme gerçek Postgres'te", () => {
  let yonetim: Client
  let c: Client
  const ON = `vh_golge_tg_${Date.now().toString(36)}_${process.pid}`
  const SABLON = `${ON}_s`
  const AD = `${ON}_a`
  const acilanlar: string[] = []
  const acikClientlar: Client[] = []
  const sablonMd5: Record<string, string> = {}

  const urlDb = (ad: string): string => {
    const u = new URL(URL_)
    u.pathname = `/${ad}`
    return u.toString()
  }

  async function baglan(dbAd: string): Promise<Client> {
    const k = new Client({ connectionString: urlDb(dbAd) })
    await k.connect()
    acikClientlar.push(k)
    return k
  }

  async function klon(etiket: string): Promise<{ k: Client; ad: string }> {
    const ad = `${ON}_${etiket}`
    await yonetim.query(`create database "${ad}" template "${SABLON}"`)
    acilanlar.push(ad)
    return { k: await baglan(ad), ad }
  }

  const sifirla = async (k: Client): Promise<void> => {
    await k.query('reset statement_timeout; reset lock_timeout')
  }

  /** Bir bağlantıya bağlı oturum taklidi ve çağrı yardımcıları. */
  function arac(k: Client) {
    async function olarak<T>(sub: string, tenant: string, f: () => Promise<T>): Promise<T> {
      await k.query('begin')
      try {
        await k.query('set local role authenticated')
        await k.query("select set_config('request.jwt.claims', $1, true)", [claims(sub, tenant)])
        const s = await f()
        await k.query('commit')
        return s
      } catch (e) {
        await k.query('rollback').catch(() => undefined)
        throw e
      }
    }
    async function rolOlarak<T>(rol: 'anon' | 'service_role', f: () => Promise<T>): Promise<T> {
      await k.query('begin')
      try {
        await k.query(`set local role ${rol}`)
        const s = await f()
        await k.query('rollback')
        return s
      } catch (e) {
        await k.query('rollback').catch(() => undefined)
        throw e
      }
    }
    const hata = async (f: () => Promise<unknown>): Promise<PgHata | null> => {
      try {
        await f()
        return null
      } catch (e) {
        return hataSonucu(e)
      }
    }
    /** ESKİ iki parametreli imza. */
    const ac = (sub: string, tenant: string, baslik: unknown, kalemler: unknown = [KALEM()]): Promise<string> =>
      olarak(sub, tenant, async () => (await k.query<{ id: string }>('select public.quote_manual_taslak_olustur($1::jsonb, $2::jsonb) as id', [JSON.stringify(baslik), JSON.stringify(kalemler)])).rows[0]?.id as string)
    /** YENİ üç parametreli imza. */
    const yeni = (sub: string, tenant: string, baslik: unknown, kalemler: unknown = [KALEM()], kimlik: string | null = null): Promise<string> =>
      olarak(sub, tenant, async () => (await k.query<{ id: string }>('select public.quote_manual_taslak_olustur($1::jsonb, $2::jsonb, $3::uuid) as id', [JSON.stringify(baslik), JSON.stringify(kalemler), kimlik])).rows[0]?.id as string)
    /** Teklifin ŞİMDİKİ sürümü (updated_at, mikrosaniye kaybı olmasın diye METİN). Satır yoksa uzak bir tarih: P0002 sürüm kontrolünden önce döner. */
    const surum = async (id: string): Promise<string> =>
      (await k.query<{ s: string }>('select updated_at::text as s from public.venthub_quotes where id = $1', [id])).rows[0]?.s ?? '2000-01-01 00:00:00+00'
    /**
     * Güncelle çağrısı. `beklenen`: undefined = teklifin şimdiki sürümü (ekran yeni okumuş gibi); null = NULL gönder; metin = o sürüm.
     * gun kısayolu teklif kimliğini döner; gunSonuc tam dönüşü ({ teklif_id, surum }).
     */
    const gunSonuc = (sub: string, tenant: string, teklif: string, baslik: unknown, kalemler: unknown = null, beklenen?: string | null): Promise<{ teklif_id: string; surum: string }> =>
      olarak(sub, tenant, async () => {
        const s0 = beklenen === undefined ? await surum(teklif) : beklenen
        return (await k.query<{ r: { teklif_id: string; surum: string } }>('select public.quote_manual_taslak_guncelle($1::uuid, $2::jsonb, $3::jsonb, $4::timestamptz) as r', [teklif, baslik === null ? null : JSON.stringify(baslik), kalemler === null ? null : JSON.stringify(kalemler), s0])).rows[0]?.r as { teklif_id: string; surum: string }
      })
    const gun = async (sub: string, tenant: string, teklif: string, baslik: unknown, kalemler: unknown = null, beklenen?: string | null): Promise<string> =>
      (await gunSonuc(sub, tenant, teklif, baslik, kalemler, beklenen)).teklif_id
    const teklif = async (id: string): Promise<Nesne> =>
      (await k.query<Nesne>("select id, status, source, contact_name, contact_email, contact_phone, trim(currency) as currency, cari_id, yetkili_id, yer_id, teklif_turu, sales_project_id, teslim_tarihi::text as teslim_tarihi, resimleri_gizle, valid_until, total_amount, updated_at from public.venthub_quotes where id = $1", [id])).rows[0] as Nesne
    const kalemler = async (id: string): Promise<Nesne[]> =>
      (await k.query<Nesne>('select id, product_id, product_name, qty, note, unit_price::text as unit_price, trim(currency) as currency, discount_rate::text as discount_rate, tax_rate::text as tax_rate, line_no, group_label, teslim_tarihi::text as teslim_tarihi, line_total::text as line_total, selection_context from public.venthub_quote_items where quote_id = $1 order by line_no', [id])).rows
    return { olarak, rolOlarak, hata, ac, yeni, gun, gunSonuc, surum, teklif, kalemler }
  }

  let H: ReturnType<typeof arac>

  const sayilar = async (k: Client): Promise<number[]> => {
    const r = await Promise.all(['venthub_quotes', 'venthub_quote_items', 'venthub_quote_assignments', 'admin_audit_log'].map(async (t) => (await k.query<{ n: number }>(`select count(*)::int as n from public.${t}`)).rows[0]?.n ?? -1))
    return r
  }
  const iz = async (k: Client, id: string): Promise<Nesne[]> => (await k.query<Nesne>('select action, before, after, comment from public.admin_audit_log where row_pk = $1 order by at, id', [id])).rows
  const md5Govde = async (k: Client, f: string): Promise<string> => (await k.query<{ m: string }>("select md5(replace(prosrc, E'\\r', '')) as m from pg_proc where oid = $1::regprocedure", [f])).rows[0]?.m ?? ''
  const kolonSayisi = async (k: Client): Promise<number> =>
    (await k.query<{ n: number }>("select count(*)::int as n from information_schema.columns where table_schema = 'public' and ((table_name = 'venthub_quotes' and column_name in ('teslim_tarihi', 'resimleri_gizle')) or (table_name = 'venthub_quote_items' and column_name = 'teslim_tarihi'))")).rows[0]?.n ?? -1
  const islevVar = async (k: Client, imza: string): Promise<boolean> => (await k.query<{ r: string | null }>('select to_regprocedure($1)::text as r', [imza])).rows[0]?.r != null

  beforeAll(async () => {
    yonetim = new Client({ connectionString: URL_ })
    await yonetim.connect()
    const kon = await yonetim.query<{ a: string | null; b: string | null; c: boolean }>(
      "select to_regclass('public.tenants')::text as a, to_regclass('public.user_profiles')::text as b, exists (select 1 from pg_namespace where nspname = 'auth') as c",
    )
    if (kon.rows[0].a || kon.rows[0].b || kon.rows[0].c) throw new Error('VENTHUB_TEST_PG_URL gercek bir veritabanina benziyor: hicbir sey yazilmadi')
    await yonetim.query(`create database "${SABLON}"`)
    acilanlar.push(SABLON)
    const kur = new Client({ connectionString: urlDb(SABLON) })
    await kur.connect()
    try {
      await kur.query(lf(YOL.onsoz))
      const surum = Number((await kur.query<{ v: string }>("select current_setting('server_version_num') as v")).rows[0].v)
      if (!Number.isFinite(surum)) throw new Error('sunucu surumu okunamadi (fail-closed)')
      await kur.query(tabanSql(surum))
      await kur.query(AUTH_TAKLIDI)
      await kur.query(TOHUM)
      await kur.query(AG_TAKLIDI)
      for (const f of ['public.quote_manual_taslak_olustur(jsonb, jsonb)', 'public.quote_sorumlu_ata(uuid, uuid)', 'public.quote_items_durum_kilidi()']) sablonMd5[f] = await md5Govde(kur, f)
    } finally {
      await kur.end()
    }
    await yonetim.query(`create database "${AD}" template "${SABLON}"`)
    acilanlar.push(AD)
    c = await baglan(AD)
    await c.query(lf(YOL.mig))
    await sifirla(c)
    H = arac(c)
  }, 300_000)

  afterAll(async () => {
    for (const k of acikClientlar) await k.end().catch(() => undefined)
    for (const ad of acilanlar.reverse()) await yonetim?.query(`drop database if exists "${ad}" with (force)`).catch(() => undefined)
    await yonetim?.end().catch(() => undefined)
  }, 180_000)

  it('geçici veritabanı adı "golge" içerir', () => {
    expect(AD).toContain('golge')
  })

  // ───────────────────────── 1) ŞEMA, KISIT, GRANT MATRİSİ ─────────────────────────
  it('kolonlar: üçü NULL olabilir ve tipleri doğru; kısıtlar doğrulanmış; mevcut (vitrin) satıra dokunulmadı; istemci kolonlara yazamaz', async () => {
    const kol = await c.query<{ table_name: string; column_name: string; data_type: string; is_nullable: string; column_default: string | null }>(
      "select table_name, column_name, data_type, is_nullable, column_default from information_schema.columns where table_schema = 'public' and ((table_name = 'venthub_quotes' and column_name in ('teslim_tarihi', 'resimleri_gizle')) or (table_name = 'venthub_quote_items' and column_name = 'teslim_tarihi')) order by table_name, column_name",
    )
    expect(kol.rows).toEqual([
      { table_name: 'venthub_quote_items', column_name: 'teslim_tarihi', data_type: 'date', is_nullable: 'YES', column_default: null },
      { table_name: 'venthub_quotes', column_name: 'resimleri_gizle', data_type: 'boolean', is_nullable: 'YES', column_default: null },
      { table_name: 'venthub_quotes', column_name: 'teslim_tarihi', data_type: 'date', is_nullable: 'YES', column_default: null },
    ])
    const kis = await c.query<{ conname: string; convalidated: boolean }>(
      "select conname, convalidated from pg_constraint where conname in ('venthub_quotes_teslim_tarihi_ck', 'venthub_quote_items_teslim_tarihi_ck') order by conname",
    )
    expect(kis.rows).toEqual([
      { conname: 'venthub_quote_items_teslim_tarihi_ck', convalidated: true },
      { conname: 'venthub_quotes_teslim_tarihi_ck', convalidated: true },
    ])
    const v = await H.teklif(Q_VITRIN)
    expect([v.teslim_tarihi, v.resimleri_gizle]).toEqual([null, null])
    const g = await c.query<{ n: number }>(
      "select count(*)::int as n from information_schema.column_privileges where table_schema = 'public' and grantee in ('authenticated', 'anon', 'public') and privilege_type in ('INSERT', 'UPDATE') and ((table_name = 'venthub_quotes' and column_name in ('teslim_tarihi', 'resimleri_gizle')) or (table_name = 'venthub_quote_items' and column_name = 'teslim_tarihi'))",
    )
    expect(g.rows[0]?.n).toBe(0)
  })

  it('CHECK kısıtı gerçek: 2000-01-01 öncesi tarih doğrudan yazımda 23514 verir (işlev 22023 ile daha önce yakalar)', async () => {
    const e1 = await H.hata(() => c.query("update public.venthub_quotes set teslim_tarihi = date '1999-12-31' where id = $1", [Q_VITRIN]))
    expect(e1?.kod).toBe('23514')
    const e2 = await H.hata(() => c.query("update public.venthub_quotes set teslim_tarihi = date '2000-01-01' where id = $1", [Q_VITRIN]))
    expect(e2).toBeNull()
    await c.query('update public.venthub_quotes set teslim_tarihi = null where id = $1', [Q_VITRIN])
  })

  it('GRANT MATRİSİ: iki RPC yalnız authenticated a açık; iç yardımcılar HİÇBİR role açık değil; PUBLIC, anon, service_role hiçbirinde EXECUTE almaz; eski imza yetkileri değişmedi', async () => {
    const acik = ['public.quote_manual_taslak_olustur(jsonb, jsonb, uuid)', 'public.quote_manual_taslak_guncelle(uuid, jsonb, jsonb, timestamptz, uuid)']
    const kapali = ['public.quote_manual_baslik_dogrula(jsonb, uuid, uuid, text, boolean)', 'public.quote_manual_kalem_dogrula(jsonb, uuid, text)', 'public.quote_manual_tarih_coz(jsonb, text, text)']
    const eski = 'public.quote_manual_taslak_olustur(jsonb, jsonb)'
    const oku = async (imza: string): Promise<{ anon: boolean; auth: boolean; servis: boolean; pub: boolean }> =>
      (await c.query<{ anon: boolean; auth: boolean; servis: boolean; pub: boolean }>(
        `select has_function_privilege('anon', $1::regprocedure, 'execute') as anon, has_function_privilege('authenticated', $1::regprocedure, 'execute') as auth,
                has_function_privilege('service_role', $1::regprocedure, 'execute') as servis,
                exists (select 1 from pg_proc p, lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = $1::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE') as pub`,
        [imza],
      )).rows[0] as { anon: boolean; auth: boolean; servis: boolean; pub: boolean }
    for (const f of acik) expect(await oku(f), f).toEqual({ anon: false, auth: true, servis: false, pub: false })
    for (const f of kapali) expect(await oku(f), f).toEqual({ anon: false, auth: false, servis: false, pub: false })
    expect(await oku(eski)).toEqual({ anon: false, auth: true, servis: false, pub: false })
    // Tüm yeni işlevler SECURITY DEFINER (tarih çözücü hariç: saf, INVOKER) ve search_path boş.
    const kip = await c.query<{ proname: string; secdef: boolean; cfg: string[] | null }>(
      "select proname, prosecdef as secdef, proconfig as cfg from pg_proc where pronamespace = 'public'::regnamespace and proname in ('quote_manual_taslak_guncelle', 'quote_manual_baslik_dogrula', 'quote_manual_kalem_dogrula', 'quote_manual_tarih_coz') order by proname",
    )
    expect(kip.rows.map((r) => [r.proname, r.secdef])).toEqual([['quote_manual_baslik_dogrula', true], ['quote_manual_kalem_dogrula', true], ['quote_manual_tarih_coz', false], ['quote_manual_taslak_guncelle', true]])
    for (const r of kip.rows) expect(r.cfg?.join(','), r.proname).toContain('search_path=""')
  })

  it('istemci rolleri işlevleri DOĞRUDAN çağıramaz: anon ve service_role iki RPC için, authenticated iç yardımcılar için permission denied', async () => {
    const cagrilar: Array<[string, () => Promise<unknown>]> = [
      ['anon olustur3', () => H.rolOlarak('anon', () => c.query("select public.quote_manual_taslak_olustur('{}'::jsonb, '[]'::jsonb, null::uuid)"))],
      ['anon guncelle', () => H.rolOlarak('anon', () => c.query("select public.quote_manual_taslak_guncelle($1::uuid, '{}'::jsonb, null::jsonb, null::timestamptz)", [YOK]))],
      ['servis olustur3', () => H.rolOlarak('service_role', () => c.query("select public.quote_manual_taslak_olustur('{}'::jsonb, '[]'::jsonb, null::uuid)"))],
      ['servis guncelle', () => H.rolOlarak('service_role', () => c.query("select public.quote_manual_taslak_guncelle($1::uuid, '{}'::jsonb, null::jsonb, null::timestamptz)", [YOK]))],
      ['auth baslik', () => H.olarak(U.yoneticiA, T_A, () => c.query("select public.quote_manual_baslik_dogrula('{}'::jsonb, $1::uuid, $2::uuid, 'x', true)", [T_A, U.yoneticiA]))],
      ['auth kalem', () => H.olarak(U.yoneticiA, T_A, () => c.query("select public.quote_manual_kalem_dogrula('[]'::jsonb, $1::uuid, 'x')", [T_A]))],
      ['auth tarih', () => H.olarak(U.yoneticiA, T_A, () => c.query("select public.quote_manual_tarih_coz('\"2027-01-01\"'::jsonb, 'a', 'x')"))],
    ]
    for (const [ad, f] of cagrilar) {
      const h = await H.hata(f)
      expect(h?.kod, ad).toBe('42501')
      expect(h?.mesaj, ad).toMatch(/permission denied|izin/i)
    }
  })

  it('firma_ayar alan teklif keyfi jsonb kabul eder: firma varsayılanı (resim gizle) için DB değişikliği GEREKMEZ (yeni tablo yok)', async () => {
    const h = await H.hata(() => c.query("insert into public.firma_ayar (tenant_id, alan, deger) values ($1, 'teklif', '{\"resim_gizle\": true}'::jsonb)", [T_A]))
    expect(h).toBeNull()
    await c.query("delete from public.firma_ayar where tenant_id = $1 and alan = 'teklif'", [T_A])
  })

  // ───────────────────────── 2) AŞIRI YÜKLEME: ESKİ İMZA YAŞAR, YENİSİ ÇALIŞIR ─────────────────────────
  it('eski iki parametreli imza belirsizlik vermeden çalışır (konumsal ve adlandırılmış); üç parametreli imza da çalışır; eski gövde DEĞİŞMEDİ', async () => {
    const id = await H.ac(U.satisA, T_A, ESKI_BASLIK())
    expect(id).toMatch(/^[0-9a-f-]{36}$/)
    const adli = await H.olarak(U.satisA, T_A, async () => (await c.query<{ id: string }>('select public.quote_manual_taslak_olustur(p_baslik := $1::jsonb, p_kalemler := $2::jsonb) as id', [JSON.stringify(ESKI_BASLIK()), JSON.stringify([KALEM()])])).rows[0]?.id)
    expect(adli).toMatch(/^[0-9a-f-]{36}$/)
    const adli3 = await H.olarak(U.satisA, T_A, async () => (await c.query<{ id: string }>('select public.quote_manual_taslak_olustur(p_baslik := $1::jsonb, p_kalemler := $2::jsonb, p_istek_kimligi := null) as id', [JSON.stringify(ESKI_BASLIK()), JSON.stringify([KALEM()])])).rows[0]?.id)
    expect(adli3).toMatch(/^[0-9a-f-]{36}$/)
    expect(await H.yeni(U.satisA, T_A, ESKI_BASLIK(), [KALEM()], 'a1750000-0000-4000-8000-0000000000f1')).toMatch(/^[0-9a-f-]{36}$/)
    expect(await md5Govde(c, 'public.quote_manual_taslak_olustur(jsonb, jsonb)')).toBe(sablonMd5['public.quote_manual_taslak_olustur(jsonb, jsonb)'])
    const eski = await H.teklif(id)
    expect([eski.teslim_tarihi, eski.resimleri_gizle]).toEqual([null, null])
  })

  it('NEDEN varsayılan yok: üçüncü parametreye `default null` konsaydı iki parametreli çağrı BELİRSİZ olurdu (42725)', async () => {
    const { k } = await klon('belirsiz')
    await k.query('create function public.olcum_f(a jsonb, b jsonb) returns int language sql as $$ select 1 $$')
    await k.query('create function public.olcum_f(a jsonb, b jsonb, c uuid default null) returns int language sql as $$ select 3 $$')
    const h = await hataSonucuDe(() => k.query("select public.olcum_f('{}'::jsonb, '{}'::jsonb)"))
    expect(h?.kod).toBe('42725')
    expect(h?.mesaj).toMatch(/not unique|benzersiz/i)
    // varsayılansız üçüncü parametre: iki argüman eski imzaya, üç argüman yeniye gider
    await k.query('drop function public.olcum_f(jsonb, jsonb, uuid)')
    await k.query('create function public.olcum_f(a jsonb, b jsonb, c uuid) returns int language sql as $$ select 3 $$')
    expect((await k.query<{ v: number }>("select public.olcum_f('{}'::jsonb, '{}'::jsonb) as v")).rows[0]?.v).toBe(1)
    expect((await k.query<{ v: number }>("select public.olcum_f('{}'::jsonb, '{}'::jsonb, null::uuid) as v")).rows[0]?.v).toBe(3)
  })

  async function hataSonucuDe(f: () => Promise<unknown>): Promise<PgHata | null> {
    try {
      await f()
      return null
    } catch (e) {
      return hataSonucu(e)
    }
  }

  it('yeni imza: cari yolu yeni alanlarla yazar (teslim_tarihi, resimleri_gizle, group_label, kalem teslim_tarihi); denetim satırı eski biçimde ve kişisel veri taşımaz', async () => {
    const id = await H.yeni(
      U.satisA,
      T_A,
      CARI_BASLIK({ teslim_tarihi: '2027-02-15', resimleri_gizle: true, teklif_turu: 'servis', gecerlilik_gun: 45 }),
      [KALEM({ group_label: '  Bolum A  ', teslim_tarihi: '2027-03-01' }), KALEM({ product_id: P_A2, qty: 1, unit_price: 50, group_label: '' })],
    )
    const q = await H.teklif(id)
    expect(q).toMatchObject({ teslim_tarihi: '2027-02-15', resimleri_gizle: true, teklif_turu: 'servis', status: 'draft', source: 'manual', cari_id: CARI_A, yetkili_id: Y1, currency: 'TRY' })
    const k = await H.kalemler(id)
    expect(k.map((r) => [r.line_no, r.group_label, r.teslim_tarihi, r.product_name])).toEqual([[1, 'Bolum A', '2027-03-01', 'Gercek Urun Adi A1'], [2, null, null, 'Gercek Urun Adi A2']])
    const s = await c.query<{ gun: number }>('select round(extract(epoch from (valid_until - created_at)) / 86400)::int as gun from public.venthub_quotes where id = $1', [id])
    expect(s.rows[0]?.gun).toBe(45)
    const a = await iz(c, id)
    expect(a).toHaveLength(1)
    expect(a[0]).toMatchObject({ action: 'quote_manual_create', after: { kalem_sayisi: 2, source: 'manual', para: 'TRY', sorumlu_yazildi: true, cari_baglandi: true, teklif_turu: 'servis' } })
    for (const x of KISISEL) expect(JSON.stringify(a)).not.toContain(x)
  })

  it('yeni imza: eski yol (cari_id yok) da yeni alanları yazar; geçerlilik NULL kalır', async () => {
    const id = await H.yeni(U.satisA, T_A, ESKI_BASLIK({ teslim_tarihi: '2027-06-01', resimleri_gizle: false }), [KALEM({ teslim_tarihi: '2027-07-01' })])
    const q = await H.teklif(id)
    expect(q).toMatchObject({ teslim_tarihi: '2027-06-01', resimleri_gizle: false, cari_id: null, teklif_turu: 'satis', valid_until: null })
    expect((await H.kalemler(id))[0]).toMatchObject({ teslim_tarihi: '2027-07-01', group_label: null })
  })

  it('yeni alan doğrulamaları: geçersiz tarih / tip / uzun etiket 22023 ve hiçbir satır kalmaz', async () => {
    const once = await sayilar(c)
    const kotu: Array<[string, Nesne, Nesne[]]> = [
      ['takvim disi gun', CARI_BASLIK({ teslim_tarihi: '2027-02-30' }), [KALEM()]],
      ['2000 oncesi', CARI_BASLIK({ teslim_tarihi: '1999-12-31' }), [KALEM()]],
      ['tarih metni degil', CARI_BASLIK({ teslim_tarihi: 20270101 }), [KALEM()]],
      ['tarih bicimi', CARI_BASLIK({ teslim_tarihi: '01.01.2027' }), [KALEM()]],
      ['resim gizle metin', CARI_BASLIK({ resimleri_gizle: 'evet' }), [KALEM()]],
      ['resim gizle sayi', ESKI_BASLIK({ resimleri_gizle: 1 }), [KALEM()]],
      ['kalem tarihi bozuk', CARI_BASLIK(), [KALEM({ teslim_tarihi: '2027-13-01' })]],
      ['etiket metin degil', CARI_BASLIK(), [KALEM({ group_label: 5 })]],
      ['etiket 101', CARI_BASLIK(), [KALEM({ group_label: 'x'.repeat(101) })]],
      ['etiket denetim karakteri', CARI_BASLIK(), [KALEM({ group_label: 'Bolum\u0007A' })]],
    ]
    for (const [ad, b, k] of kotu) expect((await H.hata(() => H.yeni(U.satisA, T_A, b, k)))?.kod, ad).toBe('22023')
    expect(await sayilar(c)).toEqual(once)
    expect(await H.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM({ group_label: 'x'.repeat(100) })])).toMatch(/^[0-9a-f-]{36}$/)
  })

  // ───────────────────────── 3) DİFERANSİYEL EŞLİK: ESKİ İMZA ≡ YENİ İMZA ─────────────────────────
  it('DİFERANSİYEL: aynı girdiler eski ve yeni imzada aynı satırları, aynı hata kodunu ve aynı iletiyi verir (30+ girdi)', async () => {
    const durum = async (id: string): Promise<Nesne> => {
      const q = (await c.query<Nesne>("select source, status, user_id, contact_name, contact_email, contact_phone, trim(currency) as currency, cari_id, yetkili_id, yer_id, teklif_turu, sales_project_id, teslim_tarihi::text as teslim_tarihi, resimleri_gizle, (valid_until is not null) as gecerli_var, round(extract(epoch from (valid_until - created_at)) / 86400)::int as gecerli_gun from public.venthub_quotes where id = $1", [id])).rows[0]
      const k = (await c.query<Nesne>('select product_id, product_name, qty, note, unit_price::text as unit_price, trim(currency) as currency, discount_rate::text as discount_rate, tax_rate::text as tax_rate, line_no, group_label, teslim_tarihi::text as teslim_tarihi, line_total::text as line_total from public.venthub_quote_items where quote_id = $1 order by line_no', [id])).rows
      const s = (await c.query<Nesne>('select user_id, atayan from public.venthub_quote_assignments where quote_id = $1', [id])).rows
      const a = (await c.query<Nesne>("select after from public.admin_audit_log where row_pk = $1 and action = 'quote_manual_create'", [id])).rows
      return { q, k, s, a }
    }
    const cok = Array.from({ length: 51 }, () => KALEM())
    const vaka: Array<[string, unknown, unknown, string?]> = [
      ['eski yol tam', ESKI_BASLIK(), [KALEM(), KALEM({ product_id: P_A2, qty: 3, unit_price: 12.5, note: '  not  ' })]],
      ['eski yol para EUR', ESKI_BASLIK({ currency: 'EUR' }), [KALEM()]],
      ['eski yol para GBP', ESKI_BASLIK({ currency: 'GBP' }), [KALEM()]],
      ['eski yol para kucuk harf', ESKI_BASLIK({ currency: 'try' }), [KALEM()]],
      ['eski yol ad yok', { contact_email: 'a@b.co', contact_phone: '1' }, [KALEM()]],
      ['eski yol eposta bozuk', ESKI_BASLIK({ contact_email: 'bozuk' }), [KALEM()]],
      ['eski yol tel 41', ESKI_BASLIK({ contact_phone: '1'.repeat(41) }), [KALEM()]],
      ['eski yol sorumlu yok sayilir', ESKI_BASLIK({ sorumlu_id: U.satisA2 }), [KALEM()]],
      ['cari minimal', CARI_BASLIK(), [KALEM()]],
      ['cari tam', CARI_BASLIK({ yetkili_id: Y2, proje_id: PRJ_A, yer_id: YER_A1, teklif_turu: 'bakim', gecerlilik_gun: 10, currency: 'USD' }), [KALEM(), KALEM({ product_id: P_A2, unit_price: null })]],
      ['cari yonetici sorumlu', CARI_BASLIK({ sorumlu_id: U.satisA2 }), [KALEM()], 'yonetici'],
      ['cari satis baskasini secer', CARI_BASLIK({ sorumlu_id: U.satisA2 }), [KALEM()]],
      ['cari contact yok sayilir', CARI_BASLIK({ contact_name: 'Sahte', contact_email: 'sahte@x.co' }), [KALEM()]],
      ['cari bulunamadi', CARI_BASLIK({ cari_id: YOK }), [KALEM()]],
      ['cari baska kiraci', CARI_BASLIK({ cari_id: CARI_B }), [KALEM()]],
      ['cari pasif', CARI_BASLIK({ cari_id: CARI_PASIF }), [KALEM()]],
      ['cari uuid degil', CARI_BASLIK({ cari_id: 'abc' }), [KALEM()]],
      ['yetkili baska cari', CARI_BASLIK({ yetkili_id: Y_A2 }), [KALEM()]],
      ['proje baska kiraci', CARI_BASLIK({ proje_id: PRJ_B }), [KALEM()]],
      ['yer projeye ait degil', CARI_BASLIK({ proje_id: PRJ_A, yer_id: YER_A2 }), [KALEM()]],
      ['tur gecersiz', CARI_BASLIK({ teklif_turu: 'x' }), [KALEM()]],
      ['gun 0', CARI_BASLIK({ gecerlilik_gun: 0 }), [KALEM()]],
      ['gun 366', CARI_BASLIK({ gecerlilik_gun: 366 }), [KALEM()]],
      ['gun 1.5', CARI_BASLIK({ gecerlilik_gun: 1.5 }), [KALEM()]],
      ['cari para GBP', CARI_BASLIK({ currency: 'GBP' }), [KALEM()]],
      ['qty 0', CARI_BASLIK(), [KALEM({ qty: 0 })]],
      ['qty 10000', CARI_BASLIK(), [KALEM({ qty: 10000 })]],
      ['qty 1.5', CARI_BASLIK(), [KALEM({ qty: 1.5 })]],
      ['fiyat eksi', CARI_BASLIK(), [KALEM({ unit_price: -1 })]],
      ['fiyat 3 ondalik', CARI_BASLIK(), [KALEM({ unit_price: 1.234 })]],
      ['kdv 101', CARI_BASLIK(), [KALEM({ tax_rate: 101 })]],
      ['iskonto 5', CARI_BASLIK(), [KALEM({ discount_rate: 5 })]],
      ['not bosluk', CARI_BASLIK(), [KALEM({ note: '   ' })]],
      ['not 501', CARI_BASLIK(), [KALEM({ note: 'x'.repeat(501) })]],
      ['kalem 0', CARI_BASLIK(), []],
      ['kalem 51', CARI_BASLIK(), cok],
      ['urun baska kiraci', CARI_BASLIK(), [KALEM({ product_id: P_B1 })]],
      ['urun arsivli', CARI_BASLIK(), [KALEM({ product_id: P_ARSIV })]],
      ['urun uuid degil', CARI_BASLIK(), [KALEM({ product_id: 'x' })]],
      ['toplam siniri', CARI_BASLIK(), [KALEM({ qty: 9999, unit_price: 9999999999 })]],
      ['kalemler dizi degil', CARI_BASLIK(), { a: 1 }],
      ['baslik dizi', [], [KALEM()]],
    ]
    let karsilastirilan = 0
    for (const [ad, baslik, kalemler, kim] of vaka) {
      const sub = kim === 'yonetici' ? U.yoneticiA : U.satisA
      const eski = await H.hata(() => H.ac(sub, T_A, baslik, kalemler))
      const yeni = await H.hata(() => H.yeni(sub, T_A, baslik, kalemler))
      expect(yeni === null, `${ad}: biri hata verdi, digeri vermedi (${JSON.stringify(eski)} / ${JSON.stringify(yeni)})`).toBe(eski === null)
      if (eski !== null && yeni !== null) {
        expect(yeni, ad).toEqual(eski)
        karsilastirilan += 1
      }
    }
    expect(karsilastirilan).toBeGreaterThan(25)
    // başarılı girdilerde satır içeriği de eşit (id ve zaman damgası hariç)
    for (const [ad, baslik, kalemler, kim] of vaka) {
      const sub = kim === 'yonetici' ? U.yoneticiA : U.satisA
      if ((await H.hata(() => H.ac(sub, T_A, baslik, kalemler))) !== null) continue
      const e = await H.ac(sub, T_A, baslik, kalemler)
      const y = await H.yeni(sub, T_A, baslik, kalemler)
      expect(await durum(y), ad).toEqual(await durum(e))
    }
    // yetki kapıları aynı: yetkisizler iki imzada da 42501
    for (const sub of [U.depoA, U.musteriA, U.viewerA, U.profilsiz]) {
      expect((await H.hata(() => H.ac(sub, T_A, CARI_BASLIK())))?.kod).toBe('42501')
      expect((await H.hata(() => H.yeni(sub, T_A, CARI_BASLIK())))?.kod).toBe('42501')
    }
  })

  // ───────────────────────── 4) GÜNCELLE ─────────────────────────
  it('güncelle: başlık + kalemler SIRAYA GÖRE YERİNDE güncellenir (aynı sıradaki satırın kimliği korunur, fazlası silinir, eksiği eklenir); denetim satırı yalnız alan adları', async () => {
    const id = await H.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM({ qty: 2 }), KALEM({ product_id: P_A2, qty: 1, unit_price: 50 }), KALEM({ qty: 3, unit_price: 10 })])
    const once = await H.kalemler(id)
    expect(once).toHaveLength(3)
    const r = await H.gun(
      U.satisA, T_A, id,
      { teslim_tarihi: '2027-03-01', resimleri_gizle: true, teklif_turu: 'servis', gecerlilik_gun: 60, proje_id: PRJ_A, yer_id: YER_A1, yetkili_id: Y2 },
      [KALEM({ qty: 7, group_label: 'Bolum 1', teslim_tarihi: '2027-04-01' }), KALEM({ product_id: P_A2, qty: 4, unit_price: 55.5, note: 'yeni not' })],
    )
    expect(r).toBe(id)
    const q = await H.teklif(id)
    expect(q).toMatchObject({ teslim_tarihi: '2027-03-01', resimleri_gizle: true, teklif_turu: 'servis', sales_project_id: PRJ_A, yer_id: YER_A1, yetkili_id: Y2, status: 'draft', cari_id: CARI_A, contact_name: 'Veli Yetkili' })
    const gunFarki = await c.query<{ g: number }>('select round(extract(epoch from (valid_until - now())) / 86400)::int as g from public.venthub_quotes where id = $1', [id])
    expect(gunFarki.rows[0]?.g).toBe(60)
    const sonra = await H.kalemler(id)
    expect(sonra).toHaveLength(2)
    expect(sonra.map((x) => x.id)).toEqual([once[0]?.id, once[1]?.id])
    expect(sonra[0]).toMatchObject({ qty: 7, group_label: 'Bolum 1', teslim_tarihi: '2027-04-01', unit_price: '100.00', line_no: 1 })
    expect(sonra[1]).toMatchObject({ qty: 4, unit_price: '55.50', note: 'yeni not', product_name: 'Gercek Urun Adi A2', line_no: 2 })
    const kalan = await c.query<{ n: number }>('select count(*)::int as n from public.venthub_quote_items where id = $1', [once[2]?.id])
    expect(kalan.rows[0]?.n).toBe(0)
    // büyütme: ilk iki satırın kimliği yine korunur, iki yeni satır eklenir
    await H.gun(U.satisA, T_A, id, null, [KALEM(), KALEM({ product_id: P_A2 }), KALEM({ qty: 5 }), KALEM({ qty: 6 })])
    const buyuk = await H.kalemler(id)
    expect(buyuk.map((x) => x.id).slice(0, 2)).toEqual([once[0]?.id, once[1]?.id])
    expect(buyuk.map((x) => x.line_no)).toEqual([1, 2, 3, 4])
    // denetim
    const a = (await iz(c, id)).filter((x) => x.action === 'quote_manual_update')
    expect(a).toHaveLength(2)
    expect(a[0]).toMatchObject({ before: { kalem_sayisi: 3 }, after: { kalem_sayisi: 2, kalem_gonderildi: true } })
    const alanlar = (a[0]?.after as { degisen_alanlar: string[] }).degisen_alanlar
    expect([...alanlar].sort()).toEqual(['gecerlilik', 'kalemler', 'proje_id', 'resimleri_gizle', 'teklif_turu', 'teslim_tarihi', 'yer_id', 'yetkili_id', 'iletisim'].sort())
    for (const x of [...KISISEL, 'Veli Yetkili', '55.5', '2027-03-01', id]) expect(JSON.stringify(a.map((y) => [y.before, y.after]))).not.toContain(x)
  })

  it('güncelle: yalnız başlık (kalemler null) kalemleri değiştirmez; yalnız kalemler başlığı değiştirmez; null değer alanı temizler; yetkili_id ANAHTARI gönderilince (null dahil) birincil yetkili yeniden çözülür, gönderilmezse dokunulmaz', async () => {
    const id = await H.yeni(U.satisA, T_A, CARI_BASLIK({ yetkili_id: Y2, teslim_tarihi: '2027-05-05', resimleri_gizle: true }), [KALEM({ group_label: 'G' })])
    const k0 = await H.kalemler(id)
    await H.gun(U.satisA, T_A, id, { teslim_tarihi: null, resimleri_gizle: null })
    expect(await H.teklif(id)).toMatchObject({ teslim_tarihi: null, resimleri_gizle: null, yetkili_id: Y2 })
    expect(await H.kalemler(id)).toEqual(k0)
    await H.gun(U.satisA, T_A, id, { teslim_tarihi: '2027-08-08' })
    await H.gun(U.satisA, T_A, id, null, [KALEM({ qty: 9 })])
    expect(await H.teklif(id)).toMatchObject({ teslim_tarihi: '2027-08-08', yetkili_id: Y2 })
    await H.gun(U.satisA, T_A, id, { yetkili_id: null })
    expect((await H.teklif(id)).yetkili_id).toBe(Y1)
  })

  /**
   * Koşullu çözümleme ölçümü (müdür B2 / güvenlik 1): başlık iletişimi ve yetkili YALNIZ cari_id / yetkili_id (eski yolda contact_*) gönderilince yeniden çözülür.
   * İhlal listesi döner (boşsa davranış doğru); gerçek migration ve BOZULMUŞ kopya aynı ölçümle sınanır.
   */
  async function kosulluOlc(k: Client): Promise<string[]> {
    const ihlal: string[] = []
    const Hk = arac(k)
    const yetkiliEkle = async (ad: string, eposta: string): Promise<string> =>
      (await k.query<{ id: string }>("insert into public.cari_yetkili (id, tenant_id, cari_id, ad, unvan, tel, eposta, birincil) values (gen_random_uuid(), $1, $2, $3, null, '0533 000 00 01', $4, false) returning id", [T_A, CARI_A, ad, eposta])).rows[0]?.id as string

    // (a) yetkili silindi (FK set null: yetkili_id NULL) + yalnız kalem güncelle → contact_* ve yetkili_id DEĞİŞMEZ (birincil yetkiliye sessizce kaymaz)
    const ya = await yetkiliEkle('Gecici Yetkili A', 'gecici-a@example.invalid')
    const a = await Hk.yeni(U.satisA, T_A, CARI_BASLIK({ yetkili_id: ya }), [KALEM()])
    const a0 = await Hk.teklif(a)
    await k.query('delete from public.cari_yetkili where id = $1', [ya])
    const ha = await Hk.hata(() => Hk.gun(U.satisA, T_A, a, null, [KALEM({ qty: 4 })]))
    const a1 = await Hk.teklif(a)
    if (ha !== null) ihlal.push(`(a) yetkili silindi + yalniz kalem: hata ${ha.kod}`)
    if (a1.yetkili_id !== null) ihlal.push(`(a) yetkili_id degisti: ${String(a1.yetkili_id)}`)
    if (a1.contact_name !== a0.contact_name || a1.contact_email !== a0.contact_email || a1.contact_phone !== a0.contact_phone) ihlal.push('(a) contact_* yeniden turetildi')

    // (b) yetkilinin e-postası değişti + yalnız kalem → contact_email DEĞİŞMEZ
    const yb = await yetkiliEkle('Gecici Yetkili B', 'gecici-b@example.invalid')
    const b = await Hk.yeni(U.satisA, T_A, CARI_BASLIK({ yetkili_id: yb }), [KALEM()])
    await k.query("update public.cari_yetkili set eposta = 'degisti-b@example.invalid' where id = $1", [yb])
    const hb = await Hk.hata(() => Hk.gun(U.satisA, T_A, b, null, [KALEM({ qty: 4 })]))
    const b1 = await Hk.teklif(b)
    if (hb !== null) ihlal.push(`(b) hata ${hb.kod}`)
    if (b1.contact_email !== 'gecici-b@example.invalid') ihlal.push(`(b) contact_email yeniden turetildi: ${String(b1.contact_email)}`)
    // pozitif kontrol: yetkili_id GÖNDERİLİNCE çözüm yenilenir (koşul hep-kapalı olmasın)
    await Hk.gun(U.satisA, T_A, b, { yetkili_id: yb })
    if ((await Hk.teklif(b)).contact_email !== 'degisti-b@example.invalid') ihlal.push('(b) pozitif kontrol: yetkili_id gonderilince iletisim yenilenmedi')

    // (c) cari pasif + yalnız teslim_tarihi (ve para birimi) → geçer; (d) cari pasif + yetkili_id / cari_id gönder → 22023 "cari pasif"
    const c0 = await Hk.yeni(U.satisA, T_A, CARI_BASLIK({ cari_id: CARI_A2 }), [KALEM()])
    await k.query('update public.cari set pasif = true where id = $1', [CARI_A2])
    try {
      const hc = await Hk.hata(() => Hk.gun(U.satisA, T_A, c0, { teslim_tarihi: '2027-06-01', currency: 'USD' }))
      if (hc !== null) ihlal.push(`(c) pasif cari + yalniz teslim_tarihi/currency reddedildi: ${hc.kod}`)
      else if ((await Hk.teklif(c0)).teslim_tarihi !== '2027-06-01') ihlal.push('(c) teslim_tarihi yazilmadi')
      for (const govde of [{ yetkili_id: Y_A2 }, { cari_id: CARI_A2 }]) {
        const hd = await Hk.hata(() => Hk.gun(U.satisA, T_A, c0, govde))
        if (hd?.kod !== '22023' || !/cari pasif/.test(hd.mesaj)) ihlal.push(`(d) pasif cari + ${Object.keys(govde)[0] ?? '?'}: beklenen 22023 'cari pasif', gelen ${hd?.kod ?? 'basarili'}`)
      }
    } finally {
      await k.query('update public.cari set pasif = false where id = $1', [CARI_A2])
    }

    // (e) eski yol: contact_* yalnız gönderilince doğrulanır; gönderilmezse (yalnız teslim) mevcut iletişim aynen kalır
    const e = await Hk.ac(U.satisA, T_A, ESKI_BASLIK())
    const e0 = await Hk.teklif(e)
    await Hk.gun(U.satisA, T_A, e, { teslim_tarihi: '2027-06-02' })
    const e1 = await Hk.teklif(e)
    if (e1.contact_name !== e0.contact_name || e1.contact_email !== e0.contact_email || e1.contact_phone !== e0.contact_phone) ihlal.push('(e) eski yol: yalniz teslim_tarihi iletisimi degistirdi')
    return ihlal
  }

  it('güncelle KOŞULLU ÇÖZÜMLEME: (a) silinen yetkili + yalnız kalem → contact_* ve yetkili_id değişmez; (b) değişen yetkili e-postası yalnız kalemde yansımaz; (c) pasif cari + yalnız teslim geçer; (d) pasif cari + yetkili_id/cari_id 22023', async () => {
    expect(await kosulluOlc(c)).toEqual([])
  })

  it('güncelle DEĞİŞİKLİK YOK: aynı başlık ya da aynı kalem listesi updated_at ilerletmez ve denetim satırı yazmaz; gerçek değişiklik ikisini de yapar; currency/gecerlilik_gun null = dokunma', async () => {
    const id = await H.yeni(U.satisA, T_A, CARI_BASLIK({ currency: 'USD', teslim_tarihi: '2027-06-06' }), [KALEM({ qty: 2 }), KALEM({ product_id: P_A2, qty: 1, unit_price: 50 })])
    const denetim = async (): Promise<number> => (await iz(c, id)).filter((x) => x.action === 'quote_manual_update').length
    const once = await H.teklif(id)
    const kal0 = await H.kalemler(id)
    const sayi0 = await denetim()
    expect(sayi0).toBe(0)
    // aynı başlık değeri; aynı kalem listesi; ikisi birden; null = dokunma (currency, gecerlilik_gun)
    for (const [ad, b, k] of [
      ['ayni teslim', { teslim_tarihi: '2027-06-06' }, null],
      ['ayni kalemler', null, [KALEM({ qty: 2 }), KALEM({ product_id: P_A2, qty: 1, unit_price: 50 })]],
      ['ayni ikisi', { teslim_tarihi: '2027-06-06', currency: 'USD' }, [KALEM({ qty: 2 }), KALEM({ product_id: P_A2, qty: 1, unit_price: 50 })]],
      ['null para/gecerlilik', { currency: null, gecerlilik_gun: null }, null],
      ['ayni cari ve yetkili anahtari', { cari_id: CARI_A }, null],
    ] as const) {
      expect(await H.gun(U.satisA, T_A, id, b, k), ad).toBe(id)
      expect(await H.teklif(id), ad).toEqual(once)
      expect(await H.kalemler(id), ad).toEqual(kal0)
      expect(await denetim(), ad).toBe(sayi0)
    }
    // gerçek değişiklik: updated_at ilerler, denetim satırı düşer (currency alanı tutarsız: yalnız para birimi adı)
    await H.gun(U.satisA, T_A, id, { currency: 'EUR' })
    const sonra = await H.teklif(id)
    expect(sonra.updated_at).not.toEqual(once.updated_at)
    const a = (await iz(c, id)).filter((x) => x.action === 'quote_manual_update')
    expect(a).toHaveLength(1)
    expect(a[0]).toMatchObject({ before: { kalem_sayisi: 2, currency: 'USD' }, after: { kalem_sayisi: 2, kalem_gonderildi: false, currency: 'EUR', degisen_alanlar: ['currency'] } })
    // tek kalemde adet değişir → değişiklik sayılır
    await H.gun(U.satisA, T_A, id, null, [KALEM({ qty: 3 }), KALEM({ product_id: P_A2, qty: 1, unit_price: 50 })])
    expect(await denetim()).toBe(2)
  })

  it('güncelle: kalem satırında ÜRÜN değişirse kalem valid_until da sıfırlanır (selection_context ile aynı kural); ürün aynıysa korunur; denetim satırı tutar taşımaz', async () => {
    const id = await H.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM(), KALEM({ product_id: P_A2, qty: 1, unit_price: 50 })])
    await c.query("update public.venthub_quote_items set valid_until = now() + interval '10 days' where quote_id = $1", [id])
    await H.gun(U.satisA, T_A, id, null, [KALEM({ qty: 5 }), KALEM({ product_id: P_A1, qty: 1, unit_price: 50 })])
    const r = await c.query<{ line_no: number; gecerli: boolean }>('select line_no, valid_until is not null as gecerli from public.venthub_quote_items where quote_id = $1 order by line_no', [id])
    expect(r.rows).toEqual([{ line_no: 1, gecerli: true }, { line_no: 2, gecerli: false }])
    const a = (await iz(c, id)).filter((x) => x.action === 'quote_manual_update')
    expect(JSON.stringify(a.map((x) => [x.before, x.after]))).not.toMatch(/unit_price|tutar|total/i)
  })

  it('güncelle: para birimi değişince kalemlerin para birimi AYNI işlemde eşitlenir (kalem gönderilmese de); sonradan yayım para birimi farkı nedeniyle reddedilmez', async () => {
    const id = await H.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM(), KALEM({ product_id: P_A2 })])
    await H.gun(U.satisA, T_A, id, { currency: 'EUR' })
    expect((await H.kalemler(id)).map((x) => x.currency)).toEqual(['EUR', 'EUR'])
    expect((await H.teklif(id)).currency).toBe('EUR')
    await H.olarak(U.yoneticiA, T_A, () => c.query("select public.admin_publish_quote($1::uuid, now() + interval '30 days', 'EUR')", [id]))
    expect((await H.teklif(id)).status).toBe('quoted')
  })

  it('güncelle: eski yol teklifi contact_* ve para birimini günceller; cari yolu alanları reddedilir; cari yolunda contact_* reddedilir; cari ve sorumlu DEĞİŞTİRİLEMEZ', async () => {
    const eski = await H.ac(U.satisA, T_A, ESKI_BASLIK())
    await H.gun(U.satisA, T_A, eski, { contact_name: 'Yeni Ad', contact_email: 'yeni@example.invalid', contact_phone: '0555 000 00 00', currency: 'USD', teslim_tarihi: '2027-09-09' })
    expect(await H.teklif(eski)).toMatchObject({ contact_name: 'Yeni Ad', contact_email: 'yeni@example.invalid', contact_phone: '0555 000 00 00', currency: 'USD', teslim_tarihi: '2027-09-09', cari_id: null })
    for (const b of [{ cari_id: CARI_A }, { yetkili_id: Y1 }, { proje_id: PRJ_A }, { yer_id: YER_A1 }, { teklif_turu: 'servis' }, { gecerlilik_gun: 10 }]) {
      expect((await H.hata(() => H.gun(U.satisA, T_A, eski, b)))?.kod, JSON.stringify(b)).toBe('22023')
    }
    expect((await H.hata(() => H.gun(U.satisA, T_A, eski, { contact_email: 'bozuk' })))?.kod).toBe('22023')

    const cari = await H.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM()])
    const once = await H.teklif(cari)
    for (const b of [{ contact_name: 'X' }, { contact_email: 'x@y.co' }, { contact_phone: '1' }, { cari_id: CARI_A2 }, { cari_id: null }, { cari_id: CARI_B }, { sorumlu_id: U.satisA2 }, { sorumlu_id: U.satisA }, { status: 'quoted' }, { quote_no: 'X' }, { total_amount: 1 }, { source: 'pdp' }, { bilinmeyen: 1 }]) {
      expect((await H.hata(() => H.gun(U.satisA, T_A, cari, b)))?.kod, JSON.stringify(b)).toBe('22023')
    }
    expect((await H.hata(() => H.gun(U.yoneticiA, T_A, cari, { sorumlu_id: U.satisA2 })))?.kod).toBe('22023')
    // aynı cari_id kabul edilir (değişiklik sayılmaz)
    await H.gun(U.satisA, T_A, cari, { cari_id: CARI_A.toUpperCase(), teslim_tarihi: '2027-01-20' })
    expect((await H.teklif(cari)).cari_id).toBe(CARI_A)
    expect(once.cari_id).toBe(CARI_A)
  })

  it('güncelle: HATA durumunda hiçbir iz kalmaz (başlık, kalemler, atama, denetim satırı aynı); geçersiz girdiler 22023', async () => {
    const id = await H.yeni(U.satisA, T_A, CARI_BASLIK({ teslim_tarihi: '2027-01-10' }), [KALEM(), KALEM({ product_id: P_A2 })])
    const sn = async (): Promise<unknown> => [await H.teklif(id), await H.kalemler(id), await sayilar(c)]
    const once = await sn()
    const kotu: Array<[string, unknown, unknown]> = [
      ['her ikisi bos', null, null],
      ['bos nesne ve bos kalem', {}, null],
      ['baslik dizi', [], null],
      ['kalemler nesne', null, { a: 1 }],
      ['takvim disi gun', { teslim_tarihi: '2027-02-30' }, null],
      ['2000 oncesi', { teslim_tarihi: '1999-12-31' }, null],
      ['resim gizle metin', { resimleri_gizle: 'evet' }, null],
      ['currency GBP', { currency: 'GBP' }, null],
      ['gun 400', { gecerlilik_gun: 400 }, null],
      ['yetkili baska cari', { yetkili_id: Y_A2 }, null],
      ['proje baska kiraci', { proje_id: PRJ_B }, null],
      ['yer projeye ait degil', { proje_id: PRJ_A, yer_id: YER_A2 }, null],
      ['tur gecersiz', { teklif_turu: 'x' }, null],
      ['kalem bos dizi', { teslim_tarihi: '2027-01-11' }, []],
      ['kalem 51', null, Array.from({ length: 51 }, () => KALEM())],
      ['kalem qty 0', { teslim_tarihi: '2027-01-11' }, [KALEM(), KALEM({ qty: 0 })]],
      ['kalem urun baska kiraci', null, [KALEM({ product_id: P_B1 })]],
      ['kalem etiket 101', null, [KALEM({ group_label: 'x'.repeat(101) })]],
      ['kalem tarih bozuk', null, [KALEM({ teslim_tarihi: 'dun' })]],
      ['kalem iskonto aralik disi (0 olmayan 0..100 iskonto PT422: ayri test)', null, [KALEM({ discount_rate: 101 })]],
    ]
    for (const [ad, b, k] of kotu) expect((await H.hata(() => H.gun(U.satisA, T_A, id, b, k)))?.kod, ad).toBe('22023')
    expect(await sn()).toEqual(once)
    // teklif yok / teklif null
    expect((await H.hata(() => H.gun(U.satisA, T_A, YOK, { teslim_tarihi: '2027-01-11' })))?.kod).toBe('P0002')
    expect((await H.hata(() => H.olarak(U.satisA, T_A, () => c.query("select public.quote_manual_taslak_guncelle(null, '{\"currency\":\"TRY\"}'::jsonb, null::jsonb, null::timestamptz)"))))?.kod).toBe('22023')
  })

  it('güncelle: selection_context yalnız ÜRÜN DEĞİŞMEYEN satırda, line_total yalnız adet/fiyat/iskonto DEĞİŞMEYEN satırda korunur', async () => {
    const id = await H.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM({ qty: 2, unit_price: 100 }), KALEM({ product_id: P_A2, qty: 1, unit_price: 50 })])
    const k0 = await H.kalemler(id)
    const baglam = JSON.stringify({ surum: 1, yontem: 'girilmedi', kaydedildi: '2026-12-31T10:00:00Z' })
    await c.query("update public.venthub_quote_items set selection_context = $1::jsonb, line_total = 200 where id = $2", [baglam, k0[0]?.id])
    await c.query("update public.venthub_quote_items set selection_context = $1::jsonb, line_total = 50 where id = $2", [baglam, k0[1]?.id])
    // 1. satır: aynı ürün, aynı adet ve fiyat; 2. satır: ürün DEĞİŞTİ (P_A2 -> P_A1), fiyat aynı
    await H.gun(U.satisA, T_A, id, null, [KALEM({ qty: 2, unit_price: 100, group_label: 'yeni etiket' }), KALEM({ product_id: P_A1, qty: 1, unit_price: 50 })])
    const k1 = await H.kalemler(id)
    expect(k1[0]).toMatchObject({ line_total: '200.00', group_label: 'yeni etiket' })
    expect(k1[0]?.selection_context).not.toBeNull()
    expect(k1[1]?.selection_context).toBeNull()
    expect(k1[1]?.line_total).toBe('50.00')
    // 1. satırda adet değişir: line_total sıfırlanır, ürün aynı kaldığı için selection_context kalır
    await H.gun(U.satisA, T_A, id, null, [KALEM({ qty: 3, unit_price: 100 }), KALEM({ product_id: P_A1, qty: 1, unit_price: 50 })])
    const k2 = await H.kalemler(id)
    expect(k2[0]?.line_total).toBeNull()
    expect(k2[0]?.selection_context).not.toBeNull()
  })

  /**
   * SÜRÜM ölçümü (OPS kararı A): p_beklenen_surum ZORUNLU; bayat sürüm PT409 'teklif_degisti' ve HİÇBİR şey yazılmaz; iki oturumda ikinci yazan PT409 alır.
   * İhlal listesi döner (boşsa kapı sağlam); gerçek migration ve BOZULMUŞ kopya aynı ölçümle sınanır.
   */
  async function surumOlc(dbAd: string, k: Client): Promise<string[]> {
    const ihlal: string[] = []
    const Hk = arac(k)
    const bekle = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
    const durum = async (id: string): Promise<unknown> => [await Hk.teklif(id), await Hk.kalemler(id), await sayilar(k)]

    const id = await Hk.yeni(U.satisA, T_A, CARI_BASLIK({ teslim_tarihi: '2027-01-10' }), [KALEM({ qty: 2 })])
    const s0 = await Hk.surum(id)
    // doğru sürüm geçer ve YENİ sürümü döner (DB'deki updated_at ile birebir)
    const r1 = await Hk.gunSonuc(U.satisA, T_A, id, { teslim_tarihi: '2027-02-02' }, null, s0)
    /** Dönen sürüm DB'deki updated_at ile mikrosaniyesine kadar EŞİT mi (SQL karşılaştırması; undefined/null da false). */
    const surumEsit = async (teklifId: string, donen: string | null | undefined): Promise<boolean> =>
      (await k.query<{ e: boolean | null }>('select updated_at = $2::timestamptz as e from public.venthub_quotes where id = $1', [teklifId, donen ?? null])).rows[0]?.e === true
    if (r1.teklif_id !== id || !(await surumEsit(id, r1.surum))) ihlal.push('dogru surum: donus teklif_id/surum hatali')
    const s1 = await Hk.surum(id)
    if (s1 === s0) ihlal.push('basarili yazim sonrasi surum ilerlemedi')

    // bayat sürüm: PT409, iletisi sabit anahtar, hiçbir şey yazılmaz (başlık, kalemler, sayılar, denetim)
    const once = await durum(id)
    const h1 = await Hk.hata(() => Hk.gun(U.satisA, T_A, id, { teslim_tarihi: '2027-03-03' }, [KALEM({ qty: 9 })], s0))
    if (h1?.kod !== 'PT409' || h1.mesaj !== 'teklif_degisti') ihlal.push(`bayat surum: beklenen PT409 teklif_degisti, gelen ${h1?.kod ?? 'basarili'} ${h1?.mesaj ?? ''}`)
    if (JSON.stringify(await durum(id)) !== JSON.stringify(once)) ihlal.push('bayat surum: veri degisti')
    // 1 MİKROSANİYE bayat/ileri sürüm de PT409 (karşılaştırma tam hassasiyetli; saniyeye/milisaniyeye kırpılmaz)
    for (const isaret of ['+', '-']) {
      const yakin = (await k.query<{ s: string }>(`select (updated_at ${isaret} interval '1 microsecond')::text as s from public.venthub_quotes where id = $1`, [id])).rows[0]?.s as string
      const hm = await Hk.hata(() => Hk.gun(U.satisA, T_A, id, { teslim_tarihi: '2027-03-04' }, null, yakin))
      if (hm?.kod !== 'PT409') ihlal.push(`1 mikrosaniye ${isaret}: beklenen PT409, gelen ${hm?.kod ?? 'basarili'} (bayat surum kirpiliyor)`)
    }
    // değişiklik-yok çağrısı da sürümü ÖNCE kontrol eder (bayat sürümle no-op bile PT409)
    const h2 = await Hk.hata(() => Hk.gun(U.satisA, T_A, id, { teslim_tarihi: '2027-02-02' }, null, s0))
    if (h2?.kod !== 'PT409') ihlal.push(`bayat surum + degisiklik yok: beklenen PT409, gelen ${h2?.kod ?? 'basarili'}`)
    // değişiklik-yok + doğru sürüm: geçer, sürüm DEĞİŞMEZ ve aynı sürümü döner
    const r2 = await Hk.gunSonuc(U.satisA, T_A, id, { teslim_tarihi: '2027-02-02' })
    if ((await Hk.surum(id)) !== s1) ihlal.push('degisiklik yok: surum ilerledi')
    if (!(await surumEsit(id, r2.surum))) ihlal.push('degisiklik yok: donen surum DB updated_at ile esit degil')

    // NULL sürüm reddedilir (22023), hiçbir şey yazılmaz
    const once2 = await durum(id)
    const h3 = await Hk.hata(() => Hk.gun(U.satisA, T_A, id, { teslim_tarihi: '2027-04-04' }, null, null))
    if (h3?.kod !== '22023' || !/beklenen_surum/.test(h3.mesaj)) ihlal.push(`NULL surum: beklenen 22023 beklenen_surum, gelen ${h3?.kod ?? 'basarili'}`)
    if (JSON.stringify(await durum(id)) !== JSON.stringify(once2)) ihlal.push('NULL surum: veri degisti')

    // iki oturum: A güncelleyip beklerken B AYNI eski sürümle gelir; A commit olunca B PT409 alır ve hiçbir şey yazmaz
    const s2 = await Hk.surum(id)
    const oturum = async (sub: string): Promise<Client> => {
      const o = await baglan(dbAd)
      await o.query('begin')
      await o.query('set local role authenticated')
      await o.query("select set_config('request.jwt.claims', $1, true)", [claims(sub, T_A)])
      return o
    }
    const a = await oturum(U.satisA)
    await a.query('select public.quote_manual_taslak_guncelle($1::uuid, $2::jsonb, null::jsonb, $3::timestamptz)', [id, JSON.stringify({ teslim_tarihi: '2027-05-05' }), s2])
    let bitti = false
    const b = Hk.hata(() => Hk.gun(U.yoneticiA, T_A, id, { teslim_tarihi: '2027-06-06' }, null, s2)).then((h) => { bitti = true; return h })
    await bekle(700)
    if (bitti) ihlal.push('iki oturum: B, A commit olmadan bitti (kilit yok)')
    await a.query('commit')
    const hb = await b
    if (hb?.kod !== 'PT409') ihlal.push(`iki oturum: B beklenen PT409, gelen ${hb?.kod ?? 'basarili'}`)
    if ((await Hk.teklif(id)).teslim_tarihi !== '2027-05-05') ihlal.push('iki oturum: B yazimi A yi ezdi')
    return ihlal
  }

  it('güncelle SÜRÜM: doğru sürüm geçer ve yeni sürümü döner; bayat sürüm PT409 teklif_degisti (hiçbir şey yazılmaz); NULL sürüm 22023; iki oturumda ikinci yazan PT409', async () => {
    expect(await surumOlc(AD, c)).toEqual([])
  }, 60_000)

  it('güncelle SÜRÜM zinciri: dönen sürüm sonraki kayıtta kullanılabilir; PostgREST biçimi (ISO metin, mikrosaniye) sürüm olarak kabul edilir', async () => {
    const id = await H.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM()])
    let surum = await H.surum(id)
    for (const gun of ['2027-07-01', '2027-07-02', '2027-07-03']) {
      const r = await H.gunSonuc(U.satisA, T_A, id, { teslim_tarihi: gun }, null, surum)
      surum = r.surum
    }
    expect((await H.teklif(id)).teslim_tarihi).toBe('2027-07-03')
    // jsonb'deki ISO gösterim ("2027-01-01T13:20:52.123456+00:00") da aynı sürümdür
    const iso = (await c.query<{ s: string }>("select to_jsonb(updated_at) #>> '{}' as s from public.venthub_quotes where id = $1", [id])).rows[0]?.s as string
    expect(iso).toContain('T')
    await H.gun(U.satisA, T_A, id, { teslim_tarihi: '2027-07-04' }, null, iso)
    expect((await H.teklif(id)).teslim_tarihi).toBe('2027-07-04')
  })

  /**
   * KALEM YOLLARI ölçümü (OPS sorusu): kalemi başlığa dokunmadan değiştiren her yol başlık sürümünü (updated_at) ilerletmeli; eski sürümle güncelleme PT409 vermeli.
   * Yollar: (a) admin'in kolon grant'lı doğrudan UPDATE'i (QuotesTableBody fiyat kaydı), (b) admin'in doğrudan INSERT'i, (c) service_role DELETE (süper kullanıcı temsili),
   * (d) ürün silme: product_id NOT NULL olduğundan FK SET NULL yolu KAPALI (23502). İhlal listesi döner; gerçek migration ve tetiksiz kopya aynı ölçümle sınanır.
   */
  async function kalemYollariOlc(k: Client): Promise<string[]> {
    const ihlal: string[] = []
    const Hk = arac(k)
    const dene = async (ad: string, hazirla: () => Promise<{ kalemler: Nesne[] }>, degistir: (id: string, urun: string) => Promise<unknown>): Promise<void> => {
      const urun = (await k.query<{ id: string }>("insert into public.products (id, name, brand, sku, tenant_id, status) values (gen_random_uuid(), 'Gecici Urun', 'Marka', 'SKU-' || upper(substr(md5(random()::text), 1, 8)), $1, 'active') returning id", [T_A])).rows[0]?.id as string
      const { kalemler } = await hazirla()
      const id = await Hk.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM({ product_id: urun }), ...kalemler])
      const s0 = await Hk.surum(id)
      await degistir(id, urun)
      const s1 = await Hk.surum(id)
      if (s1 === s0) ihlal.push(`${ad}: kalem degisti ama baslik surumu ilerlemedi`)
      const h = await Hk.hata(() => Hk.gun(U.satisA, T_A, id, { teslim_tarihi: '2027-09-09' }, null, s0))
      if (h?.kod !== 'PT409') ihlal.push(`${ad}: eski surumle guncelle PT409 yerine ${h?.kod ?? 'basarili'} verdi`)
      // güncel sürümle geçer (tetik sürüm zincirini bozmadı)
      const g = await Hk.hata(() => Hk.gun(U.satisA, T_A, id, { teslim_tarihi: '2027-09-09' }))
      if (g !== null) ihlal.push(`${ad}: guncel surumle guncelle reddedildi: ${g.kod}`)
    }
    const ikinci = { kalemler: [KALEM({ product_id: P_A2, qty: 1, unit_price: 50 })] }
    await dene('admin UPDATE', async () => ikinci, (id) => Hk.olarak(U.yoneticiA, T_A, () => k.query('update public.venthub_quote_items set unit_price = 77 where quote_id = $1 and line_no = 2', [id])))
    await dene('admin INSERT', async () => ikinci, (id) =>
      Hk.olarak(U.yoneticiA, T_A, () => k.query("insert into public.venthub_quote_items (quote_id, tenant_id, product_id, product_name, qty) values ($1, $2, $3, 'Eklenen', 1)", [id, T_A, P_A2])))
    await dene('DELETE (service_role temsili)', async () => ikinci, (id) => k.query('delete from public.venthub_quote_items where quote_id = $1 and line_no = 2', [id]))
    // Ürün silme yolu KAPALI (ölçüldü 2027-01-01): FK ON DELETE SET NULL, ama product_id NOT NULL → kullanılan ürünün silinmesi 23502 ile reddedilir, kalem değişmez.
    const kullanilan = (await k.query<{ id: string }>("insert into public.products (id, name, brand, sku, tenant_id, status) values (gen_random_uuid(), 'Gecici Urun 2', 'Marka', 'SKU-' || upper(substr(md5(random()::text), 1, 8)), $1, 'active') returning id", [T_A])).rows[0]?.id as string
    await Hk.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM({ product_id: kullanilan })])
    const hu = await Hk.hata(() => k.query('delete from public.products where id = $1', [kullanilan]))
    if (hu?.kod !== '23502') ihlal.push(`urun silme: beklenen 23502 (product_id NOT NULL), gelen ${hu?.kod ?? 'basarili'}`)
    // başlık silinince (cascade) tetik hata vermez
    const silinen = await Hk.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM()])
    const hs = await Hk.hata(() => k.query('delete from public.venthub_quotes where id = $1', [silinen]))
    if (hs !== null) ihlal.push(`baslik silme (cascade) hata verdi: ${hs.kod}`)
    return ihlal
  }

  it('güncelle KALEM YOLLARI: kalem öteki yoldan (doğrudan UPDATE/INSERT/DELETE, ürün silme) değişince başlık sürümü ilerler ve eski sürümle güncelle PT409 verir; başlık silme (cascade) hata vermez; tetik fonksiyonu hiçbir role açık değil', async () => {
    expect(await kalemYollariOlc(c)).toEqual([])
    const acl = await c.query<{ n: number }>("select count(*)::int as n from pg_proc p, lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.proname = 'quote_items_baslik_surumu' and a.privilege_type = 'EXECUTE' and a.grantee <> p.proowner")
    expect(acl.rows[0]?.n).toBe(0)
    const sayi = await c.query<{ n: number }>("select count(*)::int as n from pg_proc where pronamespace = 'public'::regnamespace and proname = 'quote_manual_taslak_guncelle'")
    expect(sayi.rows[0]?.n).toBe(1)
  }, 60_000)

  /**
   * YAYIM YARIŞI ölçümü (kalem tetiği): admin_publish_quote AÇIKKEN başka oturumun doğrudan kalem UPDATE'i kilitsiz durum okuyup geçer; tetikteki başlık UPDATE'i bekler.
   * Yayım commit olunca kalem yazımı 55000 'teklif_kilitli' ile geri alınmalı: kalem DEĞİŞMEMİŞ, toplam kalemlerle tutarlı olmalı. İhlal listesi döner.
   */
  async function yayimYarisiOlc(dbAd: string, k: Client, tur: 'update' | 'insert' | 'delete' = 'update'): Promise<string[]> {
    const ihlal: string[] = []
    const Hk = arac(k)
    const bekle = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
    const oturum = async (sub: string, rolsuz = false): Promise<Client> => {
      const o = await baglan(dbAd)
      await o.query('begin')
      // rolsuz: service_role temsili (tablo sahibi süper kullanıcı); authenticated'ın DELETE grant'ı yoktur
      if (!rolsuz) {
        await o.query('set local role authenticated')
        await o.query("select set_config('request.jwt.claims', $1, true)", [claims(sub, T_A)])
      }
      return o
    }
    const id = await Hk.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM({ qty: 2, unit_price: 100 })])
    const yay = await oturum(U.yoneticiA)
    await yay.query("select public.admin_publish_quote($1::uuid, now() + interval '30 days', 'TRY')", [id])
    const b = await oturum(U.yoneticiA, tur === 'delete')
    let bitti = false
    const sorgu =
      tur === 'update' ? b.query('update public.venthub_quote_items set unit_price = 500 where quote_id = $1', [id])
      : tur === 'insert' ? b.query("insert into public.venthub_quote_items (quote_id, tenant_id, product_id, product_name, qty) values ($1, $2, $3, 'Eklenen', 1)", [id, T_A, P_A2])
      : b.query('delete from public.venthub_quote_items where quote_id = $1', [id])
    const bSonuc = sorgu.then(
      async () => { bitti = true; await b.query('commit'); return null },
      async (e: unknown) => { bitti = true; await b.query('rollback').catch(() => undefined); return hataSonucu(e) },
    )
    await bekle(700)
    if (bitti) ihlal.push('kalem yazimi, acik yayim islemi varken beklemedi (tetik basligi kilitlemiyor)')
    await yay.query('commit')
    const h = await bSonuc
    if (h === null) ihlal.push('yayim yarisi: kalem yazimi yayimdan sonra commit oldu (tetik kilitli basligi gormedi)')
    else if (h.kod !== '55000' || h.mesaj !== 'teklif_kilitli') ihlal.push(`yayim yarisi: beklenen 55000 teklif_kilitli, gelen ${h.kod} ${h.mesaj}`)
    const t = await Hk.teklif(id)
    const kal = await Hk.kalemler(id)
    if (t.status !== 'quoted') ihlal.push(`yayim tamamlanmadi: ${String(t.status)}`)
    if (kal.length !== 1) ihlal.push(`yayim yarisi (${tur}): kalem sayisi ${kal.length} (beklenen 1)`)
    if (kal[0]?.unit_price !== '100.00') ihlal.push(`yayim yarisi: kalem fiyati degisti (${String(kal[0]?.unit_price)})`)
    if (Number(t.total_amount) !== 200) ihlal.push(`yayim yarisi: toplam ${String(t.total_amount)} kalemlerle (200) uyusmuyor`)
    return ihlal
  }

  it('güncelle YAYIM YARIŞI: yayım açıkken doğrudan kalem UPDATE / INSERT / DELETE bekler, yayım commit olunca 55000 teklif_kilitli ile geri alınır; toplam kalemlerle tutarlı kalır', async () => {
    const { k, ad } = await klon('yayimyaris')
    await k.query(lf(YOL.mig))
    await sifirla(k)
    for (const tur of ['update', 'insert', 'delete'] as const) expect(await yayimYarisiOlc(ad, k, tur), tur).toEqual([])
  }, 90_000)

  it('güncelle: kalemi başka teklife TAŞIMAK (quote_id değişir) iki başlığın da sürümünü ilerletir; yayımlanmış (quoted) başlığın doğrudan silinmesi (CASCADE) hata vermez', async () => {
    const a = await H.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM()])
    const b = await H.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM()])
    const sa = await H.surum(a)
    const sb = await H.surum(b)
    // service_role temsili (süper kullanıcı): kalemi a'dan b'ye taşı
    await c.query('update public.venthub_quote_items set quote_id = $2 where quote_id = $1', [a, b])
    expect(await H.surum(a), 'eski baslik damgasi ilerlemedi').not.toBe(sa)
    expect(await H.surum(b), 'yeni baslik damgasi ilerlemedi').not.toBe(sb)
    const q = await H.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM()])
    await H.olarak(U.yoneticiA, T_A, () => c.query("select public.admin_publish_quote($1::uuid, now() + interval '30 days', 'TRY')", [q]))
    expect(await H.hata(() => c.query('delete from public.venthub_quotes where id = $1', [q]))).toBeNull()
    expect((await c.query<{ n: number }>('select count(*)::int as n from public.venthub_quote_items where quote_id = $1', [q])).rows[0]?.n).toBe(0)
  })

  it('güncelle REQUESTED başlık: müşteri ve service_role talebi açar; requested teklifte yönetici fiyat UPDATE i başlık updated_at ı, durumu ve bildirim sayısını DEĞİŞTİRMEZ; taslak dışı başlığa dokunulmaz; toplu silme (CASCADE) hata vermez', async () => {
    const govde = { contact_name: 'Musteri Talep', contact_email: 'talep@example.invalid', contact_phone: '0500 000 00 00', source: 'pdp' }
    const kalem = [{ product_id: P_A1, product_name: 'Gercek Urun Adi A1', qty: 2 }]
    const musteriId = await H.olarak(U.musteriA, T_A, async () => (await c.query<{ id: string }>('select public.create_quote_with_items($1::jsonb, $2::jsonb) as id', [JSON.stringify(govde), JSON.stringify(kalem)])).rows[0]?.id as string)
    expect(musteriId).toMatch(/^[0-9a-f-]{36}$/)
    const servisId = await H.rolOlarak('service_role', async () => (await c.query<{ id: string }>('select public.create_quote_with_items($1::jsonb, $2::jsonb) as id', [JSON.stringify({ ...govde, tenant_id: T_A }), JSON.stringify(kalem)])).rows[0]?.id as string)
    expect(servisId).toMatch(/^[0-9a-f-]{36}$/)
    const bildirim = async (): Promise<number> => (await c.query<{ n: number }>('select count(*)::int as n from net.cagri')).rows[0]?.n ?? -1
    const once = await H.teklif(musteriId)
    const b0 = await bildirim()
    await H.olarak(U.yoneticiA, T_A, () => c.query('update public.venthub_quote_items set unit_price = 321 where quote_id = $1', [musteriId]))
    const sonra = await H.teklif(musteriId)
    expect(sonra.status).toBe('requested')
    expect(sonra.updated_at).toEqual(once.updated_at)
    expect(await bildirim()).toBe(b0)
    expect((await H.kalemler(musteriId))[0]?.unit_price).toBe('321.00')
    // taslak dışı (quoted) başlık: kalem yazımı durum kilidiyle reddedilir, başlığa dokunulmaz
    const q = await H.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM()])
    await H.olarak(U.yoneticiA, T_A, () => c.query("select public.admin_publish_quote($1::uuid, now() + interval '30 days', 'TRY')", [q]))
    const yayimli = await H.teklif(q)
    const h = await H.hata(() => H.olarak(U.yoneticiA, T_A, () => c.query('update public.venthub_quote_items set unit_price = 9 where quote_id = $1', [q])))
    expect(h?.kod).toBe('P0001')
    expect(await H.teklif(q)).toEqual(yayimli)
    // toplu silme (CASCADE): kalemli taslak silinir, tetik hata vermez
    const silinecek = await H.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM(), KALEM({ product_id: P_A2 })])
    const sil = await H.hata(() => H.olarak(U.yoneticiA, T_A, () => c.query('select public.quote_toplu_sil($1::uuid[])', [[silinecek]])))
    expect(sil).toBeNull()
    expect((await c.query<{ n: number }>('select count(*)::int as n from public.venthub_quote_items where quote_id = $1', [silinecek])).rows[0]?.n).toBe(0)
  }, 60_000)

  it('güncelle SÜRÜM sırası: yayımlanmış teklif + bayat sürüm → 55000 (durum kapısı sürüm kapısından ÖNCE); güncel sürümle de 55000', async () => {
    const id = await H.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM()])
    const bayat = await H.surum(id)
    await H.olarak(U.yoneticiA, T_A, () => c.query("select public.admin_publish_quote($1::uuid, now() + interval '30 days', 'TRY')", [id]))
    expect((await H.hata(() => H.gun(U.satisA, T_A, id, { teslim_tarihi: '2027-01-11' }, null, bayat)))?.kod).toBe('55000')
    expect((await H.hata(() => H.gun(U.satisA, T_A, id, { teslim_tarihi: '2027-01-11' })))?.kod).toBe('55000')
  })

  it('güncelle İSKONTO: gelen kalemde 0 olmayan iskonto PT422 iskonto_henuz_yok; iskontolu mevcut taslak + kalem listesi PT422 iskonto_mevcut_kalem; kalem göndermeyen güncelleme GEÇER; aralık dışı hâlâ 22023', async () => {
    const id = await H.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM({ discount_rate: 0 }), KALEM({ product_id: P_A2, discount_rate: 0 })])
    const sn = async (): Promise<unknown> => [await H.teklif(id), await H.kalemler(id), await sayilar(c)]
    const once = await sn()
    // (i) gelen kalem
    for (const isk of [10, 0.5, 100]) {
      const h = await H.hata(() => H.gun(U.satisA, T_A, id, null, [KALEM({ discount_rate: isk })]))
      expect([h?.kod, h?.mesaj], `iskonto ${isk}`).toEqual(['PT422', 'iskonto_henuz_yok'])
    }
    for (const isk of [-1, 101, 'x']) {
      expect((await H.hata(() => H.gun(U.satisA, T_A, id, null, [KALEM({ discount_rate: isk })])))?.kod, `iskonto ${String(isk)}`).toBe('22023')
    }
    await H.gun(U.satisA, T_A, id, null, [KALEM({ discount_rate: 0 }), KALEM({ product_id: P_A2, discount_rate: 0 })])
    expect(await sn()).toEqual(once)
    // (ii) mevcut taslağın iskontolu kalemi (başka yoldan yazılmış): yalnız başlık GEÇER, kalem listesi PT422
    await c.query('update public.venthub_quote_items set discount_rate = 10 where quote_id = $1 and line_no = 1', [id])
    const iskontolu = await sn()
    await H.gun(U.satisA, T_A, id, { teslim_tarihi: '2027-08-08' })
    expect((await H.teklif(id)).teslim_tarihi).toBe('2027-08-08')
    expect((await H.kalemler(id)).map((x) => x.discount_rate)).toEqual(['10.00', '0.00'])
    const sonra = await sn()
    const h2 = await H.hata(() => H.gun(U.satisA, T_A, id, null, [KALEM(), KALEM({ product_id: P_A2 })]))
    expect([h2?.kod, h2?.mesaj]).toEqual(['PT422', 'iskonto_mevcut_kalem'])
    expect(await sn()).toEqual(sonra)
    expect(iskontolu).not.toEqual(sonra)
    // gelen kalemde iskonto de varsa önce gelen kalem bildirilir
    expect((await H.hata(() => H.gun(U.satisA, T_A, id, null, [KALEM({ discount_rate: 5 })])))?.mesaj).toBe('iskonto_henuz_yok')
  })

  it('güncelle YETKİ: sorumlu ve yönetici günceller; sorumlu olmayan satış, depo, müşteri, viewer, profilsiz 42501; ekle yetkili (degistir YOK) firma rolü sorumlu olsa bile 42501; başka kiracı P0002', async () => {
    const id = await H.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM()])
    await H.gun(U.satisA, T_A, id, { teslim_tarihi: '2027-02-02' })
    await H.gun(U.yoneticiA, T_A, id, { teslim_tarihi: '2027-02-03' })
    expect((await H.teklif(id)).teslim_tarihi).toBe('2027-02-03')
    for (const [ad, sub] of [['baska satis', U.satisA2], ['depo', U.depoA], ['musteri', U.musteriA], ['viewer', U.viewerA], ['profilsiz', U.profilsiz], ['firma ekle', U.firmaEkleA]] as const) {
      expect((await H.hata(() => H.gun(sub, T_A, id, { teslim_tarihi: '2027-02-04' })))?.kod, ad).toBe('42501')
    }
    expect((await H.hata(() => H.gun(U.yoneticiB, T_B, id, { teslim_tarihi: '2027-02-04' })))?.kod).toBe('P0002')
    expect((await H.teklif(id)).teslim_tarihi).toBe('2027-02-03')
    // 'ekle' yetkili rol teklifi AÇABİLİR (olustur kapısı ekle) ama güncelleyemez: kapının 'degistir' olduğunun kanıtı
    const ekleile = await H.yeni(U.firmaEkleA, T_A, CARI_BASLIK(), [KALEM()])
    expect(ekleile).toMatch(/^[0-9a-f-]{36}$/)
    expect((await H.hata(() => H.gun(U.firmaEkleA, T_A, ekleile, { teslim_tarihi: '2027-02-04' })))?.kod).toBe('42501')
    // sahipsiz teklifi yalnız yönetici günceller
    await c.query('delete from public.venthub_quote_assignments where quote_id = $1', [id])
    expect((await H.hata(() => H.gun(U.satisA, T_A, id, { teslim_tarihi: '2027-02-05' })))?.kod).toBe('42501')
    await H.gun(U.yoneticiA, T_A, id, { teslim_tarihi: '2027-02-05' })
    // yetkisizlerin denemesi kayıt bırakmadı
    expect((await iz(c, id)).filter((x) => x.action === 'quote_manual_update')).toHaveLength(3)
  })

  it('güncelle DURUM: yayımlanmış teklif 55000; elle açılmamış (vitrin) teklif 22023; taslak dışı hiçbir alan değişmez', async () => {
    const id = await H.yeni(U.satisA, T_A, CARI_BASLIK({ teslim_tarihi: '2027-01-10' }), [KALEM()])
    await H.olarak(U.yoneticiA, T_A, () => c.query("select public.admin_publish_quote($1::uuid, now() + interval '30 days', 'TRY')", [id]))
    const once = [await H.teklif(id), await H.kalemler(id)]
    expect((await H.hata(() => H.gun(U.satisA, T_A, id, { teslim_tarihi: '2027-01-11' })))?.kod).toBe('55000')
    expect((await H.hata(() => H.gun(U.yoneticiA, T_A, id, null, [KALEM({ qty: 5 })])))?.kod).toBe('55000')
    expect([await H.teklif(id), await H.kalemler(id)]).toEqual(once)
    expect((await H.hata(() => H.gun(U.yoneticiA, T_A, Q_VITRIN, { teslim_tarihi: '2027-01-11' })))?.kod).toBe('22023')
    expect((await H.hata(() => H.gun(U.satisA, T_A, Q_VITRIN, { teslim_tarihi: '2027-01-11' })))?.kod).toBe('42501')
  })

  // ───────────────────────── 5) KİLİT: İKİ OTURUMLU YAYIM YARIŞI ─────────────────────────
  /** Yarış ölçümü: ihlal listesi döner (boşsa kapı sağlam). Gerçek migration ve BOZULMUŞ kopya aynı ölçümle sınanır. */
  async function yarisOlc(dbAd: string, k: Client): Promise<string[]> {
    const ihlal: string[] = []
    const Hk = arac(k)
    const bekle = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
    const oturum = async (sub: string): Promise<Client> => {
      const o = await baglan(dbAd)
      await o.query('begin')
      await o.query('set local role authenticated')
      await o.query("select set_config('request.jwt.claims', $1, true)", [claims(sub, T_A)])
      return o
    }

    // Kol 1: YAYIMCI ÖNCE. Yayım işlemi açık; güncelleme gelir; yayım commit olunca güncelleme TEMİZ reddedilir (55000), kalemler değişmez.
    const q1 = await Hk.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM({ qty: 2, unit_price: 100 }), KALEM({ product_id: P_A2, qty: 1, unit_price: 50 })])
    const yay = await oturum(U.yoneticiA)
    await yay.query("select public.admin_publish_quote($1::uuid, now() + interval '30 days', 'TRY')", [q1])
    let bitti1 = false
    const g1 = Hk.hata(() => Hk.gun(U.satisA, T_A, q1, null, [KALEM({ qty: 9, unit_price: 100 })])).then((h) => { bitti1 = true; return h })
    await bekle(700)
    if (bitti1) ihlal.push('guncelle, acik yayim islemi varken beklemedi (satir kilidi yok)')
    await yay.query('commit')
    const h1 = await g1
    if (h1?.kod !== '55000') ihlal.push(`yayim once: guncelle 55000 yerine ${h1?.kod ?? 'basarili'} verdi`)
    const kal1 = await Hk.kalemler(q1)
    if (kal1.length !== 2 || kal1[0]?.qty !== 2) ihlal.push('yayim once: kalemler degisti')
    const t1 = await Hk.teklif(q1)
    if (t1.status !== 'quoted' || Number(t1.total_amount) !== 250) ihlal.push(`yayim once: toplam ${String(t1.total_amount)} (beklenen 250)`)

    // Kol 2: GÜNCELLEYEN ÖNCE. Güncelleme açık; yayım gelir ve BEKLER; güncelleme commit olunca yayım YENİ kalemlerin toplamını damgalar.
    const q2 = await Hk.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM({ qty: 2, unit_price: 100 }), KALEM({ product_id: P_A2, qty: 1, unit_price: 50 })])
    const gu = await oturum(U.satisA)
    await gu.query('select public.quote_manual_taslak_guncelle($1::uuid, null::jsonb, $2::jsonb, $3::timestamptz)', [q2, JSON.stringify([KALEM({ qty: 5, unit_price: 100 })]), await Hk.surum(q2)])
    const yay2 = await oturum(U.yoneticiA)
    let bitti2 = false
    const p2 = yay2.query("select public.admin_publish_quote($1::uuid, now() + interval '30 days', 'TRY')", [q2]).then(() => { bitti2 = true })
    await bekle(700)
    if (bitti2) ihlal.push('guncelleyen once: yayim, acik guncelleme islemi varken beklemedi')
    await gu.query('commit')
    await p2
    await yay2.query('commit')
    const t2 = await Hk.teklif(q2)
    if (t2.status !== 'quoted' || Number(t2.total_amount) !== 500) ihlal.push(`guncelleyen once: toplam ${String(t2.total_amount)} (beklenen 500)`)
    return ihlal
  }

  it('YARIŞ (iki oturumlu): yayım önce → güncelle 55000 ile temiz reddedilir; güncelleyen önce → yayım bekler ve YENİ kalem toplamını damgalar', async () => {
    const { k, ad } = await klon('yaris')
    await k.query(lf(YOL.mig))
    await sifirla(k)
    expect(await yarisOlc(ad, k)).toEqual([])
  }, 60_000)

  // ───────────────────────── 6) ÖN-GUARD ─────────────────────────
  it('ön-guard tablosundaki beklenen md5 değerleri şema tabanındaki gerçek gövdelerle BİREBİR aynı (bayat sabit yok)', () => {
    const m = lf(YOL.mig)
    const blok = /v_beklenen constant jsonb := jsonb_build_object\(([\s\S]*?)\n  \);/.exec(m)?.[1] ?? ''
    const cift = [...blok.matchAll(/'(public\.[^']+)', '([0-9a-f]{32})'/g)].map((x) => [x[1], x[2]] as const)
    expect(cift.length).toBe(3)
    for (const [imza, md5] of cift) expect(sablonMd5[imza], imza).toBe(md5)
    // son-guard ve başlık tablosu da aynı eski imza karmasını taşır
    expect(m.match(new RegExp(sablonMd5['public.quote_manual_taslak_olustur(jsonb, jsonb)'] ?? 'x', 'g'))?.length).toBeGreaterThanOrEqual(3)
  })

  /** Guard senaryosu: temiz klonda ön koşulu bozar, migration'ı (değiştirilmiş olabilir) koşar, sonucu döner. */
  async function guardDene(etiket: string, hazirla: (k: Client) => Promise<void>, sql: string): Promise<{ hata: PgHata | null; sonra: { kolon: number; yeniImza: boolean; guncelle: boolean }; k: Client }> {
    const { k } = await klon(etiket)
    await hazirla(k)
    const hata = await hataSonucuDe(() => k.query(sql))
    await k.query('rollback').catch(() => undefined)
    await sifirla(k)
    return { hata, sonra: { kolon: await kolonSayisi(k), yeniImza: await islevVar(k, 'public.quote_manual_taslak_olustur(jsonb, jsonb, uuid)'), guncelle: await islevVar(k, 'public.quote_manual_taslak_guncelle(uuid, jsonb, jsonb, timestamptz, uuid)') }, k }
  }
  const govdeDegistir = async (k: Client, f: string, donustur: (g: string) => string): Promise<void> => {
    const r = await k.query<{ def: string; src: string }>('select pg_get_functiondef($1::regprocedure) as def, prosrc as src from pg_proc where oid = $1::regprocedure', [f])
    const def = r.rows[0]?.def ?? ''
    const src = r.rows[0]?.src ?? ''
    const yeniSrc = donustur(src)
    const yeniDef = def.replace(src, () => yeniSrc)
    if (yeniDef === def) throw new Error('govde degistirilemedi')
    await k.query(yeniDef)
  }

  it('ön-guard: beklenen md5 bozulursa (üç işlevin her biri için) migration DURUR ve hiçbir şey değişmez; temiz kopyada geçer', async () => {
    const m = lf(YOL.mig)
    const imzalar = ['public.quote_manual_taslak_olustur(jsonb, jsonb)', 'public.quote_sorumlu_ata(uuid, uuid)', 'public.quote_items_durum_kilidi()']
    for (const [sira, imza] of imzalar.entries()) {
      const bozuk = boz(m, new RegExp(`'${imza.replace(/[().]/g, '\\$&')}', '[0-9a-f]{32}'`), `'${imza}', '${'0'.repeat(32)}'`)
      const s = await guardDene(`gmd${sira}`, async () => undefined, bozuk)
      expect(s.hata?.kod, imza).toBe('P0001')
      expect(s.hata?.mesaj, imza).toContain('sts175 guard')
      expect(s.sonra, imza).toEqual({ kolon: 0, yeniImza: false, guncelle: false })
    }
    const temiz = await guardDene('gtemiz', async () => undefined, m)
    expect(temiz.hata).toBeNull()
    expect(temiz.sonra).toEqual({ kolon: 3, yeniImza: true, guncelle: true })
  }, 120_000)

  it('ön-guard: kaynak gövdeye BOŞLUK ya da SATIR SONU eklenirse migration durur; CR tek başına karmaya girmez ama gövdenin CRLF e çevrilmiş hâli GEÇER (Windows)', async () => {
    const m = lf(YOL.mig)
    const imza = 'public.quote_manual_taslak_olustur(jsonb, jsonb)'
    const bosluk = await guardDene('gbosluk', (k) => govdeDegistir(k, imza, (g) => g + ' '), m)
    expect(bosluk.hata?.kod).toBe('P0001')
    expect(bosluk.sonra).toEqual({ kolon: 0, yeniImza: false, guncelle: false })
    const satirSonu = await guardDene('gsatir', (k) => govdeDegistir(k, imza, (g) => g + '\n'), m)
    expect(satirSonu.hata?.kod).toBe('P0001')
    const icBosluk = await guardDene('gic', (k) => govdeDegistir(k, imza, (g) => g.replace('v_kiraci   uuid', 'v_kiraci  uuid')), m)
    expect(icBosluk.hata?.kod).toBe('P0001')
    const sadeceCr = await guardDene('gcr', (k) => govdeDegistir(k, imza, (g) => g.replace(/\n/g, '\r\n')), m)
    expect(sadeceCr.hata).toBeNull()
    expect(sadeceCr.sonra).toEqual({ kolon: 3, yeniImza: true, guncelle: true })
    // sahip olmadığımız işlevlerden birinin gövdesi değişirse de durur
    const sorumlu = await guardDene('gsorumlu', (k) => govdeDegistir(k, 'public.quote_sorumlu_ata(uuid, uuid)', (g) => g + ' '), m)
    expect(sorumlu.hata?.kod).toBe('P0001')
    const kilit = await guardDene('gkilit', (k) => govdeDegistir(k, 'public.quote_items_durum_kilidi()', (g) => g + ' '), m)
    expect(kilit.hata?.kod).toBe('P0001')
  }, 180_000)

  it('migration ikinci kez hatasız uygulanır; veri ve davranış değişmez; kısıtlar doğrulanmış kalır', async () => {
    const id = await H.yeni(U.satisA, T_A, CARI_BASLIK({ teslim_tarihi: '2027-01-10' }), [KALEM()])
    const once = await sayilar(c)
    const md5Once = [await md5Govde(c, 'public.quote_manual_taslak_guncelle(uuid, jsonb, jsonb, timestamptz, uuid)'), await md5Govde(c, 'public.quote_manual_taslak_olustur(jsonb, jsonb, uuid)')]
    await c.query(lf(YOL.mig))
    await sifirla(c)
    expect(await sayilar(c)).toEqual(once)
    expect([await md5Govde(c, 'public.quote_manual_taslak_guncelle(uuid, jsonb, jsonb, timestamptz, uuid)'), await md5Govde(c, 'public.quote_manual_taslak_olustur(jsonb, jsonb, uuid)')]).toEqual(md5Once)
    expect((await H.teklif(id)).teslim_tarihi).toBe('2027-01-10')
    const kis = await c.query<{ n: number }>("select count(*)::int as n from pg_constraint where conname in ('venthub_quotes_teslim_tarihi_ck', 'venthub_quote_items_teslim_tarihi_ck') and convalidated")
    expect(kis.rows[0]?.n).toBe(2)
  })

  // ───────────────────────── 7) GERİ ALMA ─────────────────────────
  it('geri alma: dolu satır varken DURUR (hiçbir şey değişmez); boşaltılınca geri alır; eski imza çalışır; ikinci koşu hatasız; migration yeniden uygulanır', async () => {
    const { k } = await klon('geri')
    await k.query(lf(YOL.mig))
    await sifirla(k)
    const Hk = arac(k)
    const id = await Hk.yeni(U.satisA, T_A, CARI_BASLIK({ teslim_tarihi: '2027-01-10', resimleri_gizle: true }), [KALEM({ teslim_tarihi: '2027-02-02', group_label: 'Bolum' })])
    const once = await sayilar(k)
    const durdu = await hataSonucuDe(() => k.query(lf(YOL.geri)))
    await k.query('rollback').catch(() => undefined)
    await sifirla(k)
    expect(durdu?.kod).toBe('P0001')
    expect(durdu?.mesaj).toContain('veri kaybi')
    expect(await kolonSayisi(k)).toBe(3)
    expect(await islevVar(k, 'public.quote_manual_taslak_guncelle(uuid, jsonb, jsonb, timestamptz, uuid)')).toBe(true)
    expect(await sayilar(k)).toEqual(once)
    // yalnız kalem tarihi dolu: yine durur
    await k.query('update public.venthub_quotes set teslim_tarihi = null, resimleri_gizle = null where id = $1', [id])
    expect((await hataSonucuDe(() => k.query(lf(YOL.geri))))?.kod).toBe('P0001')
    await k.query('rollback').catch(() => undefined)
    await sifirla(k)
    await k.query('update public.venthub_quote_items set teslim_tarihi = null where quote_id = $1', [id])
    await k.query(lf(YOL.geri))
    await sifirla(k)
    expect(await kolonSayisi(k)).toBe(0)
    for (const f of ['public.quote_manual_taslak_guncelle(uuid, jsonb, jsonb, timestamptz, uuid)', 'public.quote_manual_taslak_olustur(jsonb, jsonb, uuid)', 'public.quote_manual_baslik_dogrula(jsonb, uuid, uuid, text, boolean)', 'public.quote_manual_kalem_dogrula(jsonb, uuid, text)', 'public.quote_manual_tarih_coz(jsonb, text, text)', 'public.quote_items_baslik_surumu()']) expect(await islevVar(k, f), f).toBe(false)
    expect((await k.query<{ n: number }>("select count(*)::int as n from pg_constraint where conname in ('venthub_quotes_teslim_tarihi_ck', 'venthub_quote_items_teslim_tarihi_ck')")).rows[0]?.n).toBe(0)
    // eski imza yerinde ve gövdesi aynı; eski yolla teklif açılır; verilerimiz silinmedi
    expect(await md5Govde(k, 'public.quote_manual_taslak_olustur(jsonb, jsonb)')).toBe(sablonMd5['public.quote_manual_taslak_olustur(jsonb, jsonb)'])
    expect(await Hk.ac(U.satisA, T_A, ESKI_BASLIK())).toMatch(/^[0-9a-f-]{36}$/)
    expect((await k.query<{ n: number }>('select count(*)::int as n from public.venthub_quotes where id = $1', [id])).rows[0]?.n).toBe(1)
    expect((await k.query<{ gl: string | null }>('select group_label as gl from public.venthub_quote_items where quote_id = $1', [id])).rows[0]?.gl).toBe('Bolum')
    // ikinci koşu hatasız (idempotent); sonra migration yeniden uygulanır ve yeni imzalar döner
    await k.query(lf(YOL.geri))
    await k.query(lf(YOL.mig))
    await sifirla(k)
    expect(await kolonSayisi(k)).toBe(3)
    expect(await islevVar(k, 'public.quote_manual_taslak_guncelle(uuid, jsonb, jsonb, timestamptz, uuid)')).toBe(true)
    expect(await Hk.yeni(U.satisA, T_A, CARI_BASLIK({ teslim_tarihi: '2027-01-10' }))).toMatch(/^[0-9a-f-]{36}$/)
  }, 120_000)

  it('geri alma: eski iki parametreli imza yoksa (sonraki dosya düşürmüşse) DURUR', async () => {
    const { k } = await klon('gerieski')
    await k.query(lf(YOL.mig))
    await sifirla(k)
    await k.query('drop function public.quote_manual_taslak_olustur(jsonb, jsonb)')
    const h = await hataSonucuDe(() => k.query(lf(YOL.geri)))
    await k.query('rollback').catch(() => undefined)
    await sifirla(k)
    expect(h?.kod).toBe('P0001')
    expect(h?.mesaj).toContain('eski quote_manual_taslak_olustur')
    expect(await kolonSayisi(k)).toBe(3)
  }, 60_000)

  // ───────────────────────── 8) BOZMA KOLLARI: KAPI KÖR MÜ? ─────────────────────────
  it('BOZMA 1 (FOR UPDATE kaldırılır): yarış sınavı KIRMIZI verir', async () => {
    const m = lf(YOL.mig)
    const bozuk = boz(m, 'from public.venthub_quotes q where q.id = p_teklif and q.tenant_id = v_kiraci for update;', 'from public.venthub_quotes q where q.id = p_teklif and q.tenant_id = v_kiraci;')
    const { k, ad } = await klon('bozfu')
    await k.query(bozuk)
    await sifirla(k)
    const ihlal = await yarisOlc(ad, k)
    expect(ihlal.length, 'FOR UPDATE yokken yaris sinavi kirmizi vermedi: kapi kor').toBeGreaterThan(0)
    expect(ihlal.join(' | ')).toMatch(/55000/)
  }, 60_000)

  /**
   * VERİ kolu (BOZMA 1 eki): for update KALKINCA yalnız hata kodu değişir (yukarıdaki kol); veri, başlık UPDATE'inin `status = 'draft'` koşuluyla da korunur.
   * Bu ölçüm İKİSİ BİRDEN kalkınca yayım sonrası yazımın geçip geçmediğine bakar: yayımcı önce (açık işlem) → başlık-yalnız güncelleme bekler → yayım commit olur → güncelleme geçerse
   * YAYIMLANMIŞ teklifin başlığı değişmiştir. İhlal listesi döner (boşsa veri korunuyor).
   * ÖLÇÜLMEDİ: kalem yazımında toplam sapması; yayım sonrası kalem yazımını ayrıca quote_items_durum_kilidi engeller (üçüncü hat), bu kolda ayrı mutant kurulmadı.
   */
  async function veriKoluOlc(dbAd: string, k: Client): Promise<string[]> {
    const ihlal: string[] = []
    const Hk = arac(k)
    const bekle = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
    const q = await Hk.yeni(U.satisA, T_A, CARI_BASLIK({ teslim_tarihi: '2027-01-10' }), [KALEM({ qty: 2, unit_price: 100 })])
    const yay = await baglan(dbAd)
    await yay.query('begin')
    await yay.query('set local role authenticated')
    await yay.query("select set_config('request.jwt.claims', $1, true)", [claims(U.yoneticiA, T_A)])
    await yay.query("select public.admin_publish_quote($1::uuid, now() + interval '30 days', 'TRY')", [q])
    const g = Hk.hata(() => Hk.gun(U.satisA, T_A, q, { teslim_tarihi: '2027-12-12' }))
    await bekle(700)
    await yay.query('commit')
    const h = await g
    const t = await Hk.teklif(q)
    if (t.status !== 'quoted') ihlal.push(`yayim tamamlanmadi: ${String(t.status)}`)
    if (t.teslim_tarihi !== '2027-01-10') ihlal.push(`yayimlanmis teklifin basligi degisti (teslim_tarihi ${String(t.teslim_tarihi)}); guncelle sonucu: ${h?.kod ?? 'basarili'}`)
    if (h?.kod !== '55000') ihlal.push(`yayim once: guncelle 55000 yerine ${h?.kod ?? 'basarili'} verdi`)
    return ihlal
  }

  it('güncelle VERİ kolu: gerçek migration yayım sonrası başlığı korur (55000); for update VE status koşulu BİRLİKTE kalkınca yayımlanmış teklifin başlığı değişir (kırmızı)', async () => {
    const m = lf(YOL.mig)
    const gercek = await klon('verigercek')
    await gercek.k.query(m)
    await sifirla(gercek.k)
    expect(await veriKoluOlc(gercek.ad, gercek.k)).toEqual([])
    const fu = boz(m, 'from public.venthub_quotes q where q.id = p_teklif and q.tenant_id = v_kiraci for update;', 'from public.venthub_quotes q where q.id = p_teklif and q.tenant_id = v_kiraci;')
    const ikisiz = boz(fu, "where id = p_teklif and tenant_id = v_kiraci and status = 'draft' and source = 'manual';", 'where id = p_teklif and tenant_id = v_kiraci;')
    const { k, ad } = await klon('boziki')
    await k.query(ikisiz)
    await sifirla(k)
    const ihlal = await veriKoluOlc(ad, k)
    expect(ihlal.length, 'for update ve status kosulu birlikte kalkinca veri kolu kirmizi vermedi: kapi kor').toBeGreaterThan(0)
    expect(ihlal.join(' | ')).toMatch(/basligi degisti/)
  }, 90_000)

  it('BOZMA 8 (for update kaldırılır): sürüm sınavının iki oturum kolu KIRMIZI verir (B, A commit olunca PT409 yerine A yı ezer)', async () => {
    const m = lf(YOL.mig)
    const bozuk = boz(m, 'from public.venthub_quotes q where q.id = p_teklif and q.tenant_id = v_kiraci for update;', 'from public.venthub_quotes q where q.id = p_teklif and q.tenant_id = v_kiraci;')
    const { k, ad } = await klon('bozsurumfu')
    await k.query(bozuk)
    await sifirla(k)
    const ihlal = await surumOlc(ad, k)
    expect(ihlal.length, 'for update yokken iki oturum kolu kirmizi vermedi: kapi kor').toBeGreaterThan(0)
    expect(ihlal.join(' | ')).toMatch(/iki oturum/)
  }, 90_000)

  it("BOZMA 9 (değişiklik-yok dönüşü 'surum', null): DB updated_at ile eşitlik ölçümü KIRMIZI verir", async () => {
    const m = lf(YOL.mig)
    const bozuk = boz(m, /'surum', v_q\.updated_at\)/g, "'surum', null)")
    const { k, ad } = await klon('bozsurumnull')
    await k.query(bozuk)
    await sifirla(k)
    const ihlal = await surumOlc(ad, k)
    expect(ihlal.length, 'no-op donusunde surum null iken sinav kirmizi vermedi: kapi kor').toBeGreaterThan(0)
    expect(ihlal.join(' | ')).toMatch(/degisiklik yok: donen surum/)
  }, 90_000)

  it('BOZMA 10 (sürüm karşılaştırması saniyeye kırpılır): 1 mikrosaniyelik bayat sürüm kolu KIRMIZI verir', async () => {
    const m = lf(YOL.mig)
    const bozuk = boz(m, 'if v_q.updated_at is distinct from p_beklenen_surum then', "if date_trunc('second', v_q.updated_at) is distinct from date_trunc('second', p_beklenen_surum) then")
    const { k, ad } = await klon('bozkirp')
    await k.query(bozuk)
    await sifirla(k)
    const ihlal = await surumOlc(ad, k)
    expect(ihlal.length, 'kirpilmis karsilastirmada mikrosaniye kolu kirmizi vermedi: kapi kor').toBeGreaterThan(0)
    expect(ihlal.join(' | ')).toMatch(/1 mikrosaniye/)
  }, 90_000)

  it("BOZMA 12 (tetikteki 'teklif_kilitli' kontrolü kaldırılır): yayım yarışı sınavı KIRMIZI verir (kalem yazımı yayımdan sonra commit olur)", async () => {
    const m = lf(YOL.mig)
    const bozuk = boz(m, /if v_kilitli > 0 then\n    raise exception 'teklif_kilitli'[^;]*;\n  end if;/, '')
    const { k, ad } = await klon('bozkilit')
    await k.query(bozuk)
    await sifirla(k)
    const ihlal = await yayimYarisiOlc(ad, k)
    expect(ihlal.length, 'teklif_kilitli kontrolu yokken yayim yarisi sinavi kirmizi vermedi: kapi kor').toBeGreaterThan(0)
    expect(ihlal.join(' | ')).toMatch(/yayim yarisi/)
  }, 90_000)

  it("BOZMA 13 (kilit kontrolü yalnız UPDATE'te bırakılır): INSERT ve DELETE yayım yarışı kolları KIRMIZI, UPDATE kolu yeşil kalır", async () => {
    const m = lf(YOL.mig)
    const bozuk = boz(m, 'if v_kilitli > 0 then', "if v_kilitli > 0 and tg_op = 'UPDATE' then")
    const { k, ad } = await klon('bozkilitud')
    await k.query(bozuk)
    await sifirla(k)
    expect(await yayimYarisiOlc(ad, k, 'update'), 'UPDATE kolu bu mutantta yesil kalmali').toEqual([])
    for (const tur of ['insert', 'delete'] as const) {
      const ihlal = await yayimYarisiOlc(ad, k, tur)
      expect(ihlal.length, `${tur}: kontrol yalniz UPDATE te iken yayim yarisi kolu kirmizi vermedi: kapi kor`).toBeGreaterThan(0)
      expect(ihlal.join(' | '), tur).toMatch(/yayim yarisi/)
    }
  }, 120_000)

  it('BOZMA 14 (UPDATE tetiği eski geçiş tablosunu okumaz): kalem taşıma kolu KIRMIZI verir (eski başlığın damgası ilerlemez)', async () => {
    const m = lf(YOL.mig)
    const bozuk = boz(m, / union select y\.quote_id, y\.tenant_id from eski y/g, '')
    const { k } = await klon('bozeski')
    await k.query(bozuk)
    await sifirla(k)
    const Hk = arac(k)
    const a = await Hk.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM()])
    const b = await Hk.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM()])
    const sa = await Hk.surum(a)
    await k.query('update public.venthub_quote_items set quote_id = $2 where quote_id = $1', [a, b])
    expect(await Hk.surum(a), 'eski tablo okunmuyorken eski baslik damgasi ilerledi: kapi kor').toBe(sa)
  }, 60_000)

  it('BOZMA 11 (üç sürüm tetiği kaldırılır): kalem yolları sınavı KIRMIZI verir', async () => {
    const m = lf(YOL.mig)
    const bozuk = boz(boz(m, /create or replace trigger trg_quote_items_surum_[a-z]+[\s\S]*?for each statement execute function public\.quote_items_baslik_surumu\(\);/g, ''), /if v_say <> 3 then\n    raise exception 'sts175 son-guard: surum tetigi[^;]*;\n  end if;/, '')
    const { k } = await klon('boztetik')
    await k.query(bozuk)
    await sifirla(k)
    const ihlal = await kalemYollariOlc(k)
    expect(ihlal.length, 'tetiksiz kopyada kalem yollari sinavi kirmizi vermedi: kapi kor').toBeGreaterThan(0)
    const s = ihlal.join(' | ')
    for (const yol of ['admin UPDATE', 'admin INSERT', 'DELETE']) expect(s, yol).toContain(yol)
  }, 90_000)

  it('BOZMA 5 (değişiklik-yok erken dönüşü kaldırılır): aynı değerle çağrı updated_at ilerletir ve denetim satırı yazar (kırmızı); gerçek migration yeşil (yukarıdaki kol)', async () => {
    const m = lf(YOL.mig)
    const bozuk = boz(m, 'if coalesce(array_length(v_degisen, 1), 0) = 0 then', 'if false then')
    const { k } = await klon('bozerken')
    await k.query(bozuk)
    await sifirla(k)
    const Hk = arac(k)
    const id = await Hk.yeni(U.satisA, T_A, CARI_BASLIK({ teslim_tarihi: '2027-06-06' }), [KALEM()])
    const once = await Hk.teklif(id)
    await Hk.gun(U.satisA, T_A, id, { teslim_tarihi: '2027-06-06' })
    const sonra = await Hk.teklif(id)
    const denetim = (await k.query<{ n: number }>("select count(*)::int as n from public.admin_audit_log where row_pk = $1 and action = 'quote_manual_update'", [id])).rows[0]?.n
    expect(sonra.updated_at, 'erken donus kalkinca updated_at ilerlemedi: kapi kor').not.toEqual(once.updated_at)
    expect(denetim).toBe(1)
  }, 60_000)

  it('BOZMA 6 (sürüm karşılaştırması kaldırılır): bayat sürüm ve iki oturum kolu KIRMIZI verir', async () => {
    const m = lf(YOL.mig)
    const bozuk = boz(m, 'if v_q.updated_at is distinct from p_beklenen_surum then', 'if false then')
    const { k, ad } = await klon('bozsurum')
    await k.query(bozuk)
    await sifirla(k)
    const ihlal = await surumOlc(ad, k)
    expect(ihlal.length, 'surum karsilastirmasi yokken surum sinavi kirmizi vermedi: kapi kor').toBeGreaterThan(0)
    const s = ihlal.join(' | ')
    expect(s).toMatch(/bayat surum/)
    expect(s).toMatch(/iki oturum/)
  }, 90_000)

  it('BOZMA 7 (NULL sürüm kapısı kaldırılır): NULL kolu KIRMIZI verir (kör yazım yerine PT409 döner)', async () => {
    const m = lf(YOL.mig)
    const bozuk = boz(m, 'if p_beklenen_surum is null then', 'if false then')
    const { k, ad } = await klon('boznull')
    await k.query(bozuk)
    await sifirla(k)
    const ihlal = await surumOlc(ad, k)
    expect(ihlal.length, 'NULL kapisi yokken surum sinavi kirmizi vermedi: kapi kor').toBeGreaterThan(0)
    expect(ihlal.join(' | ')).toMatch(/NULL surum/)
  }, 90_000)

  it('BOZMA 4 (yeniden türetme KOŞULSUZ yapılır): koşullu çözümleme sınavı KIRMIZI verir ((a) yetkili kayar, (b) e-posta yenilenir, (c) pasif cari kilitler); gerçek migration yeşildir', async () => {
    const m = lf(YOL.mig)
    const bozuk = boz(m, /v_coz := v_baslik_var and \([^;]*\);/g, 'v_coz := true;')
    expect((bozuk.match(/v_coz := true;/g) ?? []).length, 'iki dalda da kosul kaldirilmali').toBe(2)
    const { k } = await klon('bozkosul')
    await k.query(bozuk)
    await sifirla(k)
    const ihlal = await kosulluOlc(k)
    expect(ihlal.length, 'koşulsuz yeniden türetme koşullu çözümleme sınavında kırmızı vermedi: kapı kör').toBeGreaterThan(0)
    const s = ihlal.join(' | ')
    expect(s).toMatch(/\(a\)/)
    expect(s).toMatch(/\(b\)/)
    expect(s).toMatch(/\(c\)/)
  }, 90_000)

  /** Yetki ölçümü: ihlal listesi döner (boşsa kapı sağlam). */
  async function yetkiOlc(k: Client): Promise<string[]> {
    const ihlal: string[] = []
    const Hk = arac(k)
    // Yönetici açar, 'ekle' yetkili firma rolünü SORUMLU yapar (sahiplik geçer: yalnız kapı engeller).
    const id = await Hk.yeni(U.yoneticiA, T_A, CARI_BASLIK(), [KALEM()])
    await Hk.olarak(U.yoneticiA, T_A, () => k.query('select public.quote_sorumlu_ata($1::uuid, $2::uuid)', [id, U.firmaEkleA]))
    const h = await Hk.hata(() => Hk.gun(U.firmaEkleA, T_A, id, { teslim_tarihi: '2027-05-01' }))
    if (h?.kod !== '42501') ihlal.push(`ekle yetkili (degistir yok) sorumlu rol guncelleyebildi: ${h?.kod ?? 'basarili'}`)
    // pozitif kontrol: 'degistir' yetkili sorumlu geçer
    const id2 = await Hk.yeni(U.satisA, T_A, CARI_BASLIK(), [KALEM()])
    const h2 = await Hk.hata(() => Hk.gun(U.satisA, T_A, id2, { teslim_tarihi: '2027-05-01' }))
    if (h2 !== null) ihlal.push(`pozitif kontrol: degistir yetkili sorumlu guncelleyemedi: ${h2.kod}`)
    return ihlal
  }

  it("BOZMA 2 ('degistir' yerine 'ekle'): yetki sınavı KIRMIZI verir; gerçek migration'da yeşildir", async () => {
    const m = lf(YOL.mig)
    const gercek = await klon('yetkigercek')
    await gercek.k.query(m)
    await sifirla(gercek.k)
    expect(await yetkiOlc(gercek.k)).toEqual([])
    const bozuk = boz(m, "public.erp_yetki_alan_k('teklif', 'degistir')", "public.erp_yetki_alan_k('teklif', 'ekle')")
    const { k } = await klon('bozyetki')
    await k.query(bozuk)
    await sifirla(k)
    const ihlal = await yetkiOlc(k)
    expect(ihlal.length, "'ekle' kapisiyla yetki sinavi kirmizi vermedi: kapi kor").toBeGreaterThan(0)
    expect(ihlal.join(' | ')).toMatch(/guncelleyebildi/)
  }, 60_000)

  /** Ön-guard ölçümü: sürüklenmiş (boşluk eklenmiş) kaynak gövdede migration ÖN-GUARD İLE (işe başlamadan) durmalı. İhlal listesi döner. */
  async function onGuardOlc(etiket: string, sql: string): Promise<{ ihlal: string[]; hata: PgHata | null; guncelle: boolean }> {
    const s = await guardDene(etiket, (k) => govdeDegistir(k, 'public.quote_manual_taslak_olustur(jsonb, jsonb)', (g) => g + ' '), sql)
    const ihlal: string[] = []
    if (s.hata === null) ihlal.push('migration surukelenmis govdede durmadi')
    else if (!s.hata.mesaj.includes('sts175 guard:')) ihlal.push(`on-guard devreye girmedi (mesaj: ${s.hata.mesaj})`)
    return { ihlal, hata: s.hata, guncelle: s.sonra.guncelle }
  }

  it('BOZMA 3 (ön-guard kaldırılır): guard sınavı KIRMIZI verir; son-guard ikinci hat olarak yine durdurur; İKİSİ de kaldırılırsa migration sürüklenmiş gövdenin üstüne biner (guardlar gerçekten yük taşıyor)', async () => {
    const m = lf(YOL.mig)
    expect((await onGuardOlc('bozg0', m)).ihlal).toEqual([])
    const onGuardsiz = boz(m, /do \$guard\$[\s\S]*?\$guard\$;/, '')
    const ikiliGuardsiz = boz(onGuardsiz, /do \$son\$[\s\S]*?\$son\$;/, '')
    const b1 = await onGuardOlc('bozg1', onGuardsiz)
    expect(b1.ihlal.length, 'on-guard yokken guard sinavi kirmizi vermedi: kapi kor').toBeGreaterThan(0)
    expect(b1.hata?.mesaj).toContain('son-guard')
    const b2 = await onGuardOlc('bozg2', ikiliGuardsiz)
    expect(b2.hata, 'iki guard da yokken migration durmadi: guardlar yuk tasimiyor').toBeNull()
    expect(b2.guncelle).toBe(true)
  }, 120_000)
})
