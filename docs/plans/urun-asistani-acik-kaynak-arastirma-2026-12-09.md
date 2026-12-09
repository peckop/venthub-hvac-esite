# Ürün asistanı: açık kaynak ve resmi kaynak araştırması (karar notu)

- Kart: URN-180 · Bağlı defter satırı: `docs/defter/yeni-site-gecis.md` §3 "Ürün asistanı" (OPS-180)
- Tarih: 2026-12-09 · Yöntem: urun-arastirmaci + urun-curutucu (salt okuma; kurulum ve kod yok)
- KAYNAK/CETVEL: `docs/standards/urun-asistani-standard.md` (A1-A7), `docs/plans/urun-asistani-kapsam-guvenlik-notu-2026-11-15.md`
- Kapsam: eski sitede kurulum yapılmaz (karar 412); bu not yeni sitede kurulacak asistanın kalıp seçimini besler.

## 1. Karar

1. **Hiçbir aday bağımlılık olarak alınmaz.** Bizim şartlarımızı (yalnız katalog verisi, sayıyı ve bağlantıyı sunucu şablonu basar, fiyat/stok sözü yok, hesap yok, konu dışı ret) karşılayan hazır açık kaynak bulunmadı. Asistan, cetveldeki A2/A3 düzeniyle kendi kodumuzla kurulur.
2. **`anthropics/commerce-agents` kalıp kaynağıdır, bağımlılık değildir.** Alınacak desenler: araç sonucunu oturum kaydına bağlama (görülmemiş ürün kimliği düşer), bileşen yükünü sunucu kaydından doldurma, istem ile veri arasına çit. Birebir kullanılamaz, çünkü `Product.price` zorunlu, `in_stock` varsayılanı `True`, para birimi `USD`, sepet/sipariş/ödeme çekirdekte. Kod alınırsa Apache-2.0 bildirimi gerekir.
3. **A3.2 (sayıyı model yazmaz, sunucu şablonu basar) dış kaynakla doğrulandı.** Anthropic'in kendi örneği serbest metindeki sayıyı yalnız istem kuralıyla sınırlıyor (`docs/safety.md`, "Still asked of the model"). Resmi "Reduce hallucinations" sayfası da tekniklerin halüsinasyonu azalttığını, tamamen yok etmediğini söylüyor. Bizim tasarım bundan sıkıdır ve öyle kalır.
4. **Citations özelliği kullanılmaz.** Resmi belge: citations ile structured outputs birlikte verilirse API 400 döner ("Citations and structured outputs are incompatible"). Bizde kaynak ürün bağlantısı veritabanından şablonla geldiği için citations gerekmez; yapılandırılmış çıktı seçilir.
5. **Sunucu tarafı katı şema doğrulaması zorunludur.** Structured outputs şemasında `minimum`/`maximum` ve metin uzunluğu kısıtı API'de uygulanmıyor, enum büyük/küçük harfi garanti değil (structured outputs sayfası, uyumluluk bölümü). A3.1'deki çıktı sunucuda ayrıca doğrulanır.

## 2. Aday tablosu (2026-12-09 ölçümü)

| Aday | Lisans (ölçülen) | Durum | Bizimle çelişki | Hüküm |
|---|---|---|---|---|
| anthropics/commerce-agents | Apache-2.0 | Etkin (son itme 2026-12-04), Python çekirdek + Node örnek | Zorunlu fiyat, varsayılan stok, ödeme akışı; model-yönelimli veri için izin listesi yok; sayı yalnız istem kuralı | Kalıp kaynağı |
| anthropics/claude-cookbooks | MIT | Etkin | Kütüphane değil, örnek koleksiyonu | Desen okunur |
| guardrails-ai/guardrails | Apache-2.0 | Etkin | Python, ayrı süreç; bizde çıktı yolu zaten şablonla kapalı | Alınmaz (getirisi ölçülmedi) |
| NVIDIA-NeMo/Guardrails | Apache-2.0 (GitHub "NOASSERTION" gösterir; `LICENSE.md` ve `pyproject.toml` Apache-2.0) | Etkin | Python ve ayrı çalışma zamanı | Alınmaz |
| vercel/ai | Apache-2.0 (GitHub "NOASSERTION"; `package.json` Apache-2.0) | Etkin, TypeScript | Yalnız model çağrı SDK'sı; süzgeç, izin listesi, ret getirmez | Yığına uyan tek aday; model çağrısı için ayrıca değerlendirilebilir |
| Canner/WrenAI | Çok lisanslı (çekirdek Apache-2.0, belgeler CC BY 4.0, AGPL-3.0 modül ihtimali) | Etkin | Metin-SQL: model sorgu yazar, A2/A4.1 ile çelişir | Aday dışı |
| vanna-ai/vanna | — | Arşivli | Metin-SQL | Aday dışı |
| Chainlit/chainlit | Apache-2.0 | Arşivli | Python sohbet arayüzü, bakımsız | Aday dışı |

## 3. Düzeltilen iddialar

- "commerce-agents'ta katalog süzgeci yok" yanlıştı: `SearchFilters` (kategori, fiyat aralığı, puan, metin eşitlikli öznitelik, sıralama) var. Doğru ifade: **sayısal teknik eksen aralığı süzgeci yok** (debi, basınç, ses gibi). Bu süzgeç bizde aramadaki sayısal süzgeçle ortak kurulur (defter §3).
- "Türkçe ürün asistanı ve HVAC katalog süzgeci için olgun açık kaynak yok" kesin hüküm değildir: depo meta verisi taramasında bulunmadı (en yüksek 12 yıldız, eski tip). Kapalı kaynak ürünler ve kod düzeyinde arama kapsam dışıdır.
- Türkçe desteği depolardan değil modelden gelir; adayların hiçbirinde Türkçe yerelleştirme yok.

## 4. Ölçülmeyenler

- guardrails-ai ve NeMo'nun çalışma davranışı (ek model çağrısı, gecikme).
- vercel/ai yapılandırılmış çıktı API'si ve paket boyutu.
- commerce-agents koşulmadı; hükümler kaynak okumasına dayanır.
- Yıldız sayıları anlıktır.
