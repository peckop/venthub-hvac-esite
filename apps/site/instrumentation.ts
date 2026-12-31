/**
 * Sunucu açılış kancası (Next `register`, her sunucu sürecinde bir kez). Tek iş: yayın sonrası boş önbellekli ilk
 * `/api/hesapla-sec` isteğini ziyaretçiden önce ısıtmak (`lib/baslangic/isitma.ts`, URN-436). Açılışı BLOKLAMAZ:
 * ısıtma beklenmeden bırakılır (ateşle-unut), hata fırlatmaz. Edge çalışma zamanında hiçbir şey yapmaz.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { hesaplaIsit, isitmaGerekli } = await import('./lib/baslangic/isitma')
  if (!isitmaGerekli(process.env)) return
  // Açılışta öneri satırlarının SKU (model + galeri) okumaları da ısınır (URN-441); sorgular sayfanın kendi varsayılan durumundan üretilir.
  // Webhook sonrası ısıtma yalnız veri setini tazeler.
  const { acilisIsitmaSorgulari } = await import('./app/[lang]/(vitrin)/[bolum]/_bilesen/hesapla-isitma-sorgulari')
  void hesaplaIsit(process.env.PORT ?? '3000', undefined, undefined, (dil) => acilisIsitmaSorgulari(dil))
}
