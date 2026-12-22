// SİTEDEN GELEN TALEP — SATICIYA İÇ BİLDİRİM E-POSTASI (STS-46 PR-B). SAF modül: Deno/ağ yok, vitest'ten içe aktarılır.
//
// KAPSAM: yalnız SATICIYA (kiracının `firma_ayar` teklif.bildirim_eposta adresi) giden iç bildirim metni. MÜŞTERİYE e-posta GİTMEZ
// (plan §3: doğrulanmamış adrese oltalama ve Resend kotası riski; onay sonuç ekranındadır). Bu dosya alıcı seçmez, gönderim yapmaz.
//
// HTML KAÇIŞI: serbest metin (ad, ihtiyaç, not, firma, ürün notu...) müşteri girdisidir. Her `${…}` `kacir(…)`'dan geçer; kaçış
// fonksiyonu PARAMETREDİR (`_shared/kodlama.ts`'teki `kacir`; bu dosya `.ts` uzantılı içe aktarma yapamaz, kök tsc görür).
// Kapı: INV-CIKTI-KODLAMA-1 (edge-cikti-kodlama-maske) + sts46-satis-talep-uc.

export type Kacis = (s: unknown) => string

export interface BildirimKalemi {
  sku: string
  adet: number
  not: string | null
  /** Katalogdan çözülen ad; çözülemediyse null (satır YİNE listelenir). */
  ad: string | null
  cozuldu: boolean
}

export interface BildirimGirdisi {
  id: string
  tur: 'teklif' | 'geri-arama'
  yol: 'a' | 'b' | null
  ad: string
  eposta: string | null
  telefon: string | null
  firma: string | null
  rol: string | null
  donusKanallari: readonly string[]
  il: string | null
  sektorler: readonly string[]
  projeDurumu: string | null
  zaman: string | null
  projeAdi: string | null
  ekNot: string | null
  muadil: string | null
  montaj: string | null
  siklik: string | null
  ihtiyac: string | null
  teknik: { debi?: string; basinc?: string; ses?: string } | null
  urunler: readonly BildirimKalemi[]
}

export interface IcBildirim {
  subject: string
  html: string
  text: string
  idempotencyKey: string
}

/** Olayın kimliği: talep kimliği (zaman ya da rastgele YOK; notification-standard §B3.2). */
export const bildirimAnahtari = (talepId: string): string => `satis-talep-ic/${talepId}`

/** Kontrol karakterlerini boşluğa çevirir, fazla boşluğu sıkıştırır (konu satırı için). */
export const tekSatir = (s: unknown): string =>
  Array.from(String(s ?? ''))
    .map((ch) => {
      const k = ch.charCodeAt(0)
      return k < 32 || k === 127 ? ' ' : ch
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim()

const TUR_ADI: Record<string, string> = { teklif: 'Teklif talebi', 'geri-arama': 'Geri arama talebi' }
const YOL_ADI: Record<string, string> = { a: 'Ürünü biliyor (A)', b: 'İhtiyacını anlatıyor (B)' }

export function icBildirimOlustur(g: BildirimGirdisi, kacir: Kacis): IcBildirim {
  const referans = g.id.replace(/-/g, '').slice(-8).toUpperCase()
  const turAdi = TUR_ADI[g.tur] ?? g.tur
  const subject = `Siteden ${turAdi.toLowerCase()} #${referans} — ${Array.from(tekSatir(g.ad)).slice(0, 60).join('') || 'Adsız'}`

  const teknikMetin = g.teknik
    ? [g.teknik.debi ? `debi ${g.teknik.debi}` : '', g.teknik.basinc ? `basınç ${g.teknik.basinc}` : '', g.teknik.ses ? `ses ${g.teknik.ses}` : '']
        .filter(Boolean)
        .join(', ')
    : ''

  const alanlar: Array<[string, string]> = [
    ['Tür', turAdi],
    ['Yol', g.yol ? (YOL_ADI[g.yol] ?? g.yol) : ''],
    ['Ad', g.ad],
    ['Firma', g.firma ?? ''],
    ['Rol', g.rol ?? ''],
    ['E-posta', g.eposta ?? ''],
    ['Telefon', g.telefon ?? ''],
    ['Dönüş kanalı', g.donusKanallari.join(', ')],
    ['İl', g.il ?? ''],
    ['Sektör', g.sektorler.join(', ')],
    ['Proje durumu', g.projeDurumu ?? ''],
    ['Zaman', g.zaman ?? ''],
    ['Proje adı', g.projeAdi ?? ''],
    ['Muadil kabul', g.muadil ?? ''],
    ['Montaj', g.montaj ?? ''],
    ['Sıklık', g.siklik ?? ''],
    ['Teknik', teknikMetin],
    ['İhtiyaç', g.ihtiyac ?? ''],
    ['Not', g.ekNot ?? ''],
  ].filter((a): a is [string, string] => a[1] !== '')

  const alanHtml = alanlar
    .map(([etiket, deger]) => `<tr><td><strong>${kacir(etiket)}</strong></td><td>${kacir(deger).replace(/\n/g, '<br>')}</td></tr>`)
    .join('')
  const alanMetin = alanlar.map(([etiket, deger]) => `${etiket}: ${deger}`).join('\n')

  const kalemHtml = g.urunler
    .map(
      (k) =>
        `<li>${kacir(k.cozuldu && k.ad ? k.ad : 'Katalogda bulunamadı')} (${kacir(k.sku)}) — ${kacir(k.adet)} adet${k.not ? `<br><em>Not:</em> ${kacir(k.not)}` : ''}</li>`,
    )
    .join('')
  const kalemMetin = g.urunler
    .map((k) => `- ${k.cozuldu && k.ad ? k.ad : 'Katalogda bulunamadı'} (${k.sku}) — ${k.adet} adet${k.not ? ` (Not: ${k.not})` : ''}`)
    .join('\n')

  const html = [
    '<div style="font-family:Arial,Helvetica,sans-serif;line-height:1.6">',
    `<h2>${kacir(turAdi)} #${kacir(referans)}</h2>`,
    `<table cellpadding="4" style="border-collapse:collapse">${alanHtml}</table>`,
    kalemHtml ? `<p><strong>Ürünler</strong></p><ul>${kalemHtml}</ul>` : '',
    '<p>Bu e-posta siteden gelen talep kaydının iç bildirimidir; müşteriye e-posta gönderilmemiştir.</p>',
    '</div>',
  ].join('')

  const text = [`${turAdi} #${referans}`, '', alanMetin, kalemMetin ? `\nÜrünler:\n${kalemMetin}` : ''].join('\n').trim()

  return { subject, html, text, idempotencyKey: bildirimAnahtari(g.id) }
}
