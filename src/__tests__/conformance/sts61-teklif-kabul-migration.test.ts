import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * STS-61 · INV-TEKLIF-KABUL-MIGRATION-1 — hesapsız teklif kabulü migration'ının METİN kapıları (CI paketinde koşar; davranış kanıtı
 * `sts61-teklif-kabul-pg.test.ts` gerçek Postgres'tedir ve bilerek bozulmuş kopyalarla kırmızı gösterilir).
 *
 * SINIR (yazılı): kaynak metni okur, canlı veritabanını değil; canlıdaki etkinlik merge sonrası migration'ın kendi işlem içi doğrulama
 * bloğu ve salt okuma ACL sorgusuyla ölçülür.
 */

const KOK = path.resolve(__dirname, '../../..')
const AD = '20261223200000_sts61_teklif_kabul_belirtec_kanit'
const MIG_DIZINI = path.join(KOK, 'supabase/migrations')
const GERI_ALMA = path.join(KOK, `scripts/db/geri-alma/${AD}.geri-al.sql`)

const lf = (yol: string): string => fs.readFileSync(yol, 'utf8').replace(/\r\n/g, '\n')
const kodMetni = (sql: string): string => sql.replace(/--[^\n]*/g, '')
const bosluksuz = (s: string): string => s.replace(/\s+/g, ' ').trim()

const MIG = lf(path.join(MIG_DIZINI, `${AD}.sql`))
const KOD = bosluksuz(kodMetni(MIG))

const SERVICE_ROLE_FONKSIYONLARI = [
  'teklif_kabul_belirtec_ver(uuid, uuid, text, timestamptz)',
  'teklif_kabul_kod_ver(uuid, text, text, text, text)',
  'teklif_kabul_eylem_kaydet(uuid, text, text, text, inet, integer, numeric, text, text, jsonb, text, text, text)',
  'teklif_kabul_kaniti_maskele(uuid, uuid, text, uuid)',
]
const KAPALI_FONKSIYONLAR = [
  'teklif_kabul_sinir(text)',
  'teklif_suresi_doldu(timestamptz)',
  'teklif_kabul_kaniti_degismez()',
  'enforce_quote_status_transition()',
  'teklif_kabul_kod_kontrol(uuid, text, text)',
]

describe('INV-TEKLIF-KABUL-MIGRATION-1 · migration metni', () => {
  it('geri alma dosyası aynı damgayla var; damga 14 hane ve tek migration', () => {
    expect(fs.existsSync(GERI_ALMA), 'geri alma dosyasi yok').toBe(true)
    const damga = AD.split('_')[0]
    expect(damga).toMatch(/^\d{14}$/)
    expect(fs.readdirSync(MIG_DIZINI).filter((a) => a.startsWith(`${damga}_`))).toEqual([`${AD}.sql`])
  })

  it('kalıp: zaman aşımları işlemden önce, tek begin/commit, işlem içi doğrulama bloğu commit öncesinde', () => {
    const kod = kodMetni(MIG)
    expect(kod.indexOf('set lock_timeout')).toBeGreaterThanOrEqual(0)
    expect(kod.indexOf('set lock_timeout')).toBeLessThan(kod.indexOf('begin;'))
    expect(kod.match(/\bbegin;/g)?.length).toBe(1)
    expect(kod.match(/\bcommit;/g)?.length).toBe(1)
    expect(kod.lastIndexOf("raise exception 'STS-61")).toBeLessThan(kod.lastIndexOf('commit;'))
  })

  it('CHECK kısıtları NOT VALID eklenir, VALIDATE ayrı ifadedir (INV-MIGRATION-3)', () => {
    expect(KOD).toMatch(/venthub_quotes_buyer_kind_ck check \(buyer_kind is null or buyer_kind in \('tuketici', 'ticari'\)\) not valid/)
    expect(KOD).toMatch(/venthub_quotes_accept_channel_check check \(accept_channel is null or accept_channel in \('site', 'email', 'phone', 'link_code'\)\) not valid/)
    expect(KOD).toContain('validate constraint venthub_quotes_buyer_kind_ck')
    expect(KOD).toContain('validate constraint venthub_quotes_accept_channel_check')
    expect(KOD).toContain('validate constraint quote_email_events_event_check')
  })

  it('buyer_kind NULLABLE eklenir (şart yayıma değil kabule konur)', () => {
    expect(KOD).toContain('add column if not exists buyer_kind text;')
    expect(KOD).not.toMatch(/buyer_kind text not null/)
  })

  it('tüm yeni fonksiyonlar SECURITY DEFINER ve search_path sabit; sahip postgres', () => {
    for (const imza of [...SERVICE_ROLE_FONKSIYONLARI, 'teklif_kabul_kod_kontrol(uuid, text, text)', 'enforce_quote_status_transition()']) {
      const ad = imza.split('(')[0]
      const bas = KOD.search(new RegExp(`create or replace function public\\.${ad}\\(`))
      expect(bas, `${ad} tanimi yok`).toBeGreaterThanOrEqual(0)
      const baslik = KOD.slice(bas, KOD.indexOf(' as $', bas))
      expect(baslik, `${ad} SECURITY DEFINER degil`).toContain('security definer')
      expect(baslik, `${ad} search_path sabit degil`).toContain('set search_path = pg_catalog, public, pg_temp')
      expect(KOD, `${ad} sahibi postgres degil`).toContain(`alter function public.${imza} owner to postgres`)
    }
  })

  it('⭐dört işlev: REVOKE public, anon, authenticated ADIYLA; GRANT yalnız service_role', () => {
    for (const imza of SERVICE_ROLE_FONKSIYONLARI) {
      expect(KOD, imza).toContain(`revoke all on function public.${imza} from public, anon, authenticated;`)
      expect(KOD, imza).toContain(`grant execute on function public.${imza} to service_role;`)
    }
    // hiçbir GRANT public/anon/authenticated'a gitmez
    expect(KOD).not.toMatch(/grant [^;]* to [^;]*\b(public|anon|authenticated)\b/)
  })

  it('⭐iç yardımcılar ve tetik fonksiyonları dört role de KAPALI', () => {
    for (const imza of KAPALI_FONKSIYONLAR) {
      expect(KOD, imza).toContain(`revoke all on function public.${imza} from public, anon, authenticated, service_role;`)
      expect(KOD, imza).not.toContain(`grant execute on function public.${imza}`)
    }
  })

  it('⭐tablolar: RLS açık, istemci rollerine ADIYLA REVOKE; kanıtta service_role yalnız SELECT (yazım DEFINER fonksiyondan)', () => {
    for (const tablo of ['teklif_kabul_belirteci', 'teklif_kabul_kod', 'teklif_kabul_kaniti']) {
      expect(KOD, tablo).toContain(`alter table public.${tablo} enable row level security;`)
      expect(KOD, tablo).toContain(`revoke all on public.${tablo} from public, anon, authenticated, service_role;`)
    }
    expect(KOD.match(/grant [a-z, ]+ on public\.teklif_kabul_\w+ to \w+/g)).toEqual(['grant select on public.teklif_kabul_kaniti to service_role'])
    expect(KOD).not.toMatch(/create policy/)
  })

  it('authenticated\'tan üç kabul kolonunun UPDATE yetkisi alınır; status (ret yolu) dokunulmaz', () => {
    expect(KOD).toContain('revoke update (accepted_at, accept_channel, accepted_revision_no) on public.venthub_quotes from authenticated;')
    expect(KOD).not.toMatch(/revoke update \([^)]*\bstatus\b/)
  })

  it('muhatap kilidi KANIT satırına bağlı; karşılaştırmalar is distinct from; eylem süzgeci ve kiracı var', () => {
    expect(KOD).toContain("where k.eylem = 'kabul' and k.quote_id = new.id")
    expect(KOD).toContain('k.quote_id = new.id')
    expect(KOD).toContain('k.tenant_id = new.tenant_id')
    expect(KOD).toContain('k.revision_no is not distinct from new.accepted_revision_no')
    expect(KOD).toContain('k.toplam_kdv_haric is not distinct from new.total_amount')
    expect(KOD).toContain('k.para_birimi is not distinct from new.currency')
    expect(KOD).toContain('k.buyer_kind is not distinct from new.buyer_kind')
    expect(KOD).toContain('new.accept_channel is distinct from \'link_code\'')
    expect(KOD).toContain('new.buyer_kind is null')
    expect(KOD).toContain('new.accepted_revision_no is distinct from new.revision_no')
    // NULL'ı geçiren düz eşitsizlik yok
    expect(KOD).not.toMatch(/accepted_revision_no\s*(<>|!=)/)
  })

  it('süre/sürüm kapısı her çağıran için: superseded_by, teklif_suresi_doldu(valid_until), accepted_revision_no', () => {
    const i = KOD.indexOf("if new.status = 'accepted' then")
    expect(i).toBeGreaterThanOrEqual(0)
    const blok = KOD.slice(i, i + 400)
    expect(blok).toContain('new.superseded_by is not null')
    expect(blok).toContain('public.teklif_suresi_doldu(new.valid_until)')
    expect(blok).toContain('new.accepted_revision_no is distinct from new.revision_no')
  })

  it('geçiş haritası quote_v2 ile birebir (INV-QUOTE-1 sözdizimi sözleşmesi)', () => {
    const v2 = bosluksuz(kodMetni(lf(path.join(MIG_DIZINI, '20260826233000_quote_v2_schema.sql'))))
    for (const gecis of [
      "if old.status = 'requested' and new.status in ('draft', 'rejected') then",
      "if old.status = 'draft' and new.status in ('quoted', 'cancelled') then",
      "if old.status = 'quoted' and new.status in ('accepted', 'rejected', 'expired', 'superseded', 'cancelled') then",
      "if old.status = 'accepted' and new.status in ('converted') then",
    ]) {
      expect(v2, `v2'de yok: ${gecis}`).toContain(gecis)
      expect(KOD, `yeni tetikte yok: ${gecis}`).toContain(gecis)
    }
  })

  it('kod fonksiyonu yanlış kodda RETURN eder (RAISE sayacı geri sarardı); sayaç kümülatif ve yeni kod sıfırlamaz', () => {
    const i = KOD.indexOf('create or replace function public.teklif_kabul_kod_kontrol')
    const j = KOD.indexOf('alter function public.teklif_kabul_kod_kontrol')
    const govde = KOD.slice(i, j)
    expect(govde).toContain("return 'kod_yanlis';")
    expect(govde).not.toMatch(/raise exception/)
    const ver = KOD.slice(KOD.indexOf('create or replace function public.teklif_kabul_kod_ver'), KOD.indexOf('alter function public.teklif_kabul_kod_ver'))
    expect(ver).not.toMatch(/yanlis_deneme\s*=/)
  })

  it('kanıt tablosu: değişmezlik tetikleri (UPDATE/DELETE satır, TRUNCATE ifade) ve tek karar dizini', () => {
    expect(KOD).toContain('before update or delete on public.teklif_kabul_kaniti for each row')
    expect(KOD).toContain('before truncate on public.teklif_kabul_kaniti for each statement')
    expect(KOD).toContain("create unique index if not exists uq_teklif_kabul_kaniti_karar on public.teklif_kabul_kaniti (quote_id, revision_no) where eylem in ('kabul', 'ret')")
    expect(KOD).toContain('foreign key (tenant_id, quote_id) references public.venthub_quotes (tenant_id, id) on delete restrict')
  })

  it('belirteç: özet saklanır (düz değer kolonu yok), (teklif, revizyon) başına tek aktif belirteç, bileşik kiracı FK', () => {
    const tablo = KOD.slice(KOD.indexOf('create table if not exists public.teklif_kabul_belirteci'), KOD.indexOf('create table if not exists public.teklif_kabul_kod'))
    expect(tablo).toContain('belirtec_ozeti text not null')
    expect(tablo).not.toMatch(/\bbelirtec text\b|\btoken text\b|\bkod text\b/)
    expect(tablo).toContain('foreign key (tenant_id, quote_id) references public.venthub_quotes (tenant_id, id)')
    expect(KOD).toContain('create unique index if not exists uq_teklif_kabul_belirteci_aktif on public.teklif_kabul_belirteci (quote_id, revision_no) where iptal_at is null')
  })

  it('eşik değeri YAZILMAZ: firma_ayar\'a insert/update yok; yapılandırma anahtarları okunur, tanımsızsa fail-closed', () => {
    expect(KOD).not.toMatch(/insert into public\.firma_ayar|update public\.firma_ayar/)
    expect(KOD).toContain("'kabul_ek_teyit_esigi'")
    expect(KOD).toContain("'kabul_ek_teyit_para_birimi'")
    expect(KOD).toContain('v_teyit := v_esik is null or v_esik_para is null')
  })

  it('sır ve düz kod/belirteç yok: HMAC özeti Edge\'de hesaplanır (pgcrypto/hmac çağrısı ya da sabit anahtar yazılmaz)', () => {
    expect(KOD).not.toMatch(/\bhmac\s*\(|crypt\s*\(|gen_salt/i)
    expect(KOD).not.toMatch(/service_role_key|sk_live|secret\s*=/i)
  })

  it('muhatap kilidi user_id\'nin şimdiki değerine bakmaz; dolu user_id boşaltılamaz; ek teyit user_id\'den bağımsız ve onaylayanı ister', () => {
    expect(KOD).toContain('old.user_id is null or new.user_id is null or new.accept_channel is not distinct from \'link_code\'')
    expect(KOD).toContain('if old.user_id is not null and new.user_id is null then')
    expect(KOD).toContain('old.user_id is distinct from new.user_id')
    const teyit = KOD.slice(KOD.indexOf('and k.teyit_gerekli') - 300, KOD.indexOf('and k.teyit_gerekli') + 300)
    expect(teyit).toContain("k.eylem = 'kabul'")
    expect(teyit).toContain('new.accept_confirmed_at is not null and new.accept_confirmed_by is not null')
    expect(teyit).toContain('new.accept_confirmed_at >= k.sunucu_damgasi')
    expect(teyit).not.toContain('user_id')
  })

  it('kanıt belirtece (belirteç, kiracı, teklif, revizyon) bileşik bağlıdır; belirteçte aynı dörtlü UNIQUE; service_role kanıta INSERT almaz', () => {
    expect(KOD).toContain('foreign key (belirtec_id, tenant_id, quote_id, revision_no) references public.teklif_kabul_belirteci (id, tenant_id, quote_id, revision_no) on delete restrict')
    expect(KOD).toContain('constraint teklif_kabul_belirteci_bilesik_uq unique (id, tenant_id, quote_id, revision_no)')
    expect(KOD).not.toMatch(/grant [^;]*insert[^;]* on public\.teklif_kabul_kaniti/)
  })

  it('sayaçlar belirteç yenilenince devredilir; eşikte revizyon kilitli; karar kanıtı varsa belirteç ve kod verilmez', () => {
    const ver = KOD.slice(KOD.indexOf('create or replace function public.teklif_kabul_belirtec_ver'), KOD.indexOf('alter function public.teklif_kabul_belirtec_ver'))
    expect(ver).toContain("return 'kilitli'")
    expect(ver).toContain("return 'karar_verilmis'")
    expect(ver).toContain("return 'sinir'")
    expect(ver).toContain('v_yanlis, v_gonderim, v_son, v_onceki')
    const kod = KOD.slice(KOD.indexOf('create or replace function public.teklif_kabul_kod_ver'), KOD.indexOf('alter function public.teklif_kabul_kod_ver'))
    expect(kod).toContain("'karar_verilmis'")
    expect(kod).toContain("p_kanal is distinct from 'eposta'")
    expect(KOD).not.toMatch(/p_zorla/)
  })

  it('kod_ver ve eylem_kaydet kiracı alır ve belirtecin kiracısıyla karşılaştırır; kilit sırası önce teklif sonra belirteç', () => {
    for (const ad of ['teklif_kabul_kod_ver', 'teklif_kabul_eylem_kaydet']) {
      const govde = KOD.slice(KOD.indexOf(`create or replace function public.${ad}`), KOD.indexOf(`alter function public.${ad}`))
      expect(govde, ad).toContain('p_tenant_id uuid')
      expect(govde, ad).toContain('b.tenant_id is distinct from p_tenant_id')
      const teklifKilidi = govde.indexOf('from public.venthub_quotes where id = b.quote_id and tenant_id = b.tenant_id for update')
      const belirtecKilidi = govde.indexOf('from public.teklif_kabul_belirteci where id = b.id for update')
      expect(teklifKilidi, ad).toBeGreaterThan(0)
      expect(belirtecKilidi, ad).toBeGreaterThan(teklifKilidi)
    }
  })

  it('tüketicide onBilgi + mesafeli ikisi de true şart (fonksiyon ve tablo CHECK\'i); onaylar boyutu ve beyan özeti sınırlı', () => {
    expect(KOD).toContain("buyer_kind <> 'tuketici' or coalesce((onaylar -> 'onBilgi') = 'true'::jsonb and (onaylar -> 'mesafeli') = 'true'::jsonb, false)")
    expect(KOD).toContain("and not coalesce((p_onaylar -> 'onBilgi') = 'true'::jsonb and (p_onaylar -> 'mesafeli') = 'true'::jsonb, false)")
    expect(KOD).toContain('octet_length(onaylar::text) <= 2000')
    expect(KOD).toContain("beyan_ozeti ~ '^[0-9a-f]{64}$'")
  })

  it('maskele: neden + aktör, denetim izi aynı işlemde, quoted iken reddeder, kod satırı ve accept_ip temizlenir', () => {
    const m = KOD.slice(KOD.indexOf('create or replace function public.teklif_kabul_kaniti_maskele'), KOD.indexOf('alter function public.teklif_kabul_kaniti_maskele'))
    expect(m).toContain('p_neden text, p_aktor uuid')
    expect(m).toContain("if q.status = 'quoted' then")
    expect(m).toContain("return 'maske_reddedildi'")
    expect(m).toContain('insert into public.admin_audit_log')
    expect(m).toContain('delete from public.teklif_kabul_kod')
    expect(m.indexOf('delete from public.teklif_kabul_kod')).toBeLessThan(m.indexOf("return 'maske_yok'"))
    expect(m).toContain('update public.venthub_quotes set accept_ip = null')
    expect(m).not.toMatch(/contact_/)
  })

  it('kabul sonrası kabul alanları donar; converted kanal ve kanıta bakar; kullanılmış belirteç karar_verilmis döner', () => {
    expect(KOD).toContain('(old.accept_channel, old.accepted_revision_no, old.accepted_at, old.total_amount, old.currency) is distinct from (new.accept_channel, new.accepted_revision_no, new.accepted_at, new.total_amount, new.currency)')
    expect(KOD).toContain("old.accept_channel is not distinct from 'link_code'")
    expect(KOD.match(/if found and b\.iptal_neden = 'kullanildi' then/g)?.length).toBe(2)
    expect(MIG).toContain('service_role anahtarının ve HMAC sırrının gizliliği kadar güvenilirdir')
    expect(MIG).toContain('contact_email değişirse kod adresi değişir')
  })

  it('geri alma: onaysız veri silmez, link_code satırı varken reddeder, kanıt satırı varken onayla bile reddeder, eski tetiği ve grant\'i geri verir', () => {
    const g = bosluksuz(kodMetni(lf(GERI_ALMA)))
    expect(g).toContain('kanit onayla bile silinmez')
    expect(g).toContain("sts61.geri_alma_veri_silme_onayi")
    expect(g).toContain("accept_channel = 'link_code'")
    expect(g).toContain('grant update (accepted_at, accept_channel, accepted_revision_no) on public.venthub_quotes to authenticated;')
    expect(g).toContain('create or replace function public.enforce_quote_status_transition()')
    expect(g).not.toMatch(/security definer/)
  })
})
