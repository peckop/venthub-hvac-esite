// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-AUTH-DEFINER-ANON-1 — sipariş sayacı ve teklif yayımı istemci rollerinden doğrudan çağrılamaz.
 *
 * ⭐NİÇİN VAR (canlıda ölçüldü 2026-09-24): `generate_order_number()` SECURITY DEFINER ve gövdesinde
 * rol kontrolü yok; her çağrı günün sayacını kalıcı artırıyor, 9999'u aşınca RAISE ediyor. anon ya
 * da (üyeliği ücretsiz) authenticated rolüyle /rpc/generate_order_number'a 9999 istek = o gün kalan
 * tüm sipariş INSERT'leri düşer. `admin_publish_quote` üzerinde de anon EXECUTE açık kalmıştı:
 * Supabase varsayılan yetkileri anon'a DOĞRUDAN EXECUTE verir, `revoke ... from public` onu kaldırmaz.
 *
 * ⭐NİÇİN METİN KOLU: CI'da prod DB yok. Bu kapı migration zincirinin SON hâlini hesaplar ve kararın
 * geri kaçmasını engeller. Metin kolu her biçimi yakalayamaz; asıl kanıt merge sonrası canlıda
 * `has_function_privilege` ile ölçülür (migration dosyasının sonundaki doğrulama satırları).
 *
 * ⭐YENİDEN DOĞUM = AÇILMA: Supabase `ALTER DEFAULT PRIVILEGES` yeni doğan her public fonksiyona
 * anon/authenticated EXECUTE verir. Bu yüzden şunlar GRANT sayılır: DROP FUNCTION · `or replace`sız
 * CREATE · ad değiştirme (RENAME — sonraki CREATE OR REPLACE yeni fonksiyon doğurur; açığın
 * 2026-09-06'daki doğum şekli buydu: 20260906043551) · FARKLI imzalı CREATE OR REPLACE (yeni overload).
 * (plan-challenger + security-reviewer 2026-09-24 kör nokta listesi: a–h, her biri aşağıda bir vaka.)
 */
const KOK = process.cwd()
const MIG_DIZIN = path.join(KOK, 'supabase', 'migrations')

type Mig = { ad: string; sql: string }
type Olay = 'grant' | 'revoke' | 'yeniden-dogum' | 'dusur'

/** Yorumları siler, tırnaklı tanımlayıcıları açar, küçük harfe indirir, boşlukları tekler. */
function normalize(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/--[^\n]*/g, '')
    .replace(/"([a-z_][a-z0-9_]*)"/gi, '$1')
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

const TIP_ESI: Record<string, string> = {
  'timestamp with time zone': 'timestamptz',
  'character varying': 'varchar',
  integer: 'int',
  int4: 'int',
  boolean: 'bool',
}

/** "p_quote_id uuid, p_valid_until timestamp with time zone default now()" → ['uuid','timestamptz'] */
function argTipleri(args: string): string[] {
  if (args.trim() === '') return []
  return args.split(',').map((a) => {
    let s = a.replace(/\b(default|=)\b[\s\S]*$/, '').replace(/^\s*(in|out|inout|variadic)\s+/, '').trim()
    const kelimeler = s.split(' ')
    // Parametre adı varsa at: tek kelimelik tip listesinde adı olmayan argüman yalnız tiptir.
    if (kelimeler.length >= 2 && !TIP_ESI[s] && !/^(timestamp|character|double|time)\b/.test(s)) {
      s = kelimeler.slice(1).join(' ')
    }
    return TIP_ESI[s] ?? s
  })
}

const ad = (f: string) => `(?:public\\.)?${f}(?![a-z0-9_])`

/** Normalize edilmiş ifadeler (zincir × migration başına bir kez; iç içe aşırı yükleme sorguları yeniden hesaplamasın). */
const IFADE_ONBELLEK = new WeakMap<Mig, string[]>()
function ifadeler(m: Mig): string[] {
  let k = IFADE_ONBELLEK.get(m)
  if (!k) {
    k = normalize(m.sql).split(';')
    IFADE_ONBELLEK.set(m, k)
  }
  return k
}

/**
 * Bir fonksiyon × rol için zincir boyunca olayları sırayla toplar. `imza` = kanonik tip listesi.
 * İMZA DUYARLIDIR (STS-175): argüman listesi AÇIKÇA yazılmış grant/revoke/drop/rename yalnız o imzayı etkiler (başka aşırı yükleme sayılmaz;
 * Dosya 2 eski imzayı düşürünce yeni imzanın durumu kırılmaz). Argümansız yazım (parantezsiz / `all functions in schema`) eskisi gibi her imzayı etkiler.
 * Farklı imzalı CREATE: o aşırı yükleme zincirin sonunda kapalıysa (son olay revoke ya da düştü) yok sayılır, değilse YENİ AŞIRI YÜKLEME AÇIK sayılır (varsayılan ACL PUBLIC'e açıktır).
 */
function olaylar(zincir: Mig[], fonk: string, rol: string, imza: string[], derinlik = 0): Olay[] {
  const sonuc: Olay[] = []
  // Çağıranın yazdığı tip adları da kanonikleştirilir ('boolean' → 'bool'); yalnız ifade tarafı kanonik olsaydı eşleşme sessizce kaçardı.
  const imzaAnahtari = imza.map((t) => TIP_ESI[t] ?? t).join(',')
  const rolDes = new RegExp(`\\b(?:to|from) (?:[a-z_]+ ?, ?)*${rol}\\b`)
  const hedef = `(?:function|routine|procedure) ${ad(fonk)}`
  const grantDes = new RegExp(`\\bgrant (?:execute|all(?: privileges)?) on (?:${hedef}|all (?:functions|routines) in schema public)\\b`)
  const revokeDes = new RegExp(`\\brevoke (?:grant option for )?(?:execute|all(?: privileges)?) on ${hedef}`)
  const dropDes = new RegExp(`\\bdrop (?:function|routine) (?:if exists )?${ad(fonk)}`)
  const renameDes = new RegExp(`\\balter (?:function|routine) ${ad(fonk)}\\s*(?:\\([^)]*\\))? rename to`)
  const createDes = new RegExp(`\\bcreate (or replace )?function ${ad(fonk)}\\s*\\(([^)]*)\\)`)
  const argDes = new RegExp(`(?:function|routine|procedure) (?:if exists )?${ad(fonk)}\\s*\\(([^)]*)\\)`)
  /** Argüman listesi AÇIKÇA yazılmış ve bu imza DEĞİLSE: başka aşırı yükleme. */
  const baskaImza = (ifade: string): boolean => {
    const a = argDes.exec(ifade)
    return a !== null && argTipleri(a[1]).join(',') !== imzaAnahtari
  }
  for (const m of zincir) {
    for (const ifade of ifadeler(m)) {
      // ^ çapası YOK: DO bloğu içindeki `execute 'grant ...'` de ifade içinde yakalanır.
      if (grantDes.test(ifade) && rolDes.test(ifade)) {
        if (!baskaImza(ifade)) sonuc.push('grant')
      } else if (revokeDes.test(ifade) && rolDes.test(ifade)) {
        if (!baskaImza(ifade)) sonuc.push('revoke')
      } else if (dropDes.test(ifade) || renameDes.test(ifade)) {
        if (!baskaImza(ifade)) sonuc.push('dusur')
      } else {
        const c = createDes.exec(ifade)
        if (c) {
          if (argTipleri(c[2]).join(',') === imzaAnahtari) {
            // Düz CREATE ya da düşürülmüş imzanın yeniden yaratılması: yeni işlev, varsayılan ACL (PUBLIC'e açık).
            if (!c[1] || sonuc[sonuc.length - 1] === 'dusur') sonuc.push('yeniden-dogum')
          } else if (derinlik === 0) {
            const diger = olaylar(zincir, fonk, rol, argTipleri(c[2]), 1)
            // Yeni aşırı yükleme varsayılan ACL ile AÇIK doğar; bu rol için hiç kapatılmadıysa (revoke) ya da düşürülmediyse ad açık sayılır.
            // (Sonradan açılması o imzanın KENDİ kolunda okunur; başka imzanın durumunu bozmaz.)
            if (!diger.includes('revoke') && !diger.includes('dusur')) sonuc.push('yeniden-dogum')
          }
        }
      }
    }
  }
  return sonuc
}

function sonHalKapali(zincir: Mig[], fonk: string, rol: string, imza: string[]): boolean {
  const o = olaylar(zincir, fonk, rol, imza)
  // Düşürülmüş imza da kapalıdır (çağrılamaz); yeniden yaratılırsa 'yeniden-dogum' olayı onu ACIK yapar.
  const son = o[o.length - 1]
  return o.length > 0 && (son === 'revoke' || son === 'dusur')
}

/** Fonksiyonun son güvenlik kipi: CREATE gövdesindeki ya da sonradan ALTER FUNCTION ... SECURITY ile. */
function sonKip(zincir: Mig[], fonk: string): 'definer' | 'invoker' | null {
  let kip: 'definer' | 'invoker' | null = null
  const createDes = new RegExp(`\\bcreate (?:or replace )?function ${ad(fonk)}\\s*\\(`)
  const alterDes = new RegExp(`\\balter function ${ad(fonk)}\\s*(?:\\([^)]*\\))?[^;]*\\bsecurity (definer|invoker)\\b`)
  for (const m of zincir) {
    for (const ifade of normalize(m.sql).split(';')) {
      const a = alterDes.exec(ifade)
      if (a) kip = a[1] as 'definer' | 'invoker'
      else if (createDes.test(ifade)) {
        // Başlık gövdeden önce biter: `as $tag$` öncesinde SECURITY yazılmadıysa varsayılan INVOKER.
        const baslik = ifade.split(/\bas \$/)[0]
        kip = /\bsecurity definer\b/.test(baslik) ? 'definer' : 'invoker'
      }
    }
  }
  return kip
}

function gercekZincir(): Mig[] {
  return fs
    .readdirSync(MIG_DIZIN)
    .filter((a) => a.endsWith('.sql'))
    .sort()
    .map((ad) => ({ ad, sql: fs.readFileSync(path.join(MIG_DIZIN, ad), 'utf8') }))
}

const GON = 'generate_order_number'
const AYO = 'admin_publish_quote'
const AYO_IMZA = ['uuid', 'timestamptz', 'text']

describe('INV-AUTH-DEFINER-ANON-1 · sipariş sayacı ve teklif yayımı istemciden doğrudan çağrılamaz', () => {
  const zincir = gercekZincir()

  it('BOŞLUK MUHAFIZI — zincir gerçekten okunuyor (onarım migration\'ından bağımsız işaretler)', () => {
    expect(zincir.length, 'migration okunamadi').toBeGreaterThan(50)
    expect(sonKip(zincir, GON), 'generate_order_number tanimi bulunamadi — okuyucu kor').not.toBeNull()
    expect(olaylar(zincir, AYO, 'authenticated', AYO_IMZA).length, 'admin_publish_quote olayi yok — okuyucu kor').toBeGreaterThan(0)
    // set_order_number BURADA ARANMAZ: tanımı migration ZİNCİRİNDE yoktu (yalnız supabase/baselines
    // şema dökümlerinde vardı); zincire ilk kez bu kapının migration'ı yazıyor.
  })

  it('⭐generate_order_number: public, anon, authenticated için son hâl KAPALI', () => {
    for (const rol of ['public', 'anon', 'authenticated']) {
      expect(sonHalKapali(zincir, GON, rol, []), `generate_order_number ${rol} icin acik — gunluk sayac disaridan tuketilebilir`).toBe(true)
    }
  })

  it('⭐set_order_number SECURITY DEFINER — sayaç çağıranın yetkisine bağlı kalmaz', () => {
    expect(sonKip(zincir, 'set_order_number'), 'set_order_number INVOKER — REVOKE siparis INSERTini kirar').toBe('definer')
  })

  it('⭐admin_publish_quote: anon KAPALI, authenticated AÇIK (kabul kolu — yönetici ekranı bu yolu kullanır)', () => {
    expect(sonHalKapali(zincir, AYO, 'anon', AYO_IMZA), 'admin_publish_quote anon icin acik').toBe(true)
    expect(sonHalKapali(zincir, AYO, 'authenticated', AYO_IMZA), 'admin_publish_quote authenticated icin KAPANMIS — yonetici yayimlayamaz').toBe(false)
  })

  // REC-384 (2026-09-25): yayım bildiriminin iki DEFINER fonksiyonu aynı sınıftadır. Gönderim yardımcısı
  // Vault sırlarını okuyup dışarıya istek atar → hiçbir istemci rolü çağıramaz. Yeniden gönderim yalnız
  // yönetici içindir (gövde is_admin_user) → anon kapalı, authenticated açık (yönetici ekranı kolu).
  it('⭐_quote_published_enqueue: public, anon, authenticated için son hâl KAPALI', () => {
    for (const rol of ['public', 'anon', 'authenticated']) {
      expect(
        sonHalKapali(zincir, '_quote_published_enqueue', rol, ['uuid', 'boolean']),
        `_quote_published_enqueue ${rol} icin acik — istemci Vault sirriyla disari istek attirabilir`,
      ).toBe(true)
    }
  })

  // REC-412 Faz 0.5 (2026-09-29): fiyat günlüğünün özet tetik fonksiyonu SECURITY DEFINER'dır ve admin_audit_log'a
  // yazar. Yalnız tetik çağırır; hiçbir istemci rolü doğrudan çağıramamalı (yeni fonksiyona varsayılan EXECUTE verilir).
  it('⭐denetim_izi_fiyat_ozet: public, anon, authenticated için son hâl KAPALI', () => {
    expect(sonKip(zincir, 'denetim_izi_fiyat_ozet'), 'denetim_izi_fiyat_ozet tanimi zincirde yok — okuyucu kor').toBe('definer')
    for (const rol of ['public', 'anon', 'authenticated']) {
      expect(
        sonHalKapali(zincir, 'denetim_izi_fiyat_ozet', rol, []),
        `denetim_izi_fiyat_ozet ${rol} icin acik — istemci denetim tablosuna sahte ozet satiri yazdirabilir`,
      ).toBe(true)
    }
  })

  // REC-412 Faz 0.5b (çürütme B3): maliyet özet tetik fonksiyonu da SECURITY DEFINER; RPC'yi anon/PUBLIC çağıramaz.
  it('⭐denetim_izi_maliyet_ozet: public, anon, authenticated için son hâl KAPALI', () => {
    expect(sonKip(zincir, 'denetim_izi_maliyet_ozet'), 'denetim_izi_maliyet_ozet tanimi zincirde yok — okuyucu kor').toBe('definer')
    for (const rol of ['public', 'anon', 'authenticated']) {
      expect(
        sonHalKapali(zincir, 'denetim_izi_maliyet_ozet', rol, []),
        `denetim_izi_maliyet_ozet ${rol} icin acik — istemci denetim tablosuna sahte ozet satiri yazdirabilir`,
      ).toBe(true)
    }
  })

  it('⭐maliyet_yenile: public ve anon KAPALI, authenticated AÇIK (kapı fonksiyon içinde: is_admin_claim)', () => {
    for (const rol of ['public', 'anon']) {
      expect(sonHalKapali(zincir, 'maliyet_yenile', rol, ['jsonb']), `maliyet_yenile ${rol} icin acik`).toBe(true)
    }
    expect(
      sonHalKapali(zincir, 'maliyet_yenile', 'authenticated', ['jsonb']),
      'maliyet_yenile authenticated icin KAPANMIS — yonetici maliyet yenileyemez',
    ).toBe(false)
  })

  it('⭐admin_resend_quote_published: anon KAPALI, authenticated KAPALI (ALT-135: istemci çağıranı yok, yalnız service_role)', () => {
    expect(sonHalKapali(zincir, 'admin_resend_quote_published', 'anon', ['uuid']), 'admin_resend_quote_published anon icin acik').toBe(true)
    expect(
      sonHalKapali(zincir, 'admin_resend_quote_published', 'authenticated', ['uuid']),
      'admin_resend_quote_published authenticated icin ACIK — ALT-135 yalniz service_role birakti',
    ).toBe(true)
  })

  // ALT-245 M2 (karar 413): katalog_yukle ve katalog_onizle SECURITY DEFINER'dır ve katalog tablolarına tek yazma yoludur.
  // Supabase varsayılan yetkileri yeni fonksiyona anon dahil EXECUTE verir; `revoke ... from public` onu kaldırmaz, bu yüzden
  // anon AÇIKÇA kapatılır. Kapı fonksiyonun içindedir (katalog_yetki_coz: panel = yönetici + JWT kiracısı, servis kaynakları
  // yalnız service_role); bu arm yalnız dış yüzeyi sabitler. Dokuz iç fonksiyon hiçbir istemci rolüne açık değildir:
  // açılırsa doğrulama atlanarak (katalog_isle) ya da kiracı kapısı atlanarak (katalog_yetki_coz) doğrudan çağrılabilir.
  // admin_audit_log_cagiran_kapisi tetik fonksiyonudur (sahte atıf kapısı): EXECUTE yetkisi tetik kurulurken gerekir, ateşlenirken değil;
  // istemciye açık kalması fayda değil yüzey olurdu.
  describe('ALT-245 M2 · katalog yükleme kapısı', () => {
    const YUKLE_IMZA = ['uuid', 'text', 'jsonb', 'text', 'bool']
    const ONIZLE_IMZA = ['uuid', 'text', 'jsonb']
    const ICERIDEKILER: Array<[string, string[]]> = [
      ['katalog_isle', ['uuid', 'text', 'jsonb', 'text', 'bool']],
      ['katalog_yetki_coz', ['uuid', 'text']],
      ['katalog_satir_dogrula', ['text', 'jsonb', 'jsonb']],
      ['katalog_dogrulama_tetik', []],
      ['katalog_silme_engeli', []],
      ['katalog_tablo_kurali', ['text']],
      ['katalog_tablo_kurali', ['text', 'jsonb']], // ALT-434 M1: satıra bağlı aşırı yükleme, açıkça kapalı
      ['katalog_tablolar', []],
      ['katalog_ic_kolon', ['text', 'text']],
      ['admin_audit_log_cagiran_kapisi', []],
    ]

    it('BOŞLUK MUHAFIZI — katalog_yukle tanımı zincirde okunuyor', () => {
      expect(sonKip(zincir, 'katalog_yukle'), 'katalog_yukle tanimi zincirde yok — okuyucu kor').toBe('definer')
      expect(olaylar(zincir, 'katalog_yukle', 'authenticated', YUKLE_IMZA).length, 'katalog_yukle olayi yok — okuyucu kor').toBeGreaterThan(0)
    })

    it('⭐katalog_yukle: SECURITY DEFINER; public + anon KAPALI; authenticated + service_role AÇIK (kapı fonksiyon içinde)', () => {
      expect(sonKip(zincir, 'katalog_yukle')).toBe('definer')
      for (const rol of ['public', 'anon']) {
        expect(sonHalKapali(zincir, 'katalog_yukle', rol, YUKLE_IMZA), `katalog_yukle ${rol} icin ACIK — anonim katalog yazimi`).toBe(true)
      }
      for (const rol of ['authenticated', 'service_role']) {
        expect(sonHalKapali(zincir, 'katalog_yukle', rol, YUKLE_IMZA), `katalog_yukle ${rol} icin KAPANMIS — panel ya da paket yukleyemez`).toBe(false)
      }
    })

    it('⭐katalog_onizle: SECURITY DEFINER; public + anon KAPALI; authenticated + service_role AÇIK', () => {
      expect(sonKip(zincir, 'katalog_onizle')).toBe('definer')
      for (const rol of ['public', 'anon']) {
        expect(sonHalKapali(zincir, 'katalog_onizle', rol, ONIZLE_IMZA), `katalog_onizle ${rol} icin ACIK`).toBe(true)
      }
      for (const rol of ['authenticated', 'service_role']) {
        expect(sonHalKapali(zincir, 'katalog_onizle', rol, ONIZLE_IMZA), `katalog_onizle ${rol} icin KAPANMIS`).toBe(false)
      }
    })

    // KTL-402 PR-B: katalog_sahiplik_devret DEFINER'dır; kapı (katalog_yetki_coz = yalnız service_role) içeridedir; dış yüz yalnız service_role AÇIK.
    it('⭐katalog_sahiplik_devret: DEFINER; public + anon + authenticated KAPALI; service_role AÇIK', () => {
      const IMZA = ['uuid', 'text', 'text', 'text', 'text', 'text']
      expect(sonKip(zincir, 'katalog_sahiplik_devret'), 'katalog_sahiplik_devret tanimi zincirde yok ya da DEFINER degil').toBe('definer')
      for (const rol of ['public', 'anon', 'authenticated']) {
        expect(sonHalKapali(zincir, 'katalog_sahiplik_devret', rol, IMZA), `katalog_sahiplik_devret ${rol} icin ACIK`).toBe(true)
      }
      expect(sonHalKapali(zincir, 'katalog_sahiplik_devret', 'service_role', IMZA), 'katalog_sahiplik_devret service_role icin KAPANMIS').toBe(false)
    })

    // ALT-435 M2: panel ürün yazma sarmalayıcıları DEFINER'dır; kapı (katalog_yetki_coz) içeridedir, dış yüz public + anon KAPALI.
    it('⭐katalog_urun_ekle / katalog_urun_guncelle: DEFINER; public + anon + service_role KAPALI; authenticated AÇIK', () => {
      const M2: Array<[string, string[]]> = [
        ['katalog_urun_ekle', ['uuid', 'jsonb']],
        ['katalog_urun_guncelle', ['uuid', 'uuid', 'jsonb', 'text']],
      ]
      for (const [fonk, imza] of M2) {
        expect(sonKip(zincir, fonk), `${fonk} tanimi zincirde yok ya da DEFINER degil`).toBe('definer')
        for (const rol of ['public', 'anon', 'service_role']) {
          expect(sonHalKapali(zincir, fonk, rol, imza), `${fonk} ${rol} icin ACIK — panel yazimi`).toBe(true)
        }
        expect(sonHalKapali(zincir, fonk, 'authenticated', imza), `${fonk} authenticated icin KAPANMIS`).toBe(false)
      }
    })

    // URN-409: yeni seri açan işlev; kapı içeride (katalog_yetki_coz), dış yüz public + anon + service_role KAPALI.
    it('⭐katalog_seri_ekle: DEFINER; public + anon + service_role KAPALI; authenticated AÇIK', () => {
      const imza = ['uuid', 'uuid', 'uuid', 'text', 'text', 'uuid', 'text']
      expect(sonKip(zincir, 'katalog_seri_ekle'), 'katalog_seri_ekle tanimi zincirde yok ya da DEFINER degil').toBe('definer')
      for (const rol of ['public', 'anon', 'service_role']) {
        expect(sonHalKapali(zincir, 'katalog_seri_ekle', rol, imza), `katalog_seri_ekle ${rol} icin ACIK — panel yazimi`).toBe(true)
      }
      expect(sonHalKapali(zincir, 'katalog_seri_ekle', 'authenticated', imza), 'katalog_seri_ekle authenticated icin KAPANMIS').toBe(false)
    })

    it('⭐iç fonksiyonlar: public, anon, authenticated, service_role için son hâl KAPALI', () => {
      for (const [fonk, imza] of ICERIDEKILER) {
        expect(olaylar(zincir, fonk, 'anon', imza).length, `${fonk} tanimi zincirde yok — okuyucu kor`).toBeGreaterThan(0)
        for (const rol of ['public', 'anon', 'authenticated', 'service_role']) {
          expect(sonHalKapali(zincir, fonk, rol, imza), `${fonk} ${rol} icin ACIK — dogrulama ya da kiracı kapisi atlanabilir`).toBe(true)
        }
      }
    })

    it('⭐denetim tetiği katalog_dogrulama_tetik SECURITY DEFINER; katalog_isle ve yardımcılar INVOKER (çağıranın yetkisi taşınmaz)', () => {
      expect(sonKip(zincir, 'katalog_dogrulama_tetik')).toBe('definer')
      for (const fonk of ['katalog_isle', 'katalog_yetki_coz', 'katalog_satir_dogrula', 'katalog_silme_engeli', 'katalog_tablo_kurali', 'admin_audit_log_cagiran_kapisi']) {
        expect(sonKip(zincir, fonk), `${fonk} DEFINER olmamali — yalniz dis yuzey ve dogrulama tetigi DEFINER`).toBe('invoker')
      }
    })

    it('⭐denetim_izi_yaz: M2 gövdeyi değiştirdi ama anon/authenticated/public kapalı KALDI (ALT-135 kararı geri açılmadı)', () => {
      for (const rol of ['public', 'anon', 'authenticated']) {
        expect(sonHalKapali(zincir, 'denetim_izi_yaz', rol, []), `denetim_izi_yaz ${rol} icin ACIK`).toBe(true)
      }
    })
  })

  // REC-168 (Ç6, plan-challenger 2026-09-29): bu kapı yalnız "kapalı OLMALI" olanları sınıyordu. Ters yön de bir
  // sözleşmedir: anon'a KASITLI açık kalanlar, ileride "anon EXECUTE'u kapat" turunda yanlışlıkla kapatılırsa
  // mağaza SESSİZCE hiç açılamaz (satis_kipi_oku: fail-closed → daima KAPALI) ya da eski adresler 404'e düşer.
  // Üçü de anon EXECUTE'a SAHİP olmalı; her biri salt okuma ya da tek amaçlı yazma (`submit_contact_message`).
  describe('ANON AÇIK KALMALI — kasıtlı anon-DEFINER kabul kolu', () => {
    it('⭐satis_kipi_oku: SECURITY DEFINER ve anon + authenticated AÇIK (vitrin bu yoldan okur)', () => {
      expect(sonKip(zincir, 'satis_kipi_oku'), 'satis_kipi_oku tanimi zincirde yok — okuyucu kor').toBe('definer')
      for (const rol of ['anon', 'authenticated']) {
        expect(
          sonHalKapali(zincir, 'satis_kipi_oku', rol, []),
          `satis_kipi_oku ${rol} icin KAPANMIS — vitrin satis kipini okuyamaz, magaza sessizce hic acilamaz`,
        ).toBe(false)
      }
      expect(sonHalKapali(zincir, 'satis_kipi_oku', 'public', []), 'satis_kipi_oku PUBLIC icin acik — hedefli grant yerine herkese acilmis').toBe(true)
    })

    it('⭐url_takma_ad_coz: anon AÇIK (eski adresler 301 alır)', () => {
      expect(
        sonHalKapali(zincir, 'url_takma_ad_coz', 'anon', ['text', 'text', 'text']),
        'url_takma_ad_coz anon icin KAPANMIS — eski adresler yonlendirilemez',
      ).toBe(false)
    })

    // ALT-37e (karar 310, 2026-10-07): eski adres haritası üreteci `url_takma_adlari` tablosunu anon anahtarla,
    // tabloyu AÇMADAN okuyabilsin diye eklenen yalnız-okuma liste işlevi. url_takma_ad_coz ile AYNI sınıf ve aynı
    // sıkılık: DEFINER, anon + authenticated + service_role AÇIK, PUBLIC KAPALI (hedefli grant). Gövdenin kiracı
    // süzgeci, yazma içermemesi, sabit search_path ve tablonun kapalı kalışı `url-takma-adlari-listele.test.ts`'tedir.
    // Kapanırsa harita üretilemez (11 Ekim yönlendirmesi), açık PUBLIC ise kimlik doğrulaması bile gerekmez hâle gelir.
    it('⭐url_takma_adlari_listele: SECURITY DEFINER, anon + authenticated + service_role AÇIK, PUBLIC KAPALI', () => {
      expect(sonKip(zincir, 'url_takma_adlari_listele'), 'url_takma_adlari_listele tanimi zincirde yok — okuyucu kor').toBe('definer')
      for (const rol of ['anon', 'authenticated', 'service_role']) {
        expect(
          sonHalKapali(zincir, 'url_takma_adlari_listele', rol, []),
          `url_takma_adlari_listele ${rol} icin KAPANMIS — eski adres haritasi uretilemez (11 Ekim yonlendirmesi)`,
        ).toBe(false)
      }
      expect(
        sonHalKapali(zincir, 'url_takma_adlari_listele', 'public', []),
        'url_takma_adlari_listele PUBLIC icin acik — hedefli grant yerine herkese acilmis',
      ).toBe(true)
    })

    // ALT-276 ERP-0: müşteri-yüzü iletişim/talep formunun tek yazma kapısı (form-submission-standard §6). Kapanırsa eski sitenin
    // LeadModal ve ContactPage formları ile yeni sitenin iletişim formu SESSİZCE ölür (her gönderim "gönderilemedi"); bu kol
    // yorumda sayılıyordu ama sınanmıyordu (plan-challenger 12 Aralık 2026). Hız sınırı ve uzunluk denetimi gövdededir.
    it('⭐submit_contact_message: SECURITY DEFINER, anon + authenticated AÇIK, PUBLIC KAPALI', () => {
      const IMZA = ['text', 'text', 'text', 'text', 'text', 'text', 'text', 'text', 'bool']
      expect(sonKip(zincir, 'submit_contact_message'), 'submit_contact_message tanimi zincirde yok — okuyucu kor').toBe('definer')
      for (const rol of ['anon', 'authenticated']) {
        expect(
          sonHalKapali(zincir, 'submit_contact_message', rol, IMZA),
          `submit_contact_message ${rol} icin KAPANMIS — iletisim formlari sessizce olur`,
        ).toBe(false)
      }
      expect(
        sonHalKapali(zincir, 'submit_contact_message', 'public', IMZA),
        'submit_contact_message PUBLIC icin acik — hedefli grant yerine herkese acilmis',
      ).toBe(true)
    })
  })

  // ALT-276 ERP-1a (14 Aralık 2026): ERP yetki karar yardımcıları ve kayıt kodu sayacı. Yeni fonksiyona varsayılan ACL anon dahil EXECUTE
  // verir; migration açıkça kapatır. Dört istemci fonksiyonu YALNIZ authenticated'a açıktır (politikalar ve arayüz çağırır: erp_kiracim,
  // erp_yetki_k, erp_eylem_k, erp_yetkilerim); anon'a ve PUBLIC'e KAPALI. Üçü hiçbir istemci rolüne açık değildir: erp_sayac_al
  // (her çağrı sayacı kalıcı artırır: authenticated açılırsa kod aralığı tüketilir, aynı sınıf generate_order_number açığı) ve iki iç
  // yardımcı (erp_yetki_ic karar noktası, erp_alan_modul_mu). ERP-1a'da tetik fonksiyonu YOK (kod tetikleri ERP-1b'de gelir ve o PR
  // bu listeye eklenir). Gövde ve ACL ayrıntısı erp1a-yetki-ayar.test.ts'tedir; bu kollar yalnız zincirin SON hâlini sabitler.
  describe('ALT-276 ERP-1a · ERP karar yardımcıları ve sayaç', () => {
    const ISTEMCIYE_ACIK: Array<[string, string[]]> = [
      ['erp_kiracim', []],
      ['erp_yetki_k', ['text', 'text']],
      ['erp_eylem_k', ['text']],
      ['erp_yetkilerim', []],
    ]
    const HICBIRINE_ACIK_DEGIL: Array<[string, string[], 'definer' | 'invoker']> = [
      ['erp_sayac_al', ['uuid', 'text'], 'definer'],
      ['erp_yetki_ic', ['text', 'text'], 'definer'],
      ['erp_alan_modul_mu', ['text', 'text'], 'invoker'],
    ]

    it('BOŞLUK MUHAFIZI — yedi fonksiyonun tanımı zincirde okunuyor', () => {
      for (const [fonk, imza] of [...ISTEMCIYE_ACIK, ...HICBIRINE_ACIK_DEGIL.map(([f, i]): [string, string[]] => [f, i])]) {
        expect(sonKip(zincir, fonk), `${fonk} tanimi zincirde yok — okuyucu kor`).not.toBeNull()
        expect(olaylar(zincir, fonk, 'anon', imza).length, `${fonk} icin revoke/grant olayi yok — okuyucu kor`).toBeGreaterThan(0)
      }
    })

    it('⭐erp_kiracim, erp_yetki_k, erp_eylem_k, erp_yetkilerim: SECURITY DEFINER; public + anon KAPALI; authenticated AÇIK', () => {
      for (const [fonk, imza] of ISTEMCIYE_ACIK) {
        expect(sonKip(zincir, fonk), `${fonk} DEFINER degil`).toBe('definer')
        for (const rol of ['public', 'anon']) {
          expect(sonHalKapali(zincir, fonk, rol, imza), `${fonk} ${rol} icin ACIK — ziyaretci yetki kararini cagirabilir`).toBe(true)
        }
        expect(sonHalKapali(zincir, fonk, 'authenticated', imza), `${fonk} authenticated icin KAPANMIS — politikalar ve arayuz bozulur`).toBe(false)
      }
    })

    it('⭐erp_sayac_al ve iç yardımcılar: public, anon, authenticated, service_role için son hâl KAPALI', () => {
      for (const [fonk, imza, kip] of HICBIRINE_ACIK_DEGIL) {
        expect(sonKip(zincir, fonk), `${fonk} guvenlik kipi beklenenden farkli`).toBe(kip)
        for (const rol of ['public', 'anon', 'authenticated', 'service_role']) {
          expect(sonHalKapali(zincir, fonk, rol, imza), `${fonk} ${rol} icin ACIK — sayac tuketilebilir ya da karar noktasi dogrudan cagrilabilir`).toBe(true)
        }
      }
    })
  })

  // STS-154 (29 Aralık 2026): teklif sorumlusu atama işlevi. Yalnız authenticated'a açıktır; kapı İÇİNDEDİR (erp_kiracim + erp_yetki_alan_k('teklif','degistir'): admin, super_admin, sales ve
  // teklif alanında degistir olan firma rolü geçer; oturumsuz, müşteri ve teklif alanı yetkisiz roller 42501). anon ve PUBLIC kapalı. Gövde ve tablo davranışı teklif-sorumlu-migration.test.ts ve teklif-sorumlu-pg.test.ts'tedir.
  describe('STS-154 · teklif sorumlusu atama işlevi', () => {
    const IMZA = ['uuid', 'uuid']

    it('BOŞLUK MUHAFIZI — quote_sorumlu_ata tanımı zincirde okunuyor', () => {
      expect(sonKip(zincir, 'quote_sorumlu_ata'), 'quote_sorumlu_ata tanimi zincirde yok — okuyucu kor').not.toBeNull()
      expect(olaylar(zincir, 'quote_sorumlu_ata', 'anon', IMZA).length, 'quote_sorumlu_ata icin revoke/grant olayi yok — okuyucu kor').toBeGreaterThan(0)
    })

    it('⭐quote_sorumlu_ata: SECURITY DEFINER; public + anon KAPALI; authenticated AÇIK (kapı fonksiyon içinde: ERP teklif alanı degistir, canlı profil)', () => {
      expect(sonKip(zincir, 'quote_sorumlu_ata'), 'quote_sorumlu_ata DEFINER degil').toBe('definer')
      for (const rol of ['public', 'anon', 'service_role']) {
        expect(sonHalKapali(zincir, 'quote_sorumlu_ata', rol, IMZA), `quote_sorumlu_ata ${rol} icin ACIK — ziyaretci sorumlu atayabilir`).toBe(true)
      }
      expect(sonHalKapali(zincir, 'quote_sorumlu_ata', 'authenticated', IMZA), 'quote_sorumlu_ata authenticated icin KAPANMIS — panel atama yapamaz').toBe(false)
    })
  })

  // STS-166 (30 Aralık 2026): teklifler toplu silme işlevi. Yalnız authenticated'a açıktır; kapı İÇİNDEDİR (erp_kiracim + erp_yetki_alan_k('teklif','sil'): admin, super_admin ve teklif alanında
  // sil işaretli firma rolü geçer; oturumsuz, müşteri, sales ve öteki roller 42501). anon, PUBLIC ve service_role kapalı. Gövde davranışı teklif-toplu-sil-pg.test.ts'tedir.
  describe('STS-166 · teklif toplu silme işlevi', () => {
    const IMZA = ['uuid[]']

    it('BOŞLUK MUHAFIZI — quote_toplu_sil tanımı zincirde okunuyor', () => {
      expect(sonKip(zincir, 'quote_toplu_sil'), 'quote_toplu_sil tanimi zincirde yok — okuyucu kor').not.toBeNull()
      expect(olaylar(zincir, 'quote_toplu_sil', 'anon', IMZA).length, 'quote_toplu_sil icin revoke/grant olayi yok — okuyucu kor').toBeGreaterThan(0)
    })

    it('⭐quote_toplu_sil: SECURITY DEFINER; public + anon + service_role KAPALI; authenticated AÇIK (kapı fonksiyon içinde: ERP teklif alanı sil, canlı profil)', () => {
      expect(sonKip(zincir, 'quote_toplu_sil'), 'quote_toplu_sil DEFINER degil').toBe('definer')
      for (const rol of ['public', 'anon', 'service_role']) {
        expect(sonHalKapali(zincir, 'quote_toplu_sil', rol, IMZA), `quote_toplu_sil ${rol} icin ACIK — ziyaretci teklif silebilir`).toBe(true)
      }
      expect(sonHalKapali(zincir, 'quote_toplu_sil', 'authenticated', IMZA), 'quote_toplu_sil authenticated icin KAPANMIS — panel silemez').toBe(false)
    })
  })

  // STS-130 (30 Aralık 2026): panelden elle teklif taslağı açma işlevi. Yalnız authenticated'a açıktır; kapı İÇİNDEDİR (erp_kiracim + erp_yetki_alan_k('teklif','ekle'): admin, super_admin, sales ve
  // teklif alanında ekle işaretli firma rolü geçer; oturumsuz, müşteri ve öteki roller 42501). anon, PUBLIC ve service_role kapalı. Gövde davranışı teklif-manual-taslak-pg.test.ts'tedir.
  describe('STS-130 · elle teklif taslağı işlevi', () => {
    const IMZA = ['jsonb', 'jsonb']

    it('BOŞLUK MUHAFIZI — quote_manual_taslak_olustur tanımı zincirde okunuyor', () => {
      expect(sonKip(zincir, 'quote_manual_taslak_olustur'), 'quote_manual_taslak_olustur tanimi zincirde yok — okuyucu kor').not.toBeNull()
      expect(olaylar(zincir, 'quote_manual_taslak_olustur', 'anon', IMZA).length, 'quote_manual_taslak_olustur icin revoke/grant olayi yok — okuyucu kor').toBeGreaterThan(0)
    })

    it('⭐quote_manual_taslak_olustur: SECURITY DEFINER; public + anon + service_role KAPALI; authenticated AÇIK (kapı fonksiyon içinde: ERP teklif alanı ekle, canlı profil)', () => {
      expect(sonKip(zincir, 'quote_manual_taslak_olustur'), 'quote_manual_taslak_olustur DEFINER degil').toBe('definer')
      for (const rol of ['public', 'anon', 'service_role']) {
        expect(sonHalKapali(zincir, 'quote_manual_taslak_olustur', rol, IMZA), `quote_manual_taslak_olustur ${rol} icin ACIK — ziyaretci teklif acabilir`).toBe(true)
      }
      expect(sonHalKapali(zincir, 'quote_manual_taslak_olustur', 'authenticated', IMZA), 'quote_manual_taslak_olustur authenticated icin KAPANMIS — panel taslak acamaz').toBe(false)
    })
  })

  // STS-169 (31 Aralık 2026): "+ yeni cari" işlevi (cari + isteğe bağlı yetkili tek işlemde). Yalnız authenticated'a açıktır; kapı İÇİNDEDİR (erp_kiracim + erp_yetki_k('cari','ekle'), canlı profil;
  // cari paketi olmayan kiracı, depo, müşteri ve oturumsuz 42501). anon, PUBLIC ve service_role kapalı. Gövde davranışı teklif-cari-baglama-pg.test.ts'tedir.
  describe('STS-169 · cari + yetkili tek işlemde oluşturma işlevi', () => {
    const IMZA = ['jsonb', 'jsonb']

    it('BOŞLUK MUHAFIZI — cari_yetkili_ile_olustur tanımı zincirde okunuyor', () => {
      expect(sonKip(zincir, 'cari_yetkili_ile_olustur'), 'cari_yetkili_ile_olustur tanimi zincirde yok — okuyucu kor').not.toBeNull()
      expect(olaylar(zincir, 'cari_yetkili_ile_olustur', 'anon', IMZA).length, 'cari_yetkili_ile_olustur icin revoke/grant olayi yok — okuyucu kor').toBeGreaterThan(0)
    })

    it('⭐cari_yetkili_ile_olustur: SECURITY DEFINER; public + anon + service_role KAPALI; authenticated AÇIK (kapı fonksiyon içinde: ERP cari ekle, canlı profil)', () => {
      expect(sonKip(zincir, 'cari_yetkili_ile_olustur'), 'cari_yetkili_ile_olustur DEFINER degil').toBe('definer')
      for (const rol of ['public', 'anon', 'service_role']) {
        expect(sonHalKapali(zincir, 'cari_yetkili_ile_olustur', rol, IMZA), `cari_yetkili_ile_olustur ${rol} icin ACIK — ziyaretci cari acabilir`).toBe(true)
      }
      expect(sonHalKapali(zincir, 'cari_yetkili_ile_olustur', 'authenticated', IMZA), 'cari_yetkili_ile_olustur authenticated icin KAPANMIS — panel cari acamaz').toBe(false)
    })
  })

  // STS-175 (1 Ocak 2027, Dosya 1a): elle teklif taslağının YENİ üç parametreli aşırı yüklemesi ve "taslağı güncelle" işlevi yalnız authenticated'a açıktır (kapı içeride: erp_yetki_alan_k ekle / degistir, canlı profil);
  // üç iç doğrulayıcı HİÇBİR istemci rolüne açık değildir (açılırsa kiracı ve yetki kapısı olmadan cari/ürün varlığı sorgulanır). Eski iki parametreli imza yukarıdaki STS-130 kolunda sabit kalır.
  // Gövde ve ACL davranışı teklif-taslak-guncelle-pg.test.ts'tedir (gerçek Postgres: has_function_privilege, PUBLIC dahil).
  describe('STS-175 · elle teklif taslağı: üç parametreli aşırı yükleme, güncelleme işlevi, iç doğrulayıcılar', () => {
    const ACIK: Array<[string, string[]]> = [
      ['quote_manual_taslak_guncelle', ['uuid', 'jsonb', 'jsonb', 'timestamptz', 'uuid']],
    ]
    const KAPALI: Array<[string, string[]]> = [
      ['quote_manual_baslik_dogrula', ['jsonb', 'uuid', 'uuid', 'text', 'bool']],
      ['quote_manual_kalem_dogrula', ['jsonb', 'uuid', 'text']],
      ['quote_manual_tarih_coz', ['jsonb', 'text', 'text']],
      ['quote_items_baslik_surumu', []],
    ]

    it('BOŞLUK MUHAFIZI — yeni işlevlerin tanımı ve revoke olayı zincirde okunuyor', () => {
      for (const [f, imza] of [...ACIK, ...KAPALI]) {
        expect(sonKip(zincir, f), `${f} tanimi zincirde yok — okuyucu kor`).not.toBeNull()
        expect(olaylar(zincir, f, 'anon', imza).length, `${f} icin revoke/grant olayi yok — okuyucu kor`).toBeGreaterThan(0)
      }
    })

    it('⭐quote_manual_taslak_guncelle: SECURITY DEFINER; public + anon + service_role KAPALI; authenticated AÇIK (kapı içeride: ERP teklif alanı degistir, canlı profil)', () => {
      const imza = ['uuid', 'jsonb', 'jsonb', 'timestamptz', 'uuid']
      expect(sonKip(zincir, 'quote_manual_taslak_guncelle'), 'quote_manual_taslak_guncelle DEFINER degil').toBe('definer')
      for (const rol of ['public', 'anon', 'service_role']) {
        expect(sonHalKapali(zincir, 'quote_manual_taslak_guncelle', rol, imza), `quote_manual_taslak_guncelle ${rol} icin ACIK — ziyaretci teklif degistirebilir`).toBe(true)
      }
      expect(sonHalKapali(zincir, 'quote_manual_taslak_guncelle', 'authenticated', imza), 'quote_manual_taslak_guncelle authenticated icin KAPANMIS — panel taslak guncelleyemez').toBe(false)
    })

    it('⭐quote_manual_taslak_olustur (üç parametreli yeni imza): public + anon + service_role KAPALI; authenticated AÇIK; iki parametreli eski imza kolu bozulmaz', () => {
      const imza = ['jsonb', 'jsonb', 'uuid']
      const eski = ['jsonb', 'jsonb']
      // Olaylar İMZA DUYARLIDIR: yeni imzanın revoke/grant olayları yeni imzada, eski imzanınkiler eski imzada okunur (ikisi birbirinin olayını saymaz).
      for (const rol of ['public', 'anon', 'service_role']) {
        expect(sonHalKapali(zincir, 'quote_manual_taslak_olustur', rol, imza), `yeni imza ${rol} icin ACIK`).toBe(true)
      }
      expect(sonHalKapali(zincir, 'quote_manual_taslak_olustur', 'authenticated', imza), 'yeni imza authenticated icin KAPALI').toBe(false)
      // Eski imza kolu (STS-130) yeni aşırı yükleme eklendikten sonra da geçerli: anon için son olay revoke, authenticated için grant.
      expect(sonHalKapali(zincir, 'quote_manual_taslak_olustur', 'anon', eski)).toBe(true)
      expect(sonHalKapali(zincir, 'quote_manual_taslak_olustur', 'authenticated', eski)).toBe(false)
      // Yeni imzanın kendi olayları var (eski imzanın olayı ödünç alınmıyor).
      expect(olaylar(zincir, 'quote_manual_taslak_olustur', 'authenticated', imza).length).toBeGreaterThan(0)
    })

    it('AŞIRI YÜKLEME İMZA AYRIMI: eski imza düşürülünce yeni imzanın durumu kırılmaz; yeni imza açılırsa yakalanır; kapatılmamış yeni aşırı yükleme AÇIK sayılır', () => {
      const f = 'ornek_asiri_yukleme'
      const eskiImza = ['jsonb', 'jsonb']
      const yeniImza = ['jsonb', 'jsonb', 'uuid']
      const taban: Mig[] = [
        { ad: '1.sql', sql: `create or replace function public.${f}(p_a jsonb, p_b jsonb) returns uuid language sql security definer as $$ select null::uuid $$; revoke all on function public.${f}(jsonb, jsonb) from public, anon, service_role; grant execute on function public.${f}(jsonb, jsonb) to authenticated;` },
        { ad: '2.sql', sql: `create or replace function public.${f}(p_a jsonb, p_b jsonb, p_c uuid) returns uuid language sql security definer as $$ select null::uuid $$; revoke all on function public.${f}(jsonb, jsonb, uuid) from public, anon, service_role; grant execute on function public.${f}(jsonb, jsonb, uuid) to authenticated;` },
      ]
      // Taban: iki imza da kendi kolunda kapalı/açık doğru okunur.
      for (const imza of [eskiImza, yeniImza]) {
        for (const rol of ['public', 'anon', 'service_role']) expect(sonHalKapali(taban, f, rol, imza), `${imza.length} arguman ${rol}`).toBe(true)
        expect(sonHalKapali(taban, f, 'authenticated', imza)).toBe(false)
      }
      // Dosya 2: eski imza düşer → yeni imzanın durumu DEĞİŞMEZ (gereksiz kırmızı yok); eski imza kapalı (yok) sayılır.
      const dusur = [...taban, { ad: '3.sql', sql: `drop function public.${f}(jsonb, jsonb);` }]
      for (const rol of ['public', 'anon', 'service_role']) {
        expect(sonHalKapali(dusur, f, rol, yeniImza), `eski imza dusunce yeni imza ${rol}`).toBe(true)
        expect(sonHalKapali(dusur, f, rol, eskiImza), `dusen eski imza ${rol}`).toBe(true)
      }
      expect(sonHalKapali(dusur, f, 'authenticated', yeniImza)).toBe(false)
      // Yeni imzayı anon'a açan grant YALNIZ yeni imzayı açar; eski imza kapalı kalır (eski imzanın olayı yeni imzaya sayılmaz, tersi de).
      const ac = [...taban, { ad: '3.sql', sql: `grant execute on function public.${f}(jsonb, jsonb, uuid) to anon;` }]
      expect(sonHalKapali(ac, f, 'anon', yeniImza)).toBe(false)
      expect(sonHalKapali(ac, f, 'anon', eskiImza)).toBe(true)
      // Eski imzayı anon'a açmak yeni imzayı açmaz.
      const acEski = [...taban, { ad: '3.sql', sql: `grant execute on function public.${f}(jsonb, jsonb) to anon;` }]
      expect(sonHalKapali(acEski, f, 'anon', eskiImza)).toBe(false)
      expect(sonHalKapali(acEski, f, 'anon', yeniImza)).toBe(true)
      // Düşürülen imzanın yeniden yaratılması (varsayılan ACL: PUBLIC'e açık) yakalanır.
      const yenidenDogum = [...dusur, { ad: '4.sql', sql: `create or replace function public.${f}(p_a jsonb, p_b jsonb) returns uuid language sql as $$ select null::uuid $$;` }]
      expect(sonHalKapali(yenidenDogum, f, 'anon', eskiImza)).toBe(false)
      // Kapatılmamış yeni aşırı yükleme (revoke yok) kapalı imzayı da AÇIK gösterir (ad aynı, varsayılan ACL açık).
      const kapatilmamis = [...taban, { ad: '3.sql', sql: `create or replace function public.${f}(p_a uuid) returns uuid language sql as $$ select null::uuid $$;` }]
      expect(sonHalKapali(kapatilmamis, f, 'anon', yeniImza)).toBe(false)
      expect(sonHalKapali(kapatilmamis, f, 'anon', eskiImza)).toBe(false)
    })

    it('⭐iç doğrulayıcılar (baslik, kalem, tarih): public, anon, authenticated, service_role için son hâl KAPALI', () => {
      for (const [f, imza] of KAPALI) {
        for (const rol of ['public', 'anon', 'authenticated', 'service_role']) {
          expect(sonHalKapali(zincir, f, rol, imza), `${f} ${rol} icin ACIK — istemci kiraci/yetki kapisi olmadan dogrulayiciyi cagirabilir`).toBe(true)
        }
      }
      expect(sonKip(zincir, 'quote_manual_baslik_dogrula')).toBe('definer')
      expect(sonKip(zincir, 'quote_manual_kalem_dogrula')).toBe('definer')
    })
  })

  // ALT-307 ERP-1b (15 Aralık 2026): cari, yer ve proje şeması. On iki istemci RPC'si YALNIZ authenticated'a açıktır (finans, banka ve teminat tabloları
  // sıfır grant'lidir: tek yol bu DEFINER fonksiyonlardır; kapı her birinin içindedir: kiracı, sonra cari.onayla ya da muhasebe.gor). Dokuzu hiçbir istemci
  // rolüne açık değildir: yedi tetik/yardımcı fonksiyon (tetik fonksiyonuna EXECUTE tetik kurulurken gerekir, ateşlenirken değil; açık kalması yüzey olurdu),
  // maskeli denetim yazıcısı (açılırsa istemci denetim tablosuna sahte satır yazdırır) ve erp_kvkk_temizle (yalnız anonymize_user_personal_data içinden
  // çağrılır; açılırsa istemci başka bir kullanıcıya bağlı cari kayıtların kullanıcı bağını koparabilir). service_role'ün kapalılığı da migration'ın açık kararıdır (kiracı oturumsuz çözülmez).
  // Gövde ve ACL ayrıntısı erp1b-cari-proje.test.ts ve gölge betiğindedir (scripts/db/checks/erp1b_cari_proje.sql, K10); bu kollar yalnız zincirin SON hâlini sabitler.
  describe('ALT-307 ERP-1b · cari RPC yüzeyi ve tetik fonksiyonları', () => {
    const ISTEMCIYE_ACIK: Array<[string, string[]]> = [
      ['cari_finans_oku', ['uuid[]']],
      ['cari_finans_liste', ['int', 'text']],
      ['cari_finans_yaz', ['uuid', 'timestamptz', 'int', 'text', 'numeric', 'bool', 'text', 'text', 'text']],
      ['cari_blokaj_mi', ['uuid']],
      ['cari_risk_ozet_oku', ['uuid[]']],
      ['cari_kimlik_oku', ['uuid[]']],
      ['cari_banka_oku', ['uuid']],
      ['cari_banka_yaz', ['uuid', 'uuid', 'timestamptz', 'text', 'text', 'text', 'text', 'bool']],
      ['cari_banka_sil', ['uuid']],
      ['cari_teminat_oku', ['uuid']],
      ['cari_teminat_yaz', ['uuid', 'uuid', 'timestamptz', 'text', 'numeric', 'text', 'date', 'text']],
      ['cari_teminat_sil', ['uuid']],
    ]
    const HICBIRINE_ACIK_DEGIL: Array<[string, string[], 'definer' | 'invoker']> = [
      ['erp_maske_ilk4_son4', ['text'], 'invoker'],
      ['erp_maske_son4', ['text'], 'invoker'],
      ['erp_kod_tetigi', [], 'definer'],
      ['erp_agac_dongu_kapisi', [], 'definer'],
      ['erp_proje_durum_tetigi', [], 'definer'],
      ['erp_kullanici_kiraci_kapisi', [], 'definer'],
      ['erp_cari_finans_tohumu', [], 'definer'],
      ['denetim_izi_maskeli_yaz', [], 'definer'],
      ['erp_kvkk_temizle', ['uuid', 'bool'], 'definer'],
    ]

    it('BOŞLUK MUHAFIZI — yirmi bir fonksiyonun tanımı zincirde okunuyor', () => {
      const hepsi = [...ISTEMCIYE_ACIK, ...HICBIRINE_ACIK_DEGIL.map(([f, i]): [string, string[]] => [f, i])]
      expect(hepsi).toHaveLength(21)
      for (const [fonk, imza] of hepsi) {
        expect(sonKip(zincir, fonk), `${fonk} tanimi zincirde yok — okuyucu kor`).not.toBeNull()
        expect(olaylar(zincir, fonk, 'anon', imza).length, `${fonk} icin revoke/grant olayi yok — okuyucu kor`).toBeGreaterThan(0)
      }
    })

    it('⭐on iki cari RPC: SECURITY DEFINER; public, anon ve service_role KAPALI; authenticated AÇIK', () => {
      for (const [fonk, imza] of ISTEMCIYE_ACIK) {
        expect(sonKip(zincir, fonk), `${fonk} DEFINER degil`).toBe('definer')
        for (const rol of ['public', 'anon', 'service_role']) {
          expect(sonHalKapali(zincir, fonk, rol, imza), `${fonk} ${rol} icin ACIK — finans, banka ya da teminat verisi kapi disinda okunabilir`).toBe(true)
        }
        expect(sonHalKapali(zincir, fonk, 'authenticated', imza), `${fonk} authenticated icin KAPANMIS — cari ekrani bozulur`).toBe(false)
      }
    })

    it('⭐tetik fonksiyonları, maske yardımcıları, maskeli denetim yazıcısı ve erp_kvkk_temizle: public, anon, authenticated, service_role için son hâl KAPALI', () => {
      for (const [fonk, imza, kip] of HICBIRINE_ACIK_DEGIL) {
        expect(sonKip(zincir, fonk), `${fonk} guvenlik kipi beklenenden farkli`).toBe(kip)
        for (const rol of ['public', 'anon', 'authenticated', 'service_role']) {
          expect(sonHalKapali(zincir, fonk, rol, imza), `${fonk} ${rol} icin ACIK — istemci tetik/yardimci/temizlik fonksiyonunu dogrudan cagirabilir`).toBe(true)
        }
      }
    })

    it('⭐denetim_izi_yaz: ALT-311 gövdeyi değiştirdi (yalnız bilinmeyen bağımsız değişken 22023) ve anon/authenticated/public kapalı KALDI (ACL create or replace ile korunur, maskeli yazıcı ayrı fonksiyon)', () => {
      for (const rol of ['public', 'anon', 'authenticated']) {
        expect(sonHalKapali(zincir, 'denetim_izi_yaz', rol, []), `denetim_izi_yaz ${rol} icin ACIK`).toBe(true)
      }
    })

    it('cari_finans_yaz: farklı imzalı CREATE OR REPLACE (yeni overload) yetkiyi AÇAR; aynı imzalı korur', () => {
      const imza = ISTEMCIYE_ACIK[2]?.[1] ?? []
      const t: Mig[] = [
        { ad: '1.sql', sql: 'revoke all on function public.cari_finans_yaz(uuid, timestamptz, integer, text, numeric, boolean, text, text, text) from public, anon, authenticated, service_role;' },
        { ad: '2.sql', sql: 'create or replace function public.cari_finans_yaz(p_cari_id uuid, p_beklenen timestamptz, p_vade_gun integer, p_odeme text, p_risk_limiti numeric, p_blokaj boolean, p_blokaj_neden text, p_muhasebe_kodu text, p_tevkifat text) returns void language sql security definer as $f$ select 1 $f$;' },
      ]
      expect(sonHalKapali(t, 'cari_finans_yaz', 'anon', imza)).toBe(true)
      const yeniOverload = [...t, { ad: '3.sql', sql: 'create or replace function public.cari_finans_yaz(p_cari_id uuid) returns void language sql security definer as $f$ select 1 $f$;' }]
      expect(sonHalKapali(yeniOverload, 'cari_finans_yaz', 'anon', imza)).toBe(false)
    })
  })

  // ALT-313 P3 (16 Aralık 2026): katalog tazeleme kuyruğu. Dört fonksiyonun HEPSİ SECURITY DEFINER ve hiçbir istemci rolüne açık değildir:
  // tetik fonksiyonu (kuyruğa yazan; EXECUTE tetik kurulurken gerekir, ateşlenirken değil), boşaltıcı (pg_cron çağırır; açılırsa istemci kuyruğu
  // zamansız boşaltıp Vault sırrıyla imzalı istek attırır), durum işlevi (kuyruk içeriğini ve Vault varlığını gösterir) ve yeniden silahlandırma
  // (kalıcı hatalı satırları sıfırlar). service_role da kapalıdır: cron işi postgres rolüyle koşar, hiçbir uygulama yolu bunları çağırmaz.
  // Gövde ve ACL ayrıntısı katalog-tazeleme-kuyrugu-pg.test.ts'tedir (gerçek Postgres, `acl` kolu); bu kollar yalnız zincirin SON hâlini sabitler.
  describe('ALT-313 P3 · katalog tazeleme kuyruğu', () => {
    const HICBIRINE_ACIK_DEGIL: Array<[string, string[], 'definer' | 'invoker']> = [
      ['katalog_tazeleme_kuyrukla', [], 'definer'],
      ['katalog_tazeleme_bosalt', [], 'definer'],
      ['katalog_tazeleme_durum', [], 'definer'],
      ['katalog_tazeleme_yeniden_silahlandir', [], 'definer'],
    ]

    it('BOŞLUK MUHAFIZI — dört fonksiyonun tanımı zincirde okunuyor', () => {
      expect(HICBIRINE_ACIK_DEGIL).toHaveLength(4)
      for (const [fonk, imza] of HICBIRINE_ACIK_DEGIL) {
        expect(sonKip(zincir, fonk), `${fonk} tanimi zincirde yok — okuyucu kor`).not.toBeNull()
        expect(olaylar(zincir, fonk, 'anon', imza).length, `${fonk} icin revoke/grant olayi yok — okuyucu kor`).toBeGreaterThan(0)
      }
    })

    it('⭐dört fonksiyon: SECURITY DEFINER; public, anon, authenticated, service_role için son hâl KAPALI', () => {
      for (const [fonk, imza, kip] of HICBIRINE_ACIK_DEGIL) {
        expect(sonKip(zincir, fonk), `${fonk} guvenlik kipi beklenenden farkli`).toBe(kip)
        for (const rol of ['public', 'anon', 'authenticated', 'service_role']) {
          expect(sonHalKapali(zincir, fonk, rol, imza), `${fonk} ${rol} icin ACIK — istemci kuyrugu bosaltabilir, durumu okuyabilir ya da kalici hatalari sifirlayabilir`).toBe(true)
        }
      }
    })
  })

  // STS-48 (22 Aralık 2026): siteden gelen talebin saklama imhası ve yönetici silmesi. İki fonksiyon SECURITY DEFINER'dır ve kişisel veri
  // taşıyan satis_talep'i siler: açık kalırsa istemci herhangi bir kiracının talep kayıtlarını (ya da süresi dolmamış veriyi imha ettirerek
  // kanıtı) yok edebilir. EXECUTE YALNIZ service_role'dedir (pg_cron postgres rolüyle koşar, Edge ve yönetici betiği service_role ile çağırır);
  // public, anon, authenticated KAPALI. ALT-313 bloğundan farkı: service_role AÇIK (çağıran var). Gövde ayrıntısı sts48-satis-talep-imha.test.ts'te
  // (metin) ve sts48-satis-talep-imha-pg.test.ts'tedir (gerçek Postgres, has_function_privilege); bu kollar zincirin SON hâlini sabitler.
  describe('STS-48 · satis_talep imha ve iletişimle silme', () => {
    const SADECE_SERVICE_ROLE: Array<[string, string[], 'definer' | 'invoker']> = [
      ['satis_talep_imha', ['int', 'int', 'numeric'], 'definer'],
      ['satis_talep_sil_iletisim', ['uuid', 'text', 'text', 'bool', 'int', 'uuid', 'uuid'], 'definer'],
    ]

    it('BOŞLUK MUHAFIZI — iki fonksiyonun tanımı ve yetki olayları zincirde okunuyor', () => {
      expect(SADECE_SERVICE_ROLE).toHaveLength(2)
      for (const [fonk, imza] of SADECE_SERVICE_ROLE) {
        expect(sonKip(zincir, fonk), `${fonk} tanimi zincirde yok — okuyucu kor`).not.toBeNull()
        expect(olaylar(zincir, fonk, 'anon', imza).length, `${fonk} icin revoke/grant olayi yok — okuyucu kor`).toBeGreaterThan(0)
        expect(olaylar(zincir, fonk, 'service_role', imza).length, `${fonk} icin service_role grant olayi yok — okuyucu kor`).toBeGreaterThan(0)
      }
    })

    it('⭐iki fonksiyon: SECURITY DEFINER; public, anon, authenticated için son hâl KAPALI; service_role AÇIK', () => {
      for (const [fonk, imza, kip] of SADECE_SERVICE_ROLE) {
        expect(sonKip(zincir, fonk), `${fonk} guvenlik kipi beklenenden farkli`).toBe(kip)
        for (const rol of ['public', 'anon', 'authenticated']) {
          expect(sonHalKapali(zincir, fonk, rol, imza), `${fonk} ${rol} icin ACIK — istemci kisisel veri iceren talep kayitlarini sildirebilir`).toBe(true)
        }
        expect(sonHalKapali(zincir, fonk, 'service_role', imza), `${fonk} service_role icin KAPANMIS — imha cron'u ve yonetici silmesi calismaz`).toBe(false)
      }
    })
  })

  // STS-61: hesapsız teklif kabulü. Dört işlev yalnız service_role çağırır (public, anon, authenticated KAPALI; service_role son olay GRANT);
  // iç yardımcılar, sabitler ve tetik fonksiyonları dört role de KAPALI. Gövde ve ACL ayrıntısı sts61-teklif-kabul-pg.test.ts'tedir (gerçek Postgres,
  // `acl` senaryosu ve REVOKE sabotajı); bu kollar yalnız zincirin SON hâlini sabitler.
  describe('STS-61 · hesapsız teklif kabulü', () => {
    const SERVICE_ROLE_ACIK: Array<[string, string[]]> = [
      ['teklif_kabul_belirtec_ver', ['uuid', 'uuid', 'text', 'timestamptz']],
      ['teklif_kabul_kod_ver', ['uuid', 'text', 'text', 'text', 'text']],
      ['teklif_kabul_eylem_kaydet', ['uuid', 'text', 'text', 'text', 'inet', 'int', 'numeric', 'text', 'text', 'jsonb', 'text', 'text', 'text']],
      ['teklif_kabul_kaniti_maskele', ['uuid', 'uuid', 'text', 'uuid']],
    ]
    const HICBIRINE_ACIK_DEGIL: Array<[string, string[]]> = [
      ['teklif_kabul_sinir', ['text']],
      ['teklif_suresi_doldu', ['timestamptz']],
      ['teklif_kabul_kaniti_degismez', []],
      ['teklif_kabul_kod_kontrol', ['uuid', 'text', 'text']],
      ['enforce_quote_status_transition', []],
    ]

    it('BOŞLUK MUHAFIZI — dokuz fonksiyonun tanımı ve ACL olayları zincirde okunuyor', () => {
      for (const [fonk, imza] of [...SERVICE_ROLE_ACIK, ...HICBIRINE_ACIK_DEGIL]) {
        expect(sonKip(zincir, fonk), `${fonk} tanimi zincirde yok — okuyucu kor`).not.toBeNull()
        expect(olaylar(zincir, fonk, 'anon', imza).length, `${fonk} icin revoke/grant olayi yok — okuyucu kor`).toBeGreaterThan(0)
      }
    })

    it('⭐dört işlev: SECURITY DEFINER; public, anon, authenticated için son hâl KAPALI; service_role için AÇIK (son olay GRANT)', () => {
      for (const [fonk, imza] of SERVICE_ROLE_ACIK) {
        expect(sonKip(zincir, fonk), `${fonk} DEFINER degil`).toBe('definer')
        for (const rol of ['public', 'anon', 'authenticated']) {
          expect(sonHalKapali(zincir, fonk, rol, imza), `${fonk} ${rol} icin ACIK — hesapsiz kabul kapisi istemciden cagrilabilir`).toBe(true)
        }
        const o = olaylar(zincir, fonk, 'service_role', imza)
        expect(o[o.length - 1], `${fonk} service_role icin son olay grant degil`).toBe('grant')
      }
    })

    it('⭐iç yardımcılar ve tetik fonksiyonları: public, anon, authenticated, service_role için son hâl KAPALI', () => {
      for (const [fonk, imza] of HICBIRINE_ACIK_DEGIL) {
        for (const rol of ['public', 'anon', 'authenticated', 'service_role']) {
          expect(sonHalKapali(zincir, fonk, rol, imza), `${fonk} ${rol} icin ACIK`).toBe(true)
        }
      }
      expect(sonKip(zincir, 'enforce_quote_status_transition'), 'kanit tablosunu okuyan kapi DEFINER olmali').toBe('definer')
    })
  })

  // ALT-392 (24 Aralık 2026): Hesabım "Gönderdiğim talepler". hesap_taleplerim() SECURITY DEFINER ve parametresizdir: kimlik YALNIZ auth.uid()'dir.
  // Yeni fonksiyona varsayılan ACL anon dahil EXECUTE verir; migration anon ve PUBLIC'i AÇIKÇA kapatır, authenticated'a AÇIKÇA verir.
  // anon açılırsa ziyaretçi RPC'yi çağırabilir (kimlik NULL olduğundan satır dönmez, ama yüzey gereksiz açılır); authenticated kapanırsa Hesabım sekmesi sessizce
  // "okunamadı" der. Gövde, kolon listesi ve davranış `hesap-talepler.test.ts` (metin) ve `hesap-talepler-pg.test.ts` (gerçek Postgres) içindedir.
  describe('ALT-392 · hesap_taleplerim (Hesabım talepleri)', () => {
    it('BOŞLUK MUHAFIZI — tanım ve yetki olayları zincirde okunuyor', () => {
      expect(sonKip(zincir, 'hesap_taleplerim'), 'hesap_taleplerim tanimi zincirde yok — okuyucu kor').toBe('definer')
      expect(olaylar(zincir, 'hesap_taleplerim', 'anon', []).length, 'hesap_taleplerim icin revoke/grant olayi yok — okuyucu kor').toBeGreaterThan(0)
    })

    it('⭐hesap_taleplerim: SECURITY DEFINER; public + anon KAPALI; authenticated AÇIK (Hesabım sekmesi bu yolu kullanır)', () => {
      for (const rol of ['public', 'anon']) {
        expect(sonHalKapali(zincir, 'hesap_taleplerim', rol, []), `hesap_taleplerim ${rol} icin ACIK — ziyaretci talep RPC'sini cagirabilir`).toBe(true)
      }
      expect(sonHalKapali(zincir, 'hesap_taleplerim', 'authenticated', []), 'hesap_taleplerim authenticated icin KAPANMIS — Hesabim Gonderdigim talepler sekmesi okunamaz').toBe(false)
    })
  })

  // ALT-399 (24 Aralık 2026): Hesabım iletişim izinleri. riza_ver / riza_geri_al / riza_durumum SECURITY DEFINER'dır ve kimlik YALNIZ auth.uid()'dir.
  // Yeni fonksiyona varsayılan ACL anon dahil EXECUTE verir; migration anon ve PUBLIC'i AÇIKÇA kapatır, authenticated'a AÇIKÇA verir. anon açılırsa ziyaretçi rıza
  // defterine yazma yolunu çağırabilir; authenticated kapanırsa Hesabım izinleri bölümü sessizce "okunamadı" der. Gövde ve davranış `kullanici-riza.test.ts`
  // (metin) ve `kullanici-riza-pg.test.ts` (gerçek Postgres) içindedir.
  describe('ALT-399 · riza_ver / riza_geri_al / riza_durumum (Hesabım iletişim izinleri)', () => {
    const RIZA_ISLEVLERI: ReadonlyArray<readonly [string, string[]]> = [
      ['riza_ver', ['text', 'text', 'text', 'text']],
      ['riza_geri_al', ['text']],
      ['riza_durumum', []],
    ]

    it('BOŞLUK MUHAFIZI — tanım ve yetki olayları zincirde okunuyor', () => {
      for (const [ad, imza] of RIZA_ISLEVLERI) {
        expect(sonKip(zincir, ad), `${ad} tanimi zincirde yok — okuyucu kor`).toBe('definer')
        expect(olaylar(zincir, ad, 'anon', imza).length, `${ad} icin revoke/grant olayi yok — okuyucu kor`).toBeGreaterThan(0)
      }
    })

    it('⭐riza işlevleri: SECURITY DEFINER; public + anon KAPALI; authenticated AÇIK (Hesabım izinleri bu yolu kullanır)', () => {
      for (const [ad, imza] of RIZA_ISLEVLERI) {
        for (const rol of ['public', 'anon']) {
          expect(sonHalKapali(zincir, ad, rol, imza), `${ad} ${rol} icin ACIK — ziyaretci riza defterine ulasabilir`).toBe(true)
        }
        expect(sonHalKapali(zincir, ad, 'authenticated', imza), `${ad} authenticated icin KAPANMIS — Hesabim iletisim izinleri calismaz`).toBe(false)
      }
    })
  })

  describe('AYIRT EDİCİLİK — değerlendirici her geri kaçışı reddediyor', () => {
    const taban: Mig[] = [
      { ad: '1.sql', sql: `create function public.${GON}() returns text language sql security definer as $$ select 'x' $$;` },
      { ad: '2.sql', sql: `revoke execute on function public.${GON}() from public, anon, authenticated;` },
    ]
    const ekle = (sql: string): Mig[] => [...taban, { ad: '3.sql', sql }]

    it('taban kapalı (vakaların anlamlı olması için ön koşul)', () => {
      for (const rol of ['public', 'anon', 'authenticated']) expect(sonHalKapali(taban, GON, rol, [])).toBe(true)
    })

    it('düz GRANT', () => {
      expect(sonHalKapali(ekle(`grant execute on function public.${GON}() to anon, authenticated;`), GON, 'anon', [])).toBe(false)
    })

    it('a · RENAME + CREATE OR REPLACE (2026-09-06 deseni)', () => {
      const bozuk = ekle(
        `alter function public.${GON}() rename to ${GON}_eski; create or replace function public.${GON}() returns text language sql security definer as $$ select 'y' $$;`,
      )
      expect(sonHalKapali(bozuk, GON, 'anon', [])).toBe(false)
    })

    it('b · farklı imzalı CREATE OR REPLACE (yeni overload)', () => {
      const bozuk = ekle(`create or replace function public.${GON}(p_gun date) returns text language sql as $$ select 'y' $$;`)
      expect(sonHalKapali(bozuk, GON, 'anon', [])).toBe(false)
    })

    it('aynı imzalı CREATE OR REPLACE yetkiyi KORUR (yanlış alarm yok)', () => {
      const iyi = ekle(`create or replace function public.${GON}() returns text language sql security definer as $$ select 'z' $$;`)
      expect(sonHalKapali(iyi, GON, 'anon', [])).toBe(true)
    })

    it('c · ALTER FUNCTION ... SECURITY INVOKER tetiği geri çevirir', () => {
      const t: Mig[] = [
        { ad: '1.sql', sql: 'create or replace function public.set_order_number() returns trigger language plpgsql security definer set search_path = public as $f$ begin return new; end; $f$;' },
      ]
      expect(sonKip(t, 'set_order_number')).toBe('definer')
      expect(sonKip([...t, { ad: '2.sql', sql: 'alter function public.set_order_number() security invoker;' }], 'set_order_number')).toBe('invoker')
      expect(sonKip([...t, { ad: '2.sql', sql: 'create or replace function public.set_order_number() returns trigger language plpgsql as $f$ begin return new; end; $f$;' }], 'set_order_number')).toBe('invoker')
    })

    it('d · GRANT ... ON ALL FUNCTIONS IN SCHEMA public', () => {
      expect(sonHalKapali(ekle('grant execute on all functions in schema public to anon;'), GON, 'anon', [])).toBe(false)
    })

    it('e · pg_dump biçimi (tırnaklı adlar)', () => {
      expect(sonHalKapali(ekle(`GRANT ALL ON FUNCTION "public"."${GON}"() TO "anon";`), GON, 'anon', [])).toBe(false)
    })

    it('f · GRANT ALL PRIVILEGES', () => {
      expect(sonHalKapali(ekle(`grant all privileges on function public.${GON}() to authenticated;`), GON, 'authenticated', [])).toBe(false)
    })

    it('g · parantezsiz yazım', () => {
      expect(sonHalKapali(ekle(`grant execute on function public.${GON} to anon;`), GON, 'anon', [])).toBe(false)
    })

    it('h · DO bloğu içinde dinamik GRANT', () => {
      expect(sonHalKapali(ekle(`do $$ begin execute 'grant execute on function public.${GON}() to anon'; end $$;`), GON, 'anon', [])).toBe(false)
    })

    it('DROP + CREATE', () => {
      expect(sonHalKapali(ekle(`drop function public.${GON}(); create or replace function public.${GON}() returns text language sql as $$ select 'y' $$;`), GON, 'anon', [])).toBe(false)
    })

    it('yorumdaki GRANT sayılmaz; benzer adlı başka fonksiyon sayılmaz', () => {
      expect(sonHalKapali(ekle(`-- grant execute on function public.${GON}() to anon;`), GON, 'anon', [])).toBe(true)
      expect(sonHalKapali(ekle(`grant execute on function public.${GON}_saat_tabanli() to anon;`), GON, 'anon', [])).toBe(true)
    })

    it('başka rolün GRANT\'ı bu rolü açmaz (anon ≠ authenticated)', () => {
      expect(sonHalKapali(ekle(`grant execute on function public.${GON}() to authenticated;`), GON, 'anon', [])).toBe(true)
    })

    // ALT-276 ERP-1a: sayaç fonksiyonunun authenticated'a açılması (REVOKE sonrası GRANT) ve yeniden doğumu bu kapıda kırmızıdır.
    it('erp_sayac_al: authenticated GRANT ve DROP+CREATE yetkiyi açar; aynı imzalı CREATE OR REPLACE korur', () => {
      const imza = ['uuid', 'text']
      const t: Mig[] = [
        { ad: '1.sql', sql: 'create or replace function public.erp_sayac_al(p_tenant_id uuid, p_tur text) returns integer language plpgsql security definer as $f$ begin return 1; end $f$;' },
        { ad: '2.sql', sql: 'revoke all on function public.erp_sayac_al(uuid, text) from public, anon, authenticated, service_role;' },
      ]
      for (const rol of ['public', 'anon', 'authenticated', 'service_role']) expect(sonHalKapali(t, 'erp_sayac_al', rol, imza)).toBe(true)
      const ac = [...t, { ad: '3.sql', sql: 'grant execute on function public.erp_sayac_al(uuid, text) to authenticated;' }]
      expect(sonHalKapali(ac, 'erp_sayac_al', 'authenticated', imza)).toBe(false)
      const yenidenDogum = [...t, { ad: '3.sql', sql: 'drop function public.erp_sayac_al(uuid, text); create function public.erp_sayac_al(p_tenant_id uuid, p_tur text) returns integer language sql as $f$ select 1 $f$;' }]
      expect(sonHalKapali(yenidenDogum, 'erp_sayac_al', 'authenticated', imza)).toBe(false)
      const ayniImza = [...t, { ad: '3.sql', sql: 'create or replace function public.erp_sayac_al(p_tenant_id uuid, p_tur text) returns integer language plpgsql security definer as $f$ begin return 2; end $f$;' }]
      expect(sonHalKapali(ayniImza, 'erp_sayac_al', 'authenticated', imza)).toBe(true)
    })

    it('admin_publish_quote imza eşlemesi: gerçek imzalı CREATE OR REPLACE yetkiyi korur', () => {
      const z: Mig[] = [
        { ad: '1.sql', sql: `revoke execute on function public.${AYO}(uuid, timestamptz, text) from anon;` },
        { ad: '2.sql', sql: `create or replace function public.${AYO}(p_quote_id uuid, p_valid_until timestamptz, p_currency text) returns void language plpgsql security definer as $$ begin end $$;` },
      ]
      expect(sonHalKapali(z, AYO, 'anon', AYO_IMZA)).toBe(true)
    })
  })
})
