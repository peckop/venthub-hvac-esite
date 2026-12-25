/**
 * KTL-306 D1a-2 · `origin/master`'daki BİRLEŞMİŞ dosya içeriğini güvenli okur (tasarım: docs/plans/ktl306-b7-onay-kapisi-tasarimi-2026-12-24.md §3 ve §10).
 *
 * Tek dışa açık işlev `masterdanOku(yolParcasi)`: yerel dal-izleme ref'i (`refs/remotes/origin/master`, TAM ad: aynı adlı yerel etiket görülmez)
 * GitHub'daki master ile AYNI commit olmalı (sabit adrese `git ls-remote`; `origin` adı ve yerel yapılandırma kullanılmaz), sonra dosya o commit'ten okunur.
 * Her şey KAPALI düşer: git yok, ref yok, ağ yok, adres farklı, dosya master'da yok, çıkış kodu ≠ 0, boş çıktı → null.
 *
 * Üretim imzasında enjeksiyon parametresi YOKTUR (OPS kararı, 24 Aralık): sınama test dosyasında `vi.mock` ile bu modülü taklit eder; ayrıca bu dosyanın
 * bir KOPYASI geçici bir git deposunda (adres sabiti yerel bir çıplak depoya çevrilerek) gerçek git ile sınanır.
 *
 * Savunma (güvenlik incelemesi 25 Aralık sonrası sıkılaştırıldı):
 *   · git, SABİT mutlak yoldan çalıştırılır (PATH'e güvenilmez; bulunamazsa null) ve çocuk ortam İZİN LİSTESİDİR (kara liste değil): yalnız asgari PATH, SystemRoot ve temiz
 *     TEMP/TMP; SSL_CERT_*, CURL_*, proxy, GIT_* hiçbiri geçmez. GIT_CONFIG_GLOBAL boş dosya, GIT_CONFIG_NOSYSTEM=1 (yerel/küresel `url.<>.insteadOf` ve `http.proxy`
 *     adresi yeniden yazamaz).
 *   · Her git çağrısı `--no-replace-objects` ve GIT_NO_REPLACE_OBJECTS=1 ile koşar (`git replace` ile commit/blob yerine koyma görülmez).
 *   · `ls-remote` kendi geçici dizininde koşar; `GIT_CEILING_DIRECTORIES` o dizinin ÜST dizinidir (TEMP/TMPDIR bir deponun içine çevrilse bile üst dizinlerdeki depo ve yapılandırması bulunmaz)
 *     ve orada `git rev-parse --git-dir` BAŞARILIYSA işlem kapalı düşer.
 *   · Yol parçası dar bir kalıpla doğrulanır (`..`, `:`, boşluk, `--` red); timeout ve maxBuffer verilir; kabuk yok (`execFileSync`, argüman dizisi).
 * Kalan sınır dürüstçe: `git show` nesne içeriğini SHA'ya karşı yeniden hesaplamaz (yerel nesne deposuna yazabilen aynı kullanıcı betiği de düzenleyebilir); GitHub hesabını/ağ trafiğini yönlendiren yürütücü, ya da git yürütülebilirinin kendisini değiştirebilen biri bunu aşabilir
 * (anahtar dosyası yolundaki sınırla aynı sınıf).
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Sabit uzak adres: `origin` adı kullanılmaz (yerel `remote set-url` ile çevrilemez). */
const GITHUB_ADRESI = 'https://github.com/peckop/venthub-hvac-esite.git'
const IZLEME_REF = 'refs/remotes/origin/master'
const BETIK_KOKU = dirname(fileURLToPath(import.meta.url))
/** Okunabilir yol: yalnız `paketler/<ad>.json` (paket adları ve onayli-ozetler.json). */
const YOL_KALIBI = /^scripts\/db\/product-data\/paketler\/[a-z0-9][a-z0-9-]{2,60}\.json$/
const SHA_KALIBI = /^[0-9a-f]{40}$/
/** Sabit mutlak git yolları (ortam değişkeninden TÜRETİLMEZ: ProgramFiles gibi değişkenler değiştirilebilir). */
const GIT_ADAYLARI = process.platform === 'win32'
  ? ['C:\\Program Files\\Git\\cmd\\git.exe', 'C:\\Program Files (x86)\\Git\\cmd\\git.exe']
  : ['/usr/bin/git', '/usr/local/bin/git', '/opt/homebrew/bin/git']

/** Bu süreç boyunca bir kez doğrulanan master commit'i (yerel ref = GitHub master). */
let dogrulanan = null

function gitYolu() {
  return GIT_ADAYLARI.find((y) => existsSync(y)) ?? null
}

/** İZİN LİSTESİ: çocuk sürece yalnız bunlar verilir (üst sürecin ortamından hiçbir şey kopyalanmaz). */
function temizOrtam(git, bosYapilandirma, gecici) {
  const win = process.platform === 'win32'
  const env = {
    PATH: win ? `${dirname(git)}${delimiter}C:\\Windows\\System32` : `/usr/bin${delimiter}/bin${delimiter}/usr/local/bin`,
    GIT_CONFIG_GLOBAL: bosYapilandirma,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_TERMINAL_PROMPT: '0',
    GIT_NO_REPLACE_OBJECTS: '1',
    // git, listelenen dizinlerin İÇİNE çıkarak depo aramaz: geçici dizinin ÜST dizini listelenir (TEMP bir deponun içine çevrilse bile depo bulunmaz)
    GIT_CEILING_DIRECTORIES: dirname(realpathSync.native(gecici)),
    TEMP: gecici,
    TMP: gecici,
  }
  if (win) env.SystemRoot = 'C:\\Windows'
  return env
}

function calistir(git, args, { cwd, env, zamanAsimi, azamiBayt }) {
  return execFileSync(git, ['--no-replace-objects', ...args], { cwd, env, timeout: zamanAsimi, maxBuffer: azamiBayt, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true })
}

/**
 * @param {string} yolParcasi depo köküne göre yol: `scripts/db/product-data/paketler/<ad>.json`
 * @returns {string | null} dosya içeriği (birleşmiş master) ya da doğrulanamazsa null
 */
export function masterdanOku(yolParcasi) {
  if (typeof yolParcasi !== 'string' || !YOL_KALIBI.test(yolParcasi)) return null
  const git = gitYolu()
  if (git === null) return null
  let gecici = null
  try {
    gecici = mkdtempSync(join(tmpdir(), 'vp-git-'))
    const bosYapilandirma = join(gecici, 'bos-gitconfig')
    writeFileSync(bosYapilandirma, '')
    const env = temizOrtam(git, bosYapilandirma, gecici)
    if (dogrulanan === null) {
      const yerel = calistir(git, ['rev-parse', '--verify', '--quiet', `${IZLEME_REF}^{commit}`], { cwd: BETIK_KOKU, env, zamanAsimi: 15000, azamiBayt: 1 << 16 }).trim()
      if (!SHA_KALIBI.test(yerel)) return null
      // nötr dizin gerçekten depo dışı mı? (TEMP bir deponun içine çevrilmişse ve tavan yetmediyse: kapalı düş)
      let depoIci = true
      try { calistir(git, ['rev-parse', '--git-dir'], { cwd: gecici, env, zamanAsimi: 15000, azamiBayt: 1 << 16 }) } catch { depoIci = false }
      if (depoIci) return null
      // `ls-remote <adres> <desen>` deseni SONDAN eşler (`a/refs/heads/master` adlı bir dal da döner): yalnız ref adı BİREBİR `refs/heads/master` olan TEK satır geçerlidir
      const satirlar = calistir(git, ['ls-remote', GITHUB_ADRESI, 'refs/heads/master'], { cwd: gecici, env, zamanAsimi: 20000, azamiBayt: 1 << 16 })
        .split(/\r?\n/)
        .map((l) => l.trim().split(/\s+/))
        .filter((p) => p.length === 2 && p[1] === 'refs/heads/master')
      if (satirlar.length !== 1) return null
      const uzak = satirlar[0][0]
      if (!SHA_KALIBI.test(uzak) || uzak !== yerel) return null
      dogrulanan = yerel
    }
    const icerik = calistir(git, ['show', `${dogrulanan}:${yolParcasi}`], { cwd: BETIK_KOKU, env, zamanAsimi: 20000, azamiBayt: 64 * 1024 * 1024 })
    return icerik.length > 0 ? icerik : null
  } catch {
    return null
  } finally {
    if (gecici) rmSync(gecici, { recursive: true, force: true })
  }
}
