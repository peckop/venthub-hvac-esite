/**
 * KTL-306 D1a-2 · Genel veri paketi yazıcısının komut satırı çözümlemesi: TEK yer.
 *
 * `veri-paketi-yaz.mjs` (`argumanlar`) ve `_ops-onay.mjs` (modül düzeyi kapı, `paketAdi`) AYNI işlevden geçer; böylece kapının
 * onayladığı paket adı ile yazıcının yazdığı paket adı ayrışamaz (ayrıştırıcı farkı yok). Bu dosya yalnız `node:` yerleşiklerine ve
 * saf kurallara (`veri-paketi-kurallar.mjs`, hiçbir şey içe aktarmaz) bağlıdır; `veri-paketi-yaz.mjs` ya da `_ops-onay.mjs` içe aktarmaz
 * (döngü ve `main()` yan etkisi olmasın diye).
 *
 * `--paket` yalnız BİR KEZ verilir (yineleme: hata) ve yalnız `--paket <ad>` biçiminde (`--paket=<ad>` bilinmeyen argümandır).
 */
import { PAKET_AD } from './veri-paketi-kurallar.mjs'

const DEGERLI = ['paket', 'cikti', 'rollback', 'beklenen-ozet']

/**
 * @param {string[]} argv betik adından sonraki argümanlar (process.argv.slice(2))
 * @returns {{ apply: boolean, paket?: string, cikti?: string, rollback?: string, 'beklenen-ozet'?: string }}
 */
export function argumanlar(argv) {
  /** @type {{ apply: boolean, paket?: string, cikti?: string, rollback?: string, 'beklenen-ozet'?: string }} */
  const a = { apply: false }
  for (let i = 0; i < argv.length; i++) {
    const ad = argv[i].startsWith('--') ? argv[i].slice(2) : null
    if (ad === 'apply') { a.apply = true; continue }
    if (!ad || !DEGERLI.includes(ad)) throw new Error(`bilinmeyen argüman: ${argv[i]}`)
    if (ad === 'paket' && Object.hasOwn(a, 'paket')) throw new Error('--paket yalnız bir kez verilir')
    const d = argv[++i]
    if (!d || d.startsWith('--')) throw new Error(`--${ad} değer ister`)
    a[/** @type {'paket' | 'cikti' | 'rollback' | 'beklenen-ozet'} */ (ad)] = d
  }
  return a
}

/**
 * Komut satırındaki paket adı; `--paket` yoksa null. Ad `PAKET_AD` biçiminde değilse hata (yol kaçırma: `../x`, boşluk, `:` red).
 * Kapı (`_ops-onay.mjs`) ve yazıcı bu işlevle (ve `argumanlar` ile) aynı sonucu görür.
 * @param {string[]} argv
 * @returns {string | null}
 */
export function paketAdi(argv) {
  const ad = argumanlar(argv).paket
  if (ad === undefined) return null
  if (!PAKET_AD.test(ad)) throw new Error(`--paket adı geçersiz: ${ad}`)
  return ad
}
