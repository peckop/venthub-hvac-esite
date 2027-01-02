#!/usr/bin/env node
'use strict'

/**
 * PreToolUse(SendMessage) — UNOPIM YAZIM ONAYI KAPISI (ARC-416, OPS isteği 15 Aralık).
 *
 * NİÇİN: 15 Ara KTL-153'te OPS, UnoPIM'de 720 Türkçe ada marka yazdırmayı kendi başına onayladı; Recep "referans UnoPIM,
 * kafana göre takılma" dedi (aynı tür hata 11 Ara'da da oldu). UnoPIM verisi Recep'in referansıdır; değiştirme onayı OPS'un değil.
 *
 * NE YAPAR: gönderen OPS penceresiyse ve mesaj UnoPIM'e veri yazımı onayı gibi okunuyorsa (UnoPIM + `--uygula` / "yazım onay" /
 * "yazabilirsin" gibi bir kalıp, ikisi birbirine 120 karakterden yakın) VE son 30 dakikada recep-sozu-defterinde ya UnoPIM'i
 * anan bir Recep sözü ya da mesajdaki kart/karar numarasına verilmiş olumlu bir karar yoksa mesajı DURDURUR. Geri alma
 * (`--geri-al`, "geri al") muaftır. Kapı SIKILAŞTIRIR, hiçbir kapıyı gevşetmez.
 *
 * SINIR: sezgiseldir. Olumlu karar numarası yeter; kararın UnoPIM yazımına ait olduğunu doğrulayamaz (Recep'in sözü mesajda
 * ayrıca yazılmalı). Yanlış durdurma bir yeniden yazımdır; kaçan onay yine OPS disiplinidir.
 *
 * FAIL-OPEN: stdin bozuk, gönderen OPS değil/bilinmiyor, defter yok ya da okunamıyor, her hata → mesaj gider.
 * Vana: VENTHUB_UNOPIM_KAPI_KAPAT=1.
 *
 * stdin: { tool_name, tool_input: { to, message }, cwd, agent_type, session_id }
 */
const fs = require('fs')
const path = require('path')

const PENCERE = 30 * 60 * 1000
const YAKIN = 120
const OLUMLU = new Set(['evet', 'kabul', 'onay', 'olur', 'tamam'])
// Katlanmış (ASCII, küçük harf) metinde yazım onayı kalıpları.
const YAZIM = '(?:yazim\\w*|yazma\\w*|yazil\\w*|guncelle\\w*|uygula\\w*)'
const ONAY = '(?:onay\\w*|izn?i\\w*|izin\\w*|serbest\\w*|tamam\\w*)'
const ONAY_KALIPLARI = [
  /--uygula\b/g,
  new RegExp(YAZIM + '\\s+(?:\\w+\\s+){0,2}' + ONAY, 'g'),
  new RegExp(ONAY + '\\s+(?:(?!kart|rapor|not)\\w+\\s+){0,3}' + YAZIM, 'g'),
  /\b(?:yazabilirsin|yazabilirsiniz|yazilabilir|yazilsin|yazin|yazdir\w*|uygulayabilirsin|uygula)\b/g,
  /\bunopim\W{0,4}\w{0,3}\s+(?:\w+\s+){0,2}yaz\b/g,
]
const OLUMSUZ = /\b(?:yok|degil|yasak|olmaz|verme\w*|bekle\w*|alinmadi|sor(?:uyorum|ulmal\w*|ulacak|un)?|durdur\w*)\b/
// "sorun yok", "engel yok", "yasak degil" onayı pekiştirir; olumsuz sayılmaz.
const PEKISTIRICI = /\b(?:sorun|engel\w*|mahzur\w*|sakinca\w*|problem|risk)\s+(?:yok|olmaz|degil)\b|\bproblem\s+degil\b|\byasak\s+degil\b/g
// Yalnız bayrak muaf eder; doğal dilde "geri al" geçmesi başka bir yazım onayını aklamaz (güvenlik taraması).
const GERI_AL = /--geri-al\b/
// Yalnız açık onay sözcükleri; "yaz"/"uygula" gövdesi onay sayılmaz ("yazma" ile karışır). Olumsuzlama kümesi geniştir.
const SOZ_OLUMLU = /\b(?:evet|tamam|onay\w*|olur|kabul|serbest|yazabilirsin\w*)\b/
const SOZ_OLUMSUZ = /\?|\bm[iu]\b|\b(?:hayir|ret|reddet\w*|yok|degil|yasak|olmaz|dokunma\w*|yapma\w*|verme\w*|durdur\w*|iptal|bekle\w*|yazma\w*|\w{2,}(?:ma|me)(?:yin|yiniz|sin|yacak|yacagiz|dan|z)|\w{2,}m[ie]yor\w*|\w*m[ae]m[ae]\w*|\w*mad[ie]\w*)\b/
// Olumsuzluk taramasından önce açık isim kalıpları ayıklanır ("yazma islemini onayliyorum" olumsuz değildir).
const SOZ_ISIM = /\byazma\s+(?:islem(?:i|ini|in)?|onay(?:i|ini|in)?|izn?i(?:ni)?|yetki(?:si|sini)?|is(?:i|ini)?)\b/g

function katla(m) {
  return require(path.join(__dirname, '..', '..', 'scripts', 'board', 'pencere-adlari.cjs')).katla(String(m || '')).toLowerCase()
}

/** Mesaj UnoPIM'e yazım onayı mı? SAF. Dönüş: eşleşen kalıp metni ya da ''. */
function yazimOnayi(mesaj) {
  const m = katla(mesaj)
  if (!m.includes('unopim')) return ''
  if (GERI_AL.test(m)) return ''
  const konumlar = []
  let e
  for (const re of ONAY_KALIPLARI) {
    re.lastIndex = 0
    while ((e = re.exec(m)) !== null) konumlar.push({ bas: e.index, bit: e.index + e[0].length, metin: e[0] })
  }
  for (const k of konumlar) {
    const yakin = m.slice(Math.max(0, k.bas - YAKIN), k.bit + YAKIN)
    if (!yakin.includes('unopim')) continue
    if (/^guncelle/.test(k.metin) && /\b(?:kart|rapor|not)\w*\s+$/.test(m.slice(Math.max(0, k.bas - 25), k.bas))) continue // "rapor güncellemesi tamam" kart/rapor bakımıdır
    const cevre = m.slice(Math.max(0, k.bas - 30), k.bit + 30).replace(PEKISTIRICI, ' ')
    // --uygula bayrağı hiçbir olumsuz sözcükle aklanmaz; kalıbı izleyen cümle soru ise onay değildir
    if (!/--uygula/.test(k.metin)) {
      if (OLUMSUZ.test(cevre.replace(k.metin, ' '))) continue
      if (/^[^.!\n]{0,40}\?/.test(m.slice(k.bit))) continue
    }
    return k.metin
  }
  return ''
}

/** Mesajdaki kart ve karar numaraları (katlanmış metin). */
function numaralar(mesaj) {
  const m = katla(mesaj)
  const kartlar = new Set(m.match(/\b(?:[a-z]{2,4}|3d)-\d{1,5}\b/g) || [])
  const kararlar = new Set((m.match(/(?<![\d\-:/.])\d{3,4}(?!\d|[\-:/]|\.\d)/g) || []))
  return { kartlar, kararlar }
}

/** Son 30 dk'da bu onayı destekleyen bir Recep sözü var mı? SAF (kayıtlar dışarıdan). */
function sozVarMi(mesaj, kayitlar, simdi) {
  const { kartlar, kararlar } = numaralar(mesaj)
  for (const k of kayitlar) {
    const ts = Date.parse(k.ts)
    if (!Number.isFinite(ts) || simdi - ts > PENCERE || ts > simdi + 60000) continue
    if (k.belirsiz || k.karisik) continue // ARC-420: konuşmacısı belirsiz ya da asistanla başlayan (sahte etiket riski) sesli döküm onay sayılmaz; geri alma defterde görünür kalır
    const soz = katla(k.soz)
    // Çıplak anma yetmez: söz olumlu olmalı, olumsuzlama taşımamalı ("UnoPIM'e dokunma" onay değildir).
    const olumlu = SOZ_OLUMLU.test(soz) && !SOZ_OLUMSUZ.test(soz.replace(SOZ_ISIM, ' '))
    if (olumlu && soz.includes('unopim')) return true
    if (olumlu && [...kartlar].some((kart) => new RegExp('(?<![a-z0-9-])' + kart + '(?![0-9])').test(soz))) return true
    if (k.no && kararlar.has(String(k.no)) && OLUMLU.has(katla(k.cevap))) return true
  }
  return false
}

const NEDEN =
  "UnoPIM verisi Recep'in referansıdır; OPS değiştirme onayı veremez, önce Recep'e tek soru. " +
  "(Recep'in sözü varsa mesajda kart ya da karar numarasını yaz; son 30 dakikada defterde olumlu söz görünmeli. Geri alma muaftır: --geri-al.)"

/** Karar: { red: string } ya da null. */
function degerlendir(girdi, kayitlar, simdi = Date.now()) {
  if (!girdi || girdi.tool_name !== 'SendMessage' || !girdi.tool_input) return null
  const mesaj = girdi.tool_input.message
  if (typeof mesaj !== 'string' || !yazimOnayi(mesaj)) return null
  if (sozVarMi(mesaj, kayitlar, simdi)) return null
  return { red: NEDEN }
}

function gonderenOps(girdi) {
  const pk = require(path.join(__dirname, '..', '..', 'scripts', 'board', 'pencere-kimligi.cjs'))
  return pk.rolAdi(pk.agentAdi({ cwd: girdi.cwd, agentType: girdi.agent_type })) === 'OPS'
}

module.exports = { yazimOnayi, sozVarMi, degerlendir, NEDEN }

if (require.main === module) {
  try {
    if (process.env.VENTHUB_UNOPIM_KAPI_KAPAT !== '1') {
      const girdi = JSON.parse(fs.readFileSync(0, 'utf8'))
      if (girdi && girdi.tool_name === 'SendMessage' && gonderenOps(girdi)) {
        const defter = require(path.join(__dirname, '..', '..', 'scripts', 'board', 'recep-sozu-defteri.cjs'))
        // Defter hiç yoksa ölçülemedi: açık (fail-open).
        if (fs.existsSync(defter.defterYolu())) {
          const karar = degerlendir(girdi, defter.kayitlariOku())
          if (karar) {
            process.stdout.write(
              JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: karar.red } }),
            )
          }
        }
      }
    }
  } catch {
    // fail-open
  }
  process.exit(0)
}
