// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-SATIS-TALEP-3 · STS-48: satis_talep saklama imhası, iletişimle silme ve iki günlük tablosu (migration METNİ).
 * Davranış testi: `sts48-satis-talep-imha-pg.test.ts` (gerçek Postgres; CI'da koşar).
 *
 * Korunan kararlar (OPS düzeltmeleri 22 Aralık 2026 + güvenlik okuması, plan docs/plans/sts48-satis-talep-kvkk-kapanis-2026-12-22.md):
 *   - iki işlev SECURITY DEFINER + `set search_path = ''`; EXECUTE YALNIZ service_role (public, anon, authenticated alınır).
 *   - imha: parti sınırları 1..1000 ve 1..50 (varsayılan 500 × 40), parti sınırı KESİN (`id = any(array(... limit ... for update skip locked))`),
 *     kısa parti çıkışı, yalnız `saklama_bitis < now` satırları; kişisel veri kolonuna dokunmaz, hiçbir şey loglamaz.
 *   - iletişimle silme: kiracı ZORUNLU ve her sorgu kiracıyla sınırlı (kural 12); varsayılan KURU KİP; silme p_beklenen (kuru kipin sayısı)
 *     ister, farklıysa 22023; e-posta ve telefon İKİSİ verilirse AND; verilen ama boş değer 22023 (sessiz yok sayma yok); telefon `telefonOzu`
 *     (rakamlar, ≥10 ise son 10 hane); silme izi aynı işlemde; dönüş jsonb ve iki kip ayırt edilir.
 *   - günlükler (imha + silme) KİŞİSEL VERİ taşımaz (kolon allowlist'i), kiracılıdır, RLS açık, yazım RESTRICTIVE false, service_role YALNIZ select.
 *   - raise ve pg_notify kişisel kolon/parametre taşımaz.
 *   - pg_cron yalnız guard içinde; kurulu ortamda iş cron.job'da oluşmazsa migration DÜŞER; uzantı yoksa uyarı; `create extension` YOK.
 *   - `set local` zaman aşımı (oturuma sızmaz); mevcut tablo/fonksiyon/cron'a dokunulmaz (tek dokunuş satis_talep dizini).
 * Sabotaj kolu: her denetim, korunan satırı bozulmuş bir kopyada KIRMIZI vermelidir (aşağıda `sabote`); her sabotaj kopyanın GERÇEKTEN
 * değiştiğini doğrular (Windows'ta CRLF çok satırlı kalıbı sessizce kaçırırdı: dosya baştan LF'ye çevrilir) ve sabotajsız denetim bırakmaz.
 */

const KOK = path.resolve(__dirname, '../../..')
const lf = (s: string): string => s.replace(/\r\n/g, '\n')
const MIG = lf(fs.readFileSync(path.join(KOK, 'supabase/migrations/20261222140000_sts48_satis_talep_imha.sql'), 'utf8'))
const GERI = lf(fs.readFileSync(path.join(KOK, 'scripts/db/geri-alma/20261222140000_sts48_satis_talep_imha.geri-al.sql'), 'utf8'))

/** Yorum satırları atılmış çalıştırılabilir metin. */
function kod(s: string): string {
  return lf(s)
    .split('\n')
    .filter((l) => !/^\s*--/.test(l))
    .join('\n')
}
const M = kod(MIG)

const IMHA = /create or replace function public\.satis_talep_imha\([\s\S]*?\n\$f\$;/
const SIL = /create or replace function public\.satis_talep_sil_iletisim\([\s\S]*?\n\$f\$;/
const CRON_BLOK = /do \$cron\$[\s\S]*?\$cron\$;/

const blok = (m: string, re: RegExp): string => re.exec(m)?.[0] ?? ''
const say = (m: string, re: RegExp): number => (m.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`)) ?? []).length

/** Bir günlük tablosunun kolon adları (kısıtlar hariç). */
function kolonlar(m: string, tablo: string): string[] {
  const g = new RegExp(`create table if not exists public\\.${tablo} \\(([\\s\\S]*?)\\n\\);`).exec(m)?.[1] ?? ''
  return g
    .split('\n')
    .map((s) => s.trim())
    .filter((s) => s !== '' && !s.startsWith('constraint'))
    .map((s) => s.split(/\s+/)[0] ?? '')
}

const KISISEL_KOLON = /(^|_)(ad|eposta|e_posta|email|telefon|tel|firma|rol|il|not|ek_not|ihtiyac|proje|proje_adi|muadil|urun|urunler|teknik|mesaj|metin|ip)(_|$)/
/** raise/pg_notify ifadelerinde yasak sözcükler (dize değişmezleri atıldıktan sonra: yalnız ARGÜMANLAR ve kimlikler görünür). */
const KISISEL_ARG = /\b(ad|rol|il|firma|not|telefon|eposta|ihtiyac|ek_not|proje_adi|urunler|teknik|p_eposta|p_telefon|v_eposta|v_tel|v_tel_ham)\b/

/** Bloktaki raise ifadeleri ve pg_notify çağrıları kişisel kolon ya da parametre taşımıyor mu (taşıyorsa false). */
function raiseTemiz(b: string): boolean {
  if (b === '') return false
  const sade = b.replace(/'(?:[^']|'')*'/g, "''")
  if (/pg_notify/.test(sade)) return false
  for (const r of sade.match(/\braise\b[^;]*;/g) ?? []) if (KISISEL_ARG.test(r)) return false
  return true
}

/** İki günlük tablosunun ortak denetimleri (ad ve politika öneki parametreli). */
function gunlukKontrolleri(tablo: string, beklenenKolonlar: string[]): Record<string, (m: string) => boolean> {
  const t = tablo
  const k = (s: string) => `${s} [${tablo}]`
  return {
    [k('günlük kolonları allowlist (kişisel veri YOK)')]: (m) => JSON.stringify(kolonlar(m, t)) === JSON.stringify(beklenenKolonlar),
    [k('günlük kolon adlarında kişisel veri sözcüğü yok')]: (m) => kolonlar(m, t).length > 0 && kolonlar(m, t).every((c) => !KISISEL_KOLON.test(c)),
    [k('günlük kiracılı (tenant_id not null → tenants)')]: (m) => new RegExp(`create table if not exists public\\.${t} \\([^;]*?tenant_id\\s+uuid not null references public\\.tenants \\(id\\)`).test(m),
    [k('günlük RLS açık')]: (m) => new RegExp(`alter table public\\.${t} enable row level security`).test(m),
    [k('günlük anon, authenticated ve service_role yetkileri alınır')]: (m) => new RegExp(`revoke all on table public\\.${t} from public, anon, authenticated, service_role`).test(m),
    [k('günlük authenticated yalnız SELECT')]: (m) =>
      new RegExp(`grant select on table public\\.${t} to authenticated`).test(m) && !new RegExp(`grant (insert|update|delete|all|truncate)[^;]*on table public\\.${t} to authenticated`).test(m),
    [k('günlük service_role YALNIZ SELECT (yazım DEFINER işlevden)')]: (m) =>
      new RegExp(`grant select on table public\\.${t} to service_role`).test(m) && !new RegExp(`grant (insert|update|delete|all|truncate|references|trigger)[^;]*on table public\\.${t} to service_role`).test(m),
    [k('günlük SELECT kiracı ve alan yetkisi')]: (m) =>
      new RegExp(`create policy ${t}_yonetici_okur[^;]*?for select to authenticated[^;]*?tenant_id = \\(select public\\.erp_kiracim\\(\\)\\)[^;]*?\\(select public\\.erp_yetki_alan_k\\('teklif', 'gor'\\)\\)`).test(m),
    [k('günlük insert RESTRICTIVE false')]: (m) => new RegExp(`create policy ${t}_yazma_yasak_ekle[^;]*?as restrictive for insert to anon, authenticated[^;]*?with check \\(false\\)`).test(m),
    [k('günlük update RESTRICTIVE false')]: (m) => new RegExp(`create policy ${t}_yazma_yasak_guncelle[^;]*?as restrictive for update to anon, authenticated[^;]*?using \\(false\\) with check \\(false\\)`).test(m),
    [k('günlük delete RESTRICTIVE false')]: (m) => new RegExp(`create policy ${t}_yazma_yasak_sil[^;]*?as restrictive for delete to anon, authenticated[^;]*?using \\(false\\)`).test(m),
  }
}

const IMHA_G = 'satis_talep_imha_gunlugu'
const SILME_G = 'satis_talep_silme_gunlugu'

const KONTROLLER: Record<string, (m: string) => boolean> = {
  // ── işlevler: güvenlik kipi ve yetki ──
  'imha DEFINER + sabit search_path': (m) => blok(m, IMHA) !== '' && /security definer\s+set search_path = ''\s+as \$f\$/.test(blok(m, IMHA)),
  'sil_iletisim DEFINER + sabit search_path': (m) => blok(m, SIL) !== '' && /security definer\s+set search_path = ''\s+as \$f\$/.test(blok(m, SIL)),
  'imha EXECUTE yalnız service_role': (m) =>
    /revoke all on function public\.satis_talep_imha\(integer, integer, numeric\) from public, anon, authenticated;/.test(m) &&
    /grant execute on function public\.satis_talep_imha\(integer, integer, numeric\) to service_role;/.test(m) &&
    !/grant execute on function public\.satis_talep_imha\(integer, integer, numeric\) to [^;]*\b(anon|authenticated|public)\b/.test(m),
  'sil_iletisim EXECUTE yalnız service_role': (m) =>
    /revoke all on function public\.satis_talep_sil_iletisim\(uuid, text, text, boolean, integer, uuid, uuid\) from public, anon, authenticated;/.test(m) &&
    /grant execute on function public\.satis_talep_sil_iletisim\(uuid, text, text, boolean, integer, uuid, uuid\) to service_role;/.test(m) &&
    !/grant execute on function public\.satis_talep_sil_iletisim\(uuid, text, text, boolean, integer, uuid, uuid\) to [^;]*\b(anon|authenticated|public)\b/.test(m),
  'yetkiler kendini sınar (DO guard)': (m) =>
    /has_function_privilege\('anon', 'public\.satis_talep_imha\(integer,integer,numeric\)', 'execute'\)/.test(m) &&
    /has_function_privilege\('authenticated', 'public\.satis_talep_sil_iletisim\(uuid,text,text,boolean,integer,uuid,uuid\)', 'execute'\)/.test(m) &&
    /has_table_privilege\('service_role', 'public\.satis_talep_imha_gunlugu', 'insert'\)/.test(m) &&
    say(blok(m, /do \$guard\$[\s\S]*?\$guard\$;/), /raise exception 'DURDU: [^']*STS-48/) >= 3,

  // ── imha ──
  'imha parti sınırları 1..1000 ve 1..50, varsayılan 500 × 40': (m) =>
    /p_parti not between 1 and 1000/.test(blok(m, IMHA)) && /p_azami_parti not between 1 and 50/.test(blok(m, IMHA)) && /p_parti integer default 500, p_azami_parti integer default 40, p_butce_sn numeric default 20\)/.test(m),
  'imha zaman bütçesi (clock_timestamp, döngü içinde normal çıkış, aralık doğrulaması)': (m) => {
    const b = blok(m, IMHA)
    const c = b.indexOf('exit when clock_timestamp() - v_basla > make_interval(secs => p_butce_sn::double precision);')
    return (
      /v_basla\s+timestamptz := clock_timestamp\(\)/.test(b) &&
      /p_butce_sn not between 0\.001 and 600/.test(b) &&
      c !== -1 &&
      c > b.indexOf('while v_parti_say < p_azami_parti loop') &&
      c < b.indexOf('end loop;')
    )
  },
  'imha günlük upsert kalıpları (toplama ve on conflict ... set kalan)': (m) =>
    /on conflict \(kosum_id, tenant_id\) do update\s+set silinen = g\.silinen \+ excluded\.silinen,\s+parti_sayisi = g\.parti_sayisi \+ 1/.test(blok(m, IMHA)) &&
    /on conflict \(kosum_id, tenant_id\) do update\s+set kalan = excluded\.kalan;/.test(blok(m, IMHA)),
  'imha parti sınırı KESİN (any(array(... limit ... skip locked)))': (m) =>
    /t\.id = any\(array\(\s*select s\.id[\s\S]*?limit p_parti\s+for update skip locked\s*\)\)/.test(blok(m, IMHA)),
  'imha skip locked': (m) => /for update skip locked/.test(blok(m, IMHA)),
  'imha kısa parti çıkışı (v_n < p_parti)': (m) => /exit when v_n < p_parti;/.test(blok(m, IMHA)),
  'imha yalnız süresi geçeni siler': (m) => /where s\.saklama_bitis < v_simdi\s+order by s\.saklama_bitis/.test(blok(m, IMHA)) && /delete from public\.satis_talep t/.test(blok(m, IMHA)),
  'imha her kiracıya özet yazar': (m) => /from public\.tenants k/.test(blok(m, IMHA)) && /insert into public\.satis_talep_imha_gunlugu as g/.test(blok(m, IMHA)),
  'imha kişisel veri kolonuna dokunmaz ve loglamaz': (m) =>
    blok(m, IMHA) !== '' && !/\b(eposta|telefon|firma|ihtiyac|ek_not|proje_adi|urunler|teknik)\b/.test(blok(m, IMHA)) && !/raise (notice|warning|info|log|debug)/.test(blok(m, IMHA)),

  // ── iletişimle silme ──
  'sil_iletisim kiracı zorunlu': (m) => /if p_tenant_id is null then\s+raise exception/.test(blok(m, SIL)),
  'sil_iletisim bilinmeyen kiracı 22023': (m) => /if not exists \(select 1 from public\.tenants k where k\.id = p_tenant_id\) then\s+raise exception[^;]*errcode = '22023'/.test(blok(m, SIL)),
  'sil_iletisim her sorguda kiracı süzgeci (eşleşme ve silme)': (m) => say(blok(m, SIL), /t\.tenant_id = p_tenant_id/) >= 2,
  'sil_iletisim varsayılan KURU KİP': (m) => /p_silme boolean default false/.test(m) && /v_silme\s+boolean := coalesce\(p_silme, false\)/.test(blok(m, SIL)) && /if v_silme then/.test(blok(m, SIL)),
  'sil_iletisim e-posta ve telefon AND': (m) => say(blok(m, SIL), /\(\(v_eposta is null or s\.e_ok\) and \(v_tel is null or s\.t_ok\)\) as m/) === 1,
  'sil_iletisim ikisi de boşsa hata': (m) => /if p_eposta is null and p_telefon is null then\s+raise exception/.test(blok(m, SIL)),
  'sil_iletisim verilen ama boş e-posta/telefon 22023 (sessiz yok sayma yok)': (m) =>
    /if p_eposta is not null and v_eposta is null then\s+raise exception[^;]*errcode = '22023'/.test(blok(m, SIL)) &&
    /if p_telefon is not null and v_tel is null then\s+raise exception[^;]*errcode = '22023'/.test(blok(m, SIL)),
  'sil_iletisim telefon özü (rakamlar, ≥10 ise son 10 hane) iki tarafta, e-posta lower+btrim': (m) =>
    /v_tel_ham\s+text := regexp_replace\(coalesce\(p_telefon, ''\), '\[\^0-9\]', '', 'g'\)/.test(blok(m, SIL)) &&
    /case when length\(v_tel_ham\) >= 10 then right\(v_tel_ham, 10\) else nullif\(v_tel_ham, ''\) end/.test(blok(m, SIL)) &&
    /regexp_replace\(coalesce\(t\.telefon, ''\), '\[\^0-9\]', '', 'g'\) as d/.test(blok(m, SIL)) &&
    /case when length\(r\.d\) >= 10 then right\(r\.d, 10\) else r\.d end = v_tel/.test(blok(m, SIL)) &&
    /lower\(btrim\(coalesce\(p_eposta, ''\)\)\)/.test(blok(m, SIL)),
  'sil_iletisim silme p_beklenen ister ve eşleşenle eşitlenir (22023)': (m) =>
    /if p_beklenen is null then\s+raise exception[^;]*errcode = '22023'/.test(blok(m, SIL)) &&
    /if p_beklenen <> v_eslesen then\s+raise exception[^;]*errcode = '22023'/.test(blok(m, SIL)) &&
    /p_beklenen integer default null/.test(m),
  'sil_iletisim silinen ≠ eşleşen ise geri alır': (m) => /if v_silinen <> v_eslesen then\s+raise exception/.test(blok(m, SIL)),
  'sil_iletisim silme izi aynı işlemde (delete → insert günlük, başvuru ve yapan ile)': (m) => {
    const b = blok(m, SIL)
    const d = b.indexOf('delete from public.satis_talep t')
    const i = b.indexOf('insert into public.satis_talep_silme_gunlugu (tenant_id, silinen, eslesme_turu, basvuru_id, yapan)')
    return d !== -1 && i > d && i < b.indexOf('return jsonb_build_object(') && /values \(p_tenant_id, v_silinen, v_tur, p_basvuru_id, p_yapan\);/.test(b)
  },
  'sil_iletisim iz yalnız silinen > 0 iken': (m) => /if v_silinen > 0 then\s+insert into public\.satis_talep_silme_gunlugu/.test(blok(m, SIL)),
  'sil_iletisim başvuru ve yapan parametreleri (isteğe bağlı uuid)': (m) => /p_basvuru_id uuid default null,\s+p_yapan uuid default null\s*\)/.test(m),
  'sil_iletisim jsonb döner, iki kip ayırt edilir': (m) =>
    /\)\s+returns jsonb\s+language plpgsql/.test(blok(m, SIL)) &&
    /'kip', case when v_silme then 'silindi' else 'kuru' end/.test(blok(m, SIL)) &&
    /'eslesen', v_eslesen/.test(blok(m, SIL)) && /'yalniz_eposta', v_yalniz_e/.test(blok(m, SIL)) && /'yalniz_telefon', v_yalniz_t/.test(blok(m, SIL)) && /'silinen', v_silinen/.test(blok(m, SIL)),
  'sil_iletisim loglamaz': (m) => blok(m, SIL) !== '' && !/raise (notice|warning|info|log|debug)/.test(blok(m, SIL)),
  'imha ve sil_iletisim raise/pg_notify kişisel kolon ya da parametre taşımaz': (m) => raiseTemiz(blok(m, IMHA)) && raiseTemiz(blok(m, SIL)),

  // ── pg_cron: yalnız guard içinde ──
  'cron yalnız guard içinde (blok dışında cron. yok)': (m) => {
    const b = blok(m, CRON_BLOK)
    if (b === '') return false
    const dis = m.replace(CRON_BLOK, '')
    return !/\bcron\./.test(dis) && b.indexOf("if to_regprocedure('cron.schedule(text,text,text)') is not null then") !== -1 &&
      b.indexOf("if to_regprocedure('cron.schedule(text,text,text)') is not null then") < b.indexOf('perform cron.schedule(')
  },
  'cron: uzantı kurulu ama işlev yok → DÜŞER; uzantı yok → uyarı': (m) =>
    /elsif exists \(select 1 from pg_extension where extname = 'pg_cron'\) then\s+raise exception 'DURDU/.test(blok(m, CRON_BLOK)) && /else\s+raise warning '\[STS-48\] pg_cron YOK/.test(blok(m, CRON_BLOK)),
  'cron: iş cron.job\'da oluşmadıysa DÜŞER': (m) => {
    const b = blok(m, CRON_BLOK)
    const s = b.indexOf('perform cron.schedule(')
    const d = b.indexOf("if not exists (select 1 from cron.job where jobname = 'satis-talep-imha') then")
    return s !== -1 && d > s && /cron\.job kaydi olusmadi/.test(b)
  },
  "cron: unschedule guard'lı ve schedule'dan önce": (m) => {
    const b = blok(m, CRON_BLOK)
    const u = b.indexOf("if to_regprocedure('cron.unschedule(text)') is not null then")
    return u !== -1 && u < b.indexOf('perform cron.unschedule(') && b.indexOf('perform cron.unschedule(') < b.indexOf('perform cron.schedule(')
  },
  'cron adı, zamanı ve komutu': (m) => /perform cron\.schedule\('satis-talep-imha', '23 3 \* \* \*', 'select public\.satis_talep_imha\(\)'\)/.test(blok(m, CRON_BLOK)),
  'create extension YOK': (m) => !/create extension/.test(m),

  // ── zaman aşımı: oturuma sızmaz ──
  'zaman aşımı set local (begin içinde, oturum düzeyi yok)': (m) =>
    /\nbegin;\s+set local lock_timeout = '5s';\s+set local statement_timeout = '60s';/.test(m) && !/^set (lock_timeout|statement_timeout)/m.test(m),

  // ── günlük tabloları (imha + silme) ──
  ...gunlukKontrolleri(IMHA_G, ['id', 'kosum_id', 'tenant_id', 'kosum_zamani', 'silinen', 'kalan', 'parti_sayisi']),
  ...gunlukKontrolleri(SILME_G, ['id', 'tenant_id', 'zaman', 'silinen', 'eslesme_turu', 'basvuru_id', 'yapan']),
  'silme günlüğü eşleşme türü kümesi': (m) => /satis_talep_silme_gunlugu_tur_ck check \(eslesme_turu in \('eposta', 'telefon', 'ikisi'\)\)/.test(m),

  // ── dokunulmazlar ──
  'satis_talep tablosu, venthub_quotes ve mevcut yetki işlevlerine dokunulmaz': (m) =>
    !/alter table (only )?public\.satis_talep(?![a-z0-9_])/.test(m) &&
    !/drop (table|policy)[^;]*public\.satis_talep(?![a-z0-9_])/.test(m) &&
    !/venthub_quote/.test(m) &&
    !/create or replace function public\.(erp_yetki_alan_k|erp_yetki_ic|erp_yetki_k|erp_eylem_k|erp_sayac_al|anonymize_user_personal_data)\b/.test(m),
}

/** İki günlük tablosu için sabotajlar (ad eşleşmesi: `${denetim} [${tablo}]`). */
function gunlukSabotajlari(tablo: string, sonKolon: string): Array<[string, (m: string) => string]> {
  const ad = (s: string) => `${s} [${tablo}]`
  const sonSatir = new RegExp(`(\\n\\s+${sonKolon}\\s+[a-z]+(?: not null)?(?: default [a-z0-9]+)?,)`)
  return [
    [ad('günlük kolonları allowlist (kişisel veri YOK)'), (m) => m.replace(new RegExp(`(create table if not exists public\\.${tablo} \\([\\s\\S]*?)${sonSatir.source}`), '$1$2\n  eposta text,')],
    [ad('günlük kolon adlarında kişisel veri sözcüğü yok'), (m) => m.replace(new RegExp(`(create table if not exists public\\.${tablo} \\([\\s\\S]*?)${sonSatir.source}`), '$1$2\n  telefon_no text,')],
    [ad('günlük kiracılı (tenant_id not null → tenants)'), (m) => m.replace(new RegExp(`(create table if not exists public\\.${tablo} \\([\\s\\S]*?)tenant_id\\s+uuid not null references public\\.tenants \\(id\\) on delete cascade,`), '$1tenant_id uuid,')],
    [ad('günlük RLS açık'), (m) => m.replace(`alter table public.${tablo} enable row level security;`, '')],
    [ad('günlük anon, authenticated ve service_role yetkileri alınır'), (m) => m.replace(`revoke all on table public.${tablo} from public, anon, authenticated, service_role;`, 'revoke all on table public.' + tablo + ' from public, anon, authenticated;')],
    [ad('günlük authenticated yalnız SELECT'), (m) => m + `\ngrant all on table public.${tablo} to authenticated;`],
    [ad('günlük service_role YALNIZ SELECT (yazım DEFINER işlevden)'), (m) => m + `\ngrant insert on table public.${tablo} to service_role;`],
    [ad('günlük service_role YALNIZ SELECT (yazım DEFINER işlevden)'), (m) => m.replace(`grant select on table public.${tablo} to service_role;`, '')],
    [ad('günlük SELECT kiracı ve alan yetkisi'), (m) => m.replace(new RegExp(`(create policy ${tablo}_yonetici_okur[\\s\\S]*?)tenant_id = \\(select public\\.erp_kiracim\\(\\)\\)\\s+and `), '$1')],
    [ad('günlük SELECT kiracı ve alan yetkisi'), (m) => m.replace(new RegExp(`(create policy ${tablo}_yonetici_okur[\\s\\S]*?)and \\(select public\\.erp_yetki_alan_k\\('teklif', 'gor'\\)\\)`), '$1')],
    [ad('günlük insert RESTRICTIVE false'), (m) => m.replace(new RegExp(`create policy ${tablo}_yazma_yasak_ekle[\\s\\S]*?with check \\(false\\);`), '')],
    [ad('günlük update RESTRICTIVE false'), (m) => m.replace(new RegExp(`create policy ${tablo}_yazma_yasak_guncelle[\\s\\S]*?with check \\(false\\);`), '')],
    [ad('günlük delete RESTRICTIVE false'), (m) => m.replace(new RegExp(`create policy ${tablo}_yazma_yasak_sil[\\s\\S]*?using \\(false\\);`), '')],
  ]
}

describe('INV-SATIS-TALEP-3 · satis_talep imha migration (STS-48)', () => {
  for (const [ad, denetim] of Object.entries(KONTROLLER)) {
    it(ad, () => {
      expect(denetim(M), ad).toBe(true)
    })
  }

  it('sabotaj: korunan satırlar bozulunca denetimler KIRMIZI olur (kapı kör değil)', () => {
    const sabote: Array<[string, (m: string) => string]> = [
      // yetki ve güvenlik kipi
      ['imha DEFINER + sabit search_path', (m) => m.replace("set search_path = ''", '')],
      ['sil_iletisim DEFINER + sabit search_path', (m) => m.replace(/(create or replace function public\.satis_talep_sil_iletisim\([\s\S]*?)set search_path = ''/, '$1')],
      ['imha EXECUTE yalnız service_role', (m) => m.replace('revoke all on function public.satis_talep_imha(integer, integer, numeric) from public, anon, authenticated;', '')],
      ['imha EXECUTE yalnız service_role', (m) => m + '\ngrant execute on function public.satis_talep_imha(integer, integer, numeric) to authenticated;'],
      ['sil_iletisim EXECUTE yalnız service_role', (m) => m.replace('revoke all on function public.satis_talep_sil_iletisim(uuid, text, text, boolean, integer, uuid, uuid) from public, anon, authenticated;', '')],
      ['sil_iletisim EXECUTE yalnız service_role', (m) => m + '\ngrant execute on function public.satis_talep_sil_iletisim(uuid, text, text, boolean, integer, uuid, uuid) to anon;'],
      ['yetkiler kendini sınar (DO guard)', (m) => m.replace("raise exception 'DURDU: STS-48 işlevleri anon/authenticated tarafından çalıştırılabiliyor';", 'null;')],
      // imha
      ['imha parti sınırları 1..1000 ve 1..50, varsayılan 500 × 40', (m) => m.replace('p_parti not between 1 and 1000', 'p_parti < 0')],
      ['imha parti sınırları 1..1000 ve 1..50, varsayılan 500 × 40', (m) => m.replace('p_azami_parti not between 1 and 50', 'p_azami_parti < 0')],
      ['imha parti sınırları 1..1000 ve 1..50, varsayılan 500 × 40', (m) => m.replace('p_azami_parti integer default 40,', 'p_azami_parti integer default 20,')],
      ['imha zaman bütçesi (clock_timestamp, döngü içinde normal çıkış, aralık doğrulaması)', (m) => m.replace('exit when clock_timestamp() - v_basla > make_interval(secs => p_butce_sn::double precision);', '')],
      ['imha zaman bütçesi (clock_timestamp, döngü içinde normal çıkış, aralık doğrulaması)', (m) => m.replace('exit when clock_timestamp() - v_basla >', 'exit when now() - v_basla >')],
      ['imha zaman bütçesi (clock_timestamp, döngü içinde normal çıkış, aralık doğrulaması)', (m) => m.replace('p_butce_sn not between 0.001 and 600', 'p_butce_sn < 0')],
      ['imha günlük upsert kalıpları (toplama ve on conflict ... set kalan)', (m) => m.replace('set kalan = excluded.kalan;', 'set kalan = g.kalan;')],
      ['imha günlük upsert kalıpları (toplama ve on conflict ... set kalan)', (m) => m.replace('parti_sayisi = g.parti_sayisi + 1', 'parti_sayisi = g.parti_sayisi')],
      ['imha parti sınırı KESİN (any(array(... limit ... skip locked)))', (m) => m.replace(/t\.id = any\(array\(/, 't.id in (')],
      ['imha skip locked', (m) => m.replace(/limit p_parti\n\s+for update skip locked/, 'limit p_parti')],
      ['imha kısa parti çıkışı (v_n < p_parti)', (m) => m.replace('exit when v_n < p_parti;', '')],
      ['imha yalnız süresi geçeni siler', (m) => m.replace(/where s\.saklama_bitis < v_simdi\s+order by/, 'where true\n          order by')],
      ['imha her kiracıya özet yazar', (m) => m.replace('from public.tenants k', 'from public.tenants_yok k')],
      ['imha kişisel veri kolonuna dokunmaz ve loglamaz', (m) => m.replace('returning t.tenant_id', 'returning t.tenant_id, t.eposta')],
      ['imha kişisel veri kolonuna dokunmaz ve loglamaz', (m) => m.replace('exit when v_n = 0;', "raise notice 'x';\n    exit when v_n = 0;")],
      // iletişimle silme
      ['sil_iletisim kiracı zorunlu', (m) => m.replace(/if p_tenant_id is null then\s+raise exception/, 'if false then raise exception')],
      ['sil_iletisim bilinmeyen kiracı 22023', (m) => m.replace('if not exists (select 1 from public.tenants k where k.id = p_tenant_id) then', 'if false then')],
      ['sil_iletisim her sorguda kiracı süzgeci (eşleşme ve silme)', (m) => m.replace('where t.tenant_id = p_tenant_id\n         and t.id = any(v_ids)', 'where true\n         and t.id = any(v_ids)')],
      ['sil_iletisim her sorguda kiracı süzgeci (eşleşme ve silme)', (m) => m.replace(/t\.tenant_id = p_tenant_id/g, 'true')],
      ['sil_iletisim varsayılan KURU KİP', (m) => m.replace('p_silme boolean default false', 'p_silme boolean default true')],
      ['sil_iletisim varsayılan KURU KİP', (m) => m.replace('boolean := coalesce(p_silme, false)', 'boolean := coalesce(p_silme, true)')],
      ['sil_iletisim e-posta ve telefon AND', (m) => m.replace('and (v_tel is null or s.t_ok)', 'or (v_tel is null or s.t_ok)')],
      ['sil_iletisim ikisi de boşsa hata', (m) => m.replace('if p_eposta is null and p_telefon is null then', 'if false then')],
      ['sil_iletisim verilen ama boş e-posta/telefon 22023 (sessiz yok sayma yok)', (m) => m.replace('if p_eposta is not null and v_eposta is null then', 'if false then')],
      ['sil_iletisim verilen ama boş e-posta/telefon 22023 (sessiz yok sayma yok)', (m) => m.replace('if p_telefon is not null and v_tel is null then', 'if false then')],
      ['sil_iletisim telefon özü (rakamlar, ≥10 ise son 10 hane) iki tarafta, e-posta lower+btrim', (m) => m.replace('then right(r.d, 10) else r.d end = v_tel', 'then r.d else r.d end = v_tel')],
      ['sil_iletisim telefon özü (rakamlar, ≥10 ise son 10 hane) iki tarafta, e-posta lower+btrim', (m) => m.replace('then right(v_tel_ham, 10) else', 'then v_tel_ham else')],
      ['sil_iletisim silme p_beklenen ister ve eşleşenle eşitlenir (22023)', (m) => m.replace('if p_beklenen is null then', 'if false then')],
      ['sil_iletisim silme p_beklenen ister ve eşleşenle eşitlenir (22023)', (m) => m.replace('if p_beklenen <> v_eslesen then', 'if false then')],
      ['sil_iletisim silinen ≠ eşleşen ise geri alır', (m) => m.replace('if v_silinen <> v_eslesen then', 'if false then')],
      ['sil_iletisim silme izi aynı işlemde (delete → insert günlük, başvuru ve yapan ile)', (m) => m.replace(/insert into public\.satis_talep_silme_gunlugu \(tenant_id, silinen, eslesme_turu, basvuru_id, yapan\)\s+values \([^)]*\);/, '')],
      ['sil_iletisim silme izi aynı işlemde (delete → insert günlük, başvuru ve yapan ile)', (m) => m.replace('values (p_tenant_id, v_silinen, v_tur, p_basvuru_id, p_yapan);', 'values (p_tenant_id, v_silinen, v_tur, null, null);')],
      ['sil_iletisim iz yalnız silinen > 0 iken', (m) => m.replace('if v_silinen > 0 then', 'if true then')],
      ['sil_iletisim başvuru ve yapan parametreleri (isteğe bağlı uuid)', (m) => m.replace('p_yapan uuid default null\n)', 'p_yapan text default null\n)')],
      ['sil_iletisim jsonb döner, iki kip ayırt edilir', (m) => m.replace("'kip', case when v_silme then 'silindi' else 'kuru' end,", "'kip', 'kuru',")],
      ['sil_iletisim loglamaz', (m) => m.replace('v_tur := case', "raise notice 'sil';\n  v_tur := case")],
      ['imha ve sil_iletisim raise/pg_notify kişisel kolon ya da parametre taşımaz', (m) => m.replace('v_tur := case', "raise exception 'x %', p_eposta;\n  v_tur := case")],
      ['imha ve sil_iletisim raise/pg_notify kişisel kolon ya da parametre taşımaz', (m) => m.replace('exit when v_n = 0;', "raise exception '%', p_telefon;\n    exit when v_n = 0;")],
      ['imha ve sil_iletisim raise/pg_notify kişisel kolon ya da parametre taşımaz', (m) => m.replace('insert into public.satis_talep_silme_gunlugu (tenant_id,', "perform pg_notify('x', v_eposta);\n    insert into public.satis_talep_silme_gunlugu (tenant_id,")],
      // pg_cron
      ['cron yalnız guard içinde (blok dışında cron. yok)', (m) => m.replace("if to_regprocedure('cron.schedule(text,text,text)') is not null then", 'if true then')],
      ['cron yalnız guard içinde (blok dışında cron. yok)', (m) => m + "\nselect cron.schedule('x', '* * * * *', 'select 1');"],
      ['cron: uzantı kurulu ama işlev yok → DÜŞER; uzantı yok → uyarı', (m) => m.replace("raise exception 'DURDU: [STS-48] pg_cron kurulu", "raise warning 'DURDU: [STS-48] pg_cron kurulu")],
      ['cron: uzantı kurulu ama işlev yok → DÜŞER; uzantı yok → uyarı', (m) => m.replace("raise warning '[STS-48] pg_cron YOK", "raise exception '[STS-48] pg_cron YOK")],
      ["cron: iş cron.job'da oluşmadıysa DÜŞER", (m) => m.replace("if not exists (select 1 from cron.job where jobname = 'satis-talep-imha') then", 'if false then')],
      ["cron: unschedule guard'lı ve schedule'dan önce", (m) => m.replace("if to_regprocedure('cron.unschedule(text)') is not null then", 'if true then')],
      ['cron adı, zamanı ve komutu', (m) => m.replace("cron.schedule('satis-talep-imha', '23 3 * * *'", "cron.schedule('satis-talep-imha', '* * * * *'")],
      ['create extension YOK', (m) => 'create extension if not exists pg_cron;\n' + m],
      // zaman aşımı
      ['zaman aşımı set local (begin içinde, oturum düzeyi yok)', (m) => m.replace("set local lock_timeout = '5s';", "set lock_timeout = '5s';")],
      ['zaman aşımı set local (begin içinde, oturum düzeyi yok)', (m) => "set statement_timeout = '60s';\n" + m],
      // günlük tabloları
      ...gunlukSabotajlari(IMHA_G, 'parti_sayisi'),
      ...gunlukSabotajlari(SILME_G, 'yapan'),
      ['silme günlüğü eşleşme türü kümesi', (m) => m.replace("eslesme_turu in ('eposta', 'telefon', 'ikisi')", "eslesme_turu in ('eposta', 'telefon', 'ikisi', 'ad')")],
      // dokunulmazlar
      ['satis_talep tablosu, venthub_quotes ve mevcut yetki işlevlerine dokunulmaz', (m) => m + '\nalter table public.satis_talep drop column ad;'],
      ['satis_talep tablosu, venthub_quotes ve mevcut yetki işlevlerine dokunulmaz', (m) => m + '\nupdate public.venthub_quotes set status = status;'],
    ]
    for (const [ad, boz] of sabote) {
      const denetim = KONTROLLER[ad]
      expect(denetim, `bilinmeyen denetim ${ad}`).toBeTypeOf('function')
      const bozuk = kod(boz(MIG))
      expect(bozuk, `sabotaj etkisiz: ${ad}`).not.toBe(M)
      expect(denetim(bozuk), `kör kapı: ${ad}`).toBe(false)
    }
    // kapsam muhafızı: sabotajsız denetim kalmamalı (yeni denetim eklenince sabotajı da eklenir)
    const sabotesiz = Object.keys(KONTROLLER).filter((ad) => !sabote.some(([a]) => a === ad))
    expect(sabotesiz, 'sabotaji olmayan denetimler').toEqual([])
  })

  it('migration atomik (begin/commit), zaman aşımı set local, imhayı kendisi KOŞMAZ', () => {
    expect(M).toMatch(/\nbegin;/)
    expect(M).toMatch(/\ncommit;\s*$/)
    expect(M).not.toMatch(/\bperform public\.satis_talep_imha\b|\n\s*select public\.satis_talep_imha\(\)/)
  })

  it('başlık dürüst: dizin gerçeği, onay bekliyor, tek işlem, günlük büyümesi, kapasite hesabı (7.200 değil 9.600)', () => {
    expect(MIG).toMatch(/TEK dokunuş: public\.satis_talep üzerine `satis_talep_saklama_bitis_idx`/)
    expect(MIG).toMatch(/Recep onayı bekliyor\. BİRLEŞTİRME CRON'U AÇAR/)
    expect(MIG).toMatch(/TEK İŞLEM: bütün koşum tek işlemdir, partiler arası COMMIT YOK/)
    expect(MIG).toMatch(/yılda 365 satır/)
    expect(MIG).toMatch(/günde en çok 9\.600/)
    expect(MIG).not.toMatch(/7\.200/)
    // açık sınırlar (güvenlik okuması 2/3/4) ve zaman bütçesi
    expect(MIG).toMatch(/p_beklenen YALNIZ SAYIYI onaylar, aramayı BAĞLAMAZ/)
    expect(MIG).toMatch(/yalniz_eposta ve yalniz_telefon DAİMA 0/)
    expect(MIG).toMatch(/son 10 haneyle sınırlıdır: yabancı bir numara/)
    expect(MIG).toMatch(/Yönetici, ortak telefon ve[\s\S]*?ayırt eder/)
    expect(MIG).toMatch(/yalnız RPC\/parametreli çağrı[\s\S]*?STATEMENT/)
    expect(MIG).toMatch(/admin_audit_log'a yazar \(STS-47\)/)
    expect(MIG).toMatch(/ZAMAN BÜTÇESİ vardır/)
    expect(MIG).not.toMatch(/Karar \(OPS, 22 Aralık\): imha SİL'dir/)
    expect(MIG).not.toMatch(/mevcut hiçbir tablo[^.\n]*DEĞİŞMEZ\)/)
  })

  it("geri alma: günlükler doluyken onaysız reddeder; cron guard'lı; işlevler, iki günlük tablosu ve dizin kaldırılır; iş kalmadı denetimi; satis_talep'e dokunmaz", () => {
    const g = kod(GERI)
    expect(g).toMatch(/sts48\.geri_alma_gunluk_silme_onayi/)
    // onay tarifi: oturum düzeyi (false); dosya kendi begin'ini açtığı için is_local=true çalışmaz
    expect(GERI).toMatch(/set_config\('sts48\.geri_alma_gunluk_silme_onayi', 'evet', false\)/)
    expect(GERI).not.toMatch(/set_config\('sts48\.geri_alma_gunluk_silme_onayi', 'evet', true\)/)
    expect(g).toMatch(/raise exception 'STS-48 geri alma: gunluk tablolarinda/)
    expect(g).toMatch(/execute 'lock table public\.satis_talep_imha_gunlugu in access exclusive mode'/)
    expect(g).toMatch(/execute 'lock table public\.satis_talep_silme_gunlugu in access exclusive mode'/)
    expect(g).not.toMatch(/lock table if exists/i)
    expect(g).toMatch(/if to_regprocedure\('cron\.unschedule\(text\)'\) is not null then\s+perform cron\.unschedule\('satis-talep-imha'\)/)
    expect(g).toMatch(/drop function if exists public\.satis_talep_imha\(integer, integer, numeric\)/)
    expect(g).toMatch(/drop function if exists public\.satis_talep_sil_iletisim\(uuid, text, text, boolean, integer, uuid, uuid\)/)
    expect(g).toMatch(/drop table if exists public\.satis_talep_imha_gunlugu/)
    expect(g).toMatch(/drop table if exists public\.satis_talep_silme_gunlugu/)
    expect(g).toMatch(/drop index if exists public\.satis_talep_saklama_bitis_idx/)
    expect(g).not.toMatch(/drop table if exists public\.satis_talep(?![a-z0-9_])/)
    // son denetim: cron işi kalmamalı; iç içe `if` (tek ifadede cron şeması yokken çözümleme düşerdi)
    expect(g).toMatch(/if to_regclass\('cron\.job'\) is not null then\s+if exists \(select 1 from cron\.job where jobname = 'satis-talep-imha'\) then\s+raise exception 'STS-48 geri alma: cron isi satis-talep-imha kaldi'/)
    // onay kontrolü silmeden ÖNCE
    expect(g.indexOf('geri_alma_gunluk_silme_onayi')).toBeLessThan(g.indexOf('drop table if exists public.satis_talep_imha_gunlugu'))
    expect(g).toMatch(/\nbegin;\s+set local lock_timeout = '5s';\s+set local statement_timeout = '60s';/)
    expect(g).not.toMatch(/^set (lock_timeout|statement_timeout)/m)
    expect(g).toMatch(/\ncommit;\s*$/)
  })
})
