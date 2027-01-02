/**
 * Telefon kısa yol karolarının sayfa açmayan eylemleri (AN-36/77; prototip `AnaSayfa.dc.html` kisaYollar: Teklif listem paneli açar, Model koduyla ara
 * üst arama kutusuna odaklanır). Eylem istemcide çalışır; JS yoksa karo bağlantısı sayfaya gider.
 */
export type KisaYolEylemi = 'liste' | 'arama'

/** Kabuğun görünen arama kutusu (telefon, yoksa masaüstü); odaklanırsa true, kutu yoksa false (çağıran bağlantıya düşer). */
export function aramaKutusunaOdaklan(kok: Pick<Document, 'querySelector'> = document): boolean {
  for (const ad of ['telefon', 'masaustu']) {
    const kutu = kok.querySelector<HTMLInputElement>(`[data-kabuk-arama="${ad}"] input`)
    // `checkVisibility`: css ile gizli (telefonda masaüstü kutusu, masaüstünde telefon kutusu) kutuya odaklanılmaz.
    if (kutu !== null && (kutu.checkVisibility?.() ?? true)) {
      kutu.focus()
      return document.activeElement === kutu
    }
  }
  return false
}
