/**
 * Panel tarih biçimi (TSR-277): ekranlarda tarih TEK işlevle yazılır, `GG.AA.YYYY` (prototip "23.12.2026").
 * Gün, işletmenin saat diliminde okunur (kayıt günü); sunucunun ya da tarayıcının saat diliminden ve UTC gününden bağımsızdır,
 * böylece sunucu ve istemci aynı metni üretir (hidrasyon uyuşmazlığı yok). Boş ya da geçersiz girdi boş metin verir; çağıran boşu çizmez.
 */
const ZAMAN_DILIMI = 'Europe/Istanbul'

const bicimleyici = new Intl.DateTimeFormat('en-GB', { timeZone: ZAMAN_DILIMI, day: '2-digit', month: '2-digit', year: 'numeric' })

export function panelTarih(iso: string | null | undefined): string {
  if (iso === null || iso === undefined || iso === '') return ''
  const t = new Date(iso)
  if (Number.isNaN(t.getTime())) return ''
  const parca = Object.fromEntries(bicimleyici.formatToParts(t).map((p) => [p.type, p.value]))
  return `${parca.day}.${parca.month}.${parca.year}`
}
