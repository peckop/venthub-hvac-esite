'use strict'
/**
 * İSTEM SINIFI (ARC-368) — kullanıcı istemi bütünüyle bir makine zarfı mı?
 *
 * Neden: altı tüketici (söz defteri, son konuşma dökümü, hafıza sorusu kancası, pencere kilidi, ders sorgusu) aynı soruya
 * ayrı listelerle cevap veriyordu ve listeler tutarsızdı (8 Aralık ölçümü: söz defteri `<side-sessions-event>`'i Recep sözü
 * saydı, hafıza sorusu kancası istemin başındaki `<system-reminder>` yüzünden zarfı göremedi). Tek liste burada.
 *
 * İki ayrı küme:
 *  - ZARFLAR: istem bu etiketle (ya da çerçeve satırıyla) BAŞLIYORSA istemin tamamı makinedir.
 *  - BAGLAM_ETIKETLERI: harness'in istemin önüne eklediği bağlam bloğu; ardından insan metni gelebilir
 *    (`<artifact-view-context>` sonrasında Recep'in sözü ölçüldü). Bunlar makine SAYILMAZ, yalnız atlanır.
 * Blok soyan tüketici (söz defteri) iki listeyi de blok olarak siler; karar veren tüketici makineTuru() çağırır.
 */

/** [etiket, tür] */
const ZARFLAR = [
  ['task-notification', 'gorev-bildirimi'],
  ['cross-session-message', 'pencere-mesaji'],
  ['agent-message', 'alt-ajan'],
  ['scheduled-task', 'zamanlanmis-gorev'],
  ['ci-monitor-event', 'ci-olayi'],
  ['side-sessions-event', 'yan-oturum'],
  ['command-name', 'yerel-komut'],
  ['command-message', 'yerel-komut'],
  ['command-args', 'yerel-komut'],
  ['local-command-stdout', 'yerel-komut'],
  ['local-command-caveat', 'yerel-komut'],
]
const ZARF_ETIKETLERI = ZARFLAR.map((z) => z[0])

/** Etiketsiz harness çerçeveleri: [desen (istemin başına çapalı), tür]. */
const CERCEVELER = [
  [/^Another Claude session sent a message/, 'pencere-mesaji'],
  [/^\[Cross-session[^\]\n]*\]/, 'pencere-mesaji'],
  [/^\[SYSTEM NOTIFICATION/, 'sistem-bildirimi'],
  [/^\[Subagent hand-back\]/, 'alt-ajan'],
  [/^Tool loaded\.?\s*$/, 'arac-yuklendi'],
]

const BAGLAM_ETIKETLERI = ['system-reminder', 'artifact-view-context']
const BASTAKI_BAGLAM = new RegExp(`^\\s*<(${BAGLAM_ETIKETLERI.join('|')})\\b[^>]*>[\\s\\S]*?</\\1>`)

/** Baştaki bağlam bloklarını ve boşluğu atar (kapanmamış bağlam bloğu atılmaz: sonrası belirsiz). */
function bastakiBaglamiAt(metin) {
  let m = String(metin)
  for (let i = 0; i < 20; i++) {
    const s = m.replace(BASTAKI_BAGLAM, '')
    if (s === m) break
    m = s
  }
  return m.trimStart()
}

/**
 * İstem bütünüyle makine zarfıysa türünü, değilse null döner. SAF.
 * @param {unknown} metin
 * @returns {string|null}
 */
function makineTuru(metin) {
  if (typeof metin !== 'string') return null
  const m = bastakiBaglamiAt(metin)
  // Açılış etiketi: ilk öznitelik `ad=` biçiminde ya da hiç yok, gerisi `>`'a kadar serbest; öz-kapanan da kabul.
  // "<scheduled-task etiketi neden… A->B" gibi etiketi anan Recep cümlesi zarf sayılmaz (ARC-361 testi, denetçi tur 2).
  const e = /^<([a-z][\w-]*)(?:\s+[\w:.-]+\s*=[^>]*)?\s*\/?>/i.exec(m)
  if (e) {
    const z = ZARFLAR.find((x) => x[0] === e[1].toLowerCase())
    if (z) return z[1]
  }
  for (const [re, tur] of CERCEVELER) if (re.test(m)) return tur
  return null
}

module.exports = { ZARFLAR, ZARF_ETIKETLERI, BAGLAM_ETIKETLERI, CERCEVELER, makineTuru, bastakiBaglamiAt }
