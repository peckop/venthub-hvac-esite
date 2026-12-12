'use strict'
/**
 * GÜVENLİK HIGH YAŞI (ARC-115, OPS-120 madde 6) — saf fonksiyonlar; ağ yok. Ölçümü dis-kaynak-satirlari.cjs yapar (günde bir, arka planda).
 * Niçin: bir "high" bulgu 7 gün açık kaldı; durum satırı yalnız sayı gösteriyordu, yaş ve alarm numarası yoktu.
 * ALTYAPI panosuna kart AÇMAZ (yazma yetkisi ayrı karar): yalnız haber verir.
 */
const ESIK_GUN = 3

/** Dependabot uyarı listesinden yalnız açık high/critical → [{ no, acildi }] (dış veriden yalnız tamsayı ve tarih alınır). */
function highAyikla(liste) {
  if (!Array.isArray(liste)) throw new Error('uyari listesi degil')
  return liste
    .filter((a) => a && a.state === 'open' && /^(high|critical)$/.test(String(a.security_advisory && a.security_advisory.severity)))
    .filter((a) => Number.isInteger(a.number) && Number.isFinite(Date.parse(a.created_at)))
    .map((a) => ({ no: a.number, acildi: new Date(a.created_at).toISOString() }))
}

/** Eşiği (3 günden FAZLA) aşan uyarı varsa tek satır, yoksa null. */
function guvenlikSatiri(uyarilar, simdi = Date.now()) {
  const eski = (Array.isArray(uyarilar) ? uyarilar : [])
    .map((u) => ({ no: u && u.no, gun: Math.floor((simdi - Date.parse(u && u.acildi)) / 86400000) }))
    .filter((u) => Number.isInteger(u.no) && u.gun > ESIK_GUN)
    .sort((a, b) => b.gun - a.gun)
  if (eski.length === 0) return null
  const adlar = eski.slice(0, 5).map((u) => '#' + u.no + ' (' + u.gun + ' gun)').join(', ')
  return '⛔GUVENLIK: high ' + eski[0].gun + ' gun acik · dependabot ' + adlar + ' · OPS: ALTYAPI panosuna uyari basina tek kart (baslikta numara)'
}

module.exports = { highAyikla, guvenlikSatiri, ESIK_GUN }
