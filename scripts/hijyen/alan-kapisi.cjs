#!/usr/bin/env node
'use strict'
/**
 * ALAN KAPISI (ARC-256, salt-okuma, UYARI: engel değil).
 * PR'ın değişen dosyalarını, PR'ı açan rolün kartındaki `## Dosyalar` satırıyla karşılaştırır; satırın dışında kalanı listeler.
 * Rol dal önekinden gelir (`arac/...` → docs/roller/ARAC.md). Önek bir rol kartına çıkmıyorsa kapı SESSİZ kalır (rol bilinmiyor).
 *
 * Sınır (adıyla): Dosyalar satırı serbest metindir. Yalnız yol-benzeri parçalar (içinde `/` ya da `*` olan) desen sayılır; parantez
 * içindeki ad desenleri ("arac-envanteri*") test dosyası adı sayılır ve `__tests__`/`.test.` dosyaları HİÇ denetlenmez (testler sahibinin
 * dosyasıyla birlikte gelir). Satırda hiç yol deseni yoksa kapı SESSİZ kalır (denetlenecek bir şey yok).
 * Bilinen sınırlar (denetçi hükmü, 28 Aralık): (1) test dosyaları HİÇ denetlenmez (başka rolün test dosyasına dokunmak sessiz kalır);
 * (2) parantez DIŞINDaki kısıt sözcükleri ("yalnız kapı ve test altyapısı için") okunmaz, desen tam sahiplik sayılır (apps/site/e2e/**);
 * (3) yalnız `<rol>/...` dalları denetlenir (`claude/...` önekli dallar kapı dışı); (4) ritüel bağlantısı kaynak metin okumasıyla sınanır, gerçek ritüel koşusuyla değil;
 * (5) ritüelde yalnız origin/master ile birebir ise çalışır: bu modül master'a inene kadar uyarı üretmez.
 * Çıktı yalnız uyarıdır; birleştirmeyi hiçbir koşulda durdurmaz. Cetvel: docs/roller/<ROL>.md, docs/roller/ARAC-kurallar.md.
 */
const fs = require('fs')
const path = require('path')

/** Dal adından rol (küçük harf önek); `x/y` değilse ''. */
function rolOnekiniAl(dal) {
  const m = /^([a-z][a-z0-9-]*)\//.exec(String(dal || ''))
  return m ? m[1] : ''
}

/** Rol kartından `## Dosyalar` bölümünün metni; yoksa null. */
function dosyalarSatiri(kartMetni) {
  const metin = String(kartMetni || '')
  const bas = /^##[ \t]+Dosyalar[ \t]*\r?\n/m.exec(metin)
  if (!bas) return null
  const kalan = metin.slice(bas.index + bas[0].length)
  const son = kalan.search(/^##[ \t]/m)
  return (son < 0 ? kalan : kalan.slice(0, son)).trim()
}

/** Serbest metinden yol desenleri: parantez DIŞINDA kalan, `/` ya da `*` içeren parçalar. */
function desenleriCikar(satir) {
  const disi = String(satir || '').replace(/\([^)]*\)/g, ' ')
  const bulunan = disi.match(/[A-Za-z0-9_.@{}*-]+(?:\/[A-Za-z0-9_.@{}*-]*)+/g) || []
  return [...new Set(bulunan.map((d) => d.replace(/[.,;]+$/, '')))]
}

/** `**` ve `*` destekli yol deseni → eşleşir mi (bölü işareti normalize). */
function eslesir(desen, yol) {
  const d = desen.replace(/\\/g, '/')
  const re = new RegExp('^' + d.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*') + '$')
  return re.test(yol.replace(/\\/g, '/'))
}

/**
 * Kapının denetlediği roller. ÖLÇÜLDÜ (28 Aralık, son 60 birleşmiş PR): kartı güncel olmayan rollerde uyarı oranı yüksek
 * (URUN kartı hâlâ eski src/ yollarını sayıyor, apps/site işleri hep "dışarıda" çıkıyor); gürültülü kapı okunmaz (§25).
 * Bir rolün kartı HARİTA tarafından güncellenip ölçülünce buraya eklenir.
 */
const DENETLENEN_ROLLER = Object.freeze(['ARAC'])

const TEST_YOLU = /(?:^|\/)__tests__\/|\.(?:test|spec)\.[cm]?[jt]sx?$/

/**
 * @param {string} dal PR dalı
 * @param {string[]} dosyalar PR'ın değişen dosyaları
 * @param {(rol: string) => string|null} kartOku rol (BÜYÜK) → kart metni ya da null
 * @returns {{durum: 'sessiz'|'temiz'|'uyari', rol: string, disarida: string[], sebep?: string}}
 */
function alanKontrol(dal, dosyalar, kartOku) {
  const onek = rolOnekiniAl(dal)
  if (!onek) return { durum: 'sessiz', rol: '', disarida: [], sebep: 'dal rol oneki tasimiyor' }
  const rol = onek.toUpperCase()
  if (!DENETLENEN_ROLLER.includes(rol)) return { durum: 'sessiz', rol, disarida: [], sebep: 'rol denetlenen listede degil' }
  let kart = null
  try { kart = kartOku(rol) } catch { kart = null }
  if (!kart) return { durum: 'sessiz', rol, disarida: [], sebep: 'rol karti bulunamadi' }
  const satir = dosyalarSatiri(kart)
  if (!satir) return { durum: 'sessiz', rol, disarida: [], sebep: 'Dosyalar satiri yok' }
  const desenler = desenleriCikar(satir)
  if (desenler.length === 0) return { durum: 'sessiz', rol, disarida: [], sebep: 'Dosyalar satirinda yol deseni yok' }
  const disarida = (dosyalar || []).filter((y) => !TEST_YOLU.test(y) && !desenler.some((d) => eslesir(d, y)))
  return { durum: disarida.length ? 'uyari' : 'temiz', rol, disarida }
}

/** Rol kartını `docs/roller/<ROL>.md` yolundan okur (kök: depo kökü). */
function kartOkuyucu(kok) {
  return (rol) => {
    const yol = path.join(kok, 'docs', 'roller', rol + '.md')
    return fs.existsSync(yol) ? fs.readFileSync(yol, 'utf8') : null
  }
}

module.exports = { DENETLENEN_ROLLER, rolOnekiniAl, dosyalarSatiri, desenleriCikar, eslesir, alanKontrol, kartOkuyucu }
