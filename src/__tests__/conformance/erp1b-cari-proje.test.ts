// @vitest-environment node
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-ERP1B-1 — ERP-1b cari, yer ve proje migration'ları (ALT-307): metin bekçileri.
 *
 * ⭐NİÇİN METİN KOLU: CI'da bu testin kendisi veritabanı kullanmaz. Bu kapı migration METNİNİN kararı taşıdığını ve geri kaçmadığını ölçer;
 * DAVRANIŞ (izin matrisi, kiracılar arası sızma, maskeli denetim, kod sayacı, ağaç döngüsü, iyimser kilit, KVKK) gölge betiğindedir
 * (scripts/db/checks/erp1b_cari_proje.sql) ve CI'daki gerçek-Postgres testi koşturur (erp1b-cari-proje-pg.test.ts, siparis-tetik-pg.yml).
 * Bu test o ikisinin yerine GEÇMEZ; yalnız "revoke söküldü", "DEFAULT eklendi", "search_path düştü", "grant sızdı", "kapı eylemi gevşedi",
 * "gövde eskisinden saptı" gibi sabotajları veritabanı olmadan da kırmızıya çevirir. Her kural bir sabotajla AYIRT EDİCİLİK testindedir.
 *
 * KAPSAM: migration'daki HER yeni tablo (genel kural + beklenen 9 tablo listesi), HER yeni fonksiyon (21), iki migration dosyasının başlık
 * kolu, anonymize_user_personal_data gövdesinin "eski gövde + yalnız dört ekleme" aynası (K16) ve TS aynaları (cariKod, CARI_AYAR0, Cari alanları).
 * Kural kaynağı: plan docs/plans/erp-1b-sema-plani-2026-12-15.md (v3) §3, §4, §6, §7, §8, §9.1; emsal erp1a-yetki-ayar.test.ts.
 * Beklenen değerler (değer kümeleri, grant listeleri, kapı eylemleri) migration'dan DEĞİL plandan ve prototipten bağımsız yazıldı.
 */
const KOK = process.cwd()
const MIG_DIZIN = path.join(KOK, 'supabase', 'migrations')

/** Windows çalışma kopyasında CRLF olabilir (core.autocrlf); okuma tek biçime indirilir. */
const lf = (s: string): string => s.replace(/\r\n/g, '\n')

function migrasyon(son: string): { ad: string; sql: string } {
  const adaylar = fs.readdirSync(MIG_DIZIN).filter((f) => f.endsWith(son))
  const ad = adaylar.length === 1 ? (adaylar[0] ?? '') : ''
  return { ad, sql: ad ? lf(fs.readFileSync(path.join(MIG_DIZIN, ad), 'utf8')) : '' }
}

const M1 = migrasyon('_erp1b_cari_proje_yer.sql')
const M2 = migrasyon('_erp1b_anonimlestirme_govde.sql')
const M3 = migrasyon('_alt311_finans_denetim_gizle.sql')
const ESKI_KVKK = migrasyon('_kvkk_data_subject_requests.sql')
const CARI_TS = lf(fs.readFileSync(path.join(KOK, 'apps', 'site', 'lib', 'alan', 'cari.ts'), 'utf8'))

// ───────────────────────────── ayrıştırıcılar ─────────────────────────────

/** Yorumları siler. */
function yorumsuz(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '')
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

/** Politika ifadesinden `using (...)` ve `with check (...)` gövdelerini AYRI çıkarır. */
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

/** Tabloda ad ile başlayan üst düzey kısıt parçası. */
function kisitMetni(govde: string, kisitAdi: string): string {
  return ustSeviyeBol(govde).find((p) => p.startsWith(`constraint ${kisitAdi} `)) ?? ''
}

// ───────────── beklenen değerler (migration'dan DEĞİL, plandan ve prototipten bağımsız) ─────────────

const BEKLENEN_TABLOLAR = ['cari', 'cari_finans', 'cari_yetkili', 'cari_adres', 'cari_banka', 'cari_teminat', 'yer', 'proje', 'proje_yer']
const FINANS_UCLUSU = ['cari_finans', 'cari_banka', 'cari_teminat']

const CARI_YAZMA_KOLONLARI =
  'tur, unvan, kisa_ad, vergi_dairesi, vergi_no, efatura, senaryo, e_irsaliye, bayi, sektor, web, ana_cari_id, kanal, teslim, uyari, roller, grup, para, sorumlu_id, etiket, aciklama, pasif, fatura_unvan, fatura_eposta, fatura_etiket'

/** Tablo grant'leri: HEPSİ budur. Başka her grant (anon, service_role, tablo düzeyi insert/update, finans üçlüsünde herhangi biri) ihlaldir. */
const BEKLENEN_GRANTLAR = [
  'select|cari|authenticated',
  `insert (tenant_id, ${CARI_YAZMA_KOLONLARI})|cari|authenticated`,
  `update (${CARI_YAZMA_KOLONLARI})|cari|authenticated`,
  'select|cari_yetkili|authenticated',
  'insert (tenant_id, cari_id, ad, unvan, tel, eposta, birincil)|cari_yetkili|authenticated',
  'update (ad, unvan, tel, eposta, birincil)|cari_yetkili|authenticated',
  'delete|cari_yetkili|authenticated',
  'select|cari_adres|authenticated',
  'insert (tenant_id, cari_id, tur, ad, adres, posta_kodu, ilce, il, ulke, birincil)|cari_adres|authenticated',
  'update (tur, ad, adres, posta_kodu, ilce, il, ulke, birincil)|cari_adres|authenticated',
  'delete|cari_adres|authenticated',
  'select|yer|authenticated',
  'insert (tenant_id, tur, ad, ust_id, il, ilce, adres, aciklama)|yer|authenticated',
  'update (tur, ad, ust_id, il, ilce, adres, aciklama)|yer|authenticated',
  'delete|yer|authenticated',
  'select|proje|authenticated',
  'insert (tenant_id, ad, aciklama, asama, sorumlu_id, kapanis)|proje|authenticated',
  'update (ad, aciklama, asama, durum, sorumlu_id, kapanis)|proje|authenticated',
  'select|proje_yer|authenticated',
  'insert (tenant_id, proje_id, yer_id)|proje_yer|authenticated',
  'delete|proje_yer|authenticated',
]

/** Politikalar: ad|tablo|komut|tür|modül|eylem. Başka politika (ör. finans üçlüsüne permissive, cari DELETE) ihlaldir. */
const BEKLENEN_POLITIKALAR: [string, string, string, string, string, string][] = [
  ['cari_okuma', 'cari', 'select', 'permissive', 'cari', 'gor'],
  ['cari_ekle', 'cari', 'insert', 'permissive', 'cari', 'ekle'],
  ['cari_degistir', 'cari', 'update', 'permissive', 'cari', 'degistir'],
  ['cari_finans_istemci_yasak', 'cari_finans', 'all', 'restrictive', '', ''],
  ['cari_yetkili_okuma', 'cari_yetkili', 'select', 'permissive', 'cari', 'gor'],
  ['cari_yetkili_ekle', 'cari_yetkili', 'insert', 'permissive', 'cari', 'ekle'],
  ['cari_yetkili_degistir', 'cari_yetkili', 'update', 'permissive', 'cari', 'degistir'],
  ['cari_yetkili_sil', 'cari_yetkili', 'delete', 'permissive', 'cari', 'degistir'],
  ['cari_adres_okuma', 'cari_adres', 'select', 'permissive', 'cari', 'gor'],
  ['cari_adres_ekle', 'cari_adres', 'insert', 'permissive', 'cari', 'ekle'],
  ['cari_adres_degistir', 'cari_adres', 'update', 'permissive', 'cari', 'degistir'],
  ['cari_adres_sil', 'cari_adres', 'delete', 'permissive', 'cari', 'degistir'],
  ['cari_banka_istemci_yasak', 'cari_banka', 'all', 'restrictive', '', ''],
  ['cari_teminat_istemci_yasak', 'cari_teminat', 'all', 'restrictive', '', ''],
  ['yer_okuma', 'yer', 'select', 'permissive', 'satis', 'gor'],
  ['yer_ekle', 'yer', 'insert', 'permissive', 'satis', 'ekle'],
  ['yer_degistir', 'yer', 'update', 'permissive', 'satis', 'degistir'],
  ['yer_sil', 'yer', 'delete', 'permissive', 'satis', 'sil'],
  ['proje_okuma', 'proje', 'select', 'permissive', 'satis', 'gor'],
  ['proje_ekle', 'proje', 'insert', 'permissive', 'satis', 'ekle'],
  ['proje_degistir', 'proje', 'update', 'permissive', 'satis', 'degistir'],
  ['proje_yer_okuma', 'proje_yer', 'select', 'permissive', 'satis', 'gor'],
  ['proje_yer_ekle', 'proje_yer', 'insert', 'permissive', 'satis', 'ekle'],
  ['proje_yer_sil', 'proje_yer', 'delete', 'permissive', 'satis', 'degistir'],
]

/** Bileşik FK: [tablo, çocuk kolonu, ana tablo, `references` sonrası ek (silme kuralı)]. */
const BILESIK_FK: [string, string, string, string][] = [
  ['cari', 'ana_cari_id', 'cari', ''],
  ['cari_finans', 'cari_id', 'cari', 'on delete cascade'],
  ['cari_yetkili', 'cari_id', 'cari', 'on delete cascade'],
  ['cari_adres', 'cari_id', 'cari', 'on delete cascade'],
  ['cari_banka', 'cari_id', 'cari', 'on delete cascade'],
  ['cari_teminat', 'cari_id', 'cari', 'on delete cascade'],
  ['yer', 'ust_id', 'yer', 'on delete restrict'],
  ['proje_yer', 'proje_id', 'proje', 'on delete cascade'],
  ['proje_yer', 'yer_id', 'yer', 'on delete restrict'],
]

/** user_profiles'a tek kolonlu FK (unique (tenant_id, id) eklenemez; kiracı eşliği tetikle: erp_kullanici_kiraci_kapisi). */
const KULLANICI_FK: [string, string][] = [
  ['cari', 'sorumlu_id'],
  ['cari', 'kullanici_id'],
  ['proje', 'sorumlu_id'],
]

const PARA = ['TRY', 'USD', 'EUR']
const ODEME = ['pesin', 'havale', 'cek', 'senet', 'kart']
const YER_TUR = ['avm', 'otel', 'restoran', 'ofis', 'hastane', 'fabrika', 'konut', 'okul', 'diger']

/** CHECK değer kümeleri: [tablo, kısıt adı, beklenen değerler]. `senaryo` için CHECK YOKTUR (OPS 15 Aralık: değer kümesini MUHASEBE verecek). */
const DEGER_KUMELERI: [string, string, string[]][] = [
  ['cari', 'cari_tur_ck', ['tuzel', 'sahis']],
  ['cari', 'cari_kanal_ck', ['eposta', 'telefon', 'whatsapp']],
  ['cari', 'cari_teslim_ck', ['fabrika', 'depo', 'santiye']],
  ['cari', 'cari_roller_ck', ['musteri', 'tedarikci', 'muteahhit', 'mekanik', 'musavir', 'isletmeci']],
  ['cari', 'cari_para_ck', PARA],
  ['cari_finans', 'cari_finans_odeme_ck', ODEME],
  ['cari_adres', 'cari_adres_tur_ck', ['fatura', 'sevk', 'santiye']],
  ['cari_banka', 'cari_banka_para_ck', PARA],
  ['cari_teminat', 'cari_teminat_tur_ck', ['cek', 'senet', 'mektup', 'nakit', 'ipotek']],
  ['cari_teminat', 'cari_teminat_para_ck', PARA],
  ['yer', 'yer_tur_ck', YER_TUR],
  ['proje', 'proje_asama_ck', ['ihale', 'tasarim', 'uygulama', 'tamamlandi']],
  ['proje', 'proje_durum_ck', ['acik', 'kazanildi', 'kaybedildi', 'iptal']],
]

/** Kod CHECK'leri (kaynak: prototip kayit.js:23, OPS kararı 15 Aralık: C-0001, P-0001, Y-0001; 4 ila 9 hane). */
const KOD_CHECK: [string, string, string][] = [
  ['cari', 'cari_kod_ck', "^C-[0-9]{4,9}$"],
  ['yer', 'yer_kod_ck', "^Y-[0-9]{4,9}$"],
  ['proje', 'proje_kod_ck', "^P-[0-9]{4,9}$"],
]

const DURUMLAR = ['acik', 'kazanildi', 'kaybedildi', 'iptal']
/** proje.durum: yalnız `kazanildi`'dan çıkış yasak (OPS 15 Aralık); 4 × 4 = 16 çift: yasak 3, izinli 13. */
const YASAK_DURUM_CIFTLERI = ['kazanildi>acik', 'kazanildi>kaybedildi', 'kazanildi>iptal']

type FonksiyonBeklentisi = { ad: string; imza: string; definer: boolean; istemci: boolean }
const BEKLENEN_FONKSIYONLAR: FonksiyonBeklentisi[] = [
  { ad: 'erp_maske_ilk4_son4', imza: 'text', definer: false, istemci: false },
  { ad: 'erp_maske_son4', imza: 'text', definer: false, istemci: false },
  { ad: 'erp_kod_tetigi', imza: '', definer: true, istemci: false },
  { ad: 'erp_agac_dongu_kapisi', imza: '', definer: true, istemci: false },
  { ad: 'erp_proje_durum_tetigi', imza: '', definer: true, istemci: false },
  { ad: 'erp_kullanici_kiraci_kapisi', imza: '', definer: true, istemci: false },
  { ad: 'erp_cari_finans_tohumu', imza: '', definer: true, istemci: false },
  { ad: 'denetim_izi_maskeli_yaz', imza: '', definer: true, istemci: false },
  { ad: 'erp_kvkk_temizle', imza: 'uuid, boolean', definer: true, istemci: false },
  { ad: 'cari_finans_oku', imza: 'uuid[]', definer: true, istemci: true },
  { ad: 'cari_finans_liste', imza: 'integer, text', definer: true, istemci: true },
  { ad: 'cari_finans_yaz', imza: 'uuid, timestamptz, integer, text, numeric, boolean, text, text, text', definer: true, istemci: true },
  { ad: 'cari_blokaj_mi', imza: 'uuid', definer: true, istemci: true },
  { ad: 'cari_risk_ozet_oku', imza: 'uuid[]', definer: true, istemci: true },
  { ad: 'cari_kimlik_oku', imza: 'uuid[]', definer: true, istemci: true },
  { ad: 'cari_banka_oku', imza: 'uuid', definer: true, istemci: true },
  { ad: 'cari_banka_yaz', imza: 'uuid, uuid, timestamptz, text, text, text, text, boolean', definer: true, istemci: true },
  { ad: 'cari_banka_sil', imza: 'uuid', definer: true, istemci: true },
  { ad: 'cari_teminat_oku', imza: 'uuid', definer: true, istemci: true },
  { ad: 'cari_teminat_yaz', imza: 'uuid, uuid, timestamptz, text, numeric, text, date, text', definer: true, istemci: true },
  { ad: 'cari_teminat_sil', imza: 'uuid', definer: true, istemci: true },
]

/** RPC kapıları (§7): okuma = cari.onayla YA DA muhasebe.gor; yazma = cari.onayla; satışçı özeti = cari.gor. */
const OKUMA_KAPISI = "public.erp_yetki_k('cari', 'onayla') or public.erp_yetki_k('muhasebe', 'gor')"
const KAPI_KUMELERI: Record<string, string[]> = {
  okuma: ['cari_finans_oku', 'cari_finans_liste', 'cari_kimlik_oku', 'cari_banka_oku', 'cari_teminat_oku'],
  yazma: ['cari_finans_yaz', 'cari_banka_yaz', 'cari_banka_sil', 'cari_teminat_yaz', 'cari_teminat_sil'],
  satis: ['cari_blokaj_mi', 'cari_risk_ozet_oku'],
}

function kapiMetni(kume: string, fonk: string): string {
  const kosul = kume === 'okuma' ? `not (${OKUMA_KAPISI})` : kume === 'yazma' ? "not public.erp_yetki_k('cari', 'onayla')" : "not public.erp_yetki_k('cari', 'gor')"
  return `if ${kosul} then raise exception '${fonk}: yetki yok' using errcode = '42501'; end if;`
}

/**
 * Denetim tetikleri: tablo → beklenen tetik çağrısı (YALNIZ BİR denetim tetiği; cari ve cari_banka maskeli).
 * ⭐BU İLK HÂLDİR (ERP-1b dosyası): cari_finans ve cari_teminat burada denetim_izi_yaz()'dır. ALT-311 (20261215150000_alt311_finans_denetim_gizle.sql)
 * ikisini gizli kipe (denetim_izi_maskeli_yaz + acik:) taşır ve cari_banka'ya acik: ekler. Zincirin SON hâli aşağıdaki "ALT-311 zincir son hâli" bloğundadır.
 */
const DENETIM_TETIKLERI: Record<string, string> = {
  cari: "denetim_izi_maskeli_yaz('maske:vergi_no=son4')",
  cari_finans: 'denetim_izi_yaz()',
  cari_yetkili: 'denetim_izi_yaz()',
  cari_adres: 'denetim_izi_yaz()',
  cari_banka: "denetim_izi_maskeli_yaz('maske:iban=ilk4_son4')",
  cari_teminat: 'denetim_izi_yaz()',
  yer: 'denetim_izi_yaz()',
  proje: 'denetim_izi_yaz()',
  proje_yer: 'denetim_izi_yaz()',
}

/** Rol ve kiracı kararı token'dan ya da kullanıcının düzenleyebildiği alandan okunamaz (kural 12). Kalıp parçalardan kurulur. */
const TOKEN_KALIBI = new RegExp(['jwt_tenant_id', 'auth\\.jwt\\(', ['raw_user', 'meta_data'].join('_'), 'request\\.jwt'].join('|'))

/**
 * cari.ts `Cari` arayüzünün her alanı: bir DB kolonuna eşlenir ya da açık dışlama listesindedir (§9.1). Biri eklenir/silinirse kırmızı.
 * Biçim: alan → `tablo.kolon` (kolon migration'da OLMALI) ya da `-ALT-308` (dosyalar: ayrı tablo, ayrı kart).
 */
const CARI_ALAN_ESLEMESI: Record<string, string> = {
  id: 'cari.id',
  kod: 'cari.kod',
  tur: 'cari.tur',
  unvan: 'cari.unvan',
  kisaAd: 'cari.kisa_ad',
  vergiDairesi: 'cari.vergi_dairesi',
  vergiNo: 'cari.vergi_no',
  efatura: 'cari.efatura',
  senaryo: 'cari.senaryo',
  eIrsaliye: 'cari.e_irsaliye',
  sektor: 'cari.sektor',
  web: 'cari.web',
  anaCari: 'cari.ana_cari_id',
  kanal: 'cari.kanal',
  teslim: 'cari.teslim',
  uyari: 'cari.uyari',
  blokaj: 'cari_finans.blokaj',
  blokajNeden: 'cari_finans.blokaj_neden',
  roller: 'cari.roller',
  grup: 'cari.grup',
  bayi: 'cari.bayi',
  vade: 'cari_finans.vade_gun',
  odeme: 'cari_finans.odeme',
  para: 'cari.para',
  risk: 'cari_finans.risk_limiti',
  sorumlu: 'cari.sorumlu_id',
  etiket: 'cari.etiket',
  not: 'cari.aciklama',
  pasif: 'cari.pasif',
  yetkililer: 'cari_yetkili.id',
  adresler: 'cari_adres.id',
  fatura: 'cari.fatura_unvan',
  bankalar: 'cari_banka.id',
  teminatlar: 'cari_teminat.id',
  dosyalar: '-ALT-308',
}
/** `fatura` iç alanları. */
const FATURA_ALAN_ESLEMESI: Record<string, string> = {
  unvan: 'cari.fatura_unvan',
  eposta: 'cari.fatura_eposta',
  etiket: 'cari.fatura_etiket',
  muhasebeKodu: 'cari_finans.muhasebe_kodu',
  tevkifat: 'cari_finans.tevkifat',
}

function kolonlar(govde: string): string[] {
  return ustSeviyeBol(govde)
    .filter((p) => !/^(constraint|primary key|unique|check|foreign key)\b/.test(p))
    .map((p) => p.split(' ')[0] ?? '')
}

// ───────────────────────────── migration 1 ihlalleri ─────────────────────────────

/** Migration metninin tüm ihlalleri (boş = sağlam). Her kural bir sabotajla ayırt edicilik testindedir. */
function ihlaller(sql: string): string[] {
  const n = sade(sql)
  const ham = yorumsuz(sql)
  const h: string[] = []
  const tablolar = tablolariCikar(n)

  // ── başlık kolu (K7) ──
  const bas = ham.trimStart()
  if (!/^set lock_timeout = '5s';\s*set statement_timeout = '60s';\s*begin;/.test(bas)) {
    h.push("başlık: set lock_timeout = '5s'; set statement_timeout = '60s'; begin; ile başlamıyor")
  }
  if (!/\bcommit;\s*$/.test(ham.trimEnd())) h.push('sonlandırma: commit; ile bitmiyor')
  if (!/do \$guard\$[\s\S]*\$guard\$;/.test(ham)) h.push('uygulama sonrası nöbetçisi (do $guard$) yok')

  // ── tablolar ──
  if (JSON.stringify(siralamali(Object.keys(tablolar))) !== JSON.stringify(siralamali(BEKLENEN_TABLOLAR))) {
    h.push(`tablo kümesi beklenenden farklı: ${Object.keys(tablolar).sort().join(',')}`)
  }
  const indeksSayisi: Record<string, string[][]> = {}
  for (const [t, govde] of Object.entries(tablolar)) {
    const parcalar = ustSeviyeBol(govde)
    const kolon = parcalar.find((p) => p.startsWith('tenant_id '))
    if (kolon !== 'tenant_id uuid not null') h.push(`${t}: tenant_id 'tenant_id uuid not null' olmalı (DEFAULT yasak), bulunan: ${kolon ?? 'yok'}`)
    if (!parcalar.some((p) => new RegExp(`^constraint ${t}_tenant_fk foreign key \\(tenant_id\\) references public\\.tenants \\(id\\)$`).test(p))) {
      h.push(`${t}: tenants(id) kiracı FK'si yok`)
    }
    if (!parcalar.some((p) => p === `constraint ${t}_tenant_id_uq unique (tenant_id, id)`)) h.push(`${t}: unique (tenant_id, id) yok (çocuklar bileşik FK ile buna bağlanır)`)
    if (!n.includes(`alter table public.${t} enable row level security;`)) h.push(`${t}: enable row level security yok`)
    if (!n.includes(`revoke all on table public.${t} from public, anon, authenticated;`)) h.push(`${t}: revoke all on table ... from public, anon, authenticated yok`)
    if (!parcalar.some((p) => p.startsWith('created_at timestamptz not null default now()')) || !parcalar.some((p) => p.startsWith('updated_at timestamptz not null default now()'))) {
      h.push(`${t}: created_at/updated_at (timestamptz not null default now()) yok`)
    }
    const idxler: string[][] = [['id']]
    for (const p of parcalar) {
      const u = /^constraint \S+ unique \(([^)]*)\)/.exec(p)
      if (u) idxler.push((u[1] ?? '').split(',').map((s) => s.trim()))
    }
    for (const m of n.matchAll(new RegExp(`create (?:unique )?index (?:if not exists )?\\S+ on public\\.${t} \\(([^)]*)\\)`, 'g'))) {
      idxler.push((m[1] ?? '').split(',').map((s) => s.trim()))
    }
    indeksSayisi[t] = idxler
  }
  if (/force row level security/.test(n)) h.push('force row level security yasak (tetikler ve RPC kendi tablosunu okuyamaz)')

  // ── bileşik FK, silme kuralı, kullanıcı FK ──
  for (const [t, kol, ana, sonek] of BILESIK_FK) {
    const parca = ustSeviyeBol(tablolar[t] ?? '').find((p) => p.includes(`foreign key (tenant_id, ${kol}) references `))
    const beklenen = `foreign key (tenant_id, ${kol}) references public.${ana} (tenant_id, id)${sonek ? ` ${sonek}` : ''}`
    if (!parca) h.push(`${t}: ${kol} için bileşik FK (tenant_id, ${kol}) yok`)
    else if (!parca.endsWith(beklenen)) h.push(`${t}: ${kol} bileşik FK beklenen biçimde değil (beklenen: ${beklenen})`)
  }
  for (const [t, kol] of KULLANICI_FK) {
    if (!ustSeviyeBol(tablolar[t] ?? '').some((p) => p.endsWith(`foreign key (${kol}) references public.user_profiles (id) on delete set null`))) {
      h.push(`${t}: ${kol} user_profiles(id) FK'si (on delete set null) yok`)
    }
  }

  // ── her FK için sütun listesiyle BAŞLAYAN destek indeksi (§3 madde 9; kullanici_id için ayrı öncü sütunlu indeks) ──
  for (const [t, govde] of Object.entries(tablolar)) {
    for (const p of ustSeviyeBol(govde)) {
      const f = /foreign key \(([^)]*)\) references/.exec(p)
      if (!f) continue
      const cols = (f[1] ?? '').split(',').map((s) => s.trim())
      const var_ = (indeksSayisi[t] ?? []).some((idx) => cols.every((c, i) => idx[i] === c))
      if (!var_) h.push(`${t}: FK (${cols.join(', ')}) için öncü sütunlu destek indeksi yok`)
    }
  }
  if (!n.includes('create index if not exists cari_kullanici_idx on public.cari (kullanici_id)')) h.push('cari: kullanici_id öncü sütunlu indeks (cari_kullanici_idx) yok')

  // ── tablo grant'leri (kesin liste) ──
  const grantlar = [...n.matchAll(/grant ([^;]+?) on (?:table )?public\.([a-z_0-9]+) to ([^;]+);/g)].map((m) => `${m[1]}|${m[2]}|${m[3]}`)
  for (const g of grantlar) if (!BEKLENEN_GRANTLAR.includes(g)) h.push(`beklenmeyen tablo grant'i: ${g}`)
  for (const g of BEKLENEN_GRANTLAR) if (!grantlar.includes(g)) h.push(`eksik tablo grant'i: ${g}`)
  for (const t of FINANS_UCLUSU) if (grantlar.some((g) => g.split('|')[1] === t)) h.push(`${t}: finans tablosunda grant olamaz (erişim yalnız DEFINER RPC)`)
  for (const t of ['cari', 'cari_finans', 'cari_banka', 'cari_teminat', 'proje']) {
    if (grantlar.some((g) => g.startsWith('delete|') && g.split('|')[1] === t)) h.push(`${t}: DELETE grant'i olamaz (silinmez; cari pasiflenir, proje kapatılır)`)
  }
  const cariYazma = grantlar.filter((g) => g.split('|')[1] === 'cari' && /^(insert|update) /.test(g))
  if (cariYazma.some((g) => /\btevkifat\b/.test(g))) h.push('cari: tevkifat kolonu cari grant listesinde (finans alanı cari_finans\'ta)')
  if (cariYazma.some((g) => /\bkod\b/.test(g))) h.push("cari: kod kolonu istemci grant'inde (kod yalnız tetikle yazılır)")
  if (cariYazma.some((g) => /\bkullanici_id\b/.test(g))) h.push("cari: kullanici_id istemci grant'inde (bağlama ERP-2a; panel rolleri yazamaz)")
  for (const t of ['yer', 'proje']) {
    if (grantlar.some((g) => g.split('|')[1] === t && /\bkod\b/.test(g))) h.push(`${t}: kod kolonu istemci grant'inde`)
  }
  if (/grant [^;]* on all (?:tables|sequences|functions|routines|procedures) in schema/.test(n)) h.push('toplu grant (all tables/functions/... in schema) yasak')
  if (/alter default privileges/.test(n)) h.push('alter default privileges yasak')
  for (const st of n.split(';')) {
    const g = /^\s*grant .* to (.*)$/.exec(st)
    if (g && /\b(?:anon|public|service_role)\b/.test(g[1] ?? '')) h.push(`anon/public/service_role için grant yazılmış: ${st.trim().slice(0, 100)}`)
  }

  // ── politikalar ──
  const politikalar = politikalariCikar(n)
  const gorulen = politikalar.map((p) => `${p.ad}|${p.tablo}|${p.komut}|${p.tur}`)
  const beklenenPol = BEKLENEN_POLITIKALAR.map(([ad, t, komut, tur]) => `${ad}|${t}|${komut}|${tur}`)
  for (const g of gorulen) if (!beklenenPol.includes(g)) h.push(`beklenmeyen politika: ${g}`)
  for (const g of beklenenPol) if (!gorulen.includes(g)) h.push(`eksik politika: ${g}`)
  for (const p of politikalar) {
    const bek = BEKLENEN_POLITIKALAR.find((b) => b[0] === p.ad)
    if (p.tur === 'permissive') {
      if (p.roller !== 'authenticated') h.push(`${p.ad}: permissive politika yalnız authenticated'a olmalı (bulunan: ${p.roller})`)
      const parca = politikaParcalari(p.metin)
      const gerekli: ('using' | 'withCheck')[] = p.komut === 'select' || p.komut === 'delete' ? ['using'] : p.komut === 'insert' ? ['withCheck'] : ['using', 'withCheck']
      for (const g of gerekli) {
        const adi = g === 'using' ? 'USING' : 'WITH CHECK'
        const metin = parca[g]
        if (metin === undefined) h.push(`${p.ad}: ${adi} parçası yok (${p.komut} için gerekli)`)
        else {
          if (!metin.includes('tenant_id = (select public.erp_kiracim())')) h.push(`${p.ad}: ${adi} parçasında kiracı süzgeci (select public.erp_kiracim()) yok`)
          if (bek && !metin.includes(`(select public.erp_yetki_k('${bek[4]}', '${bek[5]}'))`)) h.push(`${p.ad}: ${adi} parçasında beklenen kapı erp_yetki_k('${bek[4]}', '${bek[5]}') yok`)
        }
      }
    } else {
      if (p.roller !== 'anon, authenticated') h.push(`${p.ad}: restrictive yasak politikası anon ve authenticated'ı kapsamalı (bulunan: ${p.roller})`)
      if (!/using \(false\)/.test(p.metin) || !/with check \(false\)/.test(p.metin)) h.push(`${p.ad}: restrictive politika using (false) with check (false) olmalı`)
    }
    if (/(?<!\(select )public\.erp_[a-z_]+\(/.test(p.metin)) h.push(`${p.ad}: erp_ fonksiyonu (select ...) initplan sarmasız`)
    if (/(?<!\(select )auth\.uid\(\)/.test(p.metin)) h.push(`${p.ad}: auth.uid() (select ...) initplan sarmasız`)
  }

  // ── rol ve kiracı kaynağı: token yok ──
  const calisanSql = n.replace(/comment on (?:table|function|column) [^']*? is '(?:[^']|'')*';/g, '')
  if (TOKEN_KALIBI.test(calisanSql)) h.push('kiracı/rol kararı token ya da user_metadata okuyor (yalnız tablo)')

  // ── fonksiyonlar ──
  const fonksiyonlar = fonksiyonlariCikar(n)
  for (const f of fonksiyonlar) if (!BEKLENEN_FONKSIYONLAR.some((b) => b.ad === f.ad)) h.push(`beklenmeyen fonksiyon: ${f.ad}`)
  const fonksiyonGrantlari = [...n.matchAll(/grant ([^;]+?) on function public\.([a-z_0-9]+)\(([^)]*)\) to ([^;]+);/g)].map((m) => `${m[1]}|${m[2]}|${m[4]}`)
  const beklenenFnGrant = BEKLENEN_FONKSIYONLAR.filter((b) => b.istemci).map((b) => `execute|${b.ad}|authenticated`)
  for (const g of fonksiyonGrantlari) if (!beklenenFnGrant.includes(g)) h.push(`beklenmeyen fonksiyon grant'i: ${g}`)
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
    if (!n.includes(`revoke all on function ${imzaMetni} from public, anon, authenticated, service_role;`)) {
      h.push(`${b.ad}: revoke all ... from public, anon, authenticated, service_role yok`)
    }
    if (b.istemci) {
      if (!n.includes(`grant execute on function ${imzaMetni} to authenticated;`)) h.push(`${b.ad}: grant execute ... to authenticated yok`)
    } else if (new RegExp(`grant [^;]*function public\\.${b.ad}\\(`).test(n)) {
      h.push(`${b.ad}: iç fonksiyona EXECUTE verilmiş`)
    }
    // Tam nitelikli adlar: ilişki adları public. ile, erp_ çağrıları public. ile.
    for (const m of f.govde.matchAll(/(?<!distinct )\b(?:from|join|into) ([a-z_][a-z0-9_.]*)/g)) {
      const hedef = m[1] ?? ''
      if (!(hedef.startsWith('public.') || hedef.startsWith('v_') || ['unnest', 'atalar', 'jsonb_each_text', 'jsonb_object_keys', 'kayitlar', 'secili', 'liste'].includes(hedef))) {
        h.push(`${b.ad}: niteliksiz ilişki adı '${hedef}'`)
      }
    }
    if (/(?<!public\.)\berp_[a-z_]+\(/.test(f.govde)) h.push(`${b.ad}: erp_ fonksiyonu public. niteliksiz çağrılmış`)
  }
  for (const b of BEKLENEN_FONKSIYONLAR.filter((x) => ['erp_maske_ilk4_son4', 'erp_maske_son4'].includes(x.ad))) {
    if (!(fonksiyonlar.find((f) => f.ad === b.ad)?.baslik ?? '').includes('immutable')) h.push(`${b.ad}: saf yardımcı immutable olmalı`)
  }

  // ── RPC kapıları: kiracı → kapı → argüman → veri sırası ──
  for (const [kume, adlar] of Object.entries(KAPI_KUMELERI)) {
    for (const ad of adlar) {
      const govde = fonksiyonlar.find((f) => f.ad === ad)?.govde ?? ''
      const kiraci = govde.indexOf(`if v_kiraci is null then raise exception '${ad}: kiraci cozulemedi' using errcode = '42501'; end if;`)
      const kapi = govde.indexOf(kapiMetni(kume, ad))
      const veri = govde.indexOf('from public.', Math.max(kapi, 0))
      const arguman = govde.search(/errcode = '2202[34]'/)
      if (kiraci < 0) h.push(`${ad}: kiracı kapısı yok (erp_kiracim() NULL ise 42501)`)
      if (kapi < 0) h.push(`${ad}: kapı yok ya da değişmiş (${kume}: ${kapiMetni(kume, ad).slice(0, 90)})`)
      if (kiraci >= 0 && kapi >= 0 && kiraci > kapi) h.push(`${ad}: kiracı kapısı yetki kapısından ÖNCE olmalı`)
      if (kapi >= 0 && arguman >= 0 && arguman < kapi) h.push(`${ad}: argüman doğrulaması yetki kapısından ÖNCE (yetkisiz çağıran kuralı öğrenir)`)
      if (kapi >= 0 && veri >= 0 && arguman >= 0 && veri < arguman) h.push(`${ad}: veri okuması argüman doğrulamasından ÖNCE`)
      if (kapi >= 0 && !/tenant_id = v_kiraci/.test(govde)) h.push(`${ad}: veri süzgecinde tenant_id = v_kiraci yok (DEFINER RLS'i atlar)`)
    }
  }

  // ── tetikler ──
  const tetikler = [...n.matchAll(/create trigger (\S+) (before|after) ([^;]*?) on public\.([a-z_0-9]+) for each row execute function public\.([a-z_0-9]+)\(([^)]*)\);/g)].map((m) => ({
    ad: m[1] ?? '', zaman: m[2] ?? '', olay: m[3] ?? '', tablo: m[4] ?? '', fonk: m[5] ?? '', arg: m[6] ?? '',
  }))
  for (const t of BEKLENEN_TABLOLAR) {
    const denetim = tetikler.filter((x) => x.tablo === t && x.fonk.startsWith('denetim_izi_'))
    if (denetim.length !== 1) h.push(`${t}: YALNIZ BİR denetim tetiği olmalı (bulunan ${denetim.length})`)
    else {
      const cagri = `${denetim[0]?.fonk}(${denetim[0]?.arg})`
      if (cagri !== DENETIM_TETIKLERI[t]) h.push(`${t}: denetim tetiği ${cagri} (beklenen ${DENETIM_TETIKLERI[t]}; maske bağımsız değişkeni aynen: maske:iban=ilk4_son4, maske:vergi_no=son4)`)
    }
    if (denetim[0] && denetim[0].olay !== 'insert or update or delete') h.push(`${t}: denetim tetiği insert, update ve delete'i kapsamalı`)
  }
  const kodTetik = (t: string, tur: string): boolean => tetikler.some((x) => x.tablo === t && x.fonk === 'erp_kod_tetigi' && x.arg === `'${tur}'` && x.zaman === 'before' && /insert or update of kod/.test(x.olay))
  if (!kodTetik('cari', 'cari')) h.push("cari: erp_kod_tetigi('cari') before insert or update of kod tetiği yok")
  if (!kodTetik('yer', 'yer')) h.push("yer: erp_kod_tetigi('yer') before insert or update of kod tetiği yok")
  if (!kodTetik('proje', 'proje')) h.push("proje: erp_kod_tetigi('proje') before insert or update of kod tetiği yok")
  if (!tetikler.some((x) => x.tablo === 'cari' && x.fonk === 'erp_cari_finans_tohumu' && x.zaman === 'after' && x.olay === 'insert')) h.push('cari: finans tohum tetiği (after insert) yok')
  for (const [t, f] of [['cari', 'erp_agac_dongu_kapisi'], ['yer', 'erp_agac_dongu_kapisi'], ['proje', 'erp_proje_durum_tetigi'], ['cari', 'erp_kullanici_kiraci_kapisi'], ['proje', 'erp_kullanici_kiraci_kapisi']] as const) {
    if (!tetikler.some((x) => x.tablo === t && x.fonk === f && x.zaman === 'before')) h.push(`${t}: ${f} before tetiği yok`)
  }
  for (const t of BEKLENEN_TABLOLAR) {
    if (!tetikler.some((x) => x.tablo === t && x.fonk === 'set_updated_at' && x.zaman === 'before' && x.olay === 'update')) h.push(`${t}: set_updated_at before update tetiği yok`)
  }

  // ── CHECK değer kümeleri ve kod biçimleri ──
  const karsilastir = (etiket: string, gercek: string[], beklenen: string[]) => {
    if (JSON.stringify(siralamali(gercek)) !== JSON.stringify(siralamali(beklenen))) {
      h.push(`${etiket}: [${siralamali(gercek).join(',')}] beklenen [${siralamali(beklenen).join(',')}]`)
    }
  }
  const hh = yorumsuz(sql).replace(/\s+/g, ' ') // harf büyüklüğü KORUNUR (TRY gibi kümeler büyük harfle yazılı)
  const tablolarHarfli = tablolariCikar(hh)
  for (const [t, kisit, beklenen] of DEGER_KUMELERI) {
    const m = kisitMetni(tablolarHarfli[t] ?? '', kisit)
    if (!m) h.push(`${t}: ${kisit} kısıtı yok`)
    else karsilastir(`${t} ${kisit} değer kümesi`, dizgeler(m), beklenen)
  }
  for (const [t, kisit, desen] of KOD_CHECK) {
    if (!kisitMetni(tablolarHarfli[t] ?? '', kisit).includes(`'${desen}'`)) h.push(`${t}: ${kisit} biçimi '${desen}' olmalı`)
  }
  if (ustSeviyeBol(tablolar['cari'] ?? '').some((p) => /^constraint \S*senaryo\S* check/.test(p) || /^constraint \S+ check \(senaryo /.test(p))) h.push('cari: senaryo için CHECK YOKTUR (değer kümesini MUHASEBE verecek; OPS 15 Aralık)')
  // Aynı kümeler fonksiyon gövdelerinde de aynı (RPC CHECK'in aynası; tohum fonksiyonu).
  const fonksiyonlarHarfli = fonksiyonlariCikar(hh)
  const govdeHarfli = (ad: string): string => fonksiyonlarHarfli.find((f) => f.ad === ad)?.govde ?? ''
  const tohum = fonksiyonlar.find((f) => f.ad === 'erp_cari_finans_tohumu')?.govde ?? ''
  karsilastir('erp_cari_finans_tohumu ödeme kümesi', dizgeler(/v_t in \(([^)]*)\)/.exec(tohum)?.[1] ?? ''), ODEME)
  const finansYaz = govdeHarfli('cari_finans_yaz')
  karsilastir('cari_finans_yaz ödeme kümesi', dizgeler(/p_odeme not in \(([^)]*)\)/.exec(finansYaz)?.[1] ?? ''), ODEME)
  const bankaYaz = govdeHarfli('cari_banka_yaz')
  karsilastir('cari_banka_yaz para kümesi', dizgeler(/p_para not in \(([^)]*)\)/.exec(bankaYaz)?.[1] ?? ''), PARA)
  const teminatYaz = govdeHarfli('cari_teminat_yaz')
  karsilastir('cari_teminat_yaz tür kümesi', dizgeler(/p_tur not in \(([^)]*)\)/.exec(teminatYaz)?.[1] ?? ''), ['cek', 'senet', 'mektup', 'nakit', 'ipotek'])

  // ── proje.durum 4 × 4 aynası: gövdeden türetilen yasak çiftler = yazılı yasak çiftler ──
  const durumGovde = fonksiyonlar.find((f) => f.ad === 'erp_proje_durum_tetigi')?.govde ?? ''
  const cikisYasak = /if old\.durum = '([a-z]+)' and new\.durum is distinct from old\.durum then raise exception/.exec(durumGovde)?.[1]
  const turetilen = cikisYasak ? DURUMLAR.filter((y) => y !== cikisYasak).map((y) => `${cikisYasak}>${y}`) : []
  const izinli = DURUMLAR.flatMap((e) => DURUMLAR.map((y) => `${e}>${y}`)).filter((c) => !turetilen.includes(c))
  if (JSON.stringify(siralamali(turetilen)) !== JSON.stringify(siralamali(YASAK_DURUM_CIFTLERI))) {
    h.push(`proje.durum: yasak çiftler [${siralamali(turetilen).join(',')}] beklenen [${siralamali(YASAK_DURUM_CIFTLERI).join(',')}]`)
  }
  if (izinli.length !== 13) h.push(`proje.durum: izinli çift sayısı ${izinli.length} (beklenen 13 = 16 - 3)`)
  if (!/if new\.tenant_id is distinct from old\.tenant_id then raise exception/.test(durumGovde)) h.push('erp_proje_durum_tetigi: tenant_id değişimi reddedilmiyor')

  // ── cari_banka.iban uzunluğu 15..34 (ISO 13616 aralığı): tablo CHECK'i ve RPC doğrulaması AYNI aralığı söyler (denetim bulgusu 2: kısa değer maskeyi anlamsız kılar) ──
  if (!/char_length\(iban\) between 15 and 34/.test(kisitMetni(tablolarHarfli['cari_banka'] ?? '', 'cari_banka_iban_ck'))) h.push('cari_banka: cari_banka_iban_ck char_length(iban) between 15 and 34 olmalı (ISO 13616 aralığı)')
  if (!/p_iban is not null and \(btrim\(p_iban\) = '' or char_length\(p_iban\) not between 15 and 34\)/.test(bankaYaz)) h.push('cari_banka_yaz: iban doğrulaması tablo CHECK aralığıyla (15..34, 22023) aynı olmalı')

  // ── erp_kullanici_kiraci_kapisi: denetim YALNIZ eklemede ve DEĞİŞEN alanlarda (denetim bulgusu 4: KVKK anonimleştirmesi taşınmış sorumlu yüzünden geri alınmasın) ──
  const kiraciKapisi = fonksiyonlar.find((f) => f.ad === 'erp_kullanici_kiraci_kapisi')?.govde ?? ''
  if (!/v_sorumlu_bak := new\.sorumlu_id is distinct from old\.sorumlu_id or new\.tenant_id is distinct from old\.tenant_id;/i.test(kiraciKapisi)) h.push('erp_kullanici_kiraci_kapisi: sorumlu_id denetimi yalnız eklemede ve değişen sorumlu_id ya da tenant_id iken koşmalı')
  if (!/v_kullanici_bak := new\.kullanici_id is distinct from old\.kullanici_id or new\.tenant_id is distinct from old\.tenant_id;/i.test(kiraciKapisi)) h.push('erp_kullanici_kiraci_kapisi: kullanici_id denetimi yalnız eklemede ve değişen kullanici_id ya da tenant_id iken koşmalı')
  if (!/if v_sorumlu_bak and new\.sorumlu_id is not null and not exists/i.test(kiraciKapisi) || !/if v_kullanici_bak and new\.kullanici_id is not null and not exists/i.test(kiraciKapisi)) h.push('erp_kullanici_kiraci_kapisi: denetimler v_sorumlu_bak ve v_kullanici_bak bayraklarına bağlı olmalı')

  // ── maskeli denetim tetiği gövdesi (Ö3a): hata yakalayıcı YOK (fail-closed), search_path sabit ──
  const maskeli = fonksiyonlar.find((f) => f.ad === 'denetim_izi_maskeli_yaz')
  if (maskeli) {
    if (/exception\s+when/.test(maskeli.govde)) h.push('denetim_izi_maskeli_yaz: gövdede "exception when" var (fail-closed olmalı: denetim yazılamazsa asıl yazım da düşer)')
  }
  if (/exception\s+when/i.test(sql.slice(sql.indexOf('create or replace function public.denetim_izi_maskeli_yaz'), sql.indexOf('comment on function public.denetim_izi_maskeli_yaz')).replace(/\$f\$/g, ''))) {
    h.push('denetim_izi_maskeli_yaz: "exception when" gövdede ya da yorumunda geçiyor (denetim-izi-tetik-kapisi.mjs gövdeyi düz metin tarar)')
  }

  // ── tohum sabitleri aynası (CARI_AYAR0, cari.ts:156): vade 30, ödeme havale ──
  if (!/v_vade integer := 30;/.test(tohum)) h.push('erp_cari_finans_tohumu: varsayılan vade 30 değil (CARI_AYAR0.vade)')
  if (!/v_odeme text := 'havale';/.test(tohum)) h.push("erp_cari_finans_tohumu: varsayılan ödeme 'havale' değil (CARI_AYAR0.odeme)")

  // ── KVKK iç fonksiyonu: dry-run yazmaz, yalnız cari.kullanici_id bağı koparılır (cari silinmez) ──
  const kvkk = fonksiyonlar.find((f) => f.ad === 'erp_kvkk_temizle')?.govde ?? ''
  if (!/if not p_dry_run then update public\.cari c set kullanici_id = null where c\.kullanici_id = p_user_id; delete from public\.kullanici_tercih kt where kt\.kullanici_id = p_user_id; end if;/.test(kvkk)) {
    h.push('erp_kvkk_temizle: yazma bloğu (dry-run değilken cari.kullanici_id bağını koparır, kullanici_tercih siler) değişmiş')
  }
  if (/delete from public\.cari\b/.test(kvkk)) h.push('erp_kvkk_temizle: cari satırı silinemez (ticari kayıt; saklama yükümlülüğü)')

  return h
}

// ───────────────────────────── migration 2 (anonymize gövdesi) ─────────────────────────────

/** `create or replace function public.anonymize_user_personal_data(` ile `$$;` arası (LF). */
function anonimGovde(sql: string): string {
  const bas = sql.indexOf('create or replace function public.anonymize_user_personal_data(')
  if (bas < 0) return ''
  const son = sql.indexOf('\n$$;', bas)
  return son < 0 ? '' : sql.slice(bas, son + 4)
}

const md5 = (s: string): string => crypto.createHash('md5').update(s).digest('hex')

/** Eski gövdenin (20260816120000, prosrc: iki `$$` arası) md5'i: gövde yeniden tanımlanırken bu özet geri alma dosyasında da doğrulanır. */
const ESKI_PROSRC_MD5 = 'e78aa5b47c1e2b1a57ce44fd2bfe8413'

/** Yeni gövdenin eskisinden TEK farkı bu sekiz satırdır (dört ekleme: declare, sayım, rapor, gerçek temizlik). */
const IZINLI_EKLER = [
  '  v_erp jsonb;                   -- ALT-307 ERP-1b: erp_kvkk_temizle sayıları',
  '  -- ALT-307 ERP-1b: ERP kullanıcı bağları (cari.kullanici_id, kullanici_tercih). Yalnız sayar, yazmaz.',
  '  v_erp := public.erp_kvkk_temizle(p_user_id, true);',
  '  -- ALT-307 ERP-1b: rapor eki. cari ticari kayıttır (silinmez): kullanici_id bağı koparılır, anonimleştirme değil.',
  "  v_rapor := jsonb_set(v_rapor, '{silinen,kullanici_tercih}', to_jsonb((v_erp ->> 'kullanici_tercih')::int));",
  "  v_rapor := v_rapor || jsonb_build_object('bag_koparilan', jsonb_build_object('cari_kullanici_id', (v_erp ->> 'cari_kullanici_id')::int));",
  '  -- ALT-307 ERP-1b: ERP kullanıcı bağları (aynı işlem; bir ifade düşerse hepsi geri alınır).',
  '  perform public.erp_kvkk_temizle(p_user_id, false);',
]

/** `a` dizisi `b`nin sıralı altkümesi mi (LCS yerine açgözlü; b'de a'nın her satırı sırayla bulunmalı). */
function siraliAltKume(a: string[], b: string[]): boolean {
  let j = 0
  for (const satir of a) {
    while (j < b.length && b[j] !== satir) j++
    if (j >= b.length) return false
    j++
  }
  return true
}

function ihlallerM2(ad: string, sql: string, eskiSql: string): string[] {
  const h: string[] = []
  if (ad.includes('_kvkk_')) h.push('dosya adı _kvkk_ içeriyor (kvkk-request-ledger.test.ts glob\'u *_kvkk_*.sql toplar ve request_type CHECK\'iyle karşılaştırır)')
  if (!/^\d{14}_/.test(ad)) h.push('dosya damgası 14 hane değil (INV-MIGRATION-2)')
  const ham = yorumsuz(sql).trimStart()
  if (!/^set lock_timeout = '5s';\s*set statement_timeout = '60s';\s*begin;/.test(ham)) h.push("başlık: set lock_timeout = '5s'; set statement_timeout = '60s'; begin; ile başlamıyor")
  if (!/\bcommit;\s*$/.test(yorumsuz(sql).trimEnd())) h.push('sonlandırma: commit; ile bitmiyor')
  if (/\b(grant|revoke)\b/i.test(yorumsuz(sql).replace(/'[^']*'/g, ''))) h.push('GRANT/REVOKE yazılmaz (create or replace ACL, sahip ve açıklamayı korur; ACL değiştirmek eski kararı geri açabilir)')
  if (!/do \$guard\$[\s\S]*\$guard\$;/.test(yorumsuz(sql))) h.push('uygulama sonrası nöbetçisi (do $guard$) yok')

  // K16: eski gövde + YALNIZ dört ekleme.
  const eskiBas = eskiSql.indexOf('create or replace function public.anonymize_user_personal_data(')
  // prosrc = iki `$$` arasındaki metin (baştaki ve sondaki satır sonu DAHİL; PG böyle saklar)
  const eskiProsrcBas = eskiSql.indexOf('as $$', eskiBas) + 'as $$'.length
  const eskiProsrcSon = eskiSql.indexOf('$$;', eskiBas)
  const eskiProsrc = eskiBas < 0 || eskiProsrcSon < 0 ? '' : eskiSql.slice(eskiProsrcBas, eskiProsrcSon)
  if (md5(eskiProsrc) !== ESKI_PROSRC_MD5) h.push(`eski gövde (20260816120000) md5 ${md5(eskiProsrc)} (beklenen ${ESKI_PROSRC_MD5}): önceki tanım değişmiş, geri alma dosyası bayat`)
  const eskiGovde = anonimGovde(eskiSql).split('\n')
  const yeniGovde = anonimGovde(sql).split('\n')
  if (yeniGovde.length <= 1) h.push('anonymize_user_personal_data gövdesi bulunamadı')
  else {
    if (eskiGovde.slice(0, 6).join('\n') !== yeniGovde.slice(0, 6).join('\n')) h.push('gövde başlığı (imza, varsayılanlar) eskisiyle BYTE-AYNI değil (p_dry_run boolean default true bekçisi)')
    if (!siraliAltKume(eskiGovde, yeniGovde)) h.push('eski gövdenin bir satırı silinmiş ya da değişmiş (gövde yalnız EKLEMELERLE yeniden yazılır)')
    const eskiKume = [...eskiGovde]
    const fazla: string[] = []
    for (const satir of yeniGovde) {
      const i = eskiKume.indexOf(satir)
      if (i >= 0) eskiKume.splice(i, 1)
      else fazla.push(satir)
    }
    for (const s of fazla) if (!IZINLI_EKLER.includes(s)) h.push(`gövdeye izinli listede olmayan satır eklenmiş: ${s.trim().slice(0, 100)}`)
    for (const s of IZINLI_EKLER) if (!fazla.includes(s)) h.push(`beklenen ekleme yok: ${s.trim().slice(0, 100)}`)
  }
  return h
}

// ───────────────────────────── TS aynaları ─────────────────────────────

function ihlallerTs(ts: string, m1: string): string[] {
  const h: string[] = []
  const n = sade(m1)
  const tablolar = tablolariCikar(n)
  const tohum = fonksiyonlariCikar(n).find((f) => f.ad === 'erp_cari_finans_tohumu')?.govde ?? ''

  // cariKod(sira) = 'C-' + 4+ hane: DB CHECK ^C-[0-9]{4,9}$ ile uyumlu; sayı 9 haneyi aşınca CHECK dışı kalır (DB tarafı 23514 ile açık hata verir).
  const kod = /export function cariKod\(sira: number\): string \{\s*return '([^']*)' \+ String\(sira\)\.padStart\((\d+), '0'\)\s*\}/.exec(ts)
  if (!kod) h.push('cari.ts: cariKod yeniden yazılmış (beklenen: return \'C-\' + String(sira).padStart(4, \'0\')); aynayı güncelle')
  else {
    const uret = (sira: number): string => (kod[1] ?? '') + String(sira).padStart(Number(kod[2]), '0')
    if (uret(1) !== 'C-0001') h.push(`cari.ts: cariKod(1) = ${uret(1)} (beklenen C-0001; OPS kararı 15 Aralık)`)
    const check = new RegExp(/'(\^C-\[0-9\]\{4,9\}\$)'/.exec(kisitMetni(tablolariCikar(yorumsuz(m1).replace(/\s+/g, ' '))['cari'] ?? '', 'cari_kod_ck'))?.[1] ?? '^$')
    for (const s of [1, 42, 9999, 10000, 999999999]) if (!check.test(uret(s))) h.push(`cari.ts: cariKod(${s}) = ${uret(s)} cari_kod_ck'e UYMUYOR`)
    if (check.test(uret(1000000000))) h.push('cari.ts: cariKod(1000000000) CHECK içinde (10 hane reddedilmeli; tetik 9 haneyi aşınca 23514 verir)')
  }

  // CARI_AYAR0: vade 30, odeme havale, para TRY = tohum fonksiyonu ve cari.para varsayılanı.
  const ayar = /export const CARI_AYAR0: Readonly<CariAyari> = \{([^}]*)\}/.exec(ts)?.[1] ?? ''
  const deger = (a: string): string => new RegExp(`\\b${a}: '([^']*)'`).exec(ayar)?.[1] ?? ''
  if (deger('vade') !== '30' || !/v_vade integer := 30;/.test(tohum)) h.push(`CARI_AYAR0.vade '${deger('vade')}' ile tohum fonksiyonu (v_vade integer := 30) AYNI olmalı`)
  if (deger('odeme') !== 'havale' || !/v_odeme text := 'havale';/.test(tohum)) h.push(`CARI_AYAR0.odeme '${deger('odeme')}' ile tohum fonksiyonu (v_odeme text := 'havale') AYNI olmalı`)
  if (deger('para') !== 'TRY' || !/\bpara text not null default 'TRY'/.test(tablolariCikar(yorumsuz(m1).replace(/\s+/g, ' '))['cari'] ?? '')) h.push(`CARI_AYAR0.para '${deger('para')}' ile cari.para varsayılanı (TRY) AYNI olmalı`)

  // Cari arayüzünün her alanı eşlenir ya da açık dışlama listesindedir.
  const arayuz = /export interface Cari \{\n([\s\S]*?)\n\}/.exec(ts)?.[1] ?? ''
  const alanlar = [...arayuz.matchAll(/^ {2}([A-Za-z0-9_]+)\??:/gm)].map((m) => m[1] ?? '')
  if (alanlar.length < 30) h.push(`cari.ts: Cari arayüzü okunamadı (${alanlar.length} alan)`)
  for (const a of alanlar) {
    const hedef = CARI_ALAN_ESLEMESI[a]
    if (hedef === undefined) {
      h.push(`Cari.${a}: DB kolonuna eşlenmemiş ve dışlama listesinde yok (CARI_ALAN_ESLEMESI'ne ekle)`)
      continue
    }
    if (hedef.startsWith('-')) continue
    const [t, k] = hedef.split('.')
    if (!kolonlar(tablolar[t ?? ''] ?? '').includes(k ?? '')) h.push(`Cari.${a}: eşlenen ${hedef} kolonu migration'da yok`)
  }
  for (const a of Object.keys(CARI_ALAN_ESLEMESI)) if (!alanlar.includes(a)) h.push(`CARI_ALAN_ESLEMESI.${a}: Cari arayüzünde artık yok (listeyi güncelle)`)
  const fatura = /fatura: \{([^}]*)\}/.exec(arayuz)?.[1] ?? ''
  const faturaAlanlar = [...fatura.matchAll(/([A-Za-z0-9_]+):/g)].map((m) => m[1] ?? '')
  for (const a of faturaAlanlar) {
    const hedef = FATURA_ALAN_ESLEMESI[a]
    const [t, k] = (hedef ?? '').split('.')
    if (!hedef) h.push(`Cari.fatura.${a}: DB kolonuna eşlenmemiş`)
    else if (!kolonlar(tablolar[t ?? ''] ?? '').includes(k ?? '')) h.push(`Cari.fatura.${a}: eşlenen ${hedef} kolonu migration'da yok`)
  }
  if (JSON.stringify(siralamali(faturaAlanlar)) !== JSON.stringify(siralamali(Object.keys(FATURA_ALAN_ESLEMESI)))) h.push('Cari.fatura alan kümesi FATURA_ALAN_ESLEMESI ile aynı değil')
  return h
}

// ═════════════════════════════ testler ═════════════════════════════

describe('INV-ERP1B-1 · ERP-1b migration metni', () => {
  it('BOŞLUK MUHAFIZI — iki migration ve dayanaklar okunuyor', () => {
    expect(M1.ad, 'cari/yer/proje migration dosyası bulunamadı ya da birden fazla').toBe('20261215130000_erp1b_cari_proje_yer.sql')
    expect(M2.ad, 'anonymize gövdesi migration dosyası bulunamadı ya da birden fazla').toBe('20261215130100_erp1b_anonimlestirme_govde.sql')
    expect(M1.sql.length).toBeGreaterThan(20000)
    expect(ESKI_KVKK.sql, 'önceki anonymize tanımı (20260816120000) bulunamadı').toContain('anonymize_user_personal_data')
    expect(CARI_TS).toContain('export function cariKod')
    expect(Object.keys(tablolariCikar(sade(M1.sql)))).toHaveLength(9)
    expect(fonksiyonlariCikar(sade(M1.sql))).toHaveLength(21)
  })

  it('⭐temiz migration: ihlal yok', () => {
    expect(ihlaller(M1.sql)).toEqual([])
  })

  it('⭐temiz anonymize gövdesi: eski gövde + yalnız dört ekleme, başlık byte-aynı', () => {
    expect(ihlallerM2(M2.ad, M2.sql, ESKI_KVKK.sql)).toEqual([])
  })

  it('⭐TS aynaları temiz: cariKod, CARI_AYAR0, Cari alanları', () => {
    expect(ihlallerTs(CARI_TS, M1.sql)).toEqual([])
  })

  it('proje.durum 4 × 4: yasak üç çift, izinli on üç (gövdeden türetildi)', () => {
    const govde = fonksiyonlariCikar(sade(M1.sql)).find((f) => f.ad === 'erp_proje_durum_tetigi')?.govde ?? ''
    const yasakDurum = /if old\.durum = '([a-z]+)' and new\.durum is distinct from old\.durum then raise exception/.exec(govde)?.[1]
    const yasak = DURUMLAR.flatMap((e) => DURUMLAR.filter((y) => y !== e && e === yasakDurum).map((y) => `${e}>${y}`))
    expect(yasak.sort()).toEqual([...YASAK_DURUM_CIFTLERI].sort())
    const tum = DURUMLAR.flatMap((e) => DURUMLAR.map((y) => `${e}>${y}`))
    expect(tum).toHaveLength(16)
    expect(tum.filter((c) => !yasak.includes(c))).toHaveLength(13)
  })
})

describe('AYIRT EDİCİLİK — migration 1: her sabotaj beklenen sebepten kırmızı verir', () => {
  /** [ad, bozucu, beklenen ihlal parçası]: sabotaj YANLIŞ sebepten kırmızı vermesin diye ihlal iletisi de eşleşir. */
  const SABOTAJLAR: [string, (s: string) => string, string][] = [
    ['başlıkta lock_timeout düşer', (s) => s.replace("set lock_timeout = '5s';\n", ''), 'başlık'],
    ['commit düşer', (s) => s.replace(/\ncommit;\n/, '\n'), 'sonlandırma'],
    ['uygulama sonrası nöbetçisi silinir', (s) => s.replace('do $guard$', 'do $gozcu$').replace(/\$guard\$;\n\ncommit;/, '$gozcu$;\n\ncommit;'), 'nöbetçisi'],
    ['cari.tenant_id DEFAULT alır', (s) => s.replace('  tenant_id uuid not null,\n  kod text not null,', '  tenant_id uuid not null default gen_random_uuid(),\n  kod text not null,'), "cari: tenant_id 'tenant_id uuid not null'"],
    ['cari_finans revoke satırı düşer', (s) => s.replace('revoke all on table public.cari_finans from public, anon, authenticated;\n', ''), 'cari_finans: revoke all on table'],
    ['cari RLS açılmaz', (s) => s.replace('alter table public.cari enable row level security;\n', ''), 'cari: enable row level security yok'],
    ['cari FORCE RLS olur', (s) => s.replace('alter table public.cari enable row level security;\n', 'alter table public.cari enable row level security;\nalter table public.cari force row level security;\n'), 'force row level security'],
    ["cari_finans'a select grant'i verilir", (s) => s.replace('revoke all on table public.cari_finans from public, anon, authenticated;\n', 'revoke all on table public.cari_finans from public, anon, authenticated;\ngrant select on table public.cari_finans to authenticated;\n'), "beklenmeyen tablo grant'i: select|cari_finans|authenticated"],
    ["cari'ye delete grant'i verilir", (s) => s.replace('grant select on table public.cari to authenticated;\n', 'grant select on table public.cari to authenticated;\ngrant delete on table public.cari to authenticated;\n'), 'cari: DELETE grant'],
    ["kod kolonu insert grant'ine girer", (s) => s.replace('grant insert (tenant_id, tur, unvan, kisa_ad,', 'grant insert (tenant_id, kod, tur, unvan, kisa_ad,'), "cari: kod kolonu istemci grant'inde"],
    ["kullanici_id update grant'ine girer", (s) => s.replace('grant update (tur, unvan, kisa_ad,', 'grant update (kullanici_id, tur, unvan, kisa_ad,'), "cari: kullanici_id istemci grant'inde"],
    ['tevkifat cari grant listesine girer', (s) => s.replace('fatura_unvan, fatura_eposta, fatura_etiket)\n  on table public.cari to authenticated;', 'fatura_unvan, fatura_eposta, fatura_etiket, tevkifat)\n  on table public.cari to authenticated;'), 'cari: tevkifat kolonu cari grant listesinde'],
    ["anon'a tablo grant'i", (s) => s.replace('grant select on table public.yer to authenticated;', 'grant select on table public.yer to authenticated, anon;'), "beklenmeyen tablo grant'i"],
    ['bileşik FK tek sütuna düşer (cari_finans)', (s) => s.replace('foreign key (tenant_id, cari_id) references public.cari (tenant_id, id) on delete cascade,\n  constraint cari_finans_vade_ck', 'foreign key (cari_id) references public.cari (id) on delete cascade,\n  constraint cari_finans_vade_ck'), 'cari_finans: cari_id için bileşik FK'],
    ['bileşik FK silme kuralı değişir (proje_yer.yer_id restrict → cascade)', (s) => s.replace('references public.yer (tenant_id, id) on delete restrict\n);\ncomment on table public.proje_yer', 'references public.yer (tenant_id, id) on delete cascade\n);\ncomment on table public.proje_yer'), 'proje_yer: yer_id bileşik FK beklenen biçimde değil'],
    ['cari.kullanici_id indeksi düşer (yalnız tekil (tenant_id, kullanici_id) kalır)', (s) => s.replace('create index if not exists cari_kullanici_idx on public.cari (kullanici_id) where kullanici_id is not null;\n', ''), 'FK (kullanici_id) için öncü sütunlu destek indeksi yok'],
    ['proje_yer.yer_id destek indeksi düşer', (s) => s.replace('create index if not exists proje_yer_yer_idx on public.proje_yer (tenant_id, yer_id);\n', ''), 'proje_yer: FK (tenant_id, yer_id) için öncü sütunlu destek indeksi yok'],
    ['politika initplan sarması düşer', (s) => s.replace("using (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('cari', 'gor')));\ndrop policy if exists cari_ekle", "using (tenant_id = public.erp_kiracim() and (select public.erp_yetki_k('cari', 'gor')));\ndrop policy if exists cari_ekle"), 'cari_okuma: erp_ fonksiyonu (select ...) initplan sarmasız'],
    ['cari_ekle kapısı gevşer (ekle → gor)', (s) => s.replace("with check (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('cari', 'ekle')));\ndrop policy if exists cari_degistir", "with check (tenant_id = (select public.erp_kiracim()) and (select public.erp_yetki_k('cari', 'gor')));\ndrop policy if exists cari_degistir"), "cari_ekle: WITH CHECK parçasında beklenen kapı erp_yetki_k('cari', 'ekle') yok"],
    ['cari_banka restrictive politikası permissive olur', (s) => s.replace('create policy cari_banka_istemci_yasak on public.cari_banka\n  as restrictive for all', 'create policy cari_banka_istemci_yasak on public.cari_banka\n  for all'), 'cari_banka_istemci_yasak'],
    ['finans yasak politikası true olur', (s) => s.replace('create policy cari_teminat_istemci_yasak on public.cari_teminat\n  as restrictive for all to anon, authenticated\n  using (false) with check (false);', 'create policy cari_teminat_istemci_yasak on public.cari_teminat\n  as restrictive for all to anon, authenticated\n  using (true) with check (true);'), 'cari_teminat_istemci_yasak: restrictive politika using (false) with check (false) olmalı'],
    ['fonksiyonda search_path düşer (cari_banka_sil)', (s) => s.replace("create or replace function public.cari_banka_sil(p_id uuid)\nreturns void\nlanguage plpgsql\nsecurity definer\nset search_path = ''", "create or replace function public.cari_banka_sil(p_id uuid)\nreturns void\nlanguage plpgsql\nsecurity definer"), "cari_banka_sil: set search_path = '' yok"],
    ['fonksiyon revoke satırında anon yok (cari_banka_sil)', (s) => s.replace('revoke all on function public.cari_banka_sil(uuid) from public, anon, authenticated, service_role;', 'revoke all on function public.cari_banka_sil(uuid) from public, authenticated, service_role;'), 'cari_banka_sil: revoke all ... from public, anon, authenticated, service_role yok'],
    ['tetik fonksiyonuna authenticated EXECUTE verilir', (s) => s.replace('revoke all on function public.erp_kod_tetigi() from public, anon, authenticated, service_role;', 'revoke all on function public.erp_kod_tetigi() from public, anon, authenticated, service_role;\ngrant execute on function public.erp_kod_tetigi() to authenticated;'), "beklenmeyen fonksiyon grant'i: execute|erp_kod_tetigi|authenticated"],
    ['RPC authenticated EXECUTE satırı düşer', (s) => s.replace('grant execute on function public.cari_teminat_sil(uuid) to authenticated;\n', ''), 'cari_teminat_sil: grant execute ... to authenticated yok'],
    ['RPC security invoker olur (cari_finans_oku)', (s) => s.replace(/(create or replace function public\.cari_finans_oku\([^)]*\)[\s\S]*?)security definer/, '$1security invoker'), 'cari_finans_oku: security definer olmalı'],
    ['RPC yazma kapısı gevşer (cari_banka_yaz: onayla → gor)', (s) => s.replace("if not public.erp_yetki_k('cari', 'onayla') then\n    raise exception 'cari_banka_yaz: yetki yok'", "if not public.erp_yetki_k('cari', 'gor') then\n    raise exception 'cari_banka_yaz: yetki yok'"), 'cari_banka_yaz: kapı yok ya da değişmiş'],
    ['RPC okuma kapısından muhasebe.gor düşer (cari_teminat_oku)', (s) => s.replace("if not (public.erp_yetki_k('cari', 'onayla') or public.erp_yetki_k('muhasebe', 'gor')) then\n    raise exception 'cari_teminat_oku: yetki yok'", "if not public.erp_yetki_k('cari', 'onayla') then\n    raise exception 'cari_teminat_oku: yetki yok'"), 'cari_teminat_oku: kapı yok ya da değişmiş'],
    ['RPC kiracı kapısı düşer (cari_blokaj_mi)', (s) => s.replace("if v_kiraci is null then\n    raise exception 'cari_blokaj_mi: kiraci cozulemedi' using errcode = '42501';\n  end if;\n", ''), 'cari_blokaj_mi: kiracı kapısı yok'],
    ['RPC veri süzgecinden kiracı düşer (cari_finans_yaz)', (s) => s.split('f.tenant_id = v_kiraci and f.cari_id = p_cari_id').join('f.cari_id = p_cari_id'), 'cari_finans_yaz: veri süzgecinde tenant_id = v_kiraci yok'],
    ['finans ödeme CHECK kümesine yeni değer girer', (s) => s.replace("check (odeme in ('pesin', 'havale', 'cek', 'senet', 'kart'))", "check (odeme in ('pesin', 'havale', 'cek', 'senet', 'kart', 'kredi'))"), 'cari_finans cari_finans_odeme_ck değer kümesi'],
    ['cari roller CHECK kümesinden değer düşer', (s) => s.replace("'musteri', 'tedarikci', 'muteahhit', 'mekanik', 'musavir', 'isletmeci']::text[]),\n  constraint cari_para_ck", "'musteri', 'tedarikci', 'muteahhit', 'mekanik', 'musavir']::text[]),\n  constraint cari_para_ck"), 'cari cari_roller_ck değer kümesi'],
    ['cari para CHECK büyük/küçük harf bozulur', (s) => s.replace("check (para in ('TRY', 'USD', 'EUR')),\n  constraint cari_metin_ck", "check (para in ('try', 'USD', 'EUR')),\n  constraint cari_metin_ck"), 'cari cari_para_ck değer kümesi'],
    ['senaryo için CHECK eklenir', (s) => s.replace("  constraint cari_teslim_ck check (teslim in ('fabrika', 'depo', 'santiye')),", "  constraint cari_teslim_ck check (teslim in ('fabrika', 'depo', 'santiye')),\n  constraint cari_senaryo_ck check (senaryo in ('ticari', 'temel')),"), 'senaryo için CHECK YOKTUR'],
    ['cari kod CHECK biçimi değişir (4,9 → 4,8)', (s) => s.replace("check (kod ~ '^C-[0-9]{4,9}$')", "check (kod ~ '^C-[0-9]{4,8}$')"), "cari: cari_kod_ck biçimi '^C-[0-9]{4,9}$' olmalı"],
    ['proje durum tetiği gevşer (kazanildi yerine iptal çıkışı yasak)', (s) => s.replace("if old.durum = 'kazanildi' and new.durum is distinct from old.durum then", "if old.durum = 'iptal' and new.durum is distinct from old.durum then"), 'proje.durum: yasak çiftler'],
    ['KVKK düşmesi: sorumlu_id denetimi her güncellemede koşar', (s) => s.replace('v_sorumlu_bak := new.sorumlu_id is distinct from old.sorumlu_id or new.tenant_id is distinct from old.tenant_id;', 'v_sorumlu_bak := true;'), 'erp_kullanici_kiraci_kapisi: sorumlu_id denetimi yalnız eklemede'],
    ['KVKK düşmesi: kullanici_id denetimi her güncellemede koşar', (s) => s.replace('v_kullanici_bak := new.kullanici_id is distinct from old.kullanici_id or new.tenant_id is distinct from old.tenant_id;', 'v_kullanici_bak := true;'), 'erp_kullanici_kiraci_kapisi: kullanici_id denetimi yalnız eklemede'],
    ['IBAN CHECK alt sınırı düşer (15..34 → en çok 34)', (s) => s.replace('char_length(iban) between 15 and 34', 'char_length(iban) <= 34'), 'cari_banka_iban_ck char_length(iban) between 15 and 34'],
    ['banka_yaz iban alt sınırı düşer (15..34 → en çok 34)', (s) => s.replace('char_length(p_iban) not between 15 and 34', 'char_length(p_iban) > 34'), 'cari_banka_yaz: iban doğrulaması'],
    ['cari denetim tetiği maskesiz olur', (s) => s.replace("execute function public.denetim_izi_maskeli_yaz('maske:vergi_no=son4');", 'execute function public.denetim_izi_yaz();'), 'cari: denetim tetiği denetim_izi_yaz()'],
    ['IBAN maske biçimi değişir (ilk4_son4 → son4)', (s) => s.replace("denetim_izi_maskeli_yaz('maske:iban=ilk4_son4')", "denetim_izi_maskeli_yaz('maske:iban=son4')"), 'cari_banka: denetim tetiği'],
    ['cari_teminat için ikinci denetim tetiği', (s) => s.replace("create trigger denetim_izi_cari_teminat after insert or update or delete on public.cari_teminat\n  for each row execute function public.denetim_izi_yaz();", "create trigger denetim_izi_cari_teminat after insert or update or delete on public.cari_teminat\n  for each row execute function public.denetim_izi_yaz();\ncreate trigger denetim_izi_cari_teminat_2 after insert or update or delete on public.cari_teminat\n  for each row execute function public.denetim_izi_yaz();"), 'cari_teminat: YALNIZ BİR denetim tetiği'],
    ['maskeli gövdeye hata yakalayıcı eklenir', (s) => s.replace("  -- Hata yakalayıcı YOK: fail-closed, kasıtlı (denetim yazılamazsa asıl yazım da düşer).\n  insert into public.admin_audit_log", "  begin\n  null;\n  exception when others then null;\n  end;\n  insert into public.admin_audit_log"), 'denetim_izi_maskeli_yaz: gövdede "exception when" var'],
    ['tohum varsayılan vadesi değişir (CARI_AYAR0 aynası)', (s) => s.replace('v_vade integer := 30;', 'v_vade integer := 45;'), 'erp_cari_finans_tohumu: varsayılan vade 30 değil'],
    ['KVKK temizliği cari satırını siler', (s) => s.replace('update public.cari c set kullanici_id = null where c.kullanici_id = p_user_id;', 'delete from public.cari c where c.kullanici_id = p_user_id;'), 'erp_kvkk_temizle'],
    ['onuncu tablo eklenir', (s) => s.replace('create table if not exists public.proje_yer (', 'create table if not exists public.ekstra_tablo (\n  id uuid primary key default gen_random_uuid(),\n  tenant_id uuid not null\n);\ncreate table if not exists public.proje_yer ('), 'tablo kümesi beklenenden farklı'],
    ['jwt claim kaynağı eklenir', (s) => s.replace("create or replace function public.erp_cari_finans_tohumu()", "-- not\ncreate or replace function public.erp_cari_finans_tohumu()").replace("  v_ayar jsonb;\n  v_t text;", "  v_ayar jsonb := auth.jwt() -> 'user_metadata';\n  v_t text;"), 'token ya da user_metadata okuyor'],
  ]
  for (const [ad, boz, beklenen] of SABOTAJLAR) {
    it(`SABOTAJ: ${ad} → kırmızı`, () => {
      const bozuk = boz(M1.sql)
      expect(bozuk, 'sabotaj metni değiştirmedi (desen eskidi)').not.toBe(M1.sql)
      const bulunan = ihlaller(bozuk)
      expect(bulunan.length).toBeGreaterThan(0)
      expect(bulunan.join(' | '), 'sabotaj kırmızı verdi ama BEKLENEN sebepten değil').toContain(beklenen)
    })
  }
})

describe('AYIRT EDİCİLİK — migration 2 (anonymize gövdesi): her sabotaj beklenen sebepten kırmızı verir', () => {
  const SABOTAJLAR: [string, (s: string) => string, string][] = [
    ['eski bir satır silinir (user_addresses silme)', (s) => s.replace('  delete from public.user_addresses where user_id = p_user_id;\n', ''), 'eski gövdenin bir satırı silinmiş'],
    ['saklama kesimi sınırı değişir (created_at < v_cutoff → <=)', (s) => s.replace('where user_id = p_user_id and created_at < v_cutoff;\n\n  insert into public.admin_audit_log', 'where user_id = p_user_id and created_at <= v_cutoff;\n\n  insert into public.admin_audit_log'), 'eski gövdenin bir satırı silinmiş'],
    ['izinli listede olmayan ek satır', (s) => s.replace("  delete from public.user_addresses where user_id = p_user_id;\n", "  delete from public.user_addresses where user_id = p_user_id;\n  delete from public.cari where kullanici_id = p_user_id;\n"), 'izinli listede olmayan satır eklenmiş'],
    ['gerçek temizlik çağrısı düşer', (s) => s.replace('  perform public.erp_kvkk_temizle(p_user_id, false);\n', ''), 'beklenen ekleme yok'],
    ['sayım çağrısı düşer', (s) => s.replace('  v_erp := public.erp_kvkk_temizle(p_user_id, true);\n', ''), 'beklenen ekleme yok'],
    ['başlık değişir (p_dry_run default false)', (s) => s.replace('  p_dry_run boolean default true\n)\nreturns jsonb', '  p_dry_run boolean default false\n)\nreturns jsonb'), 'başlığı'],
    ['yönetici kapısı düşer', (s) => s.replace('  if not public.is_admin_user() then\n    raise exception', '  if false then\n    raise exception'), 'eski gövdenin bir satırı silinmiş'],
    ['GRANT eklenir', (s) => s.replace('\ndo $guard$\ndeclare', '\ngrant execute on function public.anonymize_user_personal_data(uuid, uuid, boolean) to anon;\ndo $guard$\ndeclare'), 'GRANT/REVOKE yazılmaz'],
    ['nöbetçi düşer', (s) => s.replace('\ndo $guard$\ndeclare', '\ndo $gozcu$\ndeclare').replace(/\n\$guard\$;/, '\n$gozcu$;'), 'nöbetçisi'],
    ['commit düşer', (s) => s.replace(/\ncommit;\n/, '\n'), 'sonlandırma'],
  ]
  for (const [ad, boz, beklenen] of SABOTAJLAR) {
    it(`SABOTAJ: ${ad} → kırmızı`, () => {
      const bozuk = boz(M2.sql)
      expect(bozuk, 'sabotaj metni değiştirmedi (desen eskidi)').not.toBe(M2.sql)
      const bulunan = ihlallerM2(M2.ad, bozuk, ESKI_KVKK.sql)
      expect(bulunan.length).toBeGreaterThan(0)
      expect(bulunan.join(' | '), 'sabotaj kırmızı verdi ama BEKLENEN sebepten değil').toContain(beklenen)
    })
  }

  it('SABOTAJ: dosya adı _kvkk_ içerir → kırmızı', () => {
    expect(ihlallerM2('20261215130100_erp1b_kvkk_govde.sql', M2.sql, ESKI_KVKK.sql).join(' | ')).toContain('_kvkk_ içeriyor')
  })

  it('SABOTAJ: dosya damgası 8 haneli → kırmızı', () => {
    expect(ihlallerM2('20261215_erp1b_anonimlestirme_govde.sql', M2.sql, ESKI_KVKK.sql).join(' | ')).toContain('14 hane')
  })

  it('SABOTAJ: önceki tanım (20260816120000) değişmiş → md5 uyuşmaz → kırmızı', () => {
    const bozuk = ESKI_KVKK.sql.replace('v_retention_years int := 10;', 'v_retention_years int := 11;')
    expect(bozuk).not.toBe(ESKI_KVKK.sql)
    expect(ihlallerM2(M2.ad, M2.sql, bozuk).join(' | ')).toContain('md5')
  })
})

describe('AYIRT EDİCİLİK — TS aynaları: her sabotaj beklenen sebepten kırmızı verir', () => {
  const SABOTAJLAR: [string, (s: string) => string, string][] = [
    ["cariKod önek düşer ('C0001')", (s) => s.replace("return 'C-' + String(sira)", "return 'C' + String(sira)"), 'cariKod(1)'],
    ['cariKod 3 hane doldurur', (s) => s.replace("padStart(4, '0')", "padStart(3, '0')"), 'cariKod(1)'],
    ['cariKod yeniden yazılır (tanınmayan biçim)', (s) => s.replace("return 'C-' + String(sira).padStart(4, '0')", "return `C-${String(sira).padStart(4, '0')}`"), 'cariKod yeniden yazılmış'],
    ["CARI_AYAR0.vade 30'dan sapar", (s) => s.replace("vade: '30',", "vade: '45',"), 'CARI_AYAR0.vade'],
    ["CARI_AYAR0.odeme 'havale'den sapar", (s) => s.replace("odeme: 'havale',", "odeme: 'cek',"), 'CARI_AYAR0.odeme'],
    ['Cari arayüzüne eşlenmemiş alan eklenir', (s) => s.replace('  dosyalar: unknown[]\n}', '  dosyalar: unknown[]\n  yeniAlan: string\n}'), 'Cari.yeniAlan: DB kolonuna eşlenmemiş'],
    ['Cari arayüzünden eşlenen alan silinir', (s) => s.replace('  teslim: string\n', ''), 'CARI_ALAN_ESLEMESI.teslim'],
    ['fatura iç alanı eklenir', (s) => s.replace('muhasebeKodu: string; tevkifat: string }', 'muhasebeKodu: string; tevkifat: string; yeni: string }'), 'Cari.fatura.yeni'],
  ]
  for (const [ad, boz, beklenen] of SABOTAJLAR) {
    it(`SABOTAJ: ${ad} → kırmızı`, () => {
      const bozuk = boz(CARI_TS)
      expect(bozuk, 'sabotaj metni değiştirmedi (desen eskidi)').not.toBe(CARI_TS)
      const bulunan = ihlallerTs(bozuk, M1.sql)
      expect(bulunan.length).toBeGreaterThan(0)
      expect(bulunan.join(' | '), 'sabotaj kırmızı verdi ama BEKLENEN sebepten değil').toContain(beklenen)
    })
  }

  it('SABOTAJ: migration cari.kod CHECK 4 haneli taban (kod ^C-[0-9]{4,8}$) → cariKod(999999999) uymaz → kırmızı', () => {
    const bozuk = M1.sql.replace("check (kod ~ '^C-[0-9]{4,9}$')", "check (kod ~ '^C-[0-9]{4,8}$')")
    expect(bozuk).not.toBe(M1.sql)
    expect(ihlallerTs(CARI_TS, bozuk).join(' | ')).toContain('cari_kod_ck')
  })

  it('SABOTAJ: migration cari tablosundan eşlenen kolon (kisa_ad) düşer → kırmızı', () => {
    const bozuk = M1.sql.replace('  kisa_ad text,\n', '')
    expect(bozuk).not.toBe(M1.sql)
    expect(ihlallerTs(CARI_TS, bozuk).join(' | ')).toContain('cari.kisa_ad kolonu migration')
  })
})

// ═════════════════════════════ ALT-311: finans denetim tetikleri, zincirin SON hâli ═════════════════════════════

/**
 * ⭐NİÇİN ZİNCİR TESTİ: ERP-1b dosyası cari_finans ve cari_teminat denetimini denetim_izi_yaz() ile kurar (bu dosyanın ilk blokları o hâli ölçer).
 * ALT-311 üç tetiği gizli kipe taşır. Uygulanmış migration dosyası değişmez; sonradan gelen bir migration tetiği yeniden kurarsa (drop + create) sızıntı
 * sessizce geri gelir ve yalnız tek dosyaya bakan bir test bunu görmez. Bu blok TÜM migration dosyalarını ada göre sırayla tarar, (tablo, tetik adı) başına
 * SON durumu çıkarır (create kurar, drop kaldırır) ve üç finans tablosunda ZİNCİR SONUNDA tam bir denetim tetiğinin, beklenen fonksiyonla ve beklenen
 * bağımsız değişkenlerle durduğunu doğrular. Emsal: anon-definer-yetki.test.ts `gercekZincir`.
 * Gövde kolu (denetçi #3023 Ö-2): tetik argümanı doğru olsa da zincirin sonuna gövdeyi ham yazan bir migration eklenirse sızıntı geri gelir; bu yüzden iki denetim
 * fonksiyonunun SON gövdesi (dosya sırası, guard ile aynı md5 normalizasyonu) izinli pinlerle (GOVDE_PINLERI) karşılaştırılır. BİLİNÇLİ SONUÇ: gövdeyi değiştiren her PR pinleri güncellemek zorundadır.
 * Beklenen değerler migration'dan DEĞİL plandan (docs/plans/alt311-finans-denetim-izi-2026-12-15.md v3 §5) bağımsız yazıldı.
 */
const FINANS_ACIK = ['acik:id', 'acik:tenant_id', 'acik:cari_id', 'acik:created_at', 'acik:updated_at']
const FINANS_SON_HAL: Record<string, { fonk: string; arg: string[] }> = {
  cari_finans: { fonk: 'denetim_izi_maskeli_yaz', arg: FINANS_ACIK },
  cari_teminat: { fonk: 'denetim_izi_maskeli_yaz', arg: FINANS_ACIK },
  cari_banka: { fonk: 'denetim_izi_maskeli_yaz', arg: [...FINANS_ACIK, 'maske:iban=ilk4_son4'] },
  // ALT-311 cari'ye dokunmadı. ALT-496 (20261231150000): cari açık kipte kalır, fatura_eposta da maskelenir; cari_yetkili gizli kipe geçer (ad, unvan, tel, eposta değeri yazılmaz).
  cari: { fonk: 'denetim_izi_maskeli_yaz', arg: ['maske:vergi_no=son4', 'maske:fatura_eposta=son4'] },
  cari_yetkili: { fonk: 'denetim_izi_maskeli_yaz', arg: ['acik:id', 'acik:tenant_id', 'acik:cari_id', 'acik:birincil', 'acik:created_at', 'acik:updated_at'] },
}
/** ALT-311 gövde özetleri: md5(prosrc), `$f$` iki işaret arası aynen (guard'daki pin ile aynı; migration'dan DEĞİL ölçümden). */
const M3_YAZ_MD5 = '751cba04882c31515056963973f89138'
const M3_MASKE_MD5 = '523c4c829e1035ef9f5ee0c341de94e5'
/**
 * ⭐ZİNCİRİN SON GÖVDESİ İÇİN İZİNLİ PİNLER (BİLİNÇLİ SONUÇ, denetçi #3023 Ö-2): iki denetim fonksiyonunun gövdesini DEĞİŞTİREN her migration bu pinleri güncellemek
 * zorundadır; yani bu kapı gelecekteki her gövde değişikliğini bilerek kırmızıya çevirir ve PR'a "gövde değişti, finans gizli kipi hâlâ korunuyor mu"
 * sorusunu zorlar (sızıntının geri geldiği yol: tetik argümanı doğru, gövde ham yazan). Pini sessizce güncellemek yetmez: ALT-311 gölge betiği (K17) ve
 * migration guard'ı da aynı gövdeye bağlıdır.
 */
const GOVDE_PINLERI: Record<string, string[]> = {
  denetim_izi_yaz: [M3_YAZ_MD5],
  denetim_izi_maskeli_yaz: [M3_MASKE_MD5],
}

type TetikDurumu = { dosya: string; tablo: string; ad: string; fonk: string; arg: string[] }

/** `create trigger` ve `drop trigger` ifadelerini dosya sırasıyla işler; (tablo, ad) başına son durumu döner. */
function zincirTetikleri(dosyalar: { ad: string; sql: string }[]): TetikDurumu[] {
  const durum = new Map<string, TetikDurumu>()
  for (const d of [...dosyalar].sort((a, b) => (a.ad < b.ad ? -1 : a.ad > b.ad ? 1 : 0))) {
    const s = sade(d.sql)
    const olaylar: { i: number; uygula: () => void }[] = []
    for (const m of s.matchAll(/create (?:or replace )?trigger (\S+) (?:before|after|instead of) [^;]*? on (?:public\.)?([a-z_0-9]+)\b[^;]*? execute (?:function|procedure) (?:public\.)?([a-z_0-9]+)\(([^)]*)\)/g)) {
      const [, ad = '', tablo = '', fonk = '', ham = ''] = m
      const arg = [...ham.matchAll(/'([^']*)'/g)].map((x) => x[1] ?? '')
      olaylar.push({ i: m.index ?? 0, uygula: () => durum.set(`${tablo}|${ad}`, { dosya: d.ad, tablo, ad, fonk, arg }) })
    }
    for (const m of s.matchAll(/drop trigger (?:if exists )?(\S+) on (?:public\.)?([a-z_0-9]+)/g)) {
      const [, ad = '', tablo = ''] = m
      olaylar.push({ i: m.index ?? 0, uygula: () => durum.delete(`${tablo}|${ad}`) })
    }
    for (const o of olaylar.sort((a, b) => a.i - b.i)) o.uygula()
  }
  return [...durum.values()]
}

/** Zincir sonunda her finans tablosunda YALNIZ BİR denetim tetiği: fonksiyonu ve bağımsız değişken kümesi beklenen. Boş dizi = temiz. */
function ihlallerZincir(dosyalar: { ad: string; sql: string }[]): string[] {
  const h: string[] = []
  const tetikler = zincirTetikleri(dosyalar)
  for (const [tablo, beklenen] of Object.entries(FINANS_SON_HAL)) {
    const denetim = tetikler.filter((t) => t.tablo === tablo && t.fonk.startsWith('denetim_izi_'))
    if (denetim.length !== 1) {
      h.push(`${tablo}: zincir sonunda ${denetim.length} denetim tetiği (${denetim.map((t) => `${t.ad}→${t.fonk}`).join(', ') || 'yok'}; beklenen YALNIZ BİR)`)
      continue
    }
    const t = denetim[0]
    if (!t) continue
    if (t.fonk !== beklenen.fonk) h.push(`${tablo}: zincir sonunda denetim tetiği ${t.fonk}() (${t.dosya}); beklenen ${beklenen.fonk}`)
    const gercek = [...t.arg].sort()
    const hedef = [...beklenen.arg].sort()
    if (JSON.stringify(gercek) !== JSON.stringify(hedef)) h.push(`${tablo}: zincir sonunda bağımsız değişkenler [${gercek.join(', ')}] (${t.dosya}); beklenen [${hedef.join(', ')}]`)
  }
  // Gövde pini (denetçi #3023 Ö-2): tetik argümanı doğru olsa da gövde ham yazan bir migration zincirin sonuna eklenirse sızıntı geri gelir.
  const govdeler = zincirGovdeleri(dosyalar)
  for (const [fonk, izinli] of Object.entries(GOVDE_PINLERI)) {
    const g = govdeler.get(fonk)
    if (!g) continue // zincirde tanım yok (kısmi zincir): kıyaslanacak gövde yok; gerçek zincirde BOŞLUK MUHAFIZI iki tanımı da arar
    if (!izinli.includes(g.md5)) {
      h.push(
        `${fonk}: zincir sonunda gövde md5 ${g.md5} (${g.dosya}); izinli pin [${izinli.join(', ')}]. Gövdeyi değiştiren her migration bu pinleri (ve guard'ını) BİLİNÇLİ olarak güncellemek zorundadır`,
      )
    }
  }
  return h
}

/**
 * Zincirin SON gövdesi: her `create or replace function public.<ad>()` için SON tanım (dosya adı sırası, dosya içinde konum sırası); md5, migration guard'ının kullandığı
 * normalizasyonla hesaplanır: `md5(replace(prosrc, E'\\r', ''))`, prosrc = `as $tag$` ile kapanan `$tag$` arası, aynen (yorumlar dahil).
 */
function zincirGovdeleri(dosyalar: { ad: string; sql: string }[]): Map<string, { dosya: string; md5: string }> {
  const son = new Map<string, { dosya: string; md5: string }>()
  for (const d of [...dosyalar].sort((a, b) => (a.ad < b.ad ? -1 : a.ad > b.ad ? 1 : 0))) {
    const metin = d.sql.replace(/\r/g, '')
    for (const m of metin.matchAll(/^create or replace function public\.(denetim_izi_yaz|denetim_izi_maskeli_yaz)\(\)/gim)) {
      const bas = (m.index ?? 0) + m[0].length
      const ac = /\bas\s+(\$[A-Za-z_0-9]*\$)/.exec(metin.slice(bas))
      if (!ac || ac.index === undefined) continue
      const govdeBas = bas + ac.index + ac[0].length
      const govdeSon = metin.indexOf(ac[1] ?? '', govdeBas)
      if (govdeSon < 0) continue
      son.set((m[1] ?? '').toLowerCase(), { dosya: d.ad, md5: md5(metin.slice(govdeBas, govdeSon)) })
    }
  }
  return son
}

function tumMigrasyonlar(): { ad: string; sql: string }[] {
  return fs
    .readdirSync(MIG_DIZIN)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((ad) => ({ ad, sql: lf(fs.readFileSync(path.join(MIG_DIZIN, ad), 'utf8')) }))
}

/** ALT-311 dosyasının METİN kolu: başlık, atomiklik, gövde özetleri, ACL ve hata yakalayıcı yasağı. Boş dizi = temiz. */
function ihlallerM3(ad: string, sql: string): string[] {
  const h: string[] = []
  const n = sade(sql)
  if (!/^\d{14}_/.test(ad)) h.push(`dosya damgası 14 hane değil: ${ad} (INV-MIGRATION-2)`)
  const timeout = n.indexOf("set lock_timeout = '5s';")
  const stmt = n.indexOf("set statement_timeout = '60s';")
  const basla = n.indexOf('begin;')
  if (timeout < 0 || stmt < 0 || basla < 0 || !(timeout < basla && stmt < basla)) h.push("başlık: set lock_timeout = '5s' ve set statement_timeout = '60s' begin;'den ÖNCE olmalı (INV-MIGRATION-3)")
  if (!/\ncommit;\n/.test(sql)) h.push('sonlandırma: commit; yok (tek işlem)')
  const guardlar = (sql.match(/\ndo \$guard\$/g) ?? []).length
  if (guardlar !== 2) h.push(`nöbetçi sayısı ${guardlar} (beklenen 2: ön-guard ve son-guard)`)
  if (/exception\s+when/.test(n)) h.push('"exception when" var (fail-closed olmalı: denetim yazılamazsa asıl yazım da düşer; gövde düz metin taranır)')
  if (/\bgrant\b/.test(n)) h.push('GRANT yazılmaz (ACL create or replace ile korunur; bu dosya yetki vermez)')
  if (!n.includes('revoke all on function public.denetim_izi_maskeli_yaz() from public, anon, authenticated, service_role;')) {
    h.push('denetim_izi_maskeli_yaz: revoke all ... from public, anon, authenticated, service_role yok')
  }
  if (/revoke [^;]*denetim_izi_yaz\(\)/.test(n)) h.push('denetim_izi_yaz: revoke yazılmaz (ACL ve sahip olduğu gibi kalır; son-guard öncesiyle eşitliği doğrular)')
  const fonks = fonksiyonlariCikar(n)
  const yaz = fonks.find((f) => f.ad === 'denetim_izi_yaz')
  const maske = fonks.find((f) => f.ad === 'denetim_izi_maskeli_yaz')
  if (fonks.length !== 2 || !yaz || !maske) h.push(`fonksiyon sayısı ${fonks.length} (beklenen 2: denetim_izi_yaz ve denetim_izi_maskeli_yaz)`)
  if (yaz && !(/\bsecurity definer\b/.test(yaz.baslik) && /set search_path = public, pg_temp\b/.test(yaz.baslik))) h.push('denetim_izi_yaz: security definer ve set search_path = public, pg_temp yazılmalı (create or replace düşürür)')
  if (maske && !(/\bsecurity definer\b/.test(maske.baslik) && /set search_path = ''/.test(maske.baslik))) h.push("denetim_izi_maskeli_yaz: security definer ve set search_path = '' yazılmalı (create or replace düşürür)")
  // Gövde özetleri: `$f$` iki işaret arası (prosrc) aynen; guard'daki pin ile ölçülen sabit aynı olmalı.
  const govdeMd5 = (adi: string): string => {
    const bas = sql.indexOf(`create or replace function public.${adi}()`)
    const a = bas < 0 ? -1 : sql.indexOf('as $f$', bas)
    const b = a < 0 ? -1 : sql.indexOf('$f$;', a + 6)
    return a < 0 || b < 0 ? '' : md5(sql.slice(a + 6, b))
  }
  const yazMd5 = govdeMd5('denetim_izi_yaz')
  const maskeMd5 = govdeMd5('denetim_izi_maskeli_yaz')
  if (yazMd5 !== M3_YAZ_MD5) h.push(`denetim_izi_yaz gövde md5 ${yazMd5 || '(okunamadı)'} (beklenen ${M3_YAZ_MD5}): gövde değişti ya da guard pini bayat`)
  if (maskeMd5 !== M3_MASKE_MD5) h.push(`denetim_izi_maskeli_yaz gövde md5 ${maskeMd5 || '(okunamadı)'} (beklenen ${M3_MASKE_MD5}): gövde değişti ya da guard pini bayat`)
  // Guard'daki pinler gövdelerle aynı (üç yer: yaz yeni, maskeli yeni; eski md5'ler ön-guard'da)
  for (const pin of [M3_YAZ_MD5, M3_MASKE_MD5]) {
    if (!sql.includes(`'${pin}'`)) h.push(`guard pini ${pin} dosyada yok`)
  }
  if (!sql.includes("'b46118fdcbb66253848410facd94e394'") || !sql.includes("'026f192e67cdf747fe25c172dc33c7f9'")) h.push("ön-guard: önceki gövde özetleri (denetim_izi_yaz b46118fd…, maskeli 026f192e…) yok")
  return h
}

describe('INV-ERP1B-1 · ALT-311 denetim tetikleri: migration metni ve ZİNCİRİN SON HÂLİ', () => {
  it('BOŞLUK MUHAFIZI — ALT-311 dosyası ve zincir okunuyor', () => {
    expect(M3.ad, 'ALT-311 migration dosyası bulunamadı ya da birden fazla').toBe('20261215150000_alt311_finans_denetim_gizle.sql')
    expect(M3.sql.length).toBeGreaterThan(20000)
    const zincir = tumMigrasyonlar()
    expect(zincir.length, 'migration dizini beklenenden küçük').toBeGreaterThan(200)
    expect(zincir.map((d) => d.ad)).toContain(M1.ad)
    expect(zincir.map((d) => d.ad)).toContain(M3.ad)
    const govdeler = zincirGovdeleri(zincir)
    expect([...govdeler.keys()].sort(), 'zincirde iki denetim fonksiyonunun da son gövdesi okunmalı').toEqual(['denetim_izi_maskeli_yaz', 'denetim_izi_yaz'])
    expect(govdeler.get('denetim_izi_yaz')?.dosya).toBe(M3.ad)
    expect(govdeler.get('denetim_izi_maskeli_yaz')?.dosya).toBe(M3.ad)
    expect(zincirTetikleri(zincir).filter((t) => ['cari', 'cari_finans', 'cari_teminat', 'cari_banka'].includes(t.tablo) && t.fonk.startsWith('denetim_izi_'))).toHaveLength(4)
  })

  it('⭐temiz ALT-311 metni: ihlal yok', () => {
    expect(ihlallerM3(M3.ad, M3.sql)).toEqual([])
  })

  // ⭐BİLİNÇLİ SONUÇ: bu test iki denetim fonksiyonunun SON gövdesini md5 ile pinler (GOVDE_PINLERI). Gövdeyi değiştiren her migration/PR pinleri güncellemek zorundadır.
  it('⭐ZİNCİR SON HÂLİ: üç finans tablosunda ve cari_yetkili tablosunda tek denetim tetiği, gizli kipte; cari yalnız vergi_no ve fatura_eposta maskeli; iki denetim fonksiyonunun SON gövdesi izinli pinde (gövdeyi değiştiren her PR pinleri bilinçle günceller)', () => {
    expect(ihlallerZincir(tumMigrasyonlar())).toEqual([])
  })

  it('ERP-1b ilk hâli hâlâ ölçülüyor: M1 tek başına cari_finans ve cari_teminat için denetim_izi_yaz() (ALT-311 onu değiştirir, dosya değişmez)', () => {
    const yalnizM1 = ihlallerZincir([{ ad: M1.ad, sql: M1.sql }])
    expect(yalnizM1.join(' | ')).toContain('cari_finans: zincir sonunda denetim tetiği denetim_izi_yaz()')
    expect(yalnizM1.join(' | ')).toContain('cari_teminat: zincir sonunda denetim tetiği denetim_izi_yaz()')
    expect(yalnizM1.join(' | ')).toContain('cari_banka: zincir sonunda bağımsız değişkenler')
  })
})

describe('AYIRT EDİCİLİK — ALT-311 zinciri: her sabotaj beklenen sebepten kırmızı verir', () => {
  const zincir = (): { ad: string; sql: string }[] => tumMigrasyonlar()
  const sonraki = (sql: string): { ad: string; sql: string }[] => [...zincir(), { ad: '99990101000000_sabotaj.sql', sql }]

  const SABOTAJLAR: [string, () => { ad: string; sql: string }[], string][] = [
    [
      'ALT-496 dosyası zincirde yok (cari_yetkili değeri açık yazılır)',
      () => zincir().filter((d) => !d.ad.includes('denetim_izi_yetkili_eposta_gizli')),
      'cari_yetkili: zincir sonunda denetim tetiği denetim_izi_yaz()',
    ],
    [
      'sonradan gelen migration cari_yetkili tetiğini düz denetim_izi_yaz ile yeniden kurar',
      () => sonraki('drop trigger if exists denetim_izi_cari_yetkili on public.cari_yetkili;\ncreate trigger denetim_izi_cari_yetkili after insert or update or delete on public.cari_yetkili\n  for each row execute function public.denetim_izi_yaz();\n'),
      'cari_yetkili: zincir sonunda denetim tetiği denetim_izi_yaz()',
    ],
    [
      'sonradan gelen migration cari_yetkili telefonunu açık yazar (acik:tel)',
      () => sonraki("drop trigger if exists denetim_izi_cari_yetkili on public.cari_yetkili;\ncreate trigger denetim_izi_cari_yetkili after insert or update or delete on public.cari_yetkili\n  for each row execute function public.denetim_izi_maskeli_yaz('acik:id', 'acik:tenant_id', 'acik:cari_id', 'acik:birincil', 'acik:created_at', 'acik:updated_at', 'acik:tel');\n"),
      'cari_yetkili: zincir sonunda bağımsız değişkenler',
    ],
    ['ALT-311 dosyası zincirde yok (cari_finans açık kipte kalır)', () => zincir().filter((d) => d.ad !== M3.ad), 'cari_finans: zincir sonunda denetim tetiği denetim_izi_yaz()'],
    [
      'sonradan gelen migration cari_teminat tetiğini yeniden kurar (denetim_izi_yaz)',
      () => sonraki('drop trigger if exists denetim_izi_cari_teminat on public.cari_teminat;\ncreate trigger denetim_izi_cari_teminat after insert or update or delete on public.cari_teminat\n  for each row execute function public.denetim_izi_yaz();\n'),
      'cari_teminat: zincir sonunda denetim tetiği denetim_izi_yaz()',
    ],
    [
      'sonradan gelen migration cari_finans tetiğinden bir acik: düşürür (yeni açıklık değil, sessiz daralma)',
      () => sonraki("drop trigger if exists denetim_izi_cari_finans on public.cari_finans;\ncreate trigger denetim_izi_cari_finans after insert or update or delete on public.cari_finans\n  for each row execute function public.denetim_izi_maskeli_yaz('acik:id', 'acik:tenant_id', 'acik:cari_id', 'acik:created_at');\n"),
      'cari_finans: zincir sonunda bağımsız değişkenler',
    ],
    [
      'sonradan gelen migration cari_finans tetiğine açık kolon ekler (finans değeri: odeme)',
      () => sonraki("drop trigger if exists denetim_izi_cari_finans on public.cari_finans;\ncreate trigger denetim_izi_cari_finans after insert or update or delete on public.cari_finans\n  for each row execute function public.denetim_izi_maskeli_yaz('acik:id', 'acik:tenant_id', 'acik:cari_id', 'acik:created_at', 'acik:updated_at', 'acik:odeme');\n"),
      'cari_finans: zincir sonunda bağımsız değişkenler',
    ],
    [
      'sonradan gelen migration denetim_izi_maskeli_yaz gövdesini HAM yazan bir gövdeyle değiştirir (tetik argümanları doğru kalır)',
      () =>
        sonraki(
          "create or replace function public.denetim_izi_maskeli_yaz()\nreturns trigger\nlanguage plpgsql\nsecurity definer\nset search_path = ''\nas $f$\nbegin\n  insert into public.admin_audit_log (table_name, action, before, after, tenant_id) values (tg_table_name, tg_op, to_jsonb(old), to_jsonb(new), coalesce((to_jsonb(new) ->> 'tenant_id')::uuid, (to_jsonb(old) ->> 'tenant_id')::uuid));\n  return case when tg_op = 'DELETE' then old else new end;\nend;\n$f$;\n",
        ),
      'denetim_izi_maskeli_yaz: zincir sonunda gövde md5',
    ],
    [
      'sonradan gelen migration denetim_izi_yaz gövdesini bir karakter değiştirir',
      () => sonraki("create or replace function public.denetim_izi_yaz()\nreturns trigger\nlanguage plpgsql\nsecurity definer\nset search_path = public, pg_temp\nas $f$\nbegin\n  return case when tg_op = 'DELETE' then old else new end;\nend;\n$f$;\n"),
      'denetim_izi_yaz: zincir sonunda gövde md5',
    ],
    ['sonradan gelen migration cari_banka tetiğini siler', () => sonraki('drop trigger denetim_izi_cari_banka on public.cari_banka;\n'), 'cari_banka: zincir sonunda 0 denetim tetiği'],
    [
      'sonradan gelen migration cari_finans için ikinci denetim tetiği ekler (başka adla)',
      () => sonraki('create trigger zz_ek_denetim after insert or update or delete on public.cari_finans\n  for each row execute function public.denetim_izi_yaz();\n'),
      'cari_finans: zincir sonunda 2 denetim tetiği',
    ],
    [
      'sonradan gelen migration cari_banka maskesini düşürür (ham IBAN)',
      () => sonraki("drop trigger if exists denetim_izi_cari_banka on public.cari_banka;\ncreate trigger denetim_izi_cari_banka after insert or update or delete on public.cari_banka\n  for each row execute function public.denetim_izi_maskeli_yaz('acik:id', 'acik:tenant_id', 'acik:cari_id', 'acik:created_at', 'acik:updated_at', 'acik:iban');\n"),
      'cari_banka: zincir sonunda bağımsız değişkenler',
    ],
    [
      'sonradan gelen migration cari tetiğini gizli kipe çevirir (cari beklenen kümeden farklı)',
      () => sonraki("drop trigger if exists denetim_izi_cari on public.cari;\ncreate trigger denetim_izi_cari after insert or update or delete on public.cari\n  for each row execute function public.denetim_izi_maskeli_yaz('maske:vergi_no=son4', 'acik:id');\n"),
      'cari: zincir sonunda bağımsız değişkenler',
    ],
  ]
  it('KONTROL (zincir): ALT-311 gövdelerini AYNEN yeniden yazan sonraki migration (CRLF satır sonlarıyla da) temiz kalır: pin metne değil gövde özetine bağlı', () => {
    expect(ihlallerZincir(sonraki(M3.sql))).toEqual([])
    expect(ihlallerZincir(sonraki(M3.sql.replace(/\n/g, '\r\n')))).toEqual([])
  })

  for (const [ad, kur, beklenen] of SABOTAJLAR) {
    it(`SABOTAJ (zincir): ${ad} → kırmızı`, () => {
      const bulunan = ihlallerZincir(kur())
      expect(bulunan.length, 'sabotaj zincir kapısından TEMİZ geçti').toBeGreaterThan(0)
      expect(bulunan.join(' | '), 'sabotaj kırmızı verdi ama BEKLENEN sebepten değil').toContain(beklenen)
    })
  }
})

describe('AYIRT EDİCİLİK — ALT-311 metni: her sabotaj beklenen sebepten kırmızı verir', () => {
  const SABOTAJLAR: [string, (s: string) => string, string][] = [
    ["lock_timeout düşer", (s) => s.replace("set lock_timeout = '5s';\n", ''), 'başlık'],
    ['statement_timeout begin;den sonraya taşınır', (s) => s.replace("set statement_timeout = '60s';\n\nbegin;", "begin;\nset statement_timeout = '60s';"), 'başlık'],
    ['commit düşer', (s) => s.replace(/\ncommit;\n/, '\n'), 'sonlandırma'],
    ['son-guard silinir', (s) => s.replace(/\ndo \$guard\$\ndeclare\n {2}v_yaz oid := to_regprocedure\('public\.denetim_izi_yaz\(\)'\);\n {2}v_mask oid := to_regprocedure\('public\.denetim_izi_maskeli_yaz\(\)'\);\n {2}v_p record;/, '\ndo $gozcu$\ndeclare\n  v_yaz oid := to_regprocedure(\'public.denetim_izi_yaz()\');\n  v_mask oid := to_regprocedure(\'public.denetim_izi_maskeli_yaz()\');\n  v_p record;').replace(/\n\$guard\$;\n\ncommit;/, '\n$gozcu$;\n\ncommit;'), 'nöbetçi sayısı'],
    ['gövdeye hata yakalayıcı eklenir', (s) => s.replace('  return case when tg_op = \'DELETE\' then old else new end;\nend;\n$f$;\ncomment on function public.denetim_izi_maskeli_yaz()', '  return case when tg_op = \'DELETE\' then old else new end;\nexception when others then return new;\nend;\n$f$;\ncomment on function public.denetim_izi_maskeli_yaz()'), '"exception when" var'],
    ['GRANT eklenir', (s) => s.replace('revoke all on function public.denetim_izi_maskeli_yaz() from public, anon, authenticated, service_role;', 'revoke all on function public.denetim_izi_maskeli_yaz() from public, anon, authenticated, service_role;\ngrant execute on function public.denetim_izi_maskeli_yaz() to authenticated;'), 'GRANT yazılmaz'],
    ['maskeli revoke satırı düşer', (s) => s.replace('revoke all on function public.denetim_izi_maskeli_yaz() from public, anon, authenticated, service_role;\n', ''), 'denetim_izi_maskeli_yaz: revoke all'],
    ['denetim_izi_yaz için revoke yazılır (ACL oynar)', (s) => s.replace('revoke all on function public.denetim_izi_maskeli_yaz() from public, anon, authenticated, service_role;', 'revoke all on function public.denetim_izi_maskeli_yaz() from public, anon, authenticated, service_role;\nrevoke all on function public.denetim_izi_yaz() from public;'), 'denetim_izi_yaz: revoke yazılmaz'],
    ['denetim_izi_yaz security definer düşer', (s) => s.replace('create or replace function public.denetim_izi_yaz()\nreturns trigger\nlanguage plpgsql\nsecurity definer\nset search_path = public, pg_temp', 'create or replace function public.denetim_izi_yaz()\nreturns trigger\nlanguage plpgsql\nset search_path = public, pg_temp'), 'denetim_izi_yaz: security definer'],
    ["maskeli search_path boşluğu düşer", (s) => s.replace("security definer\nset search_path = ''\nas $f$\ndeclare\n  v_eski jsonb;", "security definer\nas $f$\ndeclare\n  v_eski jsonb;"), "denetim_izi_maskeli_yaz: security definer ve set search_path"],
    ['maskeli gövde bir karakter değişir (özet uyuşmaz)', (s) => s.replace("raise exception 'denetim_izi_maskeli_yaz", "raise exception  'denetim_izi_maskeli_yaz"), 'denetim_izi_maskeli_yaz gövde md5'],
    ['denetim_izi_yaz gövdesi değişir (özet uyuşmaz)', (s) => s.replace("v_atla    text[] := array['updated_at'];", "v_atla    text[] := array['updated_at', 'created_at'];"), 'denetim_izi_yaz gövde md5'],
  ]
  for (const [ad, boz, beklenen] of SABOTAJLAR) {
    it(`SABOTAJ: ${ad} → kırmızı`, () => {
      const bozuk = boz(M3.sql)
      expect(bozuk, 'sabotaj metni değiştirmedi (desen eskidi)').not.toBe(M3.sql)
      const bulunan = ihlallerM3(M3.ad, bozuk)
      expect(bulunan.length, 'sabotaj metin kapısından TEMİZ geçti').toBeGreaterThan(0)
      expect(bulunan.join(' | '), 'sabotaj kırmızı verdi ama BEKLENEN sebepten değil').toContain(beklenen)
    })
  }

  it('SABOTAJ: dosya damgası 8 haneli → kırmızı', () => {
    expect(ihlallerM3('20261215_alt311_finans_denetim_gizle.sql', M3.sql).join(' | ')).toContain('14 hane')
  })
})
