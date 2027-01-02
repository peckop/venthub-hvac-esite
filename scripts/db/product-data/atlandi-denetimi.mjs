/**
 * KTL-402 (PR-A) · katalog_isle / katalog_yukle `ozet.atlandi` denetimi ve slug önkontrolü (saf işlevler, ağ yok).
 *
 * NİÇİN: KTL-392'den beri katalog_isle, panel kaynaklı (elle eklenmiş) marka/seri/model satırını paket sınıfında ATLAR
 * ("elle eklenmiş, atlandı", ozet.atlandi). Kuru koşu ile gerçek yazım artık aynı sayıyı verir, ama yükleyici betikler
 * bu alana bakmayıp "YAZILDI n/n" diyordu: atlanan satır sayılmıyor, paketin tamamı yazıldı sanılıyordu.
 * Bu modül tek yerde söyler: atlandi > 0 ise rapor temiz SAYILMAZ (kuru koşuda hata listesine, yazımda istisnaya düşer).
 *
 * Slug önkontrolü: panel satırıyla AYNI slug'ı FARKLI kodla gönderen paket satırı, veritabanında slug tekillik hatasıyla
 * partiyi düşürür (kuru koşu da aynı hatayı verir). Önkontrol bunu veritabanına gitmeden, satır adıyla gösterir.
 * Çözüm sahiplik devri (KTL-402 PR-B) ya da kod eşleme; burada yalnız görünür kılınır, çakışma kendiliğinden çözülmez.
 */

/** Sayıya çevirir; sayı olmayan / eksik değer 0 sayılır (eski RPC çıktısında atlandi alanı yoktu). */
function sayi(x) {
  const n = Number(x)
  return Number.isFinite(n) ? n : 0
}

/**
 * Kuru koşu raporunun denetiminde kullanılır: `raporDenetle` hata listesine eklenir.
 * @param {{atlandi?: unknown}|undefined} ozet RPC `ozet` nesnesi
 * @returns {string[]} boş = atlanan yok
 */
export function atlandiHatalari(ozet) {
  const n = sayi(ozet?.atlandi)
  if (n <= 0) return []
  return [`${n} satır ATLANDI (panel kaynaklı satır paketle ezilmez); paket tam yazılmayacak, panel satırlarını çıkarın ya da sahiplik devri kararı alın`]
}

/**
 * Gerçek yazımdan sonra: atlanan varsa "YAZILDI n/n" denmemeli. İstisna fırlatır (yazım zaten yapıldı; mesaj bunu söyler).
 * @param {{atlandi?: unknown}|undefined} ozet
 * @param {string} [yedek] geri alma yedeğinin yolu (mesaja girer)
 */
export function atlandiDurdur(ozet, yedek) {
  const n = sayi(ozet?.atlandi)
  if (n > 0) {
    throw new Error(`YAZILDI AMA ${n} satır ATLANDI (panel kaynaklı satır ezilmedi, paket eksik uygulandı)${yedek ? ` (yedek: ${yedek})` : ''}`)
  }
}

/**
 * Slug önkontrolü.
 * @param {Array<Record<string, unknown>>} satirlar paket satırları (kod ya da sku taşır; slug_tr / slug_en)
 * @param {Array<{anahtar: string, slug_tr?: string|null, slug_en?: string|null, kaynak?: string|null}>} mevcut canlıdaki satırlar
 * @returns {Array<{anahtar: string, alan: string, slug: string, mevcutAnahtar: string, mevcutKaynak: string|null}>}
 */
export function slugCakismalari(satirlar, mevcut) {
  const harita = { slug_tr: new Map(), slug_en: new Map() }
  for (const m of mevcut) {
    for (const alan of ['slug_tr', 'slug_en']) {
      const v = m[alan]
      if (typeof v === 'string' && v) harita[alan].set(v, m)
    }
  }
  const cikti = []
  for (const s of satirlar) {
    const anahtar = String(s.kod ?? s.sku ?? '')
    for (const alan of ['slug_tr', 'slug_en']) {
      const v = s[alan]
      if (typeof v !== 'string' || !v) continue
      const m = harita[alan].get(v)
      if (m && m.anahtar !== anahtar) {
        cikti.push({ anahtar, alan, slug: v, mevcutAnahtar: m.anahtar, mevcutKaynak: m.kaynak ?? null })
      }
    }
  }
  return cikti
}

/** İnsan okuyacağı tek satır. */
export function slugCakismaMetni(c) {
  return `${c.anahtar}: ${c.alan} '${c.slug}' zaten ${c.mevcutAnahtar} satırında${c.mevcutKaynak ? ` (kaynak: ${c.mevcutKaynak})` : ''}`
}
