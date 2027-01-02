// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-ALT173-1 — restrictive politikası olan tabloların İZİN LİSTESİ (ALT-173; plan docs/plans/erp-1-sema-plani-2026-12-14.md §5 ve §8 2.12,
 * docs/plans/yeni-site-ortak-temel-2026-12-10.md satır 494).
 *
 * ⭐NİÇİN VAR: "yalnız SECURITY DEFINER'ın yazdığı tablo" kalıbı (sayaç, kuyruk, deftere benzer): istemci rollerinin yazma yolu OLMAMALI.
 * Yalnız grant'i almak yetmez; ileride biri o tabloya izin veren bir politika ya da grant eklese bile istemci yazamasın diye ek olarak
 * RESTRICTIVE yasak politikası konur (ALT-135, ERP-0). Bu bekçi iki yönde ölçer:
 *   1. Migration zincirinin SON hâlinde restrictive politikası olan her tablo İZİN LİSTESİNDE olmalı. Yeni bir restrictive politika
 *      sessizce girmez: yazan, tabloyu ve sınıfını bilinçle listeye ekler (yanlış yerde kullanılan restrictive politika, mevcut
 *      permissive politikaları sessizce ölü yapar). Listeden bir tablo da sessizce düşemez (korumanın kalktığı görünür olur).
 *   2. Listedeki her tabloda, beklenen komutlar restrictive politikayla örtülü olmalı ve 'yasak' sınıfında politika ifadesi
 *      yalnız `(false)` olmalı (using ve with check), anon ve authenticated'ı kapsamalı.
 * Genel kural: tablo adı ezberlenmez, zincir taranır; erp_sayac (ERP-1a) bu listeye ilk kez bu kapıyla girer.
 *
 * KAPSAMADIĞI (adıyla): politikanın DAVRANIŞI (istemci gerçekten reddediliyor mu) gölge betiğinde ölçülür (scripts/db/checks/erp1a_yetki.sql);
 * `DO` bloğu içinde dinamik üretilen politikalar (metin kolu görmez; zincirde böyle bir kullanım yoktu, 14 Aralık 2026 taraması);
 * DEFINER'ın yazdığı ama restrictive politikası HİÇ olmayan tablo (listeye girmediği için görünmez: DEFINER'ın hangi tabloya yazdığı
 * metinden güvenle çıkarılamaz, katalog M1 tabloları gibi grant'siz tablolar da bu sınıfa girerdi).
 *
 * Mevcut tabloya özel testler (erp0-iletisim-formu.test.ts, alt135-definer-yetki.test.ts) korunur; bu kapı onların GENEL üst kümesidir.
 */
const KOK = process.cwd()
const MIG_DIZIN = path.join(KOK, 'supabase', 'migrations')

type Mig = { ad: string; sql: string }

const gercekZincir = (): Mig[] =>
  fs
    .readdirSync(MIG_DIZIN)
    .filter((a) => a.endsWith('.sql'))
    .sort()
    .map((ad) => ({ ad, sql: fs.readFileSync(path.join(MIG_DIZIN, ad), 'utf8') }))

/** Yorumsuz, tırnaklı sade tanımlayıcılar açık, küçük harf, tek boşluk. */
function sade(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/--[^\n]*/g, '')
    .replace(/"([a-z_][a-z0-9_]*)"/gi, '$1')
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

type Politika = { ad: string; tur: 'permissive' | 'restrictive'; komut: string; roller: string[]; metin: string }

const OLUSTUR = /^\s*create policy ("[^"]+"|\S+) on (?:public\.)?(\S+?)(?: as (permissive|restrictive))?(?: for (all|select|insert|update|delete))?(?: to ([a-z_, ]+?))?(?= using| with check|$)/
const SIL = /^\s*drop policy (?:if exists )?("[^"]+"|\S+) on (?:public\.)?(\S+)\s*$/
const TABLO_SIL = /^\s*drop table (?:if exists )?(.+)$/

/** Zincirin SON politika durumu: tablo → politika adı → politika. create/drop policy ve drop table sırayla işlenir. */
function sonDurum(zincir: Mig[]): Map<string, Map<string, Politika>> {
  const durum = new Map<string, Map<string, Politika>>()
  for (const m of zincir) {
    for (const st of sade(m.sql).split(';')) {
      const c = OLUSTUR.exec(st)
      if (c) {
        const tablo = c[2] ?? ''
        const politikalar = durum.get(tablo) ?? new Map<string, Politika>()
        politikalar.set(c[1] ?? '', {
          ad: c[1] ?? '',
          tur: (c[3] as 'permissive' | 'restrictive' | undefined) ?? 'permissive',
          komut: c[4] ?? 'all',
          roller: (c[5] ?? 'public').split(',').map((r) => r.trim()),
          metin: st,
        })
        durum.set(tablo, politikalar)
        continue
      }
      const s = SIL.exec(st)
      if (s) {
        durum.get(s[2] ?? '')?.delete(s[1] ?? '')
        continue
      }
      const t = TABLO_SIL.exec(st)
      if (t) {
        for (const ad of (t[1] ?? '').replace(/\b(cascade|restrict)\b/g, '').split(',')) durum.delete(ad.trim().replace(/^public\./, ''))
      }
    }
  }
  return durum
}

type Sinif = 'yasak' | 'kosullu'
type Izin = { sinif: Sinif; komutlar: string[]; neden: string }

/**
 * İZİN LİSTESİ. Bir tabloyu buraya eklemek bilinçli karardır: sınıfı ve komutları yazılır.
 *  · yasak   : istemciye (anon, authenticated) yazma kapalı; politika ifadesi yalnız (false).
 *  · kosullu : istemci yazabilir ama belirli satırlarda yazamaz (ifade koşullu); false olması gerekmez.
 */
const IZIN_LISTESI: Record<string, Izin> = {
  contact_messages: { sinif: 'yasak', komutlar: ['insert', 'delete'], neden: 'ERP-0 (ALT-173): yazma yalnız submit_contact_message (DEFINER). UPDATE bilerek yasaklanmadı (ileride mesaj durumu akışı).' },
  satis_talep: { sinif: 'yasak', komutlar: ['insert', 'update', 'delete'], neden: 'STS-46: siteden gelen talep yalnız uçtan (service_role) yazılır; istemci yazamaz, okuma yetkisi erp_yetki_alan_k(teklif, gor) ile.' },
  satis_talep_imha_gunlugu: { sinif: 'yasak', komutlar: ['insert', 'update', 'delete'], neden: 'STS-48: imha koşum özeti yalnız satis_talep_imha (DEFINER) ve service_role yazar; istemci yazamaz, okuma kendi kiracısı ve erp_yetki_alan_k(teklif, gor) ile.' },
  satis_talep_silme_gunlugu: { sinif: 'yasak', komutlar: ['insert', 'update', 'delete'], neden: 'STS-48: yönetici silme izi (kiracı, sayı, tür; kişisel veri yok) yalnız satis_talep_sil_iletisim (DEFINER) yazar; istemci yazamaz, okuma kendi kiracısı ve erp_yetki_alan_k(teklif, gor) ile.' },
  order_number_counters: { sinif: 'yasak', komutlar: ['all'], neden: 'ALT-135: sipariş sayacı yalnız DEFINER yazar.' },
  quote_number_counters: { sinif: 'yasak', komutlar: ['all'], neden: 'ALT-135: teklif sayacı yalnız DEFINER yazar.' },
  iade_numara_sayaclari: { sinif: 'yasak', komutlar: ['all'], neden: 'ALT-458: iade numarası sayacı yalnız DEFINER tetik yazar.' },
  search_reindex_queue: { sinif: 'yasak', komutlar: ['all'], neden: 'ALT-135: arama yeniden dizinleme kuyruğu yalnız tetik/DEFINER yazar.' },
  url_takma_adlari: { sinif: 'yasak', komutlar: ['all'], neden: 'ALT-135: eski adres tablosuna erişim yalnız url_takma_ad_coz/url_takma_adlari_listele (DEFINER).' },
  _migration_ledger: { sinif: 'yasak', komutlar: ['all'], neden: 'ALT-135: migration defteri istemciden yazılamaz.' },
  erp_sayac: { sinif: 'yasak', komutlar: ['all'], neden: 'ERP-1a (ALT-276): kayıt kodu sayacı yalnız erp_sayac_al (DEFINER) yazar.' },
  cari_finans: { sinif: 'yasak', komutlar: ['all'], neden: 'ERP-1b (ALT-307): finans özeti (vade, risk limiti, blokaj, tevkifat) yalnız cari_finans_oku/cari_finans_yaz (DEFINER) ile okunur ve yazılır.' },
  cari_banka: { sinif: 'yasak', komutlar: ['all'], neden: 'ERP-1b (ALT-307): IBAN yalnız cari_banka_oku/cari_banka_yaz (DEFINER) ile okunur ve yazılır; denetim satırında maskelenir.' },
  cari_teminat: { sinif: 'yasak', komutlar: ['all'], neden: 'ERP-1b (ALT-307): teminat (çek, senet, ipotek) yalnız cari_teminat_oku/cari_teminat_yaz (DEFINER) ile okunur ve yazılır.' },
  site_settings: { sinif: 'kosullu', komutlar: ['insert', 'update'], neden: 'REC-168: satis_kipi satırını authenticated yazamaz (yalnız service_role).' },
}

/** Verilen zincir ve listeyle ihlaller (boş = sağlam). */
function ihlaller(zincir: Mig[], liste: Record<string, Izin> = IZIN_LISTESI): string[] {
  const durum = sonDurum(zincir)
  const h: string[] = []
  const kisitli = new Map<string, Politika[]>()
  for (const [tablo, politikalar] of durum) {
    const r = [...politikalar.values()].filter((p) => p.tur === 'restrictive')
    if (r.length > 0) kisitli.set(tablo, r)
  }

  for (const tablo of kisitli.keys()) {
    if (!(tablo in liste)) h.push(`${tablo}: restrictive politikası var ama İZİN LİSTESİNDE yok (bilinçle sınıfı ve komutları yazarak ekle)`)
  }
  for (const [tablo, izin] of Object.entries(liste)) {
    const r = kisitli.get(tablo)
    if (!r) {
      h.push(`${tablo}: listede ama restrictive politikası YOK (koruma kalkmış)`)
      continue
    }
    for (const komut of izin.komutlar) {
      if (!r.some((p) => p.komut === komut || p.komut === 'all')) h.push(`${tablo}: ${komut} komutu restrictive politikayla örtülü değil`)
    }
    for (const p of r) {
      if (!p.roller.includes('authenticated')) h.push(`${tablo}.${p.ad}: restrictive politika authenticated'ı kapsamıyor`)
      if (izin.sinif === 'yasak') {
        if (!p.roller.includes('anon')) h.push(`${tablo}.${p.ad}: yasak sınıfında anon da kapsanmalı`)
        const kalan = p.metin.replace(/using \(false\)/g, '').replace(/with check \(false\)/g, '')
        if (!/using \(false\)|with check \(false\)/.test(p.metin) || /(?:using|with check) \(/.test(kalan)) {
          h.push(`${tablo}.${p.ad}: yasak sınıfında ifade yalnız (false) olmalı`)
        }
      }
    }
    // restrictive "all" ya da "select" false ise aynı tablodaki permissive okuma politikaları sessizce ölür.
    if (izin.sinif === 'yasak' && r.some((p) => p.komut === 'all' || p.komut === 'select')) {
      const olu = [...(durum.get(tablo)?.values() ?? [])].filter(
        (p) => p.tur === 'permissive' && (p.komut === 'all' || p.komut === 'select') && p.roller.some((x) => ['anon', 'authenticated', 'public'].includes(x)),
      )
      for (const p of olu) h.push(`${tablo}.${p.ad}: restrictive (false) ${p.komut} politikası bu permissive okuma politikasını ÖLÜ yapar`)
    }
  }
  return h
}

describe('INV-ALT173-1 · restrictive politikalı tablolar izin listesinde', () => {
  const zincir = gercekZincir()
  const durum = sonDurum(zincir)
  const kisitliTablolar = [...durum.entries()].filter(([, p]) => [...p.values()].some((x) => x.tur === 'restrictive')).map(([t]) => t)

  it('BOŞLUK MUHAFIZI — zincir okunuyor, bilinen restrictive politikalar görünüyor', () => {
    expect(zincir.length, 'migration okunamadi').toBeGreaterThan(200)
    expect(kisitliTablolar.sort(), 'okuyucu kör ya da liste bayat').toEqual(Object.keys(IZIN_LISTESI).sort())
  })

  it('⭐erp_sayac listede ve tüm komutlar anon + authenticated için (false) ile kapalı', () => {
    expect(IZIN_LISTESI['erp_sayac']?.sinif).toBe('yasak')
    const p = [...(durum.get('erp_sayac')?.values() ?? [])]
    expect(p).toHaveLength(1)
    expect(p[0]?.tur).toBe('restrictive')
    expect(p[0]?.komut).toBe('all')
    expect(p[0]?.roller).toEqual(['anon', 'authenticated'])
  })

  it('⭐gerçek zincir tüm kuralları sağlıyor (ihlal listesi boş)', () => {
    expect(ihlaller(zincir)).toEqual([])
  })

  it('her liste satırının nedeni yazılı', () => {
    for (const [tablo, izin] of Object.entries(IZIN_LISTESI)) expect(izin.neden.length, tablo).toBeGreaterThan(20)
  })
})

describe('AYIRT EDİCİLİK — genel kural sentetik zincirlerde her ihlali yakalar', () => {
  const ERP = `create policy erp_sayac_istemci_yasak on public.erp_sayac as restrictive for all to anon, authenticated using (false) with check (false);`
  const liste: Record<string, Izin> = { erp_sayac: { sinif: 'yasak', komutlar: ['all'], neden: 'sentetik sınama nedeni (en az yirmi karakter)' } }
  const zincir = (...sql: string[]): Mig[] => sql.map((s, i) => ({ ad: `${i}.sql`, sql: s }))

  it('taban: doğru kurulmuş tablo ihlalsiz', () => {
    expect(ihlaller(zincir(ERP), liste)).toEqual([])
  })

  it('listede olmayan tabloya restrictive politika gelince', () => {
    const sonuc = ihlaller(zincir(ERP, 'create policy x_yasak on public.yeni_tablo as restrictive for all to anon, authenticated using (false) with check (false);'), liste)
    expect(sonuc).toEqual(['yeni_tablo: restrictive politikası var ama İZİN LİSTESİNDE yok (bilinçle sınıfı ve komutları yazarak ekle)'])
  })

  it('listedeki tablonun politikası düşünce (koruma kalktı)', () => {
    expect(ihlaller(zincir(ERP, 'drop policy if exists erp_sayac_istemci_yasak on public.erp_sayac;'), liste)).toEqual([
      'erp_sayac: listede ama restrictive politikası YOK (koruma kalkmış)',
    ])
    expect(ihlaller(zincir(ERP, 'drop table if exists public.erp_sayac;'), liste)).toEqual(['erp_sayac: listede ama restrictive politikası YOK (koruma kalkmış)'])
  })

  it('politika permissive ya da (true) olunca', () => {
    expect(ihlaller(zincir('create policy erp_sayac_istemci_yasak on public.erp_sayac for all to anon, authenticated using (false) with check (false);'), liste).join('|')).toContain('restrictive politikası YOK')
    expect(
      ihlaller(zincir('create policy erp_sayac_istemci_yasak on public.erp_sayac as restrictive for all to anon, authenticated using (true) with check (true);'), liste).join('|'),
    ).toContain('yasak sınıfında ifade yalnız (false) olmalı')
  })

  it('anon ya da authenticated kapsam dışı kalınca', () => {
    expect(ihlaller(zincir('create policy erp_sayac_istemci_yasak on public.erp_sayac as restrictive for all to authenticated using (false) with check (false);'), liste).join('|')).toContain('anon da kapsanmalı')
    expect(ihlaller(zincir('create policy erp_sayac_istemci_yasak on public.erp_sayac as restrictive for all to anon using (false) with check (false);'), liste).join('|')).toContain("authenticated'ı kapsamıyor")
  })

  it('beklenen komut örtülmeyince (yalnız insert varken all beklenir)', () => {
    const sonuc = ihlaller(zincir('create policy erp_sayac_ekle_yasak on public.erp_sayac as restrictive for insert to anon, authenticated with check (false);'), liste)
    expect(sonuc).toEqual(['erp_sayac: all komutu restrictive politikayla örtülü değil'])
  })

  it('restrictive (false) ALL, aynı tablodaki permissive okuma politikasını ölü yapınca', () => {
    const sonuc = ihlaller(zincir(ERP, 'create policy erp_sayac_okuma on public.erp_sayac for select to authenticated using (true);'), liste)
    expect(sonuc.join('|')).toContain('ÖLÜ yapar')
  })

  it('sonradan bırakılan politika zincir sırasına göre hesaplanır (create → drop → create)', () => {
    expect(ihlaller(zincir(ERP, 'drop policy erp_sayac_istemci_yasak on public.erp_sayac;', ERP), liste)).toEqual([])
  })

  it('tırnaklı ve büyük harfli yazım (pg_dump biçimi) aynı sayılır', () => {
    const dump = 'CREATE POLICY "erp_sayac_istemci_yasak" ON "public"."erp_sayac" AS RESTRICTIVE FOR ALL TO "anon", "authenticated" USING (false) WITH CHECK (false);'
    // pg_dump rolleri tırnaklar: tırnaklı rol adı açılır (sade); sonuç temiz olmalı.
    expect(ihlaller(zincir(dump), liste)).toEqual([])
  })

  it('yorum satırındaki politika sayılmaz', () => {
    expect(ihlaller(zincir(`-- ${ERP}`), liste)).toEqual(['erp_sayac: listede ama restrictive politikası YOK (koruma kalkmış)'])
  })
})
