// @vitest-environment node
import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-IMAJ-PR-SAHTE-ADRES-1 (ALT-361, ALT-363 sertleştirme): imaj derlemeleri PR'da canlı veritabanına GİTMEZ. Yayın imajı ve yeni site imajı PR'da
 * (`pull_request`) sahte adresle derlenir, master/elle koşuda `vars.IMAJ_SUPABASE_*` ile canlı veriye karşı. Gerekçe: 22 Aralık'ta canlı veritabanı derleme
 * yükünden zaman aşımına düştü (saatte ~33 bin istek, PR'daki imaj derlemeleri master'dakilerin 2 katıydı). Sahte adresle `next build` yeni-site.yml ve
 * ci.yml'de zaten PR'da koşar (127.0.0.1:54321 / dummy.supabase.co), yani derleme/tip/Dockerfile hataları yine PR'da görünür.
 *
 * ÖLÇÜM YÖNTEMİ: iş akışı metninde alt dize aramak yetmez (yorum satırı ya da başka bir anahtarın altındaki aynı satır testi geçirirdi). Burada
 * `build-args: |` blok skaleri satır satır ayrıştırılır (yorum satırları atılır, girinti ile blok sınırı bulunur) ve yalnız o bloktaki satırlar sayılır.
 * Sabotaj kolları AYNI ayrıştırıcıyı mutasyona uğramış metne uygular, yani kapının kendisini dener (önceki sürümde `not.toContain` kolu replace sonrası
 * zaten doğru çıkardı: kendini doğruluyordu).
 */
const oku = (yol: string) => fs.readFileSync(path.join(process.cwd(), yol), 'utf8').replace(/\r\n/g, '\n')

const DOSYALAR = [
  { yol: '.github/workflows/yayin-imaji.yml', sahteUrl: 'https://dummy.supabase.co' },
  { yol: '.github/workflows/yeni-site-imaj.yml', sahteUrl: 'http://127.0.0.1:54321' },
]

const urlSatiri = (sahte: string) =>
  `NEXT_PUBLIC_SUPABASE_URL=\${{ github.event_name == 'pull_request' && '${sahte}' || vars.IMAJ_SUPABASE_URL }}`
const anahtarSatiri = "NEXT_PUBLIC_SUPABASE_ANON_KEY=${{ github.event_name == 'pull_request' && 'ci-sahte-anon-anahtar' || vars.IMAJ_SUPABASE_ANON_KEY }}"

const girinti = (satir: string) => satir.length - satir.trimStart().length

/** `build-args: |` bloklarındaki YORUMSUZ satırlar (kırpılmış). Blok, anahtardan daha az ya da eşit girintili ilk dolu satırda biter. */
function buildArgSatirlari(yaml: string): string[] {
  const satirlar = yaml.split('\n')
  const bulunan: string[] = []
  for (let i = 0; i < satirlar.length; i++) {
    const ust = satirlar[i]!
    if (ust.trimStart().startsWith('#')) continue
    if (!/^\s*build-args:\s*\|[-+]?\s*$/.test(ust)) continue
    const taban = girinti(ust)
    for (let j = i + 1; j < satirlar.length; j++) {
      const s = satirlar[j]!
      if (s.trim() === '') continue
      if (girinti(s) <= taban) break
      if (s.trimStart().startsWith('#')) continue
      bulunan.push(s.trim())
    }
  }
  return bulunan
}

/** Eksik ya da gevşemiş kuralların listesi; boşsa kapı yeşil. */
function sorunlar(yaml: string, sahteUrl: string): string[] {
  const args = buildArgSatirlari(yaml)
  const sonuc: string[] = []
  if (args.length === 0) sonuc.push('build-args bloğu yok')
  if (!args.includes(urlSatiri(sahteUrl))) sonuc.push('NEXT_PUBLIC_SUPABASE_URL build-args içinde PR sahte adres kalıbıyla yok')
  if (!args.includes(anahtarSatiri)) sonuc.push('NEXT_PUBLIC_SUPABASE_ANON_KEY build-args içinde PR sahte anahtar kalıbıyla yok')
  const canliSizan = args.filter((a) => /^NEXT_PUBLIC_SUPABASE_(URL|ANON_KEY)=/.test(a) && !a.includes("github.event_name == 'pull_request'"))
  if (canliSizan.length > 0) sonuc.push('canlı değişken PR koşulu olmadan build-args içinde')
  return sonuc
}

describe('INV-IMAJ-PR-SAHTE-ADRES-1', () => {
  it.each(DOSYALAR)('$yol: build-args bloğunda PR sahte adres ve anahtar, diğer olaylar canlı değişkenler', ({ yol, sahteUrl }) => {
    expect(sorunlar(oku(yol), sahteUrl)).toEqual([])
  })

  it.each(DOSYALAR)('$yol sabotaj: kapı her bozmada gerçekten kırmızı verir', ({ yol, sahteUrl }) => {
    const yaml = oku(yol)
    const url = urlSatiri(sahteUrl)
    // Önce zemin: mutasyon yapılmamış metin yeşil, yoksa aşağıdaki kollar anlamsız.
    expect(sorunlar(yaml, sahteUrl)).toEqual([])
    const mutantlar: Record<string, string> = {
      'sahte koşul kalktı (canlı değişken PR\'a sızar)': yaml.replace(url, 'NEXT_PUBLIC_SUPABASE_URL=${{ vars.IMAJ_SUPABASE_URL }}'),
      'anahtar canlı değişkene döndü': yaml.replace(anahtarSatiri, 'NEXT_PUBLIC_SUPABASE_ANON_KEY=${{ vars.IMAJ_SUPABASE_ANON_KEY }}'),
      'koşul pull_request yerine push': yaml.replace("github.event_name == 'pull_request' && '", "github.event_name == 'push' && '"),
      'gerçek satır yoruma alındı, kopyası yorum olarak duruyor': yaml.replace(url, `# ${url}`),
      'satır build-args dışına (başka bir anahtarın altına) taşındı': yaml
        .replace(`\n${' '.repeat(girinti(yaml.split('\n').find((s) => s.includes(url)) ?? ''))}${url}`, '')
        .replace(/^(\s*)build-args:/m, `$1env:\n$1  ${url}\n$1build-args:`),
      'build-args bloğu tamamen yoruma alındı': yaml.replace(/^(\s*)build-args: \|/m, '$1# build-args: |'),
    }
    for (const [ad, mutant] of Object.entries(mutantlar)) {
      expect(mutant, `${ad}: mutant metni değişmemiş (sabotaj yerine oturmadı)`).not.toBe(yaml)
      expect(sorunlar(mutant, sahteUrl).length, `${ad}: kapı kırmızı vermedi`).toBeGreaterThan(0)
    }
  })

  it('ci.yml için yorum satırındaki sahte adres sayılmaz', () => {
    const yorumsuz = (yaml: string) =>
      yaml
        .split('\n')
        .filter((s) => !s.trimStart().startsWith('#'))
        .join('\n')
    expect(yorumsuz('# NEXT_PUBLIC_SUPABASE_URL: https://dummy.supabase.co\nbaska: x')).not.toContain('dummy.supabase.co')
    expect(yorumsuz(oku('.github/workflows/ci.yml'))).toContain('https://dummy.supabase.co')
  })

  it('yeni-site.yml: sahte adresle derleme PR kapısında koşuyor (hata görünürlüğü kaybolmaz)', () => {
    const yaml = oku('.github/workflows/yeni-site.yml')
      .split('\n')
      .filter((s) => !s.trimStart().startsWith('#'))
      .join('\n')
    expect(yaml).toContain('NEXT_PUBLIC_SUPABASE_URL: http://127.0.0.1:54321')
  })
})
