/**
 * Sunucu açılış kancası (Next `register`, her sunucu sürecinde bir kez). İşler: (1) yayın sonrası boş önbellekli ilk
 * `/api/hesapla-sec` isteğini ziyaretçiden önce ısıtmak (`lib/baslangic/isitma.ts`, URN-436) ve bitince açılış hazır bayrağını
 * kaldırmak (`hazirlik.ts`, ALT-494: /api/health o zamana dek 503); (2) makine yükü günlüğü (`yuk-gunlugu.ts`, ALT-494).
 * Açılışı BLOKLAMAZ: ısıtma beklenmeden bırakılır (ateşle-unut), hata fırlatmaz. Edge çalışma zamanında hiçbir şey yapmaz.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { yukGunluguBaslat, yukGunluguGerekli } = await import('./lib/baslangic/yuk-gunlugu')
  if (yukGunluguGerekli(process.env)) yukGunluguBaslat()
  // Kapanış drain'i (ALT-497): SIGTERM'de sunucu DRAIN_MS açık kalır, sağlık 503 `kapaniyor` döner; Next'in kendi kapanışı sonra çalışır.
  const { kapanisGerekli, kapanisiKur } = await import('./lib/baslangic/kapanis')
  if (kapanisGerekli(process.env)) kapanisiKur()
  const { hesaplaIsit, isitmaGerekli } = await import('./lib/baslangic/isitma')
  if (!isitmaGerekli(process.env)) return
  try {
    // Açılışta öneri satırlarının SKU (model + galeri) okumaları da ısınır (URN-441); sorgular sayfanın kendi varsayılan durumundan üretilir.
    // Webhook sonrası ısıtma yalnız veri setini tazeler.
    const { acilisIsitmaSorgulari } = await import('./app/[lang]/(vitrin)/[bolum]/_bilesen/hesapla-isitma-sorgulari')
    void hesaplaIsit(process.env.PORT ?? '3000', undefined, undefined, (dil) => acilisIsitmaSorgulari(dil))
  } catch {
    // Isıtma hiç başlatılamadıysa kapsayıcıyı sonsuza dek 503'te tutma (tavan ayrıca korur).
    const { hazirIsaretle } = await import('./lib/baslangic/hazirlik')
    hazirIsaretle('isitma-baslamadi')
  }
}
