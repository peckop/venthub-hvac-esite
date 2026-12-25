/**
 * Firma bilgileri kaydetme anahtarı (TSR-256 PR2). KAPALI: ekran salt okunur çizilir ve sunucu eylemi hiçbir sorgu atmadan reddeder.
 * Sebep: `firma_ayar` tablosunda denetim izi tetiği henüz yok (kural 11, ALT-418 kalıbı). Tetik migration'ı canlıya girince bu satır `true` olur (tek satırlık PR).
 * `as boolean`: derleyici kapalı kolu "erişilemez" saymasın.
 */
export const FIRMA_KAYDI_ACIK = false as boolean
