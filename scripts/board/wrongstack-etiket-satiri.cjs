#!/usr/bin/env node
'use strict'

/**
 * WRONGSTACK ETİKET SATIRI (ARC-367, OPS 7 Aralık; ARC-365 kararı 3).
 *
 * NİÇİN: haftalık `wrongstack-etiket-kontrol.yml` yeni etiket bulunca yalnız KIRMIZI biter. 9, 16, 23 ve 30 Kasım'daki
 * dört kırmızıda kart açılmadı ve iş dört hafta sahipsiz kaldı. CI Kanban'a yazamaz: iş akışı yalnız okur (yazma izni ve
 * sır yok) ve Kanban yerel süreçtir. Bu yüzden sinyal ARAÇ penceresinin AÇILIŞ satırına taşınır; kartı pencere açar
 * (kanca MCP'ye yazamaz).
 *
 * NE YAPAR:
 *  · `satir(durum, kartlar)` SAF: önbellekteki durum "yeni" ise açık kartlarda etiketi arar; kart yoksa "kart aç" satırı,
 *    varsa kart numarası. Etiket yok / ölçülemedi / önbellek yok → boş (sessiz).
 *  · `acilisSatiri()`: önbelleği okur (açılışta ağ BEKLENMEZ); önbellek 24 saatten eskiyse ya da yoksa tazelemeyi ayrık
 *    süreçte başlatır (`--tazele`), yeni sonuç bir sonraki açılışta görünür.
 *  · `--tazele`: `wrongstack-etiket-bak.cjs`'nin `kontrolEt`'ini kısa zaman aşımlı GET ile koşar, önbelleğe yazar.
 *
 * Fail-open: her hata sessiz. Önbellek depo dışında (pano dizini). Vana: VENTHUB_ETIKET_SATIRI_KAPAT=1.
 */

const fs = require('node:fs')
const path = require('node:path')
const { execFileSync, spawn } = require('node:child_process')
const bak = require('./wrongstack-etiket-bak.cjs')

const DOSYA_ADI = 'wrongstack-etiket-durum.json'
const TAZE_MS = 24 * 60 * 60 * 1000
const AG_ZAMAN_ASIMI_MS = 8000
const TABAN_YOLU = path.join(__dirname, '..', '..', 'tools', 'wrongstack-mcp', 'etiket-taban.json')

const panoDizini = () => process.env.VENTHUB_BOARD_DIR || require('./pano-dizini.cjs').VARSAYILAN
const onbellekYolu = (dizin = panoDizini()) => path.join(dizin, DOSYA_ADI)

function onbellekOku(yol = onbellekYolu()) {
  try {
    return JSON.parse(fs.readFileSync(yol, 'utf8'))
  } catch {
    return null
  }
}

/** Önbellek taze mi. SAF. */
const tazeMi = (kayit, simdi) => !!kayit && typeof kayit.saat === 'number' && simdi - kayit.saat < TAZE_MS

/** "v1.8.4" → başlıkta "1.8.4" geçen açık kart. SAF. */
function etiketKarti(etiket, kartlar) {
  const cekirdek = String(etiket || '').replace(/^v/, '')
  if (!cekirdek) return null
  const kacis = cekirdek.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`(^|[^0-9.])v?${kacis}(?![0-9])`)
  return (kartlar || []).find((k) => re.test(String(k.title || ''))) || null
}

/** Açılış satırı ya da ''. SAF. */
function satir(kayit, kartlar) {
  const d = kayit && kayit.durum
  if (!d || d.durum !== 'yeni' || !d.yeni) return ''
  const kart = etiketKarti(d.yeni, kartlar)
  const bas = `WRONGSTACK: yeni etiket ${d.yeni} (taban ${d.taban || '?'})`
  if (kart) {
    const no = (String(kart.title).match(/^\s*([A-Z]{2,4}-\d+)/) || [])[1] || kart.id
    return `${bas} · kart: ${no}`
  }
  return `${bas} · ARAÇ'ta açık kart YOK: kart aç (yükselt / bekle hükmü + taban güncellemesi; ARC-365/367). Karşılaştırma: ${d.compare || ''}`
}

/** Kısa zaman aşımlı, yalnız GET ağ (bak.gercekAg ile aynı sınır, daha kısa süre). */
function kisaAg() {
  return {
    getir: async (yol) => {
      try {
        return JSON.parse(execFileSync('gh', ['api', yol], { encoding: 'utf8', stdio: 'pipe', timeout: AG_ZAMAN_ASIMI_MS }))
      } catch (e) {
        const err = new Error(`gh api ${yol} basarisiz`)
        err.sinif = 'gecici'
        throw err
      }
    },
  }
}

/** Önbelleği tazeler. Ölçülemezse eski önbelleğe dokunmaz. */
async function tazele({ yol = onbellekYolu(), ag = kisaAg(), simdi = Date.now() } = {}) {
  const durum = await bak.kontrolEt({ tabanYolu: TABAN_YOLU, ag, npm: async () => 'belirsiz' })
  if (durum.durum === 'belirsiz' || durum.durum === 'bozuk') return null
  const kayit = { saat: simdi, durum: { durum: durum.durum, taban: durum.taban, yeni: durum.yeni, compare: durum.compare } }
  fs.mkdirSync(path.dirname(yol), { recursive: true })
  fs.writeFileSync(yol, JSON.stringify(kayit))
  return kayit
}

/** Açılış: önbellekten satır; bayatsa ayrık tazeleme. `baslat` ve `kartlar` enjekte edilebilir (test). */
function acilisSatiri({ yol = onbellekYolu(), simdi = Date.now(), kartlar, baslat } = {}) {
  if (process.env.VENTHUB_ETIKET_SATIRI_KAPAT === '1') return ''
  const kayit = onbellekOku(yol)
  if (!tazeMi(kayit, simdi)) {
    try {
      ;(baslat || ayrikTazele)()
    } catch {
      /* fail-open */
    }
  }
  if (!kayit || !kayit.durum || kayit.durum.durum !== 'yeni') return ''
  const liste = kartlar || require('./once-elindeki-is.cjs').acikKartlar()
  return satir(kayit, liste)
}

function ayrikTazele() {
  const c = spawn(process.execPath, [__filename, '--tazele'], { detached: true, stdio: 'ignore', windowsHide: true })
  c.unref()
}

module.exports = { satir, etiketKarti, tazeMi, tazele, acilisSatiri, onbellekYolu, TAZE_MS }

if (require.main === module && process.argv.includes('--tazele')) {
  tazele().then(
    () => process.exit(0),
    () => process.exit(0)
  )
}
