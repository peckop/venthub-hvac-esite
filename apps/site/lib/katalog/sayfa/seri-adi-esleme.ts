/**
 * Seri görünen adı eşlemesi (URN-363 ayrımı; OPS kararı 1 Ocak 2027; cetvel `yeni-site-standard.md` Y28): vitrinde seri adı PROTOTİP yazımıyla
 * çıkar ("Ariett", "Vort JET-R F400"), UnoPIM ve veritabanı adı (çoğu BÜYÜK HARF: "ARIETT", "VORT JET-R F400") DEĞİŞMEZ.
 *
 * Yöntem: okuma katmanında AÇIK eşleme, genel dönüşüm YOK (her kod satır satır yazılır; `toLowerCase` ya da baş harf büyütme yok, çünkü "CA-IN-LINE Quiet",
 * "Torrette TR-ED-V", "Vorticent C E" gibi adlar kurala sığmaz). Anahtar = `katalog_aile.kod` (adres slug'ı DEĞİL: adresler bu eşlemeden etkilenmez).
 * Eşlemede olmayan aile olduğu gibi kalır (veri adı ya da `seri_kaydi.kisaAd`), yani yeni bir seri eşleme beklemeden görünür.
 *
 * Tek çözücü `icerik.ts` → `aileKisaAdi` ve `seriGorunenAdi`dır; menü, site haritası, yazı bağlantıları, ana sayfa, arama, karşılaştırma, model ve seri
 * sayfası ile Hesapla (`urunKarti`) hepsi oradan okur. Arama eski yazımla da bulur (`aileKisaAdiVeri`).
 */
export const SERI_ADI_ESLEME: Readonly<Record<string, string>> = {
  'vortice-phantom': 'Phantom',
  'vortice-jet-a-f400': 'Vort JET-A F400',
  'vortice-jet-r': 'Vort JET-R',
  'vortice-ariett': 'Ariett',
  'vortice-jet-r-f400': 'Vort JET-R F400',
  'vortice-lineo-es': 'Lineo ES',
  'vortice-heatmaster-f400': 'Heatmaster F400',
  'vortice-ca-in-line-quiet-es': 'CA-IN-LINE Quiet ES',
  'vortice-platt': 'Platt',
  'vortice-punto-evo-es': 'Punto Evo ES',
  'vortice-penta': 'Penta',
  'vortice-punto-filo': 'Punto Filo',
  'vortice-punto-evo-gold': 'Punto Evo Gold',
  'vortice-vario': 'Vario',
  'vortice-ca-in-line-quiet': 'CA-IN-LINE Quiet',
  'vortice-ca-we-d': 'CA WE D',
  'vortice-vort-quadro': 'Vort Quadro',
  'vortice-qbk-he-comfort': 'Vort QBK HE Comfort',
  'vortice-torrette-tr-ed-v': 'Torrette TR-ED-V',
  'vortice-vorticel-e': 'Vorticel E',
  'vortice-vario-i': 'Vario I',
  'vortice-vorticel-ehp-es': 'Vorticel EHP ES',
  'vortice-vorticel-ehp': 'Vorticel EHP',
  'vortice-notus': 'Notus',
  'vortice-punto-evo': 'Punto Evo',
  'vortice-punto-four': 'Punto Four',
  'vortice-punto-ghost': 'Punto Ghost',
  'vortice-torrette-tr-e': 'Torrette TR-E',
  'vortice-torrette-tr-ed': 'Torrette TR-ED',
  'vortice-slimroof-es': 'Slimroof ES',
  'vortice-sanikit': 'Sanikit',
  'vortice-punto': 'Punto',
  'vortice-qbk-he-sal': 'Vort QBK HE SAL',
  'vortice-vorticel-a-e-es': 'Vorticel A-E ES',
  'vortice-torrette-rf-eu': 'Torrette RF-EU',
  'vortice-torrette-tr-e-v': 'Torrette TR-E-V',
  'vortice-vort-quadro-i': 'Vort Quadro I',
  'vortice-hri-dh': 'Vort HRI DH',
  'vortice-hri-flat': 'Vort HRI Flat',
  'vortice-jet-a': 'Vort JET-A',
  'vortice-vort-press': 'Vort Press',
  'vortice-vorticel-mhp': 'Vorticel MHP',
  'vortice-vorticel-a-e': 'Vorticel A-E',
  'vortice-vorticel-elp': 'Vorticel ELP',
  'vortice-vorticel-mp': 'Vorticel MP',
  'vortice-vorticel-mpc-e': 'Vorticel MPC-E',
  'vortice-vorticent-c-e': 'Vorticent C E',
  'vortice-vorticent-crc-a': 'Vorticent CRC-A',
  'vortice-vorticent-crc-r': 'Vorticent CRC-R',
  'vortice-vorticent-cms': 'Vorticent CMS',
}

/** Serinin prototip yazımı (iki dilde aynı: özel addır); eşlemede yoksa ya da kod boşsa `null` (çağıran veri adına düşer). */
export function eslenmisSeriAdi(kod: string | null | undefined): string | null {
  if (kod === null || kod === undefined) return null
  return Object.hasOwn(SERI_ADI_ESLEME, kod) ? (SERI_ADI_ESLEME[kod] ?? null) : null
}
