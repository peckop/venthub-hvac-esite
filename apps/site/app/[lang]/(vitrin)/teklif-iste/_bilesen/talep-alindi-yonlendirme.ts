import { notFound, redirect } from 'next/navigation'
import { dilMi, dilParams, type Dil } from '@/lib/dil'
import { rotaAdresi } from '@/lib/rota'

/**
 * B11 adresinin (`/tr/teklif-iste/tesekkurler` ↔ `/en/request-quote/thank-you`) sayfa gövdesi (URN-353, şartname TT-2, TT-31).
 * Prototipte ayrı sayfa yoktur: "Talebiniz alındı" formun içindeki durumdur (`TeklifFormu`, `ilkTalepNo`). Bu adres talep
 * verisi taşımadan açılırsa (yenileme, doğrudan adres, yer imi) forma yönlendirilir; boş ekran çizilmez. Gönderim kapalıyken
 * (`TALEP_GONDERIMI_ACIK`) her açılış talep verisizdir. Yönlendirme geçicidir (307): gönderim bağlanınca bu adres sonuç
 * verisiyle ekranı çizebilir, kalıcı yönlendirme bunu önbelleklerde kilitlerdi.
 * Tek şablon (`[alt]`) iki dilin adresini karşılar (EN dış adı içeride `thank-you` olarak kalır, `lib/rota/ic-yazim.ts` alt yolu taşır);
 * alt yol dile uymazsa 404 (tek sayfanın tek adresi, adres-semasi-standard A9). Arama motoruna girmez (`teklif-iste` noindex).
 */
const ALT_YOL: Readonly<Record<Dil, string>> = { tr: 'tesekkurler', en: 'thank-you' }

export async function talepAlindiAdresi(params: Promise<{ lang: string; alt: string }>): Promise<never> {
  const { lang, alt } = await dilParams(params)
  if (!dilMi(lang) || ALT_YOL[lang] !== alt) notFound()
  const forma = rotaAdresi('sabit', 'teklif-iste', lang)
  if (forma === null) notFound()
  return redirect(forma)
}
