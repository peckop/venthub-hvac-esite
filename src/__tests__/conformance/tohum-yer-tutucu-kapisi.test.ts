/**
 * INV-TOHUM-YER-TUTUCU-1 — gölge tohumunun YER TUTUCU değerleri canlıya yazan hiçbir yüzeyde bulunamaz (URN-188 D6, OPS şart A).
 *
 * NİÇİN VAR: adres tohumu (`scripts/db/tohum/`) adres.json'da olmayan zorunlu değerleri yer tutucuyla doldurur ve bunları YALNIZ
 * gölge veritabanına yazar: kategori kodu `tohum-yer-tutucu`, uygulama alanı kodu `tohum-yer-tutucu`, uygulama alanı adı
 * "YER TUTUCU: ...". Bu değerler canlı paket yazıcısına, migration'a ya da bir uç fonksiyona sızarsa vitrine "YER TUTUCU"
 * yazan bir alan çıkar. Gerçek değerler Katalog paketinden gelecek; o gün bu kapı değerleri yazan kodu zaten reddeder.
 *
 * NE ÖLÇER: depodaki (izlenen + izlenmeyen, .gitignore dışı) TÜM dosyalarda üç tam dizgi aranır: kod, alan adı TR, alan adı EN.
 * Dizgiler testte elle yazılmaz, tohum modülünün kaynağından OKUNUR (`adres-tohum.mjs`); modülde değişirse tarama kendiliğinden
 * yeni değeri arar. Çıplak "YER TUTUCU" aranmaz: `CategoryShowcaseView.tsx` gibi ilgisiz yorumlarda geçer ve yanlış kırmızı verirdi.
 * İzinli yerler: `scripts/db/tohum/` (üretici ve yazıcı), adı `.test.`/`.spec.` olan test dosyaları ve `docs/` altındaki
 * `.md` belgeler. Başka her yer KIRMIZI (`__tests__/` içindeki test olmayan dosya ve docs/ altındaki betik dahil).
 *
 * ⚠ÖN KOŞUL KOLU: tarama boş bir evrende "ihlal yok" derse yalan söyler (git yok, yanlış kök, dizgi değişti). Bu yüzden önce
 * evrenin dolu olduğu (izlenen dosya sayısı, canlıya yazan yüzeylerin her birinde dosya) ve dizgilerin tohum modülünde GERÇEKTEN
 * bulunduğu ölçülür; ancak ondan sonra "başka yerde yok" ölçülür.
 *
 * KAPSAM SINIRI (adıyla): bu kapı DOSYA metnini tarar; canlı veritabanına çalışma anında gelen bir değeri yakalamaz. Daha güçlü
 * kapı canlı paket yazıcısında `kaynak = 'adres-tohum'` ya da bu kodlu satırı reddetmektir (başka departmanın dosyası; öneri olarak
 * raporlandı) ve veritabanı düzeyinde bir tetik (migration: Recep kapısı).
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

function repoKoku(): string {
  const r = spawnSync('git', ['rev-parse', '--path-format=absolute', '--show-toplevel'], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`git deposu bulunamadi: ${String(r.stderr).slice(0, 200)}`)
  return r.stdout.trim()
}
const KOK = repoKoku()
const TOHUM_MODULU = 'scripts/db/tohum/adres-tohum.mjs'

/** Tohum modülünün `export const AD = '...'` değerini kaynaktan okur (modülü yüklemez; tip bağımlılığı yok). */
function modulDegeri(ad: string): string {
  const kaynak = fs.readFileSync(path.join(KOK, TOHUM_MODULU), 'utf8')
  const m = new RegExp(`export const ${ad} = '([^']+)'`).exec(kaynak)
  if (m === null) throw new Error(`${TOHUM_MODULU}: export const ${ad} yok (kapi degeri okuyamadi)`)
  return m[1]
}

const YER_TUTUCU_DEGERLERI: readonly string[] = [
  modulDegeri('YER_TUTUCU_KATEGORI'),
  modulDegeri('YER_TUTUCU_ALAN_AD_TR'),
  modulDegeri('YER_TUTUCU_ALAN_AD_EN'),
]

/** İzinli ön ek: tohumun kendisi. Sondaki "/" zorunlu: `scripts/db/tohum-baska/` izinli sayılmaz. */
const IZINLI_ON_EKLER = ['scripts/db/tohum/'] as const
/**
 * Test dosyası: YALNIZ adı `.test.`/`.spec.` olan dosya (D6 doğrulayıcı N1: `__tests__/` klasöründeki test olmayan
 * yardımcı dosyalar da çalıştırılabilir, izinli sayılmaz).
 */
const TEST_DOSYASI = /\.(test|spec)\.[cm]?[jt]sx?$/
/** Belge: YALNIZ `docs/` altındaki `.md` (docs/ altında çalıştırılabilir .mjs/.cjs da var, onlar izinli değil). */
const BELGE = /^docs\/.+\.md$/

/**
 * Test haritası (ALT-365): ÜRETİLMİŞ test dosyası YOL listesidir (`scripts/ci/test-haritasi-uret.cjs`); bu kapının kendi test dosyası da (adında dizgi geçer)
 * haritada anahtar olarak yer alır. Canlıya yazmaz, hiçbir şey çalıştırmaz: tam yol izinlidir (ön ek DEĞİL: `scripts/ci/baska.json` izinli sayılmaz).
 */
const HARITA_DOSYASI = 'scripts/ci/test-haritasi.json'

/** Saf karar: bu yolda yer tutucu dizgisi bulunmasına izin var mı? */
function izinliMi(yol: string): boolean {
  return IZINLI_ON_EKLER.some((o) => yol.startsWith(o)) || TEST_DOSYASI.test(yol) || BELGE.test(yol) || yol === HARITA_DOSYASI
}

/** Canlıya yazan yüzeyler (evren ön koşulu: her birinde dosya var; hepsinde dizgi YOK). */
const CANLIYA_YAZAN_YUZEYLER = [
  'scripts/icerik-hatti/',
  'supabase/migrations/',
  'supabase/functions/',
  '.github/',
  'src/lib/',
  'apps/site/lib/',
] as const

function git(args: string[]): { status: number; stdout: string } {
  const r = spawnSync('git', args, { cwd: KOK, encoding: 'utf8', maxBuffer: 1 << 26 })
  if (r.error !== undefined) throw r.error
  return { status: r.status ?? -1, stdout: r.stdout }
}

/** Dizgilerden herhangi birini içeren dosyalar (izlenen + izlenmeyen, .gitignore dışı). `git grep`: 0 = bulundu, 1 = yok. */
function dizgiliDosyalar(): string[] {
  const args = ['grep', '--untracked', '-l', '-F', ...YER_TUTUCU_DEGERLERI.flatMap((d) => ['-e', d])]
  const r = git(args)
  if (r.status !== 0 && r.status !== 1) throw new Error(`git grep beklenmeyen cikis ${String(r.status)}`)
  return r.stdout.split('\n').map((s) => s.trim()).filter(Boolean)
}

describe('INV-TOHUM-YER-TUTUCU-1 — ön koşul: tarama evreni dolu ve dizgiler gerçek', () => {
  it('üç dizgi tohum modülünden okunur, boş değildir ve kod ile iki ad birbirinden farklıdır', () => {
    expect(YER_TUTUCU_DEGERLERI).toHaveLength(3)
    for (const d of YER_TUTUCU_DEGERLERI) expect(d.trim().length).toBeGreaterThan(8)
    expect(new Set(YER_TUTUCU_DEGERLERI).size).toBe(3)
    expect(YER_TUTUCU_DEGERLERI[0]).toBe('tohum-yer-tutucu')
    // Ad dizgileri TAM değerdir (çıplak "YER TUTUCU" değil): ilgisiz yorumlar yanlış kırmızı vermesin.
    expect(YER_TUTUCU_DEGERLERI[1]).toContain('YER TUTUCU')
    expect(YER_TUTUCU_DEGERLERI[2]).toContain('YER TUTUCU')
    expect(YER_TUTUCU_DEGERLERI[1].length).toBeGreaterThan('YER TUTUCU'.length + 10)
  })

  it('taranan evren dolu: çok sayıda izlenen dosya ve canlıya yazan her yüzeyde dosya var', () => {
    const tum = git(['ls-files']).stdout.split('\n').filter(Boolean)
    expect(tum.length).toBeGreaterThan(2000)
    for (const yuzey of CANLIYA_YAZAN_YUZEYLER) {
      const n = tum.filter((d) => d.startsWith(yuzey)).length
      expect(n, `${yuzey} altında izlenen dosya yok: tarama bu yüzeyi görmüyor`).toBeGreaterThan(0)
    }
  })

  it('dizgiler tohum modülünde GERÇEKTEN bulunur (tarama kendi aradığını görebiliyor)', () => {
    const bulunan = dizgiliDosyalar()
    expect(bulunan, 'tohum modülü bile bulunmadı: git grep ya da dizgi bozuk').toContain(TOHUM_MODULU)
    expect(bulunan.length).toBeGreaterThan(0)
  })

  it('izin kararı doğru: iyi ve kötü sentetik yollar (kararın kendisi sınanır)', () => {
    for (const iyi of [
      'scripts/db/tohum/adres-tohum.mjs',
      'scripts/db/tohum/yayin.test.mjs',
      'docs/plans/x.md',
      'src/__tests__/conformance/tohum-yer-tutucu-kapisi.test.ts',
      'apps/site/lib/rota/x.test.ts',
      'scripts/ci/test-haritasi.json',
    ]) {
      expect(izinliMi(iyi), iyi).toBe(true)
    }
    for (const kotu of [
      'scripts/icerik-hatti/paketi-yaz.mjs',
      'scripts/db/tohum-baska/x.mjs',
      'scripts/db/golge-kur.mjs',
      'supabase/migrations/20261214000000_x.sql',
      'supabase/functions/x/index.ts',
      'src/lib/services/katalog.ts',
      'apps/site/lib/rota/tohum/adres.json',
      '.github/workflows/x.yml',
      'docs-baska/x.md',
      'docs/audits/x.mjs',
      'supabase/functions/__tests__/yardimci.mjs',
      'src/__tests__/fixtures/x.ts',
      'scripts/ci/baska.json',
      'scripts/ci/test-haritasi.json.yedek',
    ]) {
      expect(izinliMi(kotu), kotu).toBe(false)
    }
  })
})

describe('INV-TOHUM-YER-TUTUCU-1 — yer tutucu değerleri canlıya yazan yüzeylerde YOK', () => {
  it('dizgiyi içeren her dosya izinli yerde: scripts/db/tohum/, test dosyaları, docs/', () => {
    const ihlal = dizgiliDosyalar().filter((d) => !izinliMi(d))
    expect(
      ihlal,
      `yer tutucu dizgisi izinsiz dosyada: ${ihlal.join(', ')}. Bu değerler yalniz golge tohumudur; canliya yazan kodda bulunamaz.`,
    ).toEqual([])
  })

  it('canlıya yazan yüzeylerin HİÇBİRİNDE geçmez (izin listesi genişletilse bile adıyla korunur)', () => {
    const bulunan = dizgiliDosyalar()
    for (const yuzey of CANLIYA_YAZAN_YUZEYLER) {
      const burada = bulunan.filter((d) => d.startsWith(yuzey) && !TEST_DOSYASI.test(d))
      expect(burada, yuzey).toEqual([])
    }
  })

  it('betik tarafı: gölge kurucusu ve canlıya dokunan DB betikleri dizgiyi taşımaz (yalnız scripts/db/tohum/ taşır)', () => {
    const betikler = dizgiliDosyalar().filter((d) => d.startsWith('scripts/') && !TEST_DOSYASI.test(d) && d !== HARITA_DOSYASI)
    expect(betikler.length).toBeGreaterThan(0) // ön koşul: üretici gerçekten bulundu
    for (const b of betikler) expect(b.startsWith('scripts/db/tohum/'), b).toBe(true)
  })
})
