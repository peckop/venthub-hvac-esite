import { YokGovdesi, type TeklifYokMetni } from '@/components/teklif-onay/yok-govdesi'
import { sozluk } from '@/i18n'
import type { Dil } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'

/**
 * Bulunamadı gövdesi (STS-52, TSR-200, TO-25): `/tr/teklif/{no}` ve `/en/quote/{no}`. Durumu 404'tür (sayfadaki `notFound()`).
 * Bu sayfa kimliği doğrulanmadan teklifin var olup olmadığını SÖYLEMEZ: numara yok, belirteç yanlış ya da süresi dolmuş olsa da
 * aynı gövde çıkar (bilgi sızdırmama). Metin sözlükten (`mo.yok`, `mo.yok-alt`, `t.destek`); destek adresi rota tablosundan.
 */
function dilMetni(dil: Dil): TeklifYokMetni[Dil] {
  const s: Readonly<Record<string, string>> = sozluk(dil)
  return { baslik: s['mo.yok'] ?? '', alt: s['mo.yok-alt'] ?? '', destek: s['t.destek'] ?? '', destekAdresi: rotaAdresi('sabit', 'destek', dil) ?? `/${dil}` }
}

export default function TeklifOnayYok() {
  return <YokGovdesi metin={{ tr: dilMetni('tr'), en: dilMetni('en') }} />
}
