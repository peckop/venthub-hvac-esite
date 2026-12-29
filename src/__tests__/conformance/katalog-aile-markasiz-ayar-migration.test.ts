/**
 * INV-KATALOG-MARKASIZ-1 (KTL-391 / OPS-988): "seri açarken marka zorunlu" firma ayarı.
 *
 * YALNIZ metin eşlemesi: migration, geri alma ve ölçüm dosyasının birbirine uyduğunu ve güvenlik değişmezlerinin yerinde olduğunu sabitler.
 * Davranış kanıtı: scripts/db/ktl391-markasiz-olcum.sql (ÖNCE/SONRA kümelerinde; markalı satırlar birebir aynı, markasız yollar, kiracı yalıtımı).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const KOK = join(__dirname, '..', '..', '..')
const AD = '20261229180000_katalog_aile_markasiz_ayar'
const oku = (...p: string[]): string => readFileSync(join(KOK, ...p), 'utf8').replace(/\r\n/g, '\n')
const MIG = oku('supabase', 'migrations', `${AD}.sql`)
const GERI = oku('scripts', 'db', 'geri-alma', `${AD}.geri-al.sql`)
const OLCUM = oku('scripts', 'db', 'ktl391-markasiz-olcum.sql')
const KOD = MIG.split('\n').filter((s) => !s.trim().startsWith('--')).join('\n')

function parca(kaynak: string, bas: string, son: string): string {
  const a = kaynak.indexOf(bas)
  expect(a, `${bas} yok`).toBeGreaterThanOrEqual(0)
  const b = kaynak.indexOf(son, a)
  expect(b).toBeGreaterThan(a)
  return kaynak.slice(a, b)
}

describe('INV-KATALOG-MARKASIZ-1 · ayar ve yardımcı', () => {
  it('tek işlem; yeni tablo yok; ayar firma_ayar magaza alanında mantıksal anahtar', () => {
    expect(KOD).toMatch(/^\s*begin;/m)
    expect(KOD).toMatch(/^\s*commit;/m)
    expect(KOD).not.toMatch(/create table/i)
    expect(KOD).toContain('"seri_marka_zorunlu": "B"')
    expect(KOD).toMatch(/where f\.tenant_id = p_tenant_id and f\.alan = 'magaza'/)
  })

  it('yardımcı fail-closed: kayıt/anahtar yok ya da mantıksal değilse ZORUNLU; kimseye açık değil; kiracı kapsamlı', () => {
    const Y = parca(KOD, 'create or replace function public.katalog_seri_marka_zorunlu(', '\n$$;')
    expect(Y).toMatch(/security definer/)
    expect(Y).toMatch(/set search_path = ''/)
    expect(Y).toMatch(/if p_tenant_id is null then\s+return true;/)
    expect(Y).toMatch(/v_deger is null or jsonb_typeof\(v_deger\) <> 'object' then\s+return true;/)
    expect(Y).toMatch(/jsonb_typeof\(v_deger -> 'seri_marka_zorunlu'\) = 'boolean'/)
    expect(Y).toMatch(/, true\)/)
    expect(KOD).toContain('revoke all on function public.katalog_seri_marka_zorunlu(uuid) from public, anon, authenticated, service_role;')
    expect(KOD).not.toMatch(/grant execute on function public\.katalog_seri_marka_zorunlu/)
  })
})

describe('INV-KATALOG-MARKASIZ-1 · sunucu kapısı', () => {
  it('tetik INSERT ve UPDATE OF marka_id; eski markasız satıra dokunmaz; 23514; aynı yardımcıyı okur (kendi kiracısıyla)', () => {
    expect(KOD).toMatch(/alter table public\.katalog_aile alter column marka_id drop not null;/)
    const T = parca(KOD, 'create or replace function public.katalog_aile_marka_kapisi(', '\n$$;')
    expect(T).toMatch(/new\.marka_id is null and \(tg_op = 'INSERT' or old\.marka_id is not null or new\.tenant_id is distinct from old\.tenant_id\)/)
    expect(T).toMatch(/public\.katalog_seri_marka_zorunlu\(new\.tenant_id\)/)
    expect(T).toMatch(/errcode = '23514'/)
    // yardımcının EXECUTE izni olmayan çağıranlar (service_role) da kapıya takılmasın: tetik işlevi tanımlayıcı hakkıyla koşar
    expect(T).toMatch(/security definer/)
    expect(KOD).toMatch(/create trigger katalog_aile_marka_kapisi_tg before insert or update of marka_id, tenant_id on public\.katalog_aile/)
    expect(KOD).toContain('revoke all on function public.katalog_aile_marka_kapisi() from public, anon, authenticated, service_role;')
  })

  it('marka boşken üst aile olamaz (CHECK, NOT VALID sonra ayrı VALIDATE); kuru koşu kapı tetiğiyle aynı cevabı verir', () => {
    expect(KOD).toMatch(/add constraint katalog_aile_marka_ust_aile_ck check \(marka_id is not null or ust_aile_id is null\) not valid;/)
    expect(KOD).toMatch(/\$c\$;\nalter table public\.katalog_aile validate constraint katalog_aile_marka_ust_aile_ck;/)
    const D = parca(KOD, 'CREATE OR REPLACE FUNCTION "public"."katalog_satir_dogrula"', '\n$_$;')
    expect(D).toMatch(/nullif\(p_satir ->> 'marka_id', ''\) is null and \(p_eski is null or nullif\(p_eski ->> 'marka_id', ''\) is not null\)/)
    expect(D).toMatch(/public\.katalog_seri_marka_zorunlu\(v_t\)/)
    expect(D).toContain('marka zorunlu (firma ayarı magaza.seri_marka_zorunlu)')
    // imza ve ACL aynı kalır (create or replace eski izinleri korur)
    expect(D).toMatch(/"p_eski" "jsonb" DEFAULT NULL::"jsonb"\) RETURNS "text"\[\]/)
  })

  it('katalog_seri_ekle aynı yardımcıyı okur; sahte marka satırı açılmaz; imza ve ACL değişmedi', () => {
    const S = parca(KOD, 'create or replace function public.katalog_seri_ekle(', '\n$$;')
    expect(S).toMatch(/p_marka_id is null and v_marka_ad is null and public\.katalog_seri_marka_zorunlu\(p_tenant_id\)/)
    expect(S).toMatch(/a\.marka_id is not distinct from v_marka_id/)
    expect(S).toMatch(/v_marka_islem := 'yok'/)
    expect(S).not.toMatch(/'Markasız'|'markasiz'/i)
    expect(S).toMatch(/perform public\.katalog_yetki_coz\(p_tenant_id, 'panel'\)/)
    const IMZA = 'uuid, uuid, uuid, text, text, uuid, text, text, text, text, text'
    expect(KOD).toContain(`revoke all on function public.katalog_seri_ekle(${IMZA}) from public, anon, service_role;`)
    expect(KOD).toContain(`grant execute on function public.katalog_seri_ekle(${IMZA}) to authenticated;`)
    expect(KOD).not.toMatch(/insert into public\.katalog_marka[\s\S]{0,200}'Markas/i)
  })
})

describe('INV-KATALOG-MARKASIZ-1 · okuma yolları markalı satırda aynı kalır', () => {
  it('politika: marka koşulu "NULL ya da yayında"; ust_aile ve kategori koşulları aynen', () => {
    const P = parca(KOD, 'CREATE POLICY "katalog_aile_okuma_yayinda"', ';\n')
    expect(P).toMatch(/\("marka_id" IS NULL\) OR \(EXISTS/)
    expect(P).toMatch(/"p"\."id" = "katalog_aile"\."kategori_id"/)
    expect(P).toMatch(/"ust_aile_id" IS NULL/)
    expect(KOD).toMatch(/drop policy if exists "katalog_aile_okuma_yayinda" on public\.katalog_aile;/)
  })

  it('fiyat: marka left join ve marka yoksa ya da yayındaysa; sipariş: left join ve kalem kopyasında marka null olabilir', () => {
    const F = parca(KOD, 'CREATE OR REPLACE FUNCTION "public"."vitrin_fiyat_kiraci"', '\n$$;')
    expect(F).toMatch(/left join public\.katalog_marka mk on mk\.id = a\.marka_id and mk\.tenant_id = a\.tenant_id\n/)
    expect(F).toMatch(/and \(a\.marka_id is null or mk\.durum = 'yayinda'\)/)
    const M = parca(KOD, 'CREATE OR REPLACE FUNCTION "public"."misafir_siparis_olustur"', '\n$$;')
    expect(M).toMatch(/left join public\.katalog_marka mk on mk\.id = a\.marka_id and mk\.tenant_id = a\.tenant_id/)
    expect(M).toMatch(/'marka', case when mk\.id is null then null else jsonb_build_object\('kod', mk\.kod, 'ad', mk\.ad\) end/)
  })

  it('panel ağacı: markasız sayım toplamda, markalar listesine sahte satır girmez', () => {
    const A = parca(KOD, 'CREATE OR REPLACE FUNCTION "public"."katalog_panel_kategori_agaci"', '\n$$;')
    expect(A).toMatch(/left join public\.katalog_marka mk on mk\.tenant_id = p_tenant and mk\.id = sy\.marka_id/)
    expect(A).toMatch(/filter \(where mk\.id is not null\) as markalar/)
    expect(A).toMatch(/sum\(sy\.n\) as toplam/)
  })
})

describe('INV-KATALOG-MARKASIZ-1 · geri alma ve ölçüm', () => {
  it('geri alma: markasız satır varsa DURUR (veri silmez); sonra tetik, not null, politika, işlevler ve yardımcı eski hâle', () => {
    expect(GERI).toMatch(/marka_id is null\) then\s+raise exception 'geri alma durdu/)
    expect(GERI.indexOf('raise exception \'geri alma durdu')).toBeLessThan(GERI.indexOf('alter table public.katalog_aile alter column marka_id set not null'))
    // ayar anahtarı firma_ayar'da kalmışsa da DURUR (eski biçim kısıtı anahtarı tanımaz: sonradan yazımı kırar)
    expect(GERI).toMatch(/deger \? 'seri_marka_zorunlu'\) then\s+raise exception 'geri alma durdu/)
    expect(GERI).toMatch(/drop constraint if exists katalog_aile_marka_ust_aile_ck/)
    expect(GERI).toMatch(/CREATE OR REPLACE FUNCTION "public"."katalog_satir_dogrula"/)
    expect(GERI).toMatch(/drop trigger if exists katalog_aile_marka_kapisi_tg/)
    expect(GERI).toMatch(/drop function if exists public\.katalog_aile_marka_kapisi\(\)/)
    expect(GERI).toMatch(/drop function if exists public\.katalog_seri_marka_zorunlu\(uuid\)/)
    expect(GERI).toMatch(/join public\.katalog_marka mk on mk\.id = a\.marka_id and mk\.tenant_id = a\.tenant_id and mk\.durum = 'yayinda'/)
    expect(GERI).not.toMatch(/delete from|truncate/i)
    expect(GERI).not.toContain('"seri_marka_zorunlu"')
  })

  it('ölçüm betiği: ÖNCE/SONRA için markalı satır etiketi, kiracı B kapısı, rollback, kişisel veri yok', () => {
    expect(OLCUM).toMatch(/MARKALI: fiyat/)
    expect(OLCUM).toMatch(/MARKALI: siparis-donus/)
    expect(OLCUM).toMatch(/MARKALI: agac/)
    expect(OLCUM).toMatch(/B dogrudan yazim/)
    expect(OLCUM).toMatch(/^rollback;/m)
    expect(OLCUM).not.toMatch(/email|@[a-z0-9-]+\.[a-z]{2,}/i)
  })
})
