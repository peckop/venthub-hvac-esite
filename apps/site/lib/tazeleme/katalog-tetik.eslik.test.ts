// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { TUKETEN_OKUMA_BEKLEYEN } from './bekleme'
import { ESLEME_TABLOLARI, tazelemeKarari, type WebhookOlayi } from './esleme'

/**
 * INV-YENI-SITE-TAZELEME-10 (ALT-313 P3) · katalog tazeleme kuyruğu TETİK EŞLİĞİ (iki yön).
 *
 * NİÇİN VAR: tazeleme ucu (`esleme.ts`) bir tabloyu tanıyorsa, o tablonun yazımı ucu çağıran bir yola sahip olmalıdır; yoksa veri değişir,
 * sayfa değişmez ve hiçbir test görmez (rendering-cache-standard.md "tetik ve webhook dalı"). Yol, `katalog_tazeleme_kuyrugu` migration'ındaki
 * satır tetikleridir (kuyruk → toplu BATCH isteği). Ters yön de gerçek bir zarardır: eşlemede olmayan bir tablonun tetiği `eslesme-yok`
 * sonucu üretir; boşaltıcı bunu GEÇİCİ sayar (eşleme sonradan gelebilir) ve satır 24 saat boyunca yeniden denenir.
 *
 * KURAL (ölçülür, elle liste tutulmaz):
 *  A. `ESLEME_TABLOLARI` − muaf tablolar = migration'daki tetik listesi (eksik de fazla da kırmızı).
 *  B. MUAF = ürettiği etiket alanlarının TAMAMI `TUKETEN_OKUMA_BEKLEYEN`'de olan tablo: etiket çekmek sessiz no-op'tur (tüketen okuma yok),
 *     kuyruğa yük bindirmenin anlamı yoktur. Muaf kümesi `esleme.ts` + `bekleme.ts`'ten TÜRETİLİR; her muafın yazılı gerekçesi vardır
 *     (gerekçesiz muaf ve bayat gerekçe kırmızı). Bir alanın tüketen okuması yazılınca tablo muaflıktan düşer ve bu test onun için YENİ bir
 *     migration ister (mevcut migration prod'a uygulanmıştır: eşlik, tetikleri tüm migration'ların birleşiminden okur).
 *  C. DELETE tetiği yalnız fiziksel silmeye izin verilen tabloda (`katalog_silme_engeli` gövdesindeki istisna kümesi) bulunur ve o tabloların
 *     hepsinde bulunur.
 *  D. Geri alma dosyasındaki tablo listesi migration'dakiyle AYNI kümedir.
 * SINIR: sonradan tetik DÜŞÜREN bir migration bu testte görünmez (tetik kümesi eklemeli okunur); düşürme geri alma dosyasıyla yapılır.
 */
const KOK = path.resolve(import.meta.dirname, '..', '..', '..', '..')
const MIGRATIONS = path.join(KOK, 'supabase', 'migrations')
const GERI_ALMA = path.join(KOK, 'scripts', 'db', 'geri-alma')

interface Mig {
  ad: string
  sql: string
}

const lf = (s: string): string => s.replace(/\r\n/g, '\n')
const yorumsuz = (s: string): string => lf(s).replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '')

function migrationlar(): Mig[] {
  return readdirSync(MIGRATIONS)
    .filter((a) => a.endsWith('.sql'))
    .sort()
    .map((ad) => ({ ad, sql: lf(readFileSync(path.join(MIGRATIONS, ad), 'utf8')) }))
}

/** `v_tablolar constant text[] := array['a', 'b']` listelerinin tablo adları (yorum satırları sayılmaz). */
function listeler(sql: string): string[] {
  const cikti: string[] = []
  for (const liste of yorumsuz(sql).matchAll(/v_tablolar\s+constant\s+text\[\]\s*:=\s*array\[([^\]]*)\]/g)) {
    for (const tablo of (liste[1] ?? '').matchAll(/'([a-z0-9_]+)'/g)) cikti.push(tablo[1] ?? '')
  }
  return cikti
}

const TETIK_AD = 'katalog_tazeleme_kuyrugu_ekle_tg'
const SIL_TETIK_AD = 'katalog_tazeleme_kuyrugu_sil_tg'

/** Tüm migration'ların birleşiminde INSERT tetiği kurulan tablolar (liste biçimi ve doğrudan `create trigger`). */
function tetikliTablolar(migler: readonly Mig[]): string[] {
  const kume = new Set<string>()
  for (const m of migler) {
    const s = yorumsuz(m.sql)
    if (!s.includes(TETIK_AD)) continue
    for (const t of listeler(m.sql)) kume.add(t)
    for (const x of s.matchAll(new RegExp(`create\\s+trigger\\s+${TETIK_AD}\\s+after\\s+insert\\s+on\\s+public\\.([a-z0-9_]+)`, 'g'))) kume.add(x[1] ?? '')
  }
  return [...kume].sort()
}

function silTetikleri(migler: readonly Mig[]): string[] {
  const kume = new Set<string>()
  for (const m of migler) {
    for (const x of yorumsuz(m.sql).matchAll(new RegExp(`create\\s+trigger\\s+${SIL_TETIK_AD}\\s+after\\s+delete\\s+on\\s+public\\.([a-z0-9_]+)`, 'g'))) kume.add(x[1] ?? '')
  }
  return [...kume].sort()
}

/** `katalog_silme_engeli`nin SON tanımındaki istisna tabloları (`tg_table_name = '<tablo>'` kolları). */
function silmeIstisnalari(migler: readonly Mig[]): string[] {
  let govde: string | null = null
  for (const m of migler) {
    const e = /create\s+or\s+replace\s+function\s+public\.katalog_silme_engeli\s*\(\s*\)[\s\S]*?\bas\s+(\$[a-z0-9_]*\$)([\s\S]*?)\1/i.exec(m.sql)
    if (e !== null) govde = e[2] ?? ''
  }
  if (govde === null) throw new Error('katalog_silme_engeli tanimi migration zincirinde yok')
  return [...new Set([...yorumsuz(govde).matchAll(/tg_table_name\s*=\s*'([a-z0-9_]+)'/g)].map((x) => x[1] ?? ''))].sort()
}

// ---- eşlemenin ürettiği etiket alanları (tazelemeKarari'nın kendisi; elle liste yok) -------------------------------

const KIRACI = randomUUID()
type Kayit = Record<string, unknown>

const baz = (): Kayit => ({
  id: randomUUID(), tenant_id: KIRACI, durum: 'yayinda', sku: 'VRT-1', kod: 'k', slug_tr: 'a', slug_en: 'a', slug: 'a',
  adres_tr: '/tr/uygulama-alanlari/a', adres_en: '/en/applications/a', model_id: randomUUID(), kategori_id: randomUUID(), key: 'satis_kipi',
})

/** Bir tablonun INSERT, değişen UPDATE, değişmeyen UPDATE ve DELETE olaylarında ürettiği etiket alanlarının birleşimi. */
function uretilenAlanlar(tablo: string): Set<string> {
  const eski = baz()
  const yeni = { ...eski, durum: 'taslak', slug_tr: 'b' }
  const olaylar: WebhookOlayi[] = [
    { type: 'INSERT', table: tablo, record: eski, old_record: null },
    { type: 'UPDATE', table: tablo, record: yeni, old_record: eski },
    { type: 'UPDATE', table: tablo, record: { ...eski }, old_record: eski },
    { type: 'DELETE', table: tablo, record: null, old_record: eski },
  ]
  const alanlar = new Set<string>()
  for (const olay of olaylar) {
    const karar = tazelemeKarari(olay)
    if (karar.sonuc !== 'tazele') throw new Error(`${tablo} ${olay.type}: ${karar.sonuc}`)
    for (const e of karar.etiketler) alanlar.add(e.alan)
  }
  return alanlar
}

const muafMi = (alanlar: ReadonlySet<string> | undefined, bekleyen: ReadonlySet<string>): boolean =>
  alanlar !== undefined && alanlar.size > 0 && [...alanlar].every((a) => bekleyen.has(a))

/** Muaf tabloların YAZILI gerekçesi (anahtar kümesi türetilen muaf kümesiyle birebir eşit olmalı). */
const MUAF_GEREKCE: Readonly<Record<string, string>> = {
  katalog_model_fiyat: 'yalniz fiyat etiketi uretir; fiyat oturuma bagli oldugundan onbellege girmez (INV-FIYAT-SIZINTI-3), tuketen okuma yok (bekleme.ts)',
  katalog_fiyat_listesi: 'yalniz fiyat etiketi uretir; ayni gerekce (bekleme.ts: fiyat)',
  katalog_model_stok: 'yalniz stok etiketi uretir; stok tuketen okuma Dalga 1 (bekleme.ts: stok)',
  site_settings: 'kiracisiz tek ayar tablosu; satis-kipi/fiyat/sitemap uretir, hicbiri tuketilmiyor (bekleme.ts); tetigi eski kanalda kurulu (on_site_settings_satis_kipi_ins/upd/del -> handle_supabase_webhook)',
}

interface Girdi {
  esleme: readonly string[]
  alanlar: ReadonlyMap<string, ReadonlySet<string>>
  bekleyen: ReadonlySet<string>
  muafGerekce: Readonly<Record<string, string>>
  migler: readonly Mig[]
  kuyrukAd: string
  geriSql: string
}

const sirali = (a: readonly string[]): string[] => [...a].sort()

function ihlaller(g: Girdi): string[] {
  const out: string[] = []
  const muaf = g.esleme.filter((t) => muafMi(g.alanlar.get(t), g.bekleyen))
  for (const t of g.esleme) {
    if ((g.alanlar.get(t)?.size ?? 0) === 0) out.push(`alan uretmeyen tablo: ${t}`)
  }
  for (const t of muaf) {
    if (g.muafGerekce[t] === undefined) out.push(`gerekcesiz muaf tablo: ${t}`)
  }
  for (const t of Object.keys(g.muafGerekce)) {
    if (!muaf.includes(t)) out.push(`muaf gerekcesi bayat: ${t} artik muaf degil ya da eslemede yok`)
  }

  const beklenen = g.esleme.filter((t) => !muaf.includes(t))
  const tetikli = tetikliTablolar(g.migler)
  for (const t of beklenen) {
    if (!tetikli.includes(t)) out.push(`tetigi olmayan tablo: ${t} (veri degisir, sayfa degismez; yeni migration ister)`)
  }
  for (const t of tetikli) {
    if (!beklenen.includes(t)) out.push(`eslemede olmayan ya da muaf tabloda tetik: ${t} (eslesme-yok gecici sayilir, satir 24 saat yeniden denenir)`)
  }

  const sil = silTetikleri(g.migler)
  const istisna = silmeIstisnalari(g.migler)
  for (const t of istisna) {
    if (!sil.includes(t)) out.push(`DELETE tetigi eksik: ${t} (katalog_silme_engeli bu tabloda silmeye izin verir)`)
  }
  for (const t of sil) {
    if (!istisna.includes(t)) out.push(`DELETE tetigi fazla: ${t} (katalog_silme_engeli bu tabloda silmeyi reddeder)`)
  }

  const kuyruk = g.migler.find((m) => m.ad === g.kuyrukAd)
  const migListe = sirali(listeler(kuyruk?.sql ?? ''))
  const geriListe = sirali(listeler(g.geriSql))
  if (migListe.join(',') !== geriListe.join(',')) {
    out.push(`geri alma listesi migration ile ayni degil: migration ${migListe.length}, geri alma ${geriListe.length}`)
  }
  return out
}

// ---- gerçek girdi ----------------------------------------------------------------------------------------------------

const MIGLER = migrationlar()
const KUYRUK = MIGLER.filter((m) => /katalog_tazeleme_kuyrugu\.sql$/.test(m.ad))
const KUYRUK_AD = KUYRUK[0]?.ad ?? ''
const GERI_SQL = KUYRUK_AD === '' ? '' : lf(readFileSync(path.join(GERI_ALMA, KUYRUK_AD.replace(/\.sql$/, '.geri-al.sql')), 'utf8'))
const BEKLEYEN = new Set<string>(Object.keys(TUKETEN_OKUMA_BEKLEYEN))
const ALANLAR = new Map<string, ReadonlySet<string>>(ESLEME_TABLOLARI.map((t) => [t, uretilenAlanlar(t)]))

const GERCEK: Girdi = {
  esleme: ESLEME_TABLOLARI,
  alanlar: ALANLAR,
  bekleyen: BEKLEYEN,
  muafGerekce: MUAF_GEREKCE,
  migler: MIGLER,
  kuyrukAd: KUYRUK_AD,
  geriSql: GERI_SQL,
}

describe('INV-YENI-SITE-TAZELEME-10 · katalog tazeleme kuyruğu tetik eşliği', () => {
  it('BOŞLUK MUHAFIZI — tek kuyruk migration\'ı, geri alma dosyası ve eşleme tabloları okunuyor', () => {
    expect(KUYRUK.map((m) => m.ad), 'katalog_tazeleme_kuyrugu migration dosyasi tam bir tane olmali').toHaveLength(1)
    expect(KUYRUK_AD).toMatch(/^\d{14}_katalog_tazeleme_kuyrugu\.sql$/)
    expect(GERI_SQL.length, 'geri alma dosyasi bos').toBeGreaterThan(500)
    expect(ESLEME_TABLOLARI.length, 'esleme tablolari okunamadi').toBeGreaterThan(20)
    const liste = listeler(KUYRUK[0]?.sql ?? '')
    expect(liste.length, 'migration tetik listesi okunamadi').toBeGreaterThan(20)
    expect(new Set(liste).size, 'migration tetik listesinde tekrar var').toBe(liste.length)
  })

  it('temiz depoda ihlal yok (eşleme tabloları ↔ migration tetikleri, DELETE, geri alma)', () => {
    expect(ihlaller(GERCEK)).toEqual([])
  })

  it('muaf küme eşleme + bekleme listesinden TÜRETİLİR ve gerekçeleriyle birebir eşittir', () => {
    const muaf = ESLEME_TABLOLARI.filter((t) => muafMi(ALANLAR.get(t), BEKLEYEN))
    expect(sirali(muaf)).toEqual(sirali(Object.keys(MUAF_GEREKCE)))
    // her muaf tablo gerçekten tetiksiz, her diğer eşleme tablosu tetikli
    const tetikli = tetikliTablolar(MIGLER)
    for (const t of muaf) expect(tetikli, `muaf tabloda tetik var: ${t}`).not.toContain(t)
    expect(sirali(tetikli)).toEqual(sirali(ESLEME_TABLOLARI.filter((t) => !muaf.includes(t))))
  })

  it('DELETE tetiği yalnız fiziksel silmeye izin verilen tabloda (katalog_silme_engeli istisnası)', () => {
    expect(silmeIstisnalari(MIGLER)).toEqual(['katalog_kategori_sss'])
    expect(silTetikleri(MIGLER)).toEqual(['katalog_kategori_sss'])
    expect(tetikliTablolar(MIGLER)).toContain('katalog_kategori_sss')
  })

  describe('SABOTAJ: bozulmuş girdide kapı KIRMIZI verir (yanlış sebepten değil)', () => {
    const migBoz = (donustur: (sql: string) => string): Girdi => ({
      ...GERCEK,
      migler: MIGLER.map((m) => (m.ad === KUYRUK_AD ? { ad: m.ad, sql: donustur(m.sql) } : m)),
    })
    const degistir = (sql: string, eski: string, yeni: string): string => {
      expect(sql.includes(eski), `sabotaj deseni eskidi: ${JSON.stringify(eski)}`).toBe(true)
      return sql.replace(eski, yeni)
    }

    const SABOTAJLAR: Array<[string, () => Girdi, string]> = [
      ['S-1 migration listesinden tüketicili tablo düşer', () => migBoz((s) => degistir(s, "    'katalog_marka',\n", '')), 'tetigi olmayan tablo: katalog_marka'],
      [
        'S-2 migration listesine eşlemede olmayan tablo eklenir',
        () => migBoz((s) => degistir(s, "    'vitrin_ayari'\n  ];", "    'vitrin_ayari',\n    'products'\n  ];")),
        'eslemede olmayan ya da muaf tabloda tetik: products',
      ],
      [
        'S-3 eşlemeye tüketicili yeni tablo eklenir',
        () => ({ ...GERCEK, esleme: [...ESLEME_TABLOLARI, 'katalog_yeni_tablo'], alanlar: new Map<string, ReadonlySet<string>>([...ALANLAR, ['katalog_yeni_tablo', new Set(['sayfa'])]]) }),
        'tetigi olmayan tablo: katalog_yeni_tablo',
      ],
      [
        'S-4 stok için tüketen okuma yazılır (bekleme listesinden çıkar), tetik eklenmez',
        () => ({ ...GERCEK, bekleyen: new Set([...BEKLEYEN].filter((a) => a !== 'stok')) }),
        'tetigi olmayan tablo: katalog_model_stok',
      ],
      [
        'S-5 muaf tablonun gerekçesi silinir',
        () => ({ ...GERCEK, muafGerekce: Object.fromEntries(Object.entries(MUAF_GEREKCE).filter(([t]) => t !== 'katalog_model_fiyat')) }),
        'gerekcesiz muaf tablo: katalog_model_fiyat',
      ],
      [
        'S-6 bayat muaf gerekçesi (tablo artık muaf değil)',
        () => ({ ...GERCEK, bekleyen: new Set([...BEKLEYEN].filter((a) => a !== 'stok')) }),
        'muaf gerekcesi bayat: katalog_model_stok',
      ],
      [
        'S-7 DELETE tetiği silmesi yasak ikinci tabloya kurulur',
        () => migBoz((s) => `${s}\ncreate trigger ${SIL_TETIK_AD} after delete on public.katalog_model for each row execute function public.katalog_tazeleme_kuyrukla();\n`),
        'DELETE tetigi fazla: katalog_model',
      ],
      [
        'S-8 silme istisnası tablosundan DELETE tetiği kalkar',
        () => migBoz((s) => degistir(s, `create trigger ${SIL_TETIK_AD}`, `create trigger ${SIL_TETIK_AD}_x`)),
        'DELETE tetigi eksik: katalog_kategori_sss',
      ],
      [
        'S-9 geri alma listesinden tablo düşer',
        () => ({ ...GERCEK, geriSql: degistir(GERI_SQL, "    'icerik_yasal',\n", '') }),
        'geri alma listesi migration ile ayni degil',
      ],
      [
        'S-10 migration tetik listesinde tablo yorum satırına alınır (yorum tetik sayılmaz)',
        () => migBoz((s) => degistir(s, "    'katalog_aile',\n", "    -- 'katalog_aile',\n")),
        'tetigi olmayan tablo: katalog_aile',
      ],
    ]

    for (const [ad, uret, beklenen] of SABOTAJLAR) {
      it(`${ad} → kırmızı`, () => {
        const bulunan = ihlaller(uret())
        expect(bulunan.length, 'sabotaj kirmizi vermedi').toBeGreaterThan(0)
        expect(bulunan.join(' | '), 'sabotaj kirmizi verdi ama BEKLENEN sebepten degil').toContain(beklenen)
      })
    }
  })
})
