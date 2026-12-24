/**
 * KTL-306 D1a-2 · `origin/master`'daki BİRLEŞMİŞ dosya içeriğini güvenli okur (tasarım: docs/plans/ktl306-b7-onay-kapisi-tasarimi-2026-12-24.md §3).
 *
 * Tek dışa açık işlev `masterdanOku(yolParcasi)`: yerel dal-izleme ref'i (`refs/remotes/origin/master`, TAM ad: aynı adlı yerel etiket görülmez)
 * GitHub'daki master ile AYNI commit olmalı (sabit adrese `git ls-remote`; `origin` adı ve yerel yapılandırma kullanılmaz), sonra dosya o commit'ten okunur.
 * Her şey KAPALI düşer: git yok, ref yok, ağ yok, adres farklı, dosya master'da yok, çıkış kodu ≠ 0, boş çıktı → null.
 *
 * Üretim imzasında enjeksiyon parametresi YOKTUR (OPS kararı, 24 Aralık): sınama test dosyasında `vi.mock` ile bu modülü taklit eder; ayrıca bu dosyanın
 * bir KOPYASI geçici bir git deposunda (adres sabiti yerel bir çıplak depoya çevrilerek) gerçek git ile sınanır.
 *
 * Savunma: GIT_* ortam değişkenleri ve proxy değişkenleri temizlenir; GIT_CONFIG_GLOBAL boş bir dosyaya, GIT_CONFIG_NOSYSTEM=1 (yerel/küresel `url.<>.insteadOf`
 * ve `http.proxy` adresi yeniden yazamaz); `ls-remote` depo dışı nötr bir dizinde çalışır; yol parçası dar bir kalıpla doğrulanır (`..`, `:`, boşluk, `--` red);
 * timeout ve maxBuffer verilir; kabuk yok (`execFileSync`, argüman dizisi). Kalan sınır dürüstçe: GitHub hesabını/ağ trafiğini yönlendiren yürütücü bunu
 * aşabilir (anahtar dosyası yolundaki sınırla aynı sınıf).
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Sabit uzak adres: `origin` adı kullanılmaz (yerel `remote set-url` ile çevrilemez). */
const GITHUB_ADRESI = 'https://github.com/peckop/venthub-hvac-esite.git'
const IZLEME_REF = 'refs/remotes/origin/master'
const BETIK_KOKU = dirname(fileURLToPath(import.meta.url))
/** Okunabilir yol: yalnız `paketler/<ad>.json` (paket adları ve onayli-ozetler.json). */
const YOL_KALIBI = /^scripts\/db\/product-data\/paketler\/[a-z0-9][a-z0-9-]{2,60}\.json$/
const SHA_KALIBI = /^[0-9a-f]{40}$/
const PROXY_ANAHTARI = /^(https?_proxy|all_proxy|no_proxy|git_.*)$/i

/** Bu süreç boyunca bir kez doğrulanan master commit'i (yerel ref = GitHub master). */
let dogrulanan = null

function temizOrtam(bosYapilandirma) {
  const env = {}
  for (const [k, v] of Object.entries(process.env)) if (!PROXY_ANAHTARI.test(k) && typeof v === 'string') env[k] = v
  env.GIT_CONFIG_GLOBAL = bosYapilandirma
  env.GIT_CONFIG_NOSYSTEM = '1'
  env.GIT_TERMINAL_PROMPT = '0'
  return env
}

function git(args, { cwd, env, zamanAsimi, azamiBayt }) {
  return execFileSync('git', args, { cwd, env, timeout: zamanAsimi, maxBuffer: azamiBayt, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true })
}

/**
 * @param {string} yolParcasi depo köküne göre yol: `scripts/db/product-data/paketler/<ad>.json`
 * @returns {string | null} dosya içeriği (birleşmiş master) ya da doğrulanamazsa null
 */
export function masterdanOku(yolParcasi) {
  if (typeof yolParcasi !== 'string' || !YOL_KALIBI.test(yolParcasi)) return null
  let gecici = null
  try {
    gecici = mkdtempSync(join(tmpdir(), 'vp-git-'))
    const bosYapilandirma = join(gecici, 'bos-gitconfig')
    writeFileSync(bosYapilandirma, '')
    const env = temizOrtam(bosYapilandirma)
    if (dogrulanan === null) {
      const yerel = git(['rev-parse', '--verify', '--quiet', `${IZLEME_REF}^{commit}`], { cwd: BETIK_KOKU, env, zamanAsimi: 15000, azamiBayt: 1 << 16 }).trim()
      if (!SHA_KALIBI.test(yerel)) return null
      // depo dışı nötr dizin: yerel yapılandırma ve uzak adı bu çağrıya karışamaz
      const uzak = git(['ls-remote', GITHUB_ADRESI, 'refs/heads/master'], { cwd: gecici, env, zamanAsimi: 20000, azamiBayt: 1 << 16 }).trim().split(/\s+/)[0]
      if (!SHA_KALIBI.test(uzak) || uzak !== yerel) return null
      dogrulanan = yerel
    }
    const icerik = git(['show', `${dogrulanan}:${yolParcasi}`], { cwd: BETIK_KOKU, env, zamanAsimi: 20000, azamiBayt: 64 * 1024 * 1024 })
    return icerik.length > 0 ? icerik : null
  } catch {
    return null
  } finally {
    if (gecici) rmSync(gecici, { recursive: true, force: true })
  }
}
