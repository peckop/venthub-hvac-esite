import { notFound, redirect } from 'next/navigation'
import { dilMi, dilParams } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'

/**
 * B11 adresinin (`/tr/teklif-iste/tesekkurler` ↔ `/en/request-quote/thank-you`) sayfa gövdesi (URN-353, şartname TT-2, TT-31).
 * Prototipte ayrı sayfa yoktur: "Talebiniz alındı" formun içindeki durumdur (`TeklifFormu`, `ilkTalepNo`). Bu adres talep
 * verisi taşımadan açılırsa (yenileme, doğrudan adres, yer imi) forma yönlendirilir; boş ekran çizilmez. Gönderim kapalıyken
 * (`TALEP_GONDERIMI_ACIK`) her açılış talep verisizdir. Yönlendirme geçicidir (307): gönderim bağlanınca bu adres sonuç
 * verisiyle ekranı çizebilir, kalıcı yönlendirme bunu önbelleklerde kilitlerdi.
 * Tek şablon (`[alt]`) iki dilin adresini karşılar: klasör TR adıyla durur, EN dış adı `/en/request-quote/thank-you` içeride `/en/teklif-iste/tesekkurler`
 * olarak yazılır (site eki kaydı `teklif-iste-tesekkur`, `lib/rota/site-eki.ts`); iç yol dışarıdan istenirse proxy 404 verir, alt yol başka bir şeyse 404
 * (tek sayfanın tek adresi, adres-semasi-standard A9). Arama motoruna girmez (`teklif-iste` noindex).
 */
const ALT_YOL = 'tesekkurler'

export async function talepAlindiAdresi(params: Promise<{ lang: string; alt: string }>): Promise<never> {
  const { lang, alt } = await dilParams(params)
  if (!dilMi(lang) || ALT_YOL !== alt) notFound()
  const forma = rotaAdresi('sabit', 'teklif-iste', lang)
  if (forma === null) notFound()
  return redirect(forma)
}
