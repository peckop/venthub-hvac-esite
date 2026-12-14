// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-ERP1A-1 — ERP-1a yetki ve ayar migration'ı (ALT-276): kiracı kapısı, istemci yetkisi, karar yardımcıları, tohum.
 *
 * ⭐NİÇİN METİN KOLU: CI'da veritabanı yok. Bu kapı migration METNİNİN kararı taşıdığını ve geri kaçmadığını ölçer; DAVRANIŞ
 * (izin matrisi, panelsiz kapısı, kiracılar arası sızma, sayaç tekilliği) gölge betiğindedir: scripts/db/checks/erp1a_yetki.sql.
 * Bu test o betiğin yerine GEÇMEZ; yalnız "revoke söküldü", "DEFAULT eklendi", "search_path düştü", "katalog geri geldi" gibi
 * sabotajları CI'da kırmızıya çevirir.
 *
 * KAPSAM: migration'daki HER yeni tablo (genel kural; ayrıca beklenen 7 tablo listesiyle eşleşmesi beklenir) ve HER yeni
 * fonksiyon. Kural kaynağı: plan docs/plans/erp-1-sema-plani-2026-12-14.md §2, §3, §8; emsal 20261208090000_katalog_tablolari_m1.sql.
 * Tohum karşılaştırması prototip moduller.js:39 (ROLLER) ve :54 (YETKI) değerleriyle yapılır (dosya depo dışıdır; değerler burada
 * bağımsız yazıldı, migration'dan okunmadı) ve muhasebe satırı OPS kararıdır (14 Aralık, Vitrin-ERP hazır rol Muhasebeci).
 */
const KOK = process.cwd()
const MIG_DIZIN = path.join(KOK, 'supabase', 'migrations')

/** Windows çalışma kopyasında CRLF olabilir (core.autocrlf); sabotaj dizgeleri `\n` ile yazıldı, okuma tek biçime indirilir. */
const lf = (s: string): string => s.replace(/\r\n/g, '\n')

const adaylar = fs.readdirSync(MIG_DIZIN).filter((f) => f.endsWith('_erp1a_yetki_ayar.sql'))
const MIG = adaylar.length === 1 ? lf(fs.readFileSync(path.join(MIG_DIZIN, adaylar[0] ?? ''), 'utf8')) : ''

/** Yorumları siler. */
function yorumsuz(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '')
}

/** Yorumsuz, tek boşluk; HARF BÜYÜKLÜĞÜ KORUNUR (TRY gibi değer kümeleri büyük harfle yazılı olmalı, sade() küçültür). */
function sadeHarfli(sql: string): string {
  return yorumsuz(sql).replace(/\s+/g, ' ')
}

/** Yorumsuz, tırnaklı sade tanımlayıcılar açık, küçük harf, tek boşluk. */
function sade(sql: string): string {
  return yorumsuz(sql)
    .replace(/"([a-z_][a-z0-9_]*)"/gi, '$1')
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

/** `(` konumundan eşleşen `)` konumu; tek tırnaklı dizgeleri atlar. Bulunamazsa -1. */
function eslesenParantez(s: string, acilis: number): number {
  let derinlik = 0
  let tirnak = false
  for (let i = acilis; i < s.length; i++) {
    const c = s[i]
    if (c === "'") tirnak = !tirnak
    if (tirnak) continue
    if (c === '(') derinlik++
    if (c === ')') {
      derinlik--
      if (derinlik === 0) return i
    }
  }
  return -1
}

/** Üst düzey virgüllerden böler (parantez, köşeli parantez ve tırnak içindekiler bölünmez). */
function ustSeviyeBol(govde: string): string[] {
  const parcalar: string[] = []
  let derinlik = 0
  let tirnak = false
  let bas = 0
  for (let i = 0; i < govde.length; i++) {
    const c = govde[i]
    if (c === "'") tirnak = !tirnak
    if (tirnak) continue
    if (c === '(' || c === '[') derinlik++
    if (c === ')' || c === ']') derinlik--
    if (c === ',' && derinlik === 0) {
      parcalar.push(govde.slice(bas, i).trim())
      bas = i + 1
    }
  }
  parcalar.push(govde.slice(bas).trim())
  return parcalar
}

function tablolariCikar(n: string): Record<string, string> {
  const sonuc: Record<string, string> = {}
  for (const m of n.matchAll(/create table (?:if not exists )?public\.([a-z_0-9]+) \(/g)) {
    const ad = m[1] ?? ''
    const acilis = (m.index ?? 0) + m[0].length - 1
    const kapanis = eslesenParantez(n, acilis)
    sonuc[ad] = kapanis < 0 ? '' : n.slice(acilis + 1, kapanis)
  }
  return sonuc
}

type Fonksiyon = { ad: string; imza: string; baslik: string; govde: string }

function fonksiyonlariCikar(n: string): Fonksiyon[] {
  const sonuc: Fonksiyon[] = []
  for (const m of n.matchAll(/create or replace function public\.([a-z_0-9]+)\(([^)]*)\) ([\s\S]*?) as \$f\$([\s\S]*?)\$f\$;/g)) {
    sonuc.push({ ad: m[1] ?? '', imza: (m[2] ?? '').replace(/p_[a-z_]+ /g, '').trim(), baslik: m[3] ?? '', govde: m[4] ?? '' })
  }
  return sonuc
}

type Politika = { ad: string; tablo: string; tur: string; komut: string; roller: string; metin: string }

function politikalariCikar(n: string): Politika[] {
  const sonuc: Politika[] = []
  for (const st of n.split(';')) {
    const m = /^\s*create policy (\S+) on public\.(\S+) (?:as (permissive|restrictive) )?for (all|select|insert|update|delete) to ([a-z_, ]+?) (?:using|with check)/.exec(st)
    if (m) sonuc.push({ ad: m[1] ?? '', tablo: m[2] ?? '', tur: m[3] ?? 'permissive', komut: m[4] ?? '', roller: m[5] ?? '', metin: st })
  }
  return sonuc
}

/** Politika ifadesinden `using (...)` ve `with check (...)` gövdelerini AYRI çıkarır (eşleşen parantez; tırnaklı dizgeler atlanır). */
function politikaParcalari(metin: string): { using?: string; withCheck?: string } {
  const al = (anahtar: string): string | undefined => {
    const i = metin.indexOf(anahtar)
    if (i < 0) return undefined
    const acilis = i + anahtar.length - 1
    const kapanis = eslesenParantez(metin, acilis)
    return kapanis < 0 ? undefined : metin.slice(acilis + 1, kapanis)
  }
  return { using: al(' using ('), withCheck: al(' with check (') }
}

const dizgeler = (s: string): string[] => [...s.matchAll(/'([^']+)'/g)].map((m) => m[1] ?? '')
const siralamali = (a: string[]): string[] => [...a].sort()

// ───────────── beklenen değerler (migration'dan DEĞİL, bağımsız kaynaktan) ─────────────
const BEKLENEN_TABLOLAR = ['erp_sayac', 'tenant_roles', 'role_permissions', 'kullanici_rol', 'tenant_modules', 'firma_ayar', 'kullanici_tercih']

/** Tablo grant'leri: HEPSİ budur. Başka her grant (anon, service_role, tablo düzeyi insert/update/delete) ihlaldir. */
const BEKLENEN_GRANTLAR = [
  'select|tenant_roles|authenticated',
  'select|role_permissions|authenticated',
  'select|kullanici_rol|authenticated',
  'select|tenant_modules|authenticated',
  'select|firma_ayar|authenticated',
  'insert (tenant_id, alan, deger)|firma_ayar|authenticated',
  'update (deger)|firma_ayar|authenticated',
  'select|kullanici_tercih|authenticated',
  'insert (tenant_id, kullanici_id, anahtar, deger)|kullanici_tercih|authenticated',
  'update (deger)|kullanici_tercih|authenticated',
  'delete|kullanici_tercih|authenticated',
]

/** Politikalar: tablo|komut|tür. Başka politika (ör. rol/modül tablosuna yazma, DELETE) ihlaldir. */
const BEKLENEN_POLITIKALAR = [
  'erp_sayac|all|restrictive',
  'tenant_roles|select|permissive',
  'role_permissions|select|permissive',
  'kullanici_rol|select|permissive',
  'tenant_modules|select|permissive',
  'firma_ayar|select|permissive',
  'firma_ayar|insert|permissive',
  'firma_ayar|update|permissive',
  'kullanici_tercih|all|permissive',
]

const MODUL9 = ['satis', 'cari', 'stok', 'satinalma', 'servis', 'uretim', 'muhasebe', 'magaza', 'katalog']
const MODUL8_KATALOGSUZ = MODUL9.filter((m) => m !== 'katalog')
const EYLEM8 = ['gor', 'ekle', 'degistir', 'onayla', 'sil', 'maliyet', 'ayar', 'kullanici']
/** 9. eylem 'firma_ayar' (OPS kararı 14 Aralık): bildirim, gorunum ve genel firma ayarını yazma; yalnız super_admin ve admin; firma rolüne verilmez. */
const EYLEM9 = [...EYLEM8, 'firma_ayar']
const ALAN14 = ['siparis', 'lojistik', 'iade', 'servis', 'teklif', 'kupon', 'urun', 'kategori', 'stok', 'stok-ayar', 'fiyat', 'satinalma', 'fatura', 'site-ayar']
/** firma_ayar alanları: cari, donem, teklif, stok, bildirim (plan §3) + gorunum, genel (OPS-718). */
const FIRMA_ALAN7 = ['cari', 'donem', 'teklif', 'stok', 'bildirim', 'gorunum', 'genel']
/** gorunum anahtarları (tenants.styles primaryColor, secondaryColor; tenants.config brand_logo_url kopyası + tema) ve genel anahtarları. */
const GORUNUM_ANAHTAR = ['tema', 'logo_yolu', 'birincil_renk', 'ikincil_renk']
const GENEL_ANAHTAR = ['varsayilan_dil', 'para_birimi']

/**
 * firma_ayar politika CASE dalları: okuma panel kapısı + modülde gor; yazma cari, teklif, stok, donem için modülde 'ayar'
 * (depo stok ayarını yazmaya devam eder), bildirim, gorunum ve genel için modülsüz 'firma_ayar' eylemi (yalnız super_admin ve admin).
 */
const FIRMA_OKUMA_DALLARI = [
  "cari=(select public.erp_yetki_k('cari', 'gor'))",
  "teklif=(select public.erp_yetki_k('satis', 'gor'))",
  "stok=(select public.erp_yetki_k('stok', 'gor'))",
  "donem=(select public.erp_yetki_k('muhasebe', 'gor'))",
  "bildirim=(select public.erp_eylem_k('gor'))",
  'gorunum=true',
  'genel=true',
]
const FIRMA_YAZMA_DALLARI = [
  "cari=(select public.erp_yetki_k('cari', 'ayar'))",
  "teklif=(select public.erp_yetki_k('satis', 'ayar'))",
  "stok=(select public.erp_yetki_k('stok', 'ayar'))",
  "donem=(select public.erp_yetki_k('muhasebe', 'ayar'))",
  "bildirim=(select public.erp_eylem_k('firma_ayar'))",
  "gorunum=(select public.erp_eylem_k('firma_ayar'))",
  "genel=(select public.erp_eylem_k('firma_ayar'))",
]

/** moduller.js:39 ROLLER ve :54 YETKI (birebir) + muhasebe (OPS 14 Aralık: Vitrin-ERP hazır rol Muhasebeci). */
const BEKLENEN_ROLLER: Record<string, { moduller: string[]; eylemler: string[] }> = {
  super_admin: { moduller: MODUL9, eylemler: EYLEM9 },
  admin: { moduller: MODUL9, eylemler: EYLEM9.filter((e) => e !== 'kullanici') },
  moderator: { moduller: ['katalog', 'magaza'], eylemler: ['gor', 'ekle', 'degistir'] },
  warehouse: { moduller: ['stok'], eylemler: ['gor', 'ekle', 'degistir', 'ayar'] },
  sales: { moduller: ['satis', 'cari', 'servis'], eylemler: ['gor', 'ekle', 'degistir'] },
  viewer: { moduller: [], eylemler: ['gor'] },
  user: { moduller: [], eylemler: [] },
  muhasebe: { moduller: ['muhasebe'], eylemler: ['gor', 'ekle', 'degistir'] },
}

type FonksiyonBeklentisi = { ad: string; imza: string; definer: boolean; istemci: boolean }
const BEKLENEN_FONKSIYONLAR: FonksiyonBeklentisi[] = [
  { ad: 'erp_kiracim', imza: '', definer: true, istemci: true },
  { ad: 'erp_yetki_k', imza: 'text, text', definer: true, istemci: true },
  { ad: 'erp_eylem_k', imza: 'text', definer: true, istemci: true },
  { ad: 'erp_yetkilerim', imza: '', definer: true, istemci: true },
  { ad: 'erp_sayac_al', imza: 'uuid, text', definer: true, istemci: false },
  { ad: 'erp_yetki_ic', imza: 'text, text', definer: true, istemci: false },
  { ad: 'erp_alan_modul_mu', imza: 'text, text', definer: false, istemci: false },
]

/**
 * Karar çekirdeği kapıları: her biri TAM koşuluyla, boşluktan bağımsız ve KAYNAK SIRASIYLA aranır (çürütme bulgusu 3).
 * Yalnız "dizge var mı" yetmez: `v_profil_rol = 'user'` ifadesine `and false` eklense ya da `not exists` yerine `exists` yazılsa
 * dizge yerinde kalır, kapı ters çalışırdı (M1, M2). Bu liste karar mantığının KASITLI değişiklikte güncellenen parmak izidir;
 * davranışı ölçen asıl kapı gölge betiği + CI'daki postgres:16 testidir (erp1a-yetki-pg.test.ts).
 */
const KARAR_KAPILARI: Record<string, string[]> = {
  erp_yetki_ic: [
    'if v_uid is null or p_eylem is null then return false; end if;',
    "if v_kiraci is null or v_profil_rol is null or v_profil_rol = 'user' then return false; end if;",
    'if p_modul is not null and not exists ( select 1 from public.tenant_modules tm where tm.tenant_id = v_kiraci and tm.modul = p_modul ) then return false; end if;',
    'where kr.tenant_id = v_kiraci and kr.kullanici_id = v_uid;',
    'where tr.tenant_id = v_kiraci and tr.id = v_atanan;',
    'where tr.tenant_id = v_kiraci and tr.sistem and tr.kod = v_profil_rol;',
    'if v_rol_id is null then return false; end if;',
    'if v_sistem then return coalesce((p_modul is null or p_modul = any (v_moduller)) and p_eylem = any (v_eylemler), false); end if;',
    "if p_eylem in ('kullanici', 'firma_ayar') then return false; end if;",
    "and (case p_eylem when 'gor' then rp.g when 'ekle' then rp.e when 'degistir' then rp.d else rp.s end)",
    "if p_eylem not in ('onayla', 'maliyet', 'ayar') or not coalesce(p_eylem = any (v_eylemler), false) then return false; end if;",
  ],
  erp_kiracim: ["where up.id = (select auth.uid()) and up.role::text <> 'user'"],
  erp_yetki_k: ['and public.erp_yetki_ic(p_modul, p_eylem), false)'],
  erp_eylem_k: ['select coalesce(public.erp_yetki_ic(null::text, p_eylem), false)'],
  erp_yetkilerim: ['where public.erp_yetki_ic(m.modul, e.eylem)', 'where public.erp_yetki_ic(null::text, e2.eylem)'],
  erp_sayac_al: [
    'insert into public.erp_sayac as s (tenant_id, tur, son) values (p_tenant_id, p_tur, 1) on conflict (tenant_id, tur) do update set son = s.son + 1 returning s.son into v_son;',
  ],
}

/** Rol ve kiracı kararı token'dan ya da kullanıcının düzenleyebildiği alandan okunamaz (kural 12). Kalıp parçalardan kurulur. */
const TOKEN_KALIBI = new RegExp(['jwt_tenant_id', 'auth\\.jwt\\(', ['raw_user', 'meta_data'].join('_'), 'request\\.jwt'].join('|'))

/** Tabloda ad ile başlayan üst düzey kısıt parçası. */
function kisitMetni(govde: string, kisitAdi: string): string {
  return ustSeviyeBol(govde).find((p) => p.startsWith(`constraint ${kisitAdi} `)) ?? ''
}

/** Migration metninin tüm ihlalleri (boş = sağlam). Her kural bir sabotajla ayırt edicilik testindedir. */
function ihlaller(sql: string): string[] {
  const n = sade(sql)
  const h: string[] = []
  const tablolar = tablolariCikar(n)

  // ── tablolar ──
  if (JSON.stringify(siralamali(Object.keys(tablolar))) !== JSON.stringify(siralamali(BEKLENEN_TABLOLAR))) {
    h.push(`tablo kümesi beklenenden farklı: ${Object.keys(tablolar).sort().join(',')}`)
  }
  for (const [t, govde] of Object.entries(tablolar)) {
    const parcalar = ustSeviyeBol(govde)
    const kolon = parcalar.find((p) => p.startsWith('tenant_id '))
    if (kolon !== 'tenant_id uuid not null') h.push(`${t}: tenant_id 'tenant_id uuid not null' olmalı (DEFAULT yasak), bulunan: ${kolon ?? 'yok'}`)
    if (!parcalar.some((p) => new RegExp(`^constraint ${t}_tenant_fk foreign key \\(tenant_id\\) references public\\.tenants \\(id\\)$`).test(p))) {
      h.push(`${t}: tenants(id) kiracı FK'si yok`)
    }
    if (!n.includes(`alter table public.${t} enable row level security;`)) h.push(`${t}: enable row level security yok`)
    if (!n.includes(`revoke all on table public.${t} from public, anon, authenticated;`)) {
      h.push(`${t}: revoke all on table ... from public, anon, authenticated yok`)
    }
  }

  // ── tablo grant'leri (kesin liste) ──
  // `table` sözcüğü isteğe bağlıdır (`grant select on public.t to anon` geçerli SQL; çürütme bulgusu 4).
  const grantlar = [...n.matchAll(/grant ([^;]+?) on (?:table )?public\.([a-z_0-9]+) to ([^;]+);/g)].map((m) => `${m[1]}|${m[2]}|${m[3]}`)
  for (const g of grantlar) if (!BEKLENEN_GRANTLAR.includes(g)) h.push(`beklenmeyen tablo grant'i: ${g}`)
  for (const g of BEKLENEN_GRANTLAR) if (!grantlar.includes(g)) h.push(`eksik tablo grant'i: ${g}`)
  if (/grant [^;]* on all (?:tables|sequences|functions|routines|procedures) in schema/.test(n)) h.push('toplu grant (all tables/functions/... in schema) yasak')
  if (/grant [^;]* on (?:all )?(?:routine|routines|procedure|procedures)\b/.test(n)) h.push('routine/procedure grant yasak (fonksiyon grant\'i yalnız `on function public.x(...)` biçiminde ve listeli)')
  if (/alter default privileges/.test(n)) h.push('alter default privileges yasak (varsayılan ACL değiştirilmez)')
  // Fonksiyon grant'leri: yalnız dört istemci fonksiyonuna yalnız authenticated için `execute`.
  const fonksiyonGrantlari = [...n.matchAll(/grant ([^;]+?) on function public\.([a-z_0-9]+)\(([^)]*)\) to ([^;]+);/g)].map((m) => `${m[1]}|${m[2]}|${m[4]}`)
  const BEKLENEN_FN_GRANT = ['erp_kiracim', 'erp_yetki_k', 'erp_eylem_k', 'erp_yetkilerim'].map((ad) => `execute|${ad}|authenticated`)
  for (const g of fonksiyonGrantlari) if (!BEKLENEN_FN_GRANT.includes(g)) h.push(`beklenmeyen fonksiyon grant'i: ${g}`)
  // FORCE RLS yasak: karar fonksiyonları (DEFINER, tablo sahibi) kendi tablosunu RLS'siz okur; FORCE açılırsa bütün kararlar false olur.
  if (/force row level security/.test(n)) h.push('force row level security yasak (karar yardımcıları tablo sahibi olarak okur; FORCE bütün ERP kararlarını false yapar)')

  // ── politikalar ──
  const politikalar = politikalariCikar(n)
  const gorulen = politikalar.map((p) => `${p.tablo}|${p.komut}|${p.tur}`)
  for (const g of gorulen) if (!BEKLENEN_POLITIKALAR.includes(g)) h.push(`beklenmeyen politika: ${g}`)
  for (const g of BEKLENEN_POLITIKALAR) if (!gorulen.includes(g)) h.push(`eksik politika: ${g}`)
  for (const p of politikalar) {
    if (p.tur === 'permissive') {
      if (p.roller !== 'authenticated') h.push(`${p.ad}: permissive politika yalnız authenticated'a olmalı (bulunan: ${p.roller})`)
      // USING ve WITH CHECK AYRI çıkarılır: her gerekli parçada kiracı süzgeci aranır (çürütme bulgusu 5, M3: with check'ten süzgeç
      // silinse tek parçalık `includes` yeşil kalırdı). select/delete yalnız using; insert yalnız with check; update ve all ikisi.
      const parca = politikaParcalari(p.metin)
      const gerekli: ('using' | 'withCheck')[] =
        p.komut === 'select' || p.komut === 'delete' ? ['using'] : p.komut === 'insert' ? ['withCheck'] : ['using', 'withCheck']
      for (const g of gerekli) {
        const adi = g === 'using' ? 'USING' : 'WITH CHECK'
        const metin = parca[g]
        if (metin === undefined) h.push(`${p.ad}: ${adi} parçası yok (${p.komut} için gerekli)`)
        else if (!metin.includes('tenant_id = (select public.erp_kiracim())')) h.push(`${p.ad}: ${adi} parçasında kiracı süzgeci (select public.erp_kiracim()) yok`)
      }
    } else {
      if (p.roller !== 'anon, authenticated') h.push(`${p.ad}: restrictive yasak politikası anon ve authenticated'ı kapsamalı (bulunan: ${p.roller})`)
      if (!/using \(false\)/.test(p.metin) || !/with check \(false\)/.test(p.metin)) h.push(`${p.ad}: restrictive politika using (false) with check (false) olmalı`)
    }
    if (/(?<!\(select )public\.erp_[a-z_]+\(/.test(p.metin)) h.push(`${p.ad}: erp_ fonksiyonu (select ...) initplan sarmasız`)
    if (/(?<!\(select )auth\.uid\(\)/.test(p.metin)) h.push(`${p.ad}: auth.uid() (select ...) initplan sarmasız`)
  }

  // ── rol ve kiracı kaynağı: token yok ──
  // COMMENT ON açıklamaları düz metindir (jwt_tenant_id() ile farkı anlatır); yalnız çalışan SQL taranır.
  const calisanSql = n.replace(/comment on (?:table|function|column) [^']*? is '(?:[^']|'')*';/g, '')
  if (TOKEN_KALIBI.test(calisanSql)) h.push('kiracı/rol kararı token ya da user_metadata okuyor (yalnız tablo)')

  // ── fonksiyonlar ──
  const fonksiyonlar = fonksiyonlariCikar(n)
  for (const f of fonksiyonlar) if (!BEKLENEN_FONKSIYONLAR.some((b) => b.ad === f.ad)) h.push(`beklenmeyen fonksiyon: ${f.ad}`)
  for (const b of BEKLENEN_FONKSIYONLAR) {
    const f = fonksiyonlar.find((x) => x.ad === b.ad)
    if (!f) {
      h.push(`${b.ad}: fonksiyon tanımı yok`)
      continue
    }
    if (f.imza !== b.imza) h.push(`${b.ad}: imza '${f.imza}' (beklenen '${b.imza}')`)
    if (!f.baslik.includes("set search_path = ''")) h.push(`${b.ad}: set search_path = '' yok`)
    if (b.definer !== f.baslik.includes('security definer')) h.push(`${b.ad}: ${b.definer ? 'security definer olmalı' : 'security invoker kalmalı'}`)
    const imzaMetni = `public.${b.ad}(${b.imza})`
    if (b.istemci) {
      if (!n.includes(`revoke all on function ${imzaMetni} from public, anon, authenticated;`)) h.push(`${b.ad}: revoke all ... from public, anon, authenticated yok`)
      if (!n.includes(`grant execute on function ${imzaMetni} to authenticated;`)) h.push(`${b.ad}: grant execute ... to authenticated yok`)
      if (new RegExp(`grant [^;]*function public\\.${b.ad}\\([^;]*\\b(anon|public|service_role)\\b`).test(n)) h.push(`${b.ad}: anon/public/service_role'a EXECUTE verilmiş`)
    } else {
      if (!n.includes(`revoke all on function ${imzaMetni} from public, anon, authenticated, service_role;`)) {
        h.push(`${b.ad}: revoke all ... from public, anon, authenticated, service_role yok`)
      }
      if (new RegExp(`grant [^;]*function public\\.${b.ad}\\(`).test(n)) h.push(`${b.ad}: iç fonksiyona EXECUTE verilmiş`)
    }
    // Tam nitelikli adlar: ilişki adları public. ile, erp_ çağrıları public. ile.
    for (const m of f.govde.matchAll(/\b(?:from|join|into) ([a-z_][a-z0-9_.]*)/g)) {
      const hedef = m[1] ?? ''
      if (!(hedef.startsWith('public.') || hedef === 'unnest' || hedef.startsWith('v_'))) h.push(`${b.ad}: niteliksiz ilişki adı '${hedef}'`)
    }
    if (/(?<!public\.)\berp_[a-z_]+\(/.test(f.govde)) h.push(`${b.ad}: erp_ fonksiyonu public. niteliksiz çağrılmış`)
  }

  // ── karar sırası: fail-closed ve PANELSIZ kapısı ──
  const ic = fonksiyonlar.find((f) => f.ad === 'erp_yetki_ic')?.govde ?? ''
  const panelsiz = ic.indexOf("v_profil_rol = 'user'")
  const atamaOkuma = ic.indexOf('from public.kullanici_rol')
  if (panelsiz < 0) h.push("erp_yetki_ic: PANELSIZ kapısı (v_profil_rol = 'user') yok")
  if (panelsiz >= 0 && atamaOkuma >= 0 && panelsiz > atamaOkuma) h.push('erp_yetki_ic: PANELSIZ kapısı kullanici_rol okumasından ÖNCE olmalı')
  for (const parca of ['v_uid is null', 'v_kiraci is null', 'v_rol_id is null']) {
    if (!ic.includes(parca)) h.push(`erp_yetki_ic: fail-closed kolu eksik: ${parca}`)
  }
  for (const parca of ['from public.user_profiles', 'from public.kullanici_rol', 'from public.tenant_roles', 'from public.tenant_modules', 'from public.role_permissions']) {
    if (!ic.includes(parca)) h.push(`erp_yetki_ic: ${parca} okunmuyor (karar tablodan olmalı)`)
  }
  if (!/up\.role::text <> 'user'/.test(fonksiyonlar.find((f) => f.ad === 'erp_kiracim')?.govde ?? '')) h.push("erp_kiracim: panelsiz (role <> 'user') süzgeci yok")

  // ── tutarlılık: aynı küme her yerde aynı ──
  const karsilastir = (etiket: string, gercek: string[], beklenen: string[]) => {
    if (JSON.stringify(siralamali(gercek)) !== JSON.stringify(siralamali(beklenen))) {
      h.push(`${etiket}: [${siralamali(gercek).join(',')}] beklenen [${siralamali(beklenen).join(',')}]`)
    }
  }
  const tr = tablolar['tenant_roles'] ?? ''
  const rp = tablolar['role_permissions'] ?? ''
  const tm = tablolar['tenant_modules'] ?? ''
  const fa = tablolar['firma_ayar'] ?? ''
  karsilastir('tenant_roles moduller CHECK', dizgeler(kisitMetni(tr, 'tenant_roles_moduller_ck')), MODUL9)
  karsilastir('tenant_roles eylemler CHECK', dizgeler(kisitMetni(tr, 'tenant_roles_eylemler_ck')), EYLEM9)
  karsilastir('tenant_roles sistem kod CHECK', dizgeler(kisitMetni(tr, 'tenant_roles_sistem_kod_ck')), Object.keys(BEKLENEN_ROLLER))
  karsilastir('tenant_modules modul CHECK', dizgeler(kisitMetni(tm, 'tenant_modules_modul_ck')), MODUL9)
  karsilastir('role_permissions alan CHECK', dizgeler(kisitMetni(rp, 'role_permissions_alan_ck')), ALAN14)
  karsilastir('firma_ayar alan CHECK', dizgeler(kisitMetni(fa, 'firma_ayar_alan_ck')), FIRMA_ALAN7)
  const alanModul = fonksiyonlar.find((f) => f.ad === 'erp_alan_modul_mu')?.govde ?? ''
  karsilastir('erp_alan_modul_mu alan anahtarları', [...alanModul.matchAll(/when '([^']+)' then/g)].map((m) => m[1] ?? ''), ALAN14)
  const yk = fonksiyonlar.find((f) => f.ad === 'erp_yetki_k')?.govde ?? ''
  karsilastir('erp_yetki_k modül listesi', dizgeler(yk.slice(yk.indexOf('array['), yk.indexOf(']') + 1)), MODUL9)

  // erp_yetkilerim: katalog ÇIKARILIR (§8); iki kol (modül başına + modülsüz '*')
  const yl = fonksiyonlar.find((f) => f.ad === 'erp_yetkilerim')?.govde ?? ''
  const kollar = yl.split(' union all ')
  const dizi = (kol: string, ad: string): string[] => {
    const m = new RegExp(`unnest\\(array\\[([^\\]]*)\\]\\) as ${ad}`).exec(kol)
    return dizgeler(m?.[1] ?? '')
  }
  if (kollar.length !== 2) h.push('erp_yetkilerim: iki kol (modül + modülsüz) beklenir')
  karsilastir('erp_yetkilerim modüller (katalog yok)', dizi(kollar[0] ?? '', 'm\\(modul\\)'), MODUL8_KATALOGSUZ)
  karsilastir('erp_yetkilerim eylemler (modül kolu)', dizi(kollar[0] ?? '', 'e\\(eylem\\)'), EYLEM9)
  karsilastir('erp_yetkilerim eylemler (modülsüz kol)', dizi(kollar[1] ?? '', 'e2\\(eylem\\)'), EYLEM9)

  // ── tohum ──
  const tohumBas = n.indexOf('insert into public.tenant_roles')
  const tohum = tohumBas < 0 ? '' : n.slice(tohumBas, n.indexOf('on conflict', tohumBas))
  const dizi2 = (s: string): string[] => (s.startsWith("'{}'") ? [] : dizgeler(s))
  const satirlar = [...tohum.matchAll(/\('([a-z_]+)', (array\[[^\]]*\]::text\[\]|'\{\}'::text\[\]), (array\[[^\]]*\]::text\[\]|'\{\}'::text\[\])\)/g)]
  const tohumRolleri = satirlar.map((m) => m[1] ?? '')
  karsilastir('tohum rol kümesi', tohumRolleri, Object.keys(BEKLENEN_ROLLER))
  for (const m of satirlar) {
    const kod = m[1] ?? ''
    const beklenen = BEKLENEN_ROLLER[kod]
    if (!beklenen) continue
    karsilastir(`tohum ${kod} moduller`, dizi2(m[2] ?? ''), beklenen.moduller)
    karsilastir(`tohum ${kod} eylemler`, dizi2(m[3] ?? ''), beklenen.eylemler)
  }
  if (!/select t\.id, r\.kod, r\.kod, true, r\.moduller, r\.eylemler from public\.tenants t/.test(tohum)) h.push('tohum: mevcut her kiracı (public.tenants) için sistem=true yazmıyor')
  const modTohumBas = n.indexOf('insert into public.tenant_modules')
  const modTohum = modTohumBas < 0 ? '' : n.slice(modTohumBas, n.indexOf('on conflict', modTohumBas))
  karsilastir('tohum tenant_modules', [...modTohum.matchAll(/\('([a-z]+)'\)/g)].map((m) => m[1] ?? ''), MODUL9)
  if (!/on conflict \(tenant_id, kod\) do nothing/.test(n) || !/on conflict \(tenant_id, modul\) do nothing/.test(n)) h.push('tohum idempotent değil (on conflict do nothing)')

  // ── firma_ayar: politika dalları, gorunum/genel biçim kısıtı ve tohumu (OPS-718) ──
  const dallar = (metin: string): string[] => [...metin.matchAll(/when '([a-z]+)' then (true|\(select public\.erp_[a-z_]+\([^)]*\)\))/g)].map((m) => `${m[1]}=${m[2]}`)
  const politikaMetni = (ad: string): string => politikalar.find((p) => p.ad === ad)?.metin ?? ''
  karsilastir('firma_ayar_okuma CASE dalları', dallar(politikaMetni('firma_ayar_okuma')), FIRMA_OKUMA_DALLARI)
  karsilastir('firma_ayar_ekle CASE dalları', dallar(politikaMetni('firma_ayar_ekle')), FIRMA_YAZMA_DALLARI)
  karsilastir('firma_ayar_degistir CASE dalları (using + with check)', dallar(politikaMetni('firma_ayar_degistir')), [...FIRMA_YAZMA_DALLARI, ...FIRMA_YAZMA_DALLARI])
  for (const ad of ['firma_ayar_okuma', 'firma_ayar_ekle', 'firma_ayar_degistir']) {
    if (!/else false end/.test(politikaMetni(ad))) h.push(`${ad}: CASE 'else false' ile bitmeli (tanımsız alan kapalı)`)
  }

  const hh = sadeHarfli(sql) // büyük/küçük harf korunur
  const bicimBas = hh.indexOf('add constraint firma_ayar_deger_bicim_ck check (')
  const bicimAcilis = bicimBas < 0 ? -1 : hh.indexOf('(', bicimBas)
  const bicimKapanis = bicimAcilis < 0 ? -1 : eslesenParantez(hh, bicimAcilis)
  const bicim = bicimKapanis < 0 ? '' : hh.slice(bicimAcilis + 1, bicimKapanis)
  if (!bicim) {
    h.push('firma_ayar_deger_bicim_ck: kısıt yok')
  } else {
    if (!hh.slice(bicimKapanis + 1).startsWith(' not valid;')) h.push('firma_ayar_deger_bicim_ck: NOT VALID ile eklenmeli (squawk kalıbı)')
    if (!hh.includes("if not exists (select 1 from pg_constraint where conname = 'firma_ayar_deger_bicim_ck' and conrelid = 'public.firma_ayar'::regclass)")) {
      h.push('firma_ayar_deger_bicim_ck: DO bloğunda pg_constraint idempotent koruması yok')
    }
    if (/\(select /i.test(bicim)) h.push('firma_ayar_deger_bicim_ck: CHECK içinde alt sorgu yasak')
    const gorunumDali = /when 'gorunum' then (.*?) when 'genel' then/.exec(bicim)?.[1] ?? ''
    const genelDali = /when 'genel' then (.*?) else true/.exec(bicim)?.[1] ?? ''
    karsilastir('gorunum anahtar kümesi (CHECK)', dizgeler(/array\[([^\]]*)\]/.exec(gorunumDali)?.[1] ?? ''), GORUNUM_ANAHTAR)
    karsilastir('genel anahtar kümesi (CHECK)', dizgeler(/array\[([^\]]*)\]/.exec(genelDali)?.[1] ?? ''), GENEL_ANAHTAR)
    if (!gorunumDali.includes("= '{}'::jsonb")) h.push("firma_ayar_deger_bicim_ck: gorunum fazla anahtarı reddetmiyor (deger - array[...] = '{}')")
    if (!genelDali.includes("= '{}'::jsonb")) h.push("firma_ayar_deger_bicim_ck: genel fazla anahtarı reddetmiyor (deger - array[...] = '{}')")
    for (const k of GORUNUM_ANAHTAR) {
      if (!gorunumDali.includes(`jsonb_typeof(deger -> '${k}') = 'string'`)) h.push(`firma_ayar_deger_bicim_ck: gorunum ${k} dizge türü denetimi yok (JSON null ve sayı geçmemeli)`)
    }
    for (const k of GENEL_ANAHTAR) {
      if (!genelDali.includes(`jsonb_typeof(deger -> '${k}') = 'string'`)) h.push(`firma_ayar_deger_bicim_ck: genel ${k} dizge türü denetimi yok (JSON null ve sayı geçmemeli)`)
    }
    karsilastir('genel varsayilan_dil değer kümesi', dizgeler(/\(deger ->> 'varsayilan_dil'\) in \(([^)]*)\)/.exec(genelDali)?.[1] ?? ''), ['tr', 'en'])
    karsilastir('genel para_birimi değer kümesi', dizgeler(/\(deger ->> 'para_birimi'\) in \(([^)]*)\)/.exec(genelDali)?.[1] ?? ''), ['TRY', 'USD', 'EUR'])
  }
  // VALIDATE: DO bloğunun DIŞINDA ve iki tohumdan SONRA.
  const dogrula = hh.indexOf('alter table public.firma_ayar validate constraint firma_ayar_deger_bicim_ck;')
  const doKapanis = bicimBas < 0 ? -1 : hh.indexOf('$f$;', bicimBas)
  const gorunumTohumBas = hh.indexOf("insert into public.firma_ayar (tenant_id, alan, deger) select t.id, 'gorunum'")
  const genelTohumBas = hh.indexOf("insert into public.firma_ayar (tenant_id, alan, deger) select t.id, 'genel'")
  if (dogrula < 0) h.push('firma_ayar_deger_bicim_ck: validate constraint yok')
  else {
    if (doKapanis >= 0 && dogrula < doKapanis) h.push('firma_ayar_deger_bicim_ck: validate constraint DO bloğunun dışında olmalı')
    if (dogrula < Math.max(gorunumTohumBas, genelTohumBas)) h.push('firma_ayar_deger_bicim_ck: validate constraint iki tohumdan SONRA olmalı')
  }
  // Tohum: gorunum değerleri tenants.styles ve tenants.config'ten SORGUYLA kopyalanır; dosyada elle yazılmış renk/URL olmaz.
  const gorunumTohum = gorunumTohumBas < 0 ? '' : hh.slice(gorunumTohumBas, hh.indexOf('on conflict', gorunumTohumBas))
  if (!gorunumTohum) h.push('tohum gorunum: insert yok')
  for (const parca of ["t.styles ->> 'primaryColor'", "t.styles ->> 'secondaryColor'", 'from public.tenants t']) {
    if (gorunumTohum && !gorunumTohum.includes(parca)) h.push(`tohum gorunum: ${parca} yok (değer tenants'tan SORGUYLA kopyalanır)`)
  }
  // Logo: kodun tanıdığı üç yazım coalesce ile, bu sırayla; ifade iki kez geçer (uzunluk koruması ve değer) ve ikisi AYNI olmalı.
  const LOGO_COALESCE = "coalesce(nullif(btrim(t.config ->> 'brand_logo_url'), ''), nullif(btrim(t.config ->> 'brandLogoUrl'), ''), nullif(btrim(t.styles ->> 'logoUrl'), ''))"
  const logoSayisi = gorunumTohum.split(LOGO_COALESCE).length - 1
  if (gorunumTohum && logoSayisi !== 2) {
    h.push(`tohum gorunum: logo coalesce ifadesi 2 kez (uzunluk koruması ve değer) beklenir, bulunan ${logoSayisi}: brand_logo_url, brandLogoUrl, styles.logoUrl`)
  }
  if (/#|https?:/i.test(calisanSql)) h.push('çalışan SQL elle yazılmış renk (#) ya da URL (http) içeriyor; gorunum değeri sorguyla kopyalanır')
  const genelTohum = genelTohumBas < 0 ? '' : hh.slice(genelTohumBas, hh.indexOf('on conflict', genelTohumBas))
  if (!genelTohum.includes("jsonb_build_object('varsayilan_dil', 'tr', 'para_birimi', 'TRY')")) h.push("tohum genel: varsayilan_dil 'tr' ve para_birimi 'TRY' olmalı")
  if ((hh.match(/on conflict \(tenant_id, alan\) do nothing/g) ?? []).length !== 2) h.push('tohum firma_ayar: iki insert da on conflict (tenant_id, alan) do nothing olmalı (idempotent)')

  // ── tenants (OPS-718): yalnız abonelik_plani kolonu; satırlara, grant'e, revoke'a dokunulmaz ──
  const tenantsAlter = [...n.matchAll(/alter table public\.tenants ([^;]+);/g)].map((m) => m[1] ?? '')
  if (JSON.stringify(tenantsAlter) !== JSON.stringify(['add column if not exists abonelik_plani text'])) {
    h.push(`tenants: yalnız 'add column if not exists abonelik_plani text' beklenir (CHECK, DEFAULT, NOT NULL yok); bulunan: ${JSON.stringify(tenantsAlter)}`)
  }
  if (/(?:update|delete from|insert into) public\.tenants\b/.test(n)) h.push('tenants satırlarına dokunulmaz (styles/config/theme_config/features eski sitenin okuduğu alanlar)')
  if (/grant [^;]* on (?:table )?public\.tenants\b/.test(n)) h.push('tenants için grant yazılmaz (abonelik_plani kolon grant almaz)')
  if (/revoke [^;]* on (?:table )?public\.tenants\b/.test(n)) h.push('tenants için revoke yazılmaz (eski site ve Edge okumaları etkilenir)')

  // ── karar gövdeleri: kapı koşulları ANLAMLA sabitlenir (KARAR_KAPILARI) ──
  const bitisik = (s: string): string => s.replace(/\s+/g, '')
  for (const [fonksiyon, kapilar] of Object.entries(KARAR_KAPILARI)) {
    const govde = bitisik(fonksiyonlar.find((f) => f.ad === fonksiyon)?.govde ?? '')
    let onceki = -1
    for (const kapi of kapilar) {
      const yer = govde.indexOf(bitisik(kapi))
      if (yer === -1) {
        h.push(`${fonksiyon}: karar kapısı yok ya da DEĞİŞMİŞ: ${kapi.slice(0, 110)}`)
        continue
      }
      if (onceki > yer) h.push(`${fonksiyon}: karar kapıları SIRASI bozuk: ${kapi.slice(0, 80)}`)
      onceki = yer
    }
  }

  // ── firma_ayar yazma eylemi (OPS kararı): bildirim/gorunum/genel yalnız super_admin ve admin; firma rolüne verilemez ──
  karsilastir('tenant_roles_firma_ck: firma rolüne yasak eylemler', dizgeler(kisitMetni(tr, 'tenant_roles_firma_ck')), ['kullanici', 'firma_ayar'])
  if (!/sistem or \(cardinality\(moduller\) = 0 and not \('kullanici' = any \(eylemler\)\) and not \('firma_ayar' = any \(eylemler\)\)\)/.test(kisitMetni(tr, 'tenant_roles_firma_ck'))) {
    h.push("tenant_roles_firma_ck: firma rolü 'kullanici' ve 'firma_ayar' eylemini alamaz kısıtı değişmiş")
  }
  for (const m of satirlar) {
    const kod = m[1] ?? ''
    const eylemler = dizi2(m[3] ?? '')
    if (eylemler.includes('firma_ayar') !== ['super_admin', 'admin'].includes(kod)) {
      h.push(`tohum ${kod}: 'firma_ayar' eylemi YALNIZ super_admin ve admin'de olmalı (depo para birimini, dili, logoyu, bildirimi yazamaz)`)
    }
  }

  // ── uygulama sonrası nöbetçisi (do $guard$) ve abonelik_plani konumu ──
  const guardBas = hh.indexOf('do $guard$')
  const guardSon = guardBas === -1 ? -1 : hh.indexOf('$guard$;', guardBas + 10)
  const guard = guardSon === -1 ? '' : hh.slice(guardBas, guardSon)
  if (!guard) h.push('do $guard$ nöbetçi bloğu yok')
  for (const parca of [
    "has_function_privilege('anon', 'public.erp_yetki_k(text,text)', 'execute')",
    "has_function_privilege('authenticated', 'public.erp_sayac_al(uuid,text)', 'execute')",
    'v_say <> v_kiraci * 8',
    'v_say <> v_kiraci * 9',
    'v_say <> v_kiraci * 2',
    'c.relrowsecurity and not c.relforcerowsecurity',
    'v_say <> 7',
  ]) {
    if (guard && !guard.includes(parca)) h.push(`do $guard$: ${parca} denetimi yok`)
  }
  if (guard && 7 > (guard.match(/raise exception/g) ?? []).length) h.push('do $guard$: her denetim raise exception ile düşmeli (en az 7 kol)')
  const dogrulaYeri = hh.indexOf('alter table public.firma_ayar validate constraint firma_ayar_deger_bicim_ck;')
  const alterYeri = hh.indexOf('alter table public.tenants add column')
  const commitYeri = hh.lastIndexOf('commit;')
  if (guardBas !== -1 && dogrulaYeri !== -1 && dogrulaYeri > guardBas) h.push('do $guard$ VALIDATE ve tohumdan SONRA olmalı')
  if (alterYeri === -1 || (guardSon !== -1 && guardSon > alterYeri)) h.push('tenants.abonelik_plani ALTER nöbetçiden SONRA olmalı')
  // ALTER, commit'ten hemen önce: aralarında yalnız `comment on column ...;` olabilir (kilit penceresi kısa; çürütme bulgusu 6).
  const alterSonrasi = alterYeri === -1 || alterYeri > commitYeri ? '' : hh.slice(alterYeri, commitYeri)
  const alterdenSonraki = alterSonrasi.replace(/^alter table public\.tenants add column if not exists abonelik_plani text;/, '').trim()
  if (alterSonrasi && !/^comment on column public\.tenants\.abonelik_plani is '(?:[^']|'')*';$/.test(alterdenSonraki)) {
    h.push("tenants.abonelik_plani ALTER'ı commit'ten HEMEN önce olmalı (arada yalnız comment on column)")
  }

  // ── kapsam ve işlem biçimi ──
  if (/public\.(cari|proje|yer)\b/.test(n)) h.push('cari/proje/yer ERP-1b kapsamıdır, bu dosyada olmamalı')
  if (!/^set lock_timeout = '5s'; set statement_timeout = '60s'; begin;/.test(n.trim())) h.push('zaman aşımları ve begin; başta olmalı')
  if (!n.trim().endsWith('commit;')) h.push('commit; ile bitmeli')
  return h
}

describe('INV-ERP1A-1 · migration dosyası', () => {
  it('BOŞLUK MUHAFIZI — tek dosya var, 14 haneli damgalı, okunuyor', () => {
    expect(adaylar).toHaveLength(1)
    expect(adaylar[0]).toMatch(/^\d{14}_erp1a_yetki_ayar\.sql$/)
    expect(MIG.length, 'migration okunamadı — okuyucu kör').toBeGreaterThan(5000)
    expect(Object.keys(tablolariCikar(sade(MIG))).length, 'tablo ayrıştırıcı kör').toBe(7)
    expect(fonksiyonlariCikar(sade(MIG)).length, 'fonksiyon ayrıştırıcı kör').toBe(7)
    expect(politikalariCikar(sade(MIG)).length, 'politika ayrıştırıcı kör').toBe(9)
  })

  it('⭐gerçek migration tüm kuralları sağlıyor (ihlal listesi boş)', () => {
    expect(ihlaller(MIG)).toEqual([])
  })

  it('⭐muhasebe: kaynak yorumu var, TODO kalmadı, ERP-2/3 alanIzin notu var, kod yazılmadı', () => {
    expect(MIG).toContain('Vitrin-ERP hazır rol')
    expect(MIG).toContain('OPS 14 Aralık')
    expect(MIG).not.toMatch(/TODO\(OPS\)/)
    expect(MIG).toContain('alanIzin')
    // alanIzin kuralı bu migration'da KOD değildir: yorum dışında geçmez.
    expect(yorumsuz(MIG)).not.toMatch(/alanizin/i)
  })

  it('⭐katalog yetkisi ikinci kaynak olmaz: hiçbir politika katalog modülüne başvurmaz', () => {
    const n = sade(MIG)
    for (const p of politikalariCikar(n)) expect(p.metin, p.ad).not.toMatch(/'katalog'/)
  })

  it("⭐user_profiles ve role CHECK'ine dokunulmaz", () => {
    const n = sade(MIG)
    expect(n).not.toMatch(/alter table public\.user_profiles/)
    expect(n).not.toMatch(/user_profiles_role_check/)
    expect(n).not.toMatch(/(?:insert into|update|delete from) public\.user_profiles/)
  })
})

describe('AYIRT EDİCİLİK — sabotajlı migration kopyası KIRMIZI verir (her kural ayrı kanıtlı)', () => {
  const SON = 'commit;\n\n-- Merge sonrası'
  const boz = (eski: string, yeni: string): string => {
    expect(MIG.includes(eski), `sabotaj hedefi migration'da yok: ${eski.slice(0, 60)}`).toBe(true)
    return MIG.replace(eski, yeni)
  }
  const beklenenIhlal = (sql: string, parca: string): void => {
    const sonuc = ihlaller(sql)
    expect(
      sonuc.some((x) => x.includes(parca)),
      `beklenen ihlal "${parca}" yok; bulunan: ${JSON.stringify(sonuc)}`,
    ).toBe(true)
  }

  it('erp_sayac: revoke all on table satırı silinince', () => {
    beklenenIhlal(boz('revoke all on table public.erp_sayac from public, anon, authenticated;', ''), 'erp_sayac: revoke all on table')
  })

  it('tenant_id DEFAULT eklenince', () => {
    beklenenIhlal(
      boz(
        'create table if not exists public.erp_sayac (\n  tenant_id uuid not null,',
        "create table if not exists public.erp_sayac (\n  tenant_id uuid not null default 'd3b07384-d113-495f-a558-8c38634e0000',",
      ),
      "erp_sayac: tenant_id 'tenant_id uuid not null'",
    )
  })

  it('RLS açma satırı silinince', () => {
    beklenenIhlal(boz('alter table public.firma_ayar enable row level security;', ''), 'firma_ayar: enable row level security yok')
  })

  it('bir fonksiyonda search_path düşünce', () => {
    beklenenIhlal(
      boz(
        "create or replace function public.erp_kiracim()\nreturns uuid\nlanguage sql\nstable\nsecurity definer\nset search_path = ''",
        'create or replace function public.erp_kiracim()\nreturns uuid\nlanguage sql\nstable\nsecurity definer',
      ),
      "erp_kiracim: set search_path = '' yok",
    )
  })

  it('iç fonksiyondan revoke düşünce ya da ona EXECUTE verilince', () => {
    beklenenIhlal(boz('revoke all on function public.erp_sayac_al(uuid, text) from public, anon, authenticated, service_role;', ''), 'erp_sayac_al: revoke all')
    beklenenIhlal(boz(SON, `grant execute on function public.erp_sayac_al(uuid, text) to authenticated;\n${SON}`), 'erp_sayac_al: iç fonksiyona EXECUTE verilmiş')
  })

  it('istemci fonksiyonuna anon EXECUTE verilince', () => {
    beklenenIhlal(boz(SON, `grant execute on function public.erp_yetki_k(text, text) to anon;\n${SON}`), 'erp_yetki_k: anon/public/service_role')
  })

  it("erp_sayac'a istemci grant'i ya da rol tablosuna yazma grant'i eklenince", () => {
    beklenenIhlal(boz(SON, `grant select on table public.erp_sayac to authenticated;\n${SON}`), "beklenmeyen tablo grant'i: select|erp_sayac|authenticated")
    beklenenIhlal(boz(SON, `grant insert on table public.tenant_roles to authenticated;\n${SON}`), "beklenmeyen tablo grant'i: insert|tenant_roles|authenticated")
  })

  it('restrictive yasak politikası gevşetilince', () => {
    beklenenIhlal(boz('as restrictive for all to anon, authenticated\n  using (false) with check (false);', 'for all to authenticated\n  using (true) with check (true);'), 'eksik politika: erp_sayac|all|restrictive')
  })

  it("politika anon'a açılınca ya da initplan sarması düşünce", () => {
    beklenenIhlal(
      boz('create policy tenant_roles_okuma on public.tenant_roles\n  for select to authenticated', 'create policy tenant_roles_okuma on public.tenant_roles\n  for select to anon, authenticated'),
      'tenant_roles_okuma: permissive politika yalnız authenticated',
    )
    beklenenIhlal(
      boz(
        "using (tenant_id = (select public.erp_kiracim()) and (select public.erp_eylem_k('kullanici')));\ndrop trigger if exists tenant_roles",
        "using (tenant_id = (select public.erp_kiracim()) and public.erp_eylem_k('kullanici'));\ndrop trigger if exists tenant_roles",
      ),
      'tenant_roles_okuma: erp_ fonksiyonu (select ...) initplan sarmasız',
    )
  })

  it('PANELSIZ kapısı düşünce', () => {
    beklenenIhlal(boz("v_profil_rol = 'user'", "v_profil_rol = 'x'"), "PANELSIZ kapısı (v_profil_rol = 'user') yok")
    beklenenIhlal(boz("up.role::text <> 'user'", "up.role::text <> 'x'"), 'erp_kiracim: panelsiz')
  })

  it('katalog erp_yetkilerim sonucuna geri gelince', () => {
    beklenenIhlal(boz("'uretim', 'muhasebe', 'magaza']) as m(modul)", "'uretim', 'muhasebe', 'magaza', 'katalog']) as m(modul)"), 'erp_yetkilerim modüller (katalog yok)')
  })

  it('tohum: muhasebe fazla yetkili ya da boş olunca, bir rolün eylemi değişince', () => {
    const MUH = "('muhasebe', array['muhasebe']::text[], array['gor', 'ekle', 'degistir']::text[])"
    beklenenIhlal(boz(MUH, "('muhasebe', array['muhasebe']::text[], array['gor', 'ekle', 'degistir', 'onayla']::text[])"), 'tohum muhasebe eylemler')
    beklenenIhlal(boz(MUH, "('muhasebe', '{}'::text[], '{}'::text[])"), 'tohum muhasebe moduller')
    beklenenIhlal(
      boz("('warehouse', array['stok']::text[], array['gor', 'ekle', 'degistir', 'ayar']::text[])", "('warehouse', array['stok']::text[], array['gor', 'ekle', 'degistir']::text[])"),
      'tohum warehouse eylemler',
    )
  })

  it("token'dan kiracı okuyan satır girince", () => {
    beklenenIhlal(boz('select up.tenant_id\n    from public.user_profiles up', 'select public.jwt_tenant_id()\n    from public.user_profiles up'), 'token ya da user_metadata')
  })

  it("OPS-718: gorunum/genel biçim kısıtı NOT VALID'siz eklenince, validate düşünce ya da tohumdan önceye taşınınca", () => {
    beklenenIhlal(boz(') not valid;\n  end if;', ');\n  end if;'), 'firma_ayar_deger_bicim_ck: NOT VALID ile eklenmeli')
    beklenenIhlal(boz('alter table public.firma_ayar validate constraint firma_ayar_deger_bicim_ck;', ''), 'firma_ayar_deger_bicim_ck: validate constraint yok')
    const yok = boz('alter table public.firma_ayar validate constraint firma_ayar_deger_bicim_ck;', '')
    const erken = yok.replace('$f$;\nalter table public.firma_ayar enable row level security;', () => '$f$;\nalter table public.firma_ayar validate constraint firma_ayar_deger_bicim_ck;\nalter table public.firma_ayar enable row level security;')
    expect(erken, 'sabotaj uygulanamadı: validate taşınamadı').not.toBe(yok)
    beklenenIhlal(erken, 'firma_ayar_deger_bicim_ck: validate constraint iki tohumdan SONRA olmalı')
  })

  it('OPS-718: biçim kısıtı anahtar ve değer kümeleri sabotajla bozulunca', () => {
    beklenenIhlal(boz("jsonb_typeof(deger -> 'logo_yolu') = 'string' and ", ''), 'gorunum logo_yolu dizge türü denetimi yok')
    beklenenIhlal(boz("'birincil_renk', 'ikincil_renk']) = '{}'::jsonb", "'birincil_renk', 'ikincil_renk', 'font']) = '{}'::jsonb"), 'gorunum anahtar kümesi (CHECK)')
    beklenenIhlal(boz("in ('TRY', 'USD', 'EUR')", "in ('TRY', 'USD', 'EUR', 'GBP')"), 'genel para_birimi değer kümesi')
    beklenenIhlal(boz("in ('tr', 'en')", "in ('tr', 'en', 'de')"), 'genel varsayilan_dil değer kümesi')
    beklenenIhlal(boz("'bildirim', 'gorunum', 'genel'))", "'bildirim', 'gorunum'))"), 'firma_ayar alan CHECK')
  })

  it('OPS-718: firma_ayar politika dalları — gorunum/genel okuma panel kapısı, yazma firma_ayar eylemi; sabotajla kırmızı', () => {
    beklenenIhlal(boz("when 'gorunum' then (select public.erp_eylem_k('firma_ayar'))", "when 'gorunum' then true"), 'firma_ayar_ekle CASE dalları')
    beklenenIhlal(boz("when 'genel' then true", "when 'genel' then (select public.erp_eylem_k('firma_ayar'))"), 'firma_ayar_okuma CASE dalları')
    beklenenIhlal(boz("when 'gorunum' then true", "when 'gorunum' then (select public.erp_eylem_k('gor'))"), 'firma_ayar_okuma CASE dalları')
  })

  it("⭐OPS kararı: depo para birimini, dili, logoyu ve bildirimi DEĞİŞTİREMEZ — bu dallardan biri 'ayar'a geri çevrilince KIRMIZI", () => {
    // 'ayar' eylemi warehouse'ta var (stok ayarı için); bildirim/gorunum/genel yazma dalı ona dönerse depo para birimini yazar.
    const yeni = (alan: string): string => `when '${alan}' then (select public.erp_eylem_k('firma_ayar'))`
    const eski = (alan: string): string => `when '${alan}' then (select public.erp_eylem_k('ayar'))`
    for (const alan of ['bildirim', 'gorunum', 'genel']) {
      // ilk geçiş firma_ayar_ekle'dedir
      beklenenIhlal(boz(yeni(alan), eski(alan)), 'firma_ayar_ekle CASE dalları')
      // firma_ayar_degistir: using ve with check dallarının İKİSİ de sınanır (politika metninden sonraki ilk ve ikinci geçiş)
      const baslangic = MIG.indexOf('create policy firma_ayar_degistir')
      const ilk = MIG.indexOf(yeni(alan), baslangic)
      expect(ilk, `degistir politikasında ${alan} dalı yok`).toBeGreaterThan(baslangic)
      const using = MIG.slice(0, ilk) + eski(alan) + MIG.slice(ilk + yeni(alan).length)
      beklenenIhlal(using, 'firma_ayar_degistir CASE dalları')
      const ikinci = MIG.indexOf(yeni(alan), ilk + 1)
      expect(ikinci, `degistir with check'inde ${alan} dalı yok`).toBeGreaterThan(ilk)
      const withCheck = MIG.slice(0, ikinci) + eski(alan) + MIG.slice(ikinci + yeni(alan).length)
      beklenenIhlal(withCheck, 'firma_ayar_degistir CASE dalları')
    }
  })

  it("OPS kararı: 'firma_ayar' eylemi yalnız super_admin ve admin'de; depoya ya da firma rolüne verilince, admin'den düşünce KIRMIZI", () => {
    beklenenIhlal(
      boz("('warehouse', array['stok']::text[], array['gor', 'ekle', 'degistir', 'ayar']::text[])", "('warehouse', array['stok']::text[], array['gor', 'ekle', 'degistir', 'ayar', 'firma_ayar']::text[])"),
      "tohum warehouse: 'firma_ayar' eylemi YALNIZ super_admin ve admin'de olmalı",
    )
    beklenenIhlal(boz("'ayar', 'firma_ayar']::text[]),\n  ('moderator'", "'ayar']::text[]),\n  ('moderator'"), "tohum admin: 'firma_ayar' eylemi YALNIZ super_admin ve admin'de olmalı")
    beklenenIhlal(boz(" and not ('firma_ayar' = any (eylemler))", ''), 'tenant_roles_firma_ck')
    beklenenIhlal(boz("if p_eylem in ('kullanici', 'firma_ayar') then", "if p_eylem in ('kullanici') then"), 'erp_yetki_ic: karar kapısı yok ya da DEĞİŞMİŞ')
  })

  it('⭐M1: panelsiz kapısına `and false` eklenince (kapı ölür, dizge yerinde) KIRMIZI', () => {
    beklenenIhlal(boz("or v_profil_rol = 'user' then", "or (v_profil_rol = 'user' and false) then"), 'erp_yetki_ic: karar kapısı yok ya da DEĞİŞMİŞ')
    beklenenIhlal(boz("or v_profil_rol = 'user' then", "or v_profil_rol = 'user' and false then"), 'erp_yetki_ic: karar kapısı yok ya da DEĞİŞMİŞ')
  })

  it('⭐M2: paket kapısında `not exists` → `exists` (paket dışı modül AÇILIR, fail-open) KIRMIZI', () => {
    beklenenIhlal(boz('if p_modul is not null and not exists (', 'if p_modul is not null and exists ('), 'erp_yetki_ic: karar kapısı yok ya da DEĞİŞMİŞ')
  })

  it('⭐M3: kullanici_tercih_sahibi WITH CHECK parçasından kiracı süzgeci silinince KIRMIZI (using ve with check ayrı sınanır)', () => {
    beklenenIhlal(
      boz('with check (tenant_id = (select public.erp_kiracim()) and kullanici_id = (select auth.uid()));', 'with check (kullanici_id = (select auth.uid()));'),
      'kullanici_tercih_sahibi: WITH CHECK parçasında kiracı süzgeci',
    )
    beklenenIhlal(
      boz('using (tenant_id = (select public.erp_kiracim()) and kullanici_id = (select auth.uid()))\n  with check', 'using (kullanici_id = (select auth.uid()))\n  with check'),
      'kullanici_tercih_sahibi: USING parçasında kiracı süzgeci',
    )
  })

  it("⭐M4: `table` sözcüksüz anon grant'i, routine ve all functions in schema grant'i görülür", () => {
    beklenenIhlal(boz(SON, `grant select on public.tenant_roles to anon;\n${SON}`), "beklenmeyen tablo grant'i: select|tenant_roles|anon")
    beklenenIhlal(boz(SON, `grant execute on routine public.erp_yetki_ic(text, text) to anon;\n${SON}`), 'routine/procedure grant yasak')
    beklenenIhlal(boz(SON, `grant execute on all functions in schema public to anon;\n${SON}`), 'toplu grant (all tables/functions/... in schema) yasak')
    beklenenIhlal(boz(SON, `grant execute on function public.erp_yetki_ic(text, text) to anon;\n${SON}`), "beklenmeyen fonksiyon grant'i: execute|erp_yetki_ic|anon")
    beklenenIhlal(boz(SON, `alter default privileges in schema public grant execute on functions to anon;\n${SON}`), 'alter default privileges yasak')
  })

  it('⭐M5: FORCE ROW LEVEL SECURITY eklenince (bütün ERP kararları false olur) KIRMIZI', () => {
    beklenenIhlal(boz(SON, `alter table public.tenant_roles force row level security;\n${SON}`), 'force row level security yasak')
  })

  it('do $guard$ nöbetçisi: bir denetim düşünce, VALIDATE\'ten önceye taşınınca KIRMIZI; abonelik_plani ALTER commit\'ten uzaklaşınca KIRMIZI', () => {
    beklenenIhlal(boz("if has_function_privilege('anon', 'public.erp_yetki_k(text,text)', 'execute') then", 'if false then'), "do $guard$: has_function_privilege('anon', 'public.erp_yetki_k(text,text)', 'execute') denetimi yok")
    beklenenIhlal(boz('if v_say <> v_kiraci * 9 then', 'if false then'), 'do $guard$: v_say <> v_kiraci * 9 denetimi yok')
    beklenenIhlal(boz('do $guard$\ndeclare', 'do $nobetci$\ndeclare').replace('end\n$guard$;', () => 'end\n$nobetci$;'), 'do $guard$ nöbetçi bloğu yok')
    // ALTER'ı commit'ten uzaklaştır: araya bir ifade koy.
    beklenenIhlal(boz(SON, `select 1;\n${SON}`), "tenants.abonelik_plani ALTER'ı commit'ten HEMEN önce olmalı")
    // ALTER'ı en başa (tablolardan önce) taşı.
    const alterSatiri = 'alter table public.tenants add column if not exists abonelik_plani text;'
    const tasinmis = boz(alterSatiri, '').replace('-- ─── erp_sayac ──', `${alterSatiri}\n-- ─── erp_sayac ──`)
    beklenenIhlal(tasinmis, 'tenants.abonelik_plani ALTER nöbetçiden SONRA olmalı')
  })

  it('gorunum tohumu: brandLogoUrl ve styles.logoUrl coalesce ile kapsanır; biri düşünce KIRMIZI', () => {
    beklenenIhlal(boz("nullif(btrim(t.config ->> 'brandLogoUrl'), ''), ", ''), 'tohum gorunum: logo coalesce ifadesi 2 kez')
    beklenenIhlal(boz(", nullif(btrim(t.styles ->> 'logoUrl'), '')", ''), 'tohum gorunum: logo coalesce ifadesi 2 kez')
  })

  it('OPS-718: gorunum tohumu elle yazılmış değer taşıyınca (renk), tenants satırı/grant eklenince, abonelik_plani kolonuna kısıt girince', () => {
    const SORGU = "case when char_length(btrim(t.styles ->> 'primaryColor')) between 1 and 64 then btrim(t.styles ->> 'primaryColor') end"
    beklenenIhlal(boz(SORGU, "'#112233'"), "tohum gorunum: t.styles ->> 'primaryColor' yok")
    beklenenIhlal(boz(SORGU, "'#112233'"), 'elle yazılmış renk (#)')
    beklenenIhlal(boz('add column if not exists abonelik_plani text;', "add column if not exists abonelik_plani text default 'free';"), "tenants: yalnız 'add column if not exists abonelik_plani text'")
    beklenenIhlal(boz(SON, `grant select (abonelik_plani) on table public.tenants to anon;\n${SON}`), 'tenants için grant yazılmaz')
    beklenenIhlal(boz(SON, `update public.tenants set styles = '{}'::jsonb;\n${SON}`), 'tenants satırlarına dokunulmaz')
    beklenenIhlal(boz(SON, `revoke select on table public.tenants from anon;\n${SON}`), 'tenants için revoke yazılmaz')
  })

  it('ERP-1b nesnesi (cari) bu dosyaya girince', () => {
    beklenenIhlal(boz(SON, `create table public.cari (id uuid);\n${SON}`), 'tablo kümesi beklenenden farklı')
  })
})

// ───────────── gölge betiği (scripts/db/checks/erp1a_yetki.sql): yazıldı, CI'da KOŞMAZ; sapmaması burada sabitlenir ─────────────
const GOLGE_YOLU = path.join(KOK, 'scripts', 'db', 'checks', 'erp1a_yetki.sql')
const GOLGE = fs.existsSync(GOLGE_YOLU) ? lf(fs.readFileSync(GOLGE_YOLU, 'utf8')) : ''

/** `('kod', array[...]::text[], array[...]::text[])` satırlarını kod → { moduller, eylemler } çıkarır. */
function rolSatirlari(n: string): Record<string, { moduller: string[]; eylemler: string[] }> {
  const sonuc: Record<string, { moduller: string[]; eylemler: string[] }> = {}
  const dizi = (s: string): string[] => (s.startsWith("'{}'") ? [] : dizgeler(s))
  for (const m of n.matchAll(/\('([a-z_]+)', (array\[[^\]]*\]::text\[\]|'\{\}'::text\[\]), (array\[[^\]]*\]::text\[\]|'\{\}'::text\[\])\)/g)) {
    sonuc[m[1] ?? ''] = { moduller: siralamali(dizi(m[2] ?? '')), eylemler: siralamali(dizi(m[3] ?? '')) }
  }
  return sonuc
}

/** Gölge betiğinin rol tanımı, prototip değerleriyle ve migration tohumuyla aynı değilse ihlal listesi. */
function golgeIhlalleri(betik: string, migrasyon: string): string[] {
  const h: string[] = []
  const b = sade(betik)
  const m = sade(migrasyon)
  const bas = b.indexOf('insert into rol_oracle')
  const betikRolleri = rolSatirlari(bas < 0 ? '' : b.slice(bas, b.indexOf(';', bas)))
  const tohumBas = m.indexOf('insert into public.tenant_roles')
  const migRolleri = rolSatirlari(tohumBas < 0 ? '' : m.slice(tohumBas, m.indexOf('on conflict', tohumBas)))
  const beklenen = Object.fromEntries(
    Object.entries(BEKLENEN_ROLLER).map(([k, v]) => [k, { moduller: siralamali(v.moduller), eylemler: siralamali(v.eylemler) }]),
  )
  if (JSON.stringify(betikRolleri) !== JSON.stringify(beklenen)) h.push('gölge rol_oracle prototip değerleriyle aynı değil')
  if (JSON.stringify(betikRolleri) !== JSON.stringify(migRolleri)) h.push('gölge rol_oracle migration tohumuyla aynı değil')
  if (!/current_database\(\) !~ 'golge'/.test(b)) h.push('gölge adı koruması yok (current_database() !~ golge)')
  if (!b.trim().endsWith('rollback;')) h.push('rollback; ile bitmeli (canlıya yazmaz)')
  if (!/prosrc ~ 'null::uuid'|v_uid ~ 'null::uuid'/.test(b)) h.push('auth.uid() yalnız önsöz stub\'ıysa değiştirilmeli')
  if (!/begin;/.test(b)) h.push('tek işlem (begin;) yok')
  for (let k = 1; k <= 11; k++) if (!new RegExp(`'k${k}[a-z]? `).test(b)) h.push(`K${k} kolu yok`)
  // OPS-718: gorunum/genel tohum sorgusu migration ile AYNI olmalı (betik yalnız `where t.id = p_kiraci` ekler); harf büyüklüğü korunur (TRY).
  const bh = sadeHarfli(betik)
  const mh = sadeHarfli(migrasyon)
  const tohumSorgusu = (s: string, alan: string): string => new RegExp(`select t\\.id, '${alan}', (.*?) from public\\.tenants t`).exec(s)?.[1] ?? ''
  for (const alan of ['gorunum', 'genel']) {
    const ms = tohumSorgusu(mh, alan)
    if (!ms || tohumSorgusu(bh, alan) !== ms) h.push(`gölge firma_tohum '${alan}' sorgusu migration tohumundan farklı ya da yok`)
  }
  for (const parca of ["'gorunum'", "'genel'", 'firma_ayar_deger_bicim_ck', 'abonelik_plani', 'convalidated', "'{\"tema\":null}'"]) {
    if (!bh.includes(parca)) h.push(`gölge betiğinde ${parca} kolu yok`)
  }
  if (!/erp_sayac_al\('\{a\}', 'cari'\)::text\$q\$, 'authenticated'|erp_sayac_al\('\{a\}', 'cari'\)::text\$q\$\)/.test(b)) h.push('authenticated erp_sayac_al EXECUTE ret kolu yok')
  if (!/grant all on table public\.erp_sayac to authenticated, anon/.test(b)) h.push('restrictive politika grant olsa bile tutuyor kolu yok')
  return h
}

describe('INV-ERP1A-1 · gölge betiği (yazıldı, koşulmadı) sapmaz', () => {
  it('BOŞLUK MUHAFIZI — betik var', () => {
    expect(GOLGE.length, 'scripts/db/checks/erp1a_yetki.sql yok').toBeGreaterThan(5000)
  })

  it('⭐rol_oracle prototip ve migration tohumuyla aynı; gölge koruması, rollback ve K1-K10 kolları var', () => {
    expect(golgeIhlalleri(GOLGE, MIG)).toEqual([])
  })

  it('AYIRT EDİCİLİK — betikte bir rolün eylemi değişince ve koruma düşünce kırmızı', () => {
    const boz = (eski: string, yeni: string): string => {
      expect(GOLGE.includes(eski), `sabotaj hedefi betikte yok: ${eski.slice(0, 50)}`).toBe(true)
      return GOLGE.replace(eski, yeni)
    }
    const ihlal = (sql: string): string => golgeIhlalleri(sql, MIG).join(' | ')
    expect(ihlal(boz("('muhasebe', array['muhasebe']::text[], array['gor', 'ekle', 'degistir']::text[]);", "('muhasebe', array['muhasebe']::text[], array['gor']::text[]);"))).toContain('prototip değerleriyle aynı değil')
    expect(ihlal(boz("if current_database() !~ 'golge' then", "if false then"))).toContain('gölge adı koruması yok')
    expect(ihlal(boz('\nrollback;\n', '\ncommit;\n'))).toContain('rollback; ile bitmeli')
    expect(ihlal(boz("grant all on table public.erp_sayac to authenticated, anon", "grant all on table public.erp_sayac to authenticated"))).toContain('restrictive politika grant olsa bile')
    // OPS-718: tohum sorgusu betikte migrasyondan saparsa (uzunluk sınırı değişti) ya da K11 kolları düşerse kırmızı.
    expect(ihlal(boz('between 1 and 64 then btrim(t.styles ->> \'primaryColor\')', 'between 1 and 65 then btrim(t.styles ->> \'primaryColor\')'))).toContain("gölge firma_tohum 'gorunum' sorgusu")
    expect(ihlal(boz("jsonb_build_object('varsayilan_dil', 'tr', 'para_birimi', 'TRY')", "jsonb_build_object('varsayilan_dil', 'tr', 'para_birimi', 'try')"))).toContain("gölge firma_tohum 'genel' sorgusu")
    expect(ihlal(GOLGE.replace(/'K11 /g, "'X11 "))).toContain('K11 kolu yok')
    expect(ihlal(GOLGE.replace(/convalidated/g, 'xx'))).toContain('convalidated')
  })
})
