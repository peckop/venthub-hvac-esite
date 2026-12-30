/**
 * Firma bilgileri kaydetme anahtarı (TSR-256 PR2). KAPALI: ekran salt okunur çizilir ve sunucu eylemi hiçbir sorgu atmadan reddeder.
 * Sebep: `firma_ayar` denetim izi tetiği (`denetim_izi_firma_ayar`, INSERT/UPDATE/DELETE) canlıda VAR (OPS ölçümü, 30 Aralık 2026); bayrak tetiğin yokluğundan değil, firma ve mağaza alanlarının kayıt ekranları TSR-287'de bitene kadar kapalıdır. TSR-287 bitince bu satır `true` olur (tek satırlık PR).
 * Tek istisna OPS-988: yalnız `magaza.seri_marka_zorunlu` anahtarı bu bayraktan bağımsız yazılır (`magaza-yazma.ts`).
 * `as boolean`: derleyici kapalı kolu "erişilemez" saymasın.
 */
export const FIRMA_KAYDI_ACIK = false as boolean
