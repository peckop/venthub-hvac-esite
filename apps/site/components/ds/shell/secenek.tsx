'use client'

/* Önizleme seçenek bayrağı (Recep 11-23 "görmeden karar yok"): görünüş seçenekleri gerçek sayfada ?secenek=26b,27b gibi adresle açılır.
 * Adresle ya da karar sayfasındaki düğmeyle gelen değer tarayıcıda (localStorage 'vh-secenek') saklanır; sayfa değişince sürer. ?secenek= (boş) hepsini kapatır.
 * Karar verilince o seçeneğin bayrağı ve seçilmeyen kodu silinir; araç sonraki önizlemeler için kalır (26/27/28/32 11-23'te karara bağlandı, bayrakları silindi). Şablon tarafı aynı kural: VHKatalog.secenek (templates/_kart/katalog.js). */
export const secenekVar = (id: unknown): boolean => { try { const q = new URLSearchParams(location.search).get('secenek'); if (q != null) { sessionStorage.setItem('vh-secenek', q); localStorage.setItem('vh-secenek', q); } const v = q != null ? q : localStorage.getItem('vh-secenek') || sessionStorage.getItem('vh-secenek') || ''; return String(v).toLowerCase().split(',').map((s) => s.trim()).includes(String(id).toLowerCase()); } catch { return false; } };
