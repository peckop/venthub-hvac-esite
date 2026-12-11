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
const { execFileSync } = require('node:child_process')
const bak = require('./wrongstack-etiket-bak.cjs')

const DOSYA_ADI = 'wrongstack-etiket-durum.json'
const TAZE_MS = 24 * 60 * 60 * 1000
const SOGUMA_MS = 60 * 60 * 1000
const AG_ZAMAN_ASIMI_MS = 8000
const TABAN_YOLU = path.join(__dirname, '..', '..', 'tools', 'wrongstack-mcp', 'etiket-taban.json')
const DEPO = 'WrongStack/WrongStack'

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

/** Son başarısız tazeleme denemesi bir saatten yeni mi (her açılışta ağa çıkılmasın). SAF. */
const sogumadaMi = (kayit, simdi) => !!kayit && typeof kayit.deneme === 'number' && simdi - kayit.deneme < SOGUMA_MS

/** "v1.8.4" → başlıkta "1.8.4" geçen açık kart (1.8.40, 11.8.4, 1.8.4.2 sayılmaz). SAF. */
function etiketKarti(etiket, kartlar) {
  const cekirdek = String(etiket || '').replace(/^v/, '')
  if (!cekirdek) return null
  const kacis = cekirdek.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`(^|[^0-9.])v?${kacis}(?![0-9]|\\.\\d)`)
  return (kartlar || []).find((k) => re.test(String(k.title || ''))) || null
}

/**
 * Açılış satırı ya da ''. SAF. `kartlar` null → kart listesi ölçülemedi → sessiz ("kart yok" denmez).
 * `taban` verilirse önbellekteki etiket güncel tabandan büyük değilse sessiz (taban ilerlediyse eski uyarı biter).
 */
function satir(kayit, kartlar, taban) {
  const d = kayit && kayit.durum
  if (!d || d.durum !== 'yeni' || !Array.isArray(kartlar)) return ''
  if (!bak.surumCoz(d.yeni) || !bak.surumCoz(d.taban)) return ''
  if (taban && (!bak.surumCoz(taban) || bak.surumKarsilastir(d.yeni, taban) <= 0)) return ''
  const yeni = String(d.yeni).trim()
  const eski = String(taban || d.taban).trim()
  const kart = etiketKarti(yeni, kartlar)
  const bas = `WRONGSTACK: yeni etiket ${yeni} (taban ${eski})`
  if (kart) {
    const no = (String(kart.title).match(/^\s*([A-Z][A-Z0-9]{1,3}-\d+)/) || [])[1] || kart.id
    return `${bas} · kart: ${no}`
  }
  return `${bas} · ARAÇ'ta açık kart YOK: kart aç (yükselt / bekle hükmü + taban güncellemesi; ARC-365/367). Karşılaştırma: https://github.com/${DEPO}/compare/${eski}...${yeni}`
}

/** Kısa zaman aşımlı, yalnız GET ağ (bak.gercekAg ile aynı sınır, daha kısa süre). */
function kisaAg() {
  return {
    getir: async (yol) => {
      try {
        return JSON.parse(execFileSync('gh', ['api', yol], { encoding: 'utf8', stdio: 'pipe', timeout: AG_ZAMAN_ASIMI_MS, windowsHide: true }))
      } catch {
        const err = new Error(`gh api ${yol} basarisiz`)
        err.sinif = 'gecici'
        throw err
      }
    },
  }
}

/** Önbelleği tazeler. Ölçülemezse eski sonuca dokunmaz, yalnız deneme damgası yazar (soğuma). */
async function tazele({ yol = onbellekYolu(), ag = kisaAg(), simdi = Date.now() } = {}) {
  let durum
  try {
    durum = await bak.kontrolEt({ tabanYolu: TABAN_YOLU, ag, npm: async () => 'belirsiz' })
  } catch {
    durum = { durum: 'bozuk' }
  }
  fs.mkdirSync(path.dirname(yol), { recursive: true })
  if (durum.durum === 'belirsiz' || durum.durum === 'bozuk') {
    fs.writeFileSync(yol, JSON.stringify({ ...(onbellekOku(yol) || {}), deneme: simdi }))
    return null
  }
  const kayit = { saat: simdi, durum: { durum: durum.durum, taban: durum.taban, yeni: durum.yeni } }
  fs.writeFileSync(yol, JSON.stringify(kayit))
  return kayit
}

function guncelTaban() {
  try {
    return bak.tabanOku(TABAN_YOLU)
  } catch {
    return null
  }
}

/** Açılış: önbellekten satır; bayatsa ayrık tazeleme. `baslat`, `kartlar`, `taban` enjekte edilebilir (test). */
function acilisSatiri({ yol = onbellekYolu(), simdi = Date.now(), kartlar, baslat, taban } = {}) {
  if (process.env.VENTHUB_ETIKET_SATIRI_KAPAT === '1') return ''
  const kayit = onbellekOku(yol)
  if (!tazeMi(kayit, simdi) && !sogumadaMi(kayit, simdi)) {
    try {
      ;(baslat || ayrikTazele)()
    } catch {
      /* fail-open */
    }
  }
  if (!kayit || !kayit.durum || kayit.durum.durum !== 'yeni') return ''
  const t = taban === undefined ? guncelTaban() : taban
  if (!t || !satir(kayit, [], t)) return '' // taban yetiştiyse kart listesi için süreç açılmaz
  const liste = kartlar !== undefined ? kartlar : require('./once-elindeki-is.cjs').acikKartlar()
  return satir(kayit, liste, t)
}

/** Ayrık tazeleme: gizli konsollu kopuk başlatıcı (INV-KOPUK-1; doğrudan detached yasak). */
function ayrikTazele() {
  require('./kopuk-baslat.cjs').kopukBaslat(__filename, ['--tazele'])
}

module.exports = { satir, etiketKarti, tazeMi, sogumadaMi, tazele, acilisSatiri, onbellekYolu, TAZE_MS, SOGUMA_MS }

if (require.main === module && process.argv.includes('--tazele')) {
  tazele().then(
    () => process.exit(0),
    () => process.exit(0)
  )
}
