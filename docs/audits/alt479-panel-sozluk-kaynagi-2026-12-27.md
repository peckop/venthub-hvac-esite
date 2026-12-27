# ALT-479: panel sözlüğü kaynağı güncel bölmeye çevrildi (ölçüm, 27 Aralık 2026)

Cetvel: `docs/standards/i18n-localization-standard.md`, `docs/plans/yeni-site-ortak-temel-2026-12-10.md` §2.3 ve §2.7. Üretici: `apps/site/scripts/sozluk-birlestir.mjs`. Kaynak: `C:/tmp/ops653/site` (prototip kopyası).

## 1. Bölme ölçümü

`cari/`, `satis/`, `stok/` ve `servis/` bölmelerinin üç sözlük dosyası bayt bayt aynıdır (`sozluk-s5.tr.json`, `sozluk-ek.tr.json`, `sozluk.en.json`; sha256 önekleri 82fbcb3c, 1293eb80, b1922ad0). Eski `panel/` klasörü 9 Aralık arşividir ve farklıdır. Üretici artık `servis/` okur; `STOK_ONEKLERI` ve `SERVIS_ANAHTARLARI` listeleri ve onları besleyen kod kaldırıldı (alınacak her anahtar zaten esasta).

## 2. Sayımlar (TR / EN)

- Yeni anahtar: TR 1334, EN 1334. Düşen anahtar: TR 0, EN 0.
- Metni değişen anahtar: TR 75, EN 73 (aşağıda tam liste; yalnız 2 anahtar kodda kullanılıyor).
- Yer tutucusu değişen: 6 satır (§4).
- K12 çakışma kümesi: TR 34 → 53, EN 43 → 60; vitrin sınıfı 13 → 14 (`sy.kaydet`, §5).

## 3. Metni değişen anahtarlar (anahtar, eski, yeni, kullanan dosya)

### TR — kodda kullanılan

| Anahtar | Eski | Yeni | Kullanan |
|---|---|---|---|
| `dt.gizlenen` | Dar pencere: {s} gizlendi. Pencereyi genişletince geri gelir. | Sığmayan sütun gizlendi: {s}. Pencere genişleyince geri gelir. | `components/ds/data/DataTable.tsx` |
| `sy.kaydet` | Şifreyi kaydet | Kaydet | `app/[lang]/(vitrin)/auth/_bilesen/auth-tipler.ts`, `app/[lang]/(vitrin)/auth/_bilesen/sifre-yenile-akisi.tsx` |

### TR — kodda kullanılmayan (73)

| Anahtar | Eski | Yeni |
|---|---|---|
| `bl.e-kabul` | Kabul edildi | Müşteri onayını kaydet |
| `bl.e-kabul_taslak` | Kabul edildi (onay alındı) | Müşteri onayını kaydet (göndermeden) |
| `bl.e-kayip` | Müşteri reddetti | Reddedildi olarak işaretle |
| `bl.e-sure_doldu` | Süresi doldu say | Süresi doldu olarak işaretle |
| `bl.h-gider-yok` | Alış türünü seçin; tür seçilmeden fatura kesilmez. | Gider türünü seçin (Teslim ve ödeme sekmesi); tür seçilmeden fatura kesilmez. |
| `bu.rapor-alt` | Onaylı ve kapanmış bütçeler. Gerçekleşen: kesilmiş, iade olmayan faturalar (TL). Taahhüt: verilmiş, henüz faturalanmamış satınalma siparişi. | Onaylı ve kapanmış bütçeler. Gerçekleşen: kesilmiş, iade olmayan faturalar ve iptal edilmemiş masraf fişleri (TL). Taahhüt: verilmiş, henüz faturalanmamış satınalma siparişi. |
| `ca.ara-ipucu` | Unvan, kod, vergi no, yetkili ya da telefon | Unvan, kod, VKN, yetkili, telefon |
| `ca.bos` | Henüz cari yok. "Cari ekle" ile başlayın. | Henüz cari yok. "Yeni cari" ile başlayın. |
| `eb.sure-bitti-earsiv` | Süre doldu: iptal edilemez; düzeltme iade faturasıyla. | Süre doldu: bu e-Arşiv fatura sistemden iptal edilemez; düzeltme yolunu mali müşavirinizle belirleyin. |
| `ga.i-iade_taslak` | İade faturası taslağı hazırlanır | Müşterinin iade faturası için kayıt taslağı (numarasını ve tarihini müşteri verir) |
| `ga.n-gib8` | İletimden 8 gün geçmedi: alıcıyla GİB'de iptal de mümkün | İletimden 8 gün geçmedi: iptal talebi açılabilir (Temel ve Hal senaryosunda GİB portalından; e-Arşiv'de portaldan ya da entegratörden). |
| `ga.n-iade` | Kesilmiş e-Belge değişmez; iade faturasıyla düzeltilir | Malı geri gönderen müşteri KDV mükellefiyse iade faturasını o düzenler, siz alış olarak kaydedersiniz; nihai tüketiciyse siz gider pusulası düzenlersiniz (internet satışında e-Arşiv faturasının iade bölümü doldurulmuşsa o belge yeter). |
| `go.e1-not-a` | A: Masa'dan bir tıkla açılır; her gün bakılan ekran Masa'ya yakın durur (Odoo'da günlük satış raporu Satış Noktası › Raporlama altında, oturum kapanışıyla birlikte). | A: Masa'dan bir tıkla açılır; her gün bakılan ekran Masa'ya yakın durur (yaygın kullanımda günlük satış raporu satış noktası raporlarında, oturum kapanışıyla birlikte durur). |
| `hp.kkeg-kdv-ac` | KKEG'e düşen KDV giderin kendi hesabına eklenir ve KKEG işaretiyle ayrı izlenir. Mali müşavir onayıyla değiştirilebilir. | KKEG'e düşen KDV giderin kendi hesabına eklenir ve KKEG işaretiyle ayrı izlenir. |
| `ia.adim-aktar` | Aktar | Uygula |
| `kh.b-indirilecek` | İndirilecek KDV (alışlar, kayıt tarihine göre) | İndirilecek KDV (alışlar, kayıt tarihine göre; satıcı payı) |
| `kh.duzeltme-gerek` | {a} için düzeltme beyannamesi gerekir ({b}). | {a} için düzeltme beyannamesi gerekir ({b}); süre geçmişse pişmanlık hükmü (VUK 371) uygulanır. Mali müşavire sorun. |
| `kh.h-devreden` | Devreden tutarı sayı olmalı. | Devreden tutarı okunamadı. Örnek: 1.234,50 ya da 1234.50 |
| `kh.kilit` | Dönem kilidi | Beyanname kilidi |
| `kh.kilitli-not` | Dönem kilitli: bu ayda değişen belge varsa düzeltme beyannamesi gerekir. | Dönem beyanname kilidinde: bu ayda değişen belge varsa beyanı verilmiş ay için düzeltme beyannamesi verilir; süre geçmişse pişmanlık hükmü (VUK 371) uygulanır. Mali müşavirinize sorun. |
| `kh.m-devreden` | Devreden kaydedildi. | Devreden kaydedildi: {t}. |
| `kh.s-hesaplanan` | Hesaplanan KDV | Hesaplanan KDV (tevkifattan sonra) |
| `kh.s-indirilecek` | İndirilecek KDV | İndirilecek KDV (satıcı payı) |
| `kh.s-tevkif-alis` | Alışta tevkif edilen KDV (2 no.lu beyanname, bilgi) | Alışta tevkif edilen KDV (2 No.lu beyanname, bu ay kayıt; bilgi) |
| `kh.s-tevkif-satis` | Satışta tevkif edilen KDV (alıcı beyan eder) | Satışta tevkif edilen KDV (hesaplanandan düşüldü; brüt hesaplanan {t}; alıcı beyan eder) |
| `kh.v1` | Satışta tevkif edilen KDV hesaplanandan düşülür; onu alıcı 2 no.lu beyannamede beyan eder. | Satışta tevkif edilen KDV hesaplanandan düşülür; "Hesaplanan KDV" satırı tevkifattan sonraki net tutardır (atıf: I/C-2.1.3.4.3.2). Tevkif edilen kısmı alıcı 2 No.lu beyannamede beyan eder. |
| `kh.v10` | Matrah ve KDV oranları belge satırlarından toplanır; özel matrah, istisna ve indirimli oran iadesi satırları ayrıca ayrılmaz. | İstisna, özel matrah ve indirimli oran işlemi olan ayda ön hazırlık "bu ay eksik" der; %0 satırı istisnadır. İstisna varsa indirilecek KDV'nin oranlanması (KDVK 33) mali müşavirle denetlenmelidir. |
| `kh.v2` | Alışta KDV'nin tamamı indirilecek sayılır; tevkif edilen kısım yalnız bilgi satırıdır (2 no.lu beyanname). | Alışta tevkif edilen KDV ayrı satırdadır. Kayıt ayında yalnız satıcı payı (KDV − tevkif) indirilir; tevkif payı, 2 No.lu beyanname süresinde verilip ödendiyse aynı dönemde, değilse ödendiği dönemde indirilir. 2 No.lu durumu bu sayfada ay ay girilir; girilmemişse tevkif payı bekler. |
| `kh.v3` | Satıştan iade faturasının KDV'si iade ayında düzeltme olarak ödenecekten düşülür. | Satıştan iade, iptal ve alıcı reddinde düşülen KDV, KDV eksi tevkif payıdır (TEVKIFATIADE dahil). Satıştan iade, iade tarihinin (gelen iade faturasında faturanın tarihi) ayında düşülür; mal girişi yoksa ya da oran ilk teslimden farklıysa uyarı verilir. |
| `kh.v4` | İptal ve alıcı reddi ters kayıtları iptal ya da ret tarihinin ayında düşülür; asıl ay başka ve kilitliyse ayrıca düzeltme beyannamesi uyarısı verilir. | Beyanname kilidindeki (vergi, hepsi ya da kesin kilidi) ayda kesilen faturanın iptali asıl ayda kalır, iptal ayında ters satırla düşülür; ayrıca düzeltme beyannamesi uyarısı verilmez, "mali müşavirinize sorun" notu çıkar. |
| `kh.v5` | KKEG payına düşen KDV ve kayıt yılı fatura yılından bir yıldan fazla sonra olan alışın KDV'si indirilmez. | KKEG payına düşen KDV ve kayıt yılı teslim (vergiyi doğuran olay) yılından bir yıldan fazla sonra olan alışın KDV'si indirilmez (KDVK 29/3). Gider türü boş alış "KKEG denetlenmedi" diye ayrıca listelenir. |
| `kh.v6` | Açık dönemde alıcının reddettiği satış faturası beyana girmez. | Alıcının reddettiği satış faturası beyandan kendiliğinden çıkmaz. Ret gelince uyarı verilir; satıcı kararı (iptal ya da yerine yeni fatura) girilince fatura iptal kuralıyla işlenir. |
| `kh.v7` | Dönem kilitli sayılır: ayın son günü satış ya da alış için kilitliyse. | Dönem kilidi beyanname kilidi sayılır: ayın son günü vergi, hepsi ya da kesin kilidi içindeyse. |
| `kh.v8` | Önceki dönemden devreden KDV elle girilir; panel önceki ayın sonucundan aktarmaz. | Önceki dönemden devreden KDV elle girilir; girilmemişse önceki ayın sonucu öneri olarak gösterilir, kaydedilmeden toplama girmez. |
| `kh.v9` | TL dışı belgeler belgenin kendi kuruyla TL'ye çevrilir. | TL dışı belgede KDV'nin TL karşılığı, vergiyi doğuran olay günü Resmî Gazete'de yayımlanan TCMB döviz alış kuruyla hesaplanır. Kur belgeye kaynağı ve günüyle yazılır; kur yoksa belge toplama girmez (1:1 sayılmaz). |
| `ku.davetler-n` | Bekleyen davetler ({n}) | Davetler ({n}) |
| `ku.oneri-muhasebe` | Muhasebe | Muhasebeci (müşavir) |
| `mak.h-gider` | Gider (alış faturası gider türlü) | Gider (gider türü seçilmiş alış faturası) |
| `mak.yol` | Müşavire iki yol: entegratör bağlantısı (müşavirin programı entegratörle çalışıyorsa ayrı aktarım gerekmez) ya da bu sayfadaki dışa aktarım (fiş, fatura listesi, tahsilat-ödeme, çek-senet). | Müşavire iki yol: entegratör bağlantısı (müşavirin programı entegratörle çalışıyorsa ayrı aktarım gerekmez) ya da bu sayfadaki dışa aktarım (fiş, fatura listesi, tahsilat-ödeme, çek-senet, banka ekstresi). |
| `mf.alt` | Faturasız gider: maaş, SGK, banka masrafı, vergi-harç, amortisman, kredi faizi. Bütçe gerçekleşenine girer; muhasebe aktarımına girmez (fişi muhasebeci keser). | Faturasız gider: maaş, SGK, banka masrafı, vergi-harç, amortisman, kredi faizi. Bütçe gerçekleşenine ve muhasebe aktarımına girer. |
| `mua.butce-istisna-ac` | Bu roldeki kişide Engelle, Uyar olur (ERPNext istisna onaylayıcı). Boşsa onay yetkisi olanlar. | Bu roldeki kişide Engelle, Uyar olur (istisna onaylayıcı). Boşsa onay yetkisi olanlar. |
| `pj.silinemez` | Teklifi olan proje silinmez; durumu Kaybedildi ya da İptal yapılır. | Bu projeye bağlı belge var (eski sürüm teklifler, sipariş ya da fatura dahil); proje silinmez, durumu Kaybedildi ya da İptal yapılır. |
| `pj.teklifler-alt` | Bu projeye bağlı teklifler. Teklif ekranı kurulunca buradan açılır. | Bu projeye bağlı teklifler. Satıra basınca teklif açılır. |
| `sa.sb-alt` | Satınalma siparişinde üstte Sonraki adım › Şablon olarak kaydet ile eklenir. Yeni siparişte formun üstünden seçilir; miktarlar şablondan, fiyatlar bugünkü alış fiyatından gelir. Tedarikçi seçili değilse her tedarikçiyle kullanılır. | Satınalma siparişinde üstte Diğer işlemler › Şablon olarak kaydet ile eklenir. Yeni sipariş + Yeni › Şablondan satınalma ile açılır; miktarlar şablondan, fiyatlar bugünkü alış fiyatından gelir. Tedarikçi seçili değilse her tedarikçiyle kullanılır. |
| `sk.alt` | Sevk edilecek siparişler ve irsaliyeler; hazırlama, taşıyıcı, takip. | Sevk edilecek siparişler ve irsaliyeler: hazırlama aşaması, taşıyıcı, takip. Aşama ve gönderi bilgisi bu cihazda saklanır. |
| `sk.bos` | Henüz teknisyen yok. Sağ üstten ekleyin. | Henüz teknisyen yok. Üstteki «Teknisyen ekle» ile ekleyin. |
| `sk.k-dis` | Yetkili servis | Taşeron · yetkili servis |
| `sk.k-kullanici` | Firma kullanıcısı | Firma personeli |
| `sk.kadro-alt` | İş emrinde teknisyen ve Planlama satırları bu listeden gelir. Firma kullanıcısı ya da dışarıdan yetkili servis olabilir. | İş emrinde teknisyen ve Planlama satırları bu listeden gelir. Firmanın kendi personeli ya da taşeron yetkili servisin personeli olabilir. Panele girecek kişiye panel hesabı bağlayın; bağlı kişi kendisine atanan iş emirlerini görür ve günceller. Panele girmeyen usta hesapsız kalabilir. |
| `sk.kaynak` | Kaynak | Çalışma biçimi |
| `sk.kullanici` | Kullanıcı | Panel hesabı |
| `sk.kullanici-ek` | Panel girişi olan kişi; iş emirlerini kendisi görür ve günceller. | Bağlı hesapla giren kişi kendisine atanan iş emirlerini görür ve günceller. |
| `sk.kullanici-sec` | Kullanıcı seçin | Panel hesabı yok |
| `so.il` | İle göre ciro | İl ve bölgeye göre ciro |
| `so.il-alt` | Kazanılan teklif tutarı, müşterinin birincil adresindeki ile göre. | Kazanılan teklif tutarı (KDV hariç), müşterinin birincil adresindeki ile göre. |
| `sy.h-yok` | Sayfa bulunamadı. | Kayıt bulunamadı. |
| `ta.alt-kosul` | Teklife eklenen hazır koşul metinleri. Varsayılan işaretli olan yeni teklife kendiliğinden gelir. | Belgeye eklenen hazır koşul metinleri (teklif, müşteri siparişi, satınalma siparişi). Varsayılan işaretli olan, seçili belgelerde yeni belgeye kendiliğinden gelir. |
| `ta.hatirlat-ac` | Gönderdikten bu kadar gün sonra satışçıya hatırlatma düşer. Boşsa satışçı seçer. | Gönderdikten bu kadar gün sonra cevap gelmeyen teklif Takip'te hatırlatma olarak görünür. Boşsa 7 gün. |
| `ta.kosul-varsayilan-not` | Her türde tek varsayılan olur. | Her türde ve her belgede tek varsayılan olur. |
| `ta.kur-fark-metin` | Not metni ({para} {tutar} {tarih} {kur} yerine konur) | Not metni |
| `ta.rev-not` | revizyonda numara değişmez, sonuna R eklenir: {n}R2 | revizyonda numara değişmez, sonuna -R eklenir: {n}-R2 |
| `ta.sb-alt` | Teklif sayfasında üstte Sonraki adım › Şablon olarak kaydet ile eklenir. Yeni teklifte formun üstünden seçilir; ürün fiyatları açılış anında bugünkü listeden gelir. | Teklif sayfasında üstte Diğer işlemler › Şablon olarak kaydet ile eklenir. Yeni teklif + Yeni › Şablondan teklif ile açılır; ürün fiyatları açılış anında bugünkü listeden gelir. |
| `ta.su-alt` | Kapalı sütun ekranda görünmez; hesap ve belge değişmez. Belgede ürün bilgisi PDF ayarlarında. | Kapalı sütun ekranda görünmez; hesap ve belge değişmez. Ürün görseli burada kapalıysa tekliflerde görselsiz açılır; her teklifte Resimleri göster / gizle ile ayrıca değişir. Belgede (PDF) ürün görseli PDF ayarlarında. |
| `ta.varsayilan-kisa` | yeni teklife gelir | yeni belgeye gelir |
| `tk.ara-ipucu` | Teklif no, cari, proje, ürün | Teklif no, cari, proje, ürün, durum |
| `tk.e-oldu-iade` | İade faturası taslağı açıldı. Miktarı düzenleyip kesin. | Müşterinin iade faturası için kayıt taslağı açıldı. Müşterinin fatura numarasını ve miktarı yazıp kaydedin. |
| `tk.h-iptal-sure` | Fatura alıcıya iletileli 8 günden çok oldu; iptal edilemez. Düzeltme iade faturasıyla yapılır. | Fatura alıcıya iletileli 8 günden çok oldu; iptal süresi geçti. Süre, alıcıya iletim tarihinden başlar (Temel ve Hal senaryosu, e-Arşiv). |
| `tk.h-satir-hata` | Satırlarda hatalı değer var ({s}). Miktar 0’dan büyük, iskonto 0–100 arasında olmalı; düzeltmeden gönderilemez. | Satırlarda hatalı değer var ({s}). Miktar 0’dan büyük, iskonto ve KDV oranı 0–100 arasında olmalı; düzeltmeden gönderilemez, kabul edilemez. |
| `tk.h-stok-yok` | Stok yetersiz ({s}); irsaliye kesilmedi. Üstteki düğmelerle satınalma önerisine ya da stok girişine geçin; ya da miktarı azaltın. | Stok yetersiz ({s}); belge kesilmedi (irsaliye ya da stoktan çıkış yapan fatura). Üstteki düğmelerle satınalma önerisine ya da stok girişine geçin; ya da miktarı azaltın. |
| `tk.s-gonderim` | Gönderim | Son gönderim |
| `tk.tt-kar18` | %18 ve üzeri | ≥ %18 |
| `tk.tt-kar20` | %20 ve üzeri | ≥ %20 |
| `to.pesinat` | Peşinat | Kapora yüzdesi |

### EN — kodda kullanılan

| Anahtar | Eski | Yeni | Kullanan |
|---|---|---|---|
| `dt.gizlenen` | Narrow window: {s} hidden. They return when the window is wider. | Hidden to fit: {s}. They return when the window is wider. | `components/ds/data/DataTable.tsx` |
| `sy.kaydet` | Save password | Save | `app/[lang]/(vitrin)/auth/_bilesen/auth-tipler.ts`, `app/[lang]/(vitrin)/auth/_bilesen/sifre-yenile-akisi.tsx` |

### EN — kodda kullanılmayan (71)

| Anahtar | Eski | Yeni |
|---|---|---|
| `bl.e-kabul` | Accepted | Record customer approval |
| `bl.e-kabul_taslak` | Accepted (approval received) | Record customer approval (not sent) |
| `bl.e-kayip` | Customer rejected | Mark as rejected |
| `bl.e-sure_doldu` | Mark expired | Mark as expired |
| `bl.h-gider-yok` | Choose the purchase type; the invoice cannot be issued without it. | Choose the expense type (Delivery and payment tab); the invoice can't be issued without it. |
| `bu.rapor-alt` | Approved and closed budgets. Actual: issued, non-return invoices (TRY). Committed: placed purchase orders not yet invoiced. | Approved and closed budgets. Actual: issued, non-return invoices and non-cancelled expense slips (TRY). Committed: placed purchase orders not yet invoiced. |
| `ca.bos` | No accounts yet. Start with "Add account". | No accounts yet. Start with "New account". |
| `eb.sure-bitti-earsiv` | Period ended: cannot be cancelled; correct with a credit note. | Period ended: this e-Archive invoice can no longer be cancelled in the system; determine the correction route with your accountant. |
| `ga.i-iade_taslak` | Return invoice draft prepared | Draft record for the customer's return invoice (the customer gives its number and date) |
| `ga.n-gib8` | Within 8 days of delivery: cancellation at GİB with the buyer is also possible | Within 8 days of delivery: a cancellation request can be filed (Basic and Hal scenarios: through the GİB portal; e-Archive: through the portal or the integrator). |
| `ga.n-iade` | Issued e-Document cannot change; corrected with a return invoice | If the customer returning the goods is VAT-registered, they issue the return invoice and you record it as a purchase; if they are a final consumer, you issue an expense voucher (for an internet sale, a filled-in return section on the e-Archive invoice is enough). |
| `go.e1-not-a` | A: one click from the Desk; the screen checked every day stays close to it (Odoo puts its daily sales report under Point of Sale › Reporting, with session closing). | A: one click from the Desk; the screen checked every day stays close to it (commonly the daily sales report sits with point-of-sale reports, alongside session closing). |
| `hp.kkeg-kdv-ac` | Non-deductible VAT is added to the expense account itself and tracked with the non-deductible flag. Change only with your accountant’s approval. | VAT on non-deductible expenses is added to the expense account and tracked with the non-deductible flag. |
| `ia.adim-aktar` | Import | Apply |
| `kh.b-indirilecek` | Deductible VAT (purchases, by record date) | Deductible VAT (purchases by entry date; seller's share) |
| `kh.duzeltme-gerek` | An amended return is required for {a} ({b}). | An amended return is required for {a} ({b}); if the deadline has passed, the voluntary disclosure rule (VUK 371) applies. Ask your accountant. |
| `kh.h-devreden` | The carried-forward amount must be a number. | Could not read the amount. Example: 1.234,50 or 1234.50 |
| `kh.kilit` | Period lock | Return lock |
| `kh.kilitli-not` | Period locked: if a document changes in this month, an amended return is required. | Period is under the tax return lock: if a document changed in this month, an amended return is filed for the filed month; if the deadline has passed, the voluntary disclosure rule (VUK 371) applies. Ask your accountant. |
| `kh.m-devreden` | Carried-forward amount saved. | Carried forward saved: {t}. |
| `kh.s-hesaplanan` | Output VAT | Output VAT (after withholding) |
| `kh.s-indirilecek` | Deductible VAT | Deductible VAT (seller's share) |
| `kh.s-tevkif-alis` | VAT withheld on purchases (return no. 2, information) | VAT withheld on purchases (return no. 2, entered this month; info) |
| `kh.s-tevkif-satis` | VAT withheld on sales (declared by the buyer) | VAT withheld on sales (deducted from output VAT; gross {t}; declared by buyer) |
| `kh.v1` | VAT withheld on sales is deducted from output VAT; the buyer declares it on return no. 2. | VAT withheld on sales is deducted from output VAT; the "Output VAT" line is the net amount after withholding (ref.: I/C-2.1.3.4.3.2). The buyer declares the withheld part on return no. 2. |
| `kh.v10` | Tax bases and VAT rates are totalled from document lines; special tax base, exemption and reduced-rate refund lines are not separated. | A month with exempt, special-base or reduced-rate transactions is marked incomplete; the 0% line is exempt. With exempt transactions, apportionment of deductible VAT (VAT Law art. 33) must be checked with your accountant. |
| `kh.v2` | On purchases the full VAT is treated as deductible; the withheld part is an information line only (return no. 2). | VAT withheld on purchases is a separate line. In the entry month only the seller's share (VAT − withheld) is deducted; the withheld share is deducted in the same period if return no. 2 was filed and paid on time, otherwise in the period it was paid. Enter the return no. 2 status here month by month; until then the withheld share waits. |
| `kh.v3` | The VAT of a sales return invoice is deducted from VAT payable as an adjustment in the month of the return. | For sales returns, cancellations and buyer rejections the VAT reduced is VAT minus the withheld share (incl. TEVKIFATIADE). Sales returns are reduced in the month of the return date (for incoming return invoices, that invoice's date); warnings show if there is no goods receipt or the rate differs from the original sale. |
| `kh.v4` | Cancellation and buyer-rejection reversals are deducted in the month of the cancellation or rejection; if the original month is different and locked, an amended-return warning is also given. | Cancelling an invoice issued in a month locked for the VAT return (tax, all or final lock) keeps it in its own month and reverses it in the cancellation month; instead of a corrective-return warning, an "ask your accountant" note shows. |
| `kh.v5` | VAT on the non-deductible expense share, and the VAT of a purchase recorded more than one year after the invoice year, are not deducted. | VAT on the non-deductible expense share, and VAT on purchases entered more than one year after the delivery (taxable event) year, is not deducted (VAT Law 29/3). Purchases without an expense type are listed as "non-deductible expense not checked". |
| `kh.v6` | A sales invoice rejected by the buyer in an open period does not enter the return. | A sales invoice rejected by the buyer does not leave the return by itself. A warning shows; once the seller's decision (cancel or replace) is entered, the invoice is handled by the cancellation rule. |
| `kh.v7` | A period counts as locked if its last day is locked for sales or purchases. | The period counts as locked when the last day of the month is within the tax, all or final lock. |
| `kh.v8` | VAT carried forward from the previous period is entered manually; the panel does not carry it from the previous month's result. | VAT carried forward is entered by hand; if not entered, last month's result is shown as a suggestion and is not included until saved. |
| `kh.v9` | Non-TRY documents are converted to TRY at the document's own rate. | For non-TRY documents, VAT in TRY uses the CBRT buying rate published in the Official Gazette on the taxable event date. The rate is stored with its source and date; without a rate the document is left out (no 1:1). |
| `ku.davetler-n` | Pending invitations ({n}) | Invitations ({n}) |
| `ku.oneri-muhasebe` | Accounting | Accountant (advisor) |
| `mak.yol` | Two routes to the accountant: e-invoice provider connection (no separate transfer if their software works with the provider) or the export on this page (entries, invoice list, receipts-payments, cheques). | Two routes to the accountant: e-invoice provider connection (no separate transfer if their software works with the provider) or the export on this page (entries, invoice list, receipts-payments, cheques, bank statement). |
| `mf.alt` | Expenses without an invoice: salaries, social security, bank charges, taxes, depreciation, interest. Counted in budget actuals; not exported (the accountant posts the entry). | Non-invoice expense: payroll, social security, bank charges, taxes and fees, depreciation, loan interest. Counts toward budget actuals and is included in the accounting export. |
| `mua.butce-istisna-ac` | For this role Block becomes Warn (ERPNext exception approver). Empty = users with approval permission. | For this role Block becomes Warn (exception approver). Empty = users with approval permission. |
| `pj.silinemez` | A project with quotes cannot be deleted; set its status to Lost or Cancelled. | Documents are linked to this project (including superseded quotes, orders or invoices); the project cannot be deleted, set its status to Lost or Cancelled instead. |
| `pj.teklifler-alt` | Quotes linked to this project. They open from here once the quote screen is built. | Quotes linked to this project. Click a row to open the quote. |
| `sa.sb-alt` | Added from a purchase order via Next step › Save as template at the top. Picked at the top of a new order; quantities from the template, prices from today's purchase price. Without a supplier it works with any supplier. | Added from a purchase order via More actions › Save as template at the top. Start a new order from + New › Purchase from template; quantities from the template, prices from today's purchase price. Without a supplier it works with any supplier. |
| `sk.alt` | Orders and delivery notes to ship; picking, carrier, tracking. | Orders and delivery notes to ship: preparation stage, carrier, tracking. Stage and shipment details are kept on this device. |
| `sk.bos` | No technicians yet. Add one from the top right. | No technicians yet. Add one with “Add technician” above. |
| `sk.k-dis` | Authorised service | Subcontractor · authorised service |
| `sk.k-kullanici` | Company user | Company staff |
| `sk.kadro-alt` | Technicians on work orders and Scheduling rows come from this list. A company user or an external authorised service. | Technicians on work orders and Scheduling rows come from this list. They can be your own staff or staff of a subcontracted authorised service. Link a panel account for anyone who will sign in; they see and update the work orders assigned to them. Field staff who don't use the panel can stay without an account. |
| `sk.kaynak` | Source | Employment |
| `sk.kullanici` | User | Panel account |
| `sk.kullanici-ek` | Has panel access; sees and updates their own work orders. | The person signing in with the linked account sees and updates the work orders assigned to them. |
| `sk.kullanici-sec` | Choose a user | No panel account |
| `so.il` | Revenue by province | Revenue by province and region |
| `so.il-alt` | Won quote amount by the customer's primary address province. | Won quote amount (excluding VAT) by the customer's primary address province. |
| `sy.h-yok` | Page not found. | Record not found. |
| `ta.alt-kosul` | Ready-made terms added to quotes. The one marked default comes into new quotes automatically. | Ready-made condition texts added to documents (quote, sales order, purchase order). The one marked default comes automatically to new documents of the selected types. |
| `ta.hatirlat-ac` | The salesperson is reminded this many days after sending. If empty, the salesperson chooses. | A sent quotation with no answer after this many days appears in Follow-up as a reminder. If empty, 7 days. |
| `ta.kosul-varsayilan-not` | One default per type. | One default per type and per document. |
| `ta.kur-fark-metin` | Note text ({para} {tutar} {tarih} {kur} are filled in) | Note text |
| `ta.rev-not` | number stays the same on revision, R is appended: {n}R2 | number stays the same on revision, -R is appended: {n}-R2 |
| `ta.sb-alt` | Added from a quote via Next step › Save as template at the top. Picked at the top of a new quote; product prices come from today's list. | Added from a quote via More actions › Save as template at the top. Start a new quote from + New › Quote from template; product prices come from today's list. |
| `ta.su-alt` | A hidden column is not shown on screen; totals and the document do not change. Product details on the document are in PDF settings. | A hidden column is not shown on screen; totals and documents do not change. If the product image is off here, quotes open without images; each quote can still switch with Show / Hide images. Images on the document (PDF) are set in PDF settings. |
| `ta.varsayilan-kisa` | added to new quotes | added to new documents |
| `tk.ara-ipucu` | Quote no, account, project, product | Quote no, account, project, product, status |
| `tk.e-oldu-iade` | Credit note draft opened. Adjust the quantity and issue it. | A draft record for the customer's return invoice was opened. Enter the customer's invoice number and the quantity, then save. |
| `tk.h-iptal-sure` | More than 8 days since the invoice was delivered to the buyer; it cannot be cancelled. Correct it with a return invoice. | More than 8 days have passed since the invoice was delivered to the buyer; the cancellation period is over. The period runs from the date of delivery to the buyer (Basic and Hal scenarios, e-Archive). |
| `tk.h-satir-hata` | Some lines have invalid values ({s}). Quantity must be above 0 and discount between 0 and 100; fix them before sending. | Some lines have invalid values ({s}). Quantity must be above 0, and discount and VAT rate between 0 and 100; fix them before sending or accepting. |
| `tk.h-stok-yok` | Not enough stock ({s}); the delivery note was not issued. Use the buttons above to open purchase suggestions or receive stock; or reduce the quantity. | Not enough stock ({s}); the document was not issued (delivery note, or an invoice that takes stock out). Use the buttons above to open purchase suggestions or receive stock; or reduce the quantity. |
| `tk.s-gonderim` | Sent | Last sent |
| `tk.tt-kar18` | 18% and above | ≥ 18% |
| `tk.tt-kar20` | 20% and above | ≥ 20% |
| `to.pesinat` | Down payment | Deposit percentage |

## 4. Yer tutucusu değişen anahtarlar

| Dil | Anahtar | Eski | Yeni | Çağıran |
|---|---|---|---|---|
| tr | `kh.m-devreden` | Devreden kaydedildi. | Devreden kaydedildi: {t}. | — |
| tr | `kh.s-tevkif-satis` | Satışta tevkif edilen KDV (alıcı beyan eder) | Satışta tevkif edilen KDV (hesaplanandan düşüldü; brüt hesaplanan {t}; alıcı beyan eder) | — |
| tr | `ta.kur-fark-metin` | Not metni ({para} {tutar} {tarih} {kur} yerine konur) | Not metni | — |
| en | `kh.m-devreden` | Carried-forward amount saved. | Carried forward saved: {t}. | — |
| en | `kh.s-tevkif-satis` | VAT withheld on sales (declared by the buyer) | VAT withheld on sales (deducted from output VAT; gross {t}; declared by buyer) | — |
| en | `ta.kur-fark-metin` | Note text ({para} {tutar} {tarih} {kur} are filled in) | Note text | — |

Bu altı anahtarın hiçbiri kodda kullanılmıyor (çağıran yok). `sy.oldu-kupon` (site-ek, kuponlar ekranı) ise prototipte `{k} kaydedildi.` oldu ve çağıran `{k}` doldurmuyor; bu yüzden düzeltme katmanında önceki metin korundu (§6).

## 5. Yeni çakışmalar (panel ↔ vitrin farklı, K12 listesinde yoktu)

Toplam 36 anahtar (TR 36, EN 34 satır). Kullanım ölçüldü: 2 anahtar kodda kullanılıyor, 34 kullanılmıyor.

Kodda kullanılanlar ve sınıfı:

| Anahtar | TR panel | TR vitrin | Kullanan | Karar |
|---|---|---|---|---|
| `dt.gizlenen` | Sığmayan sütun gizlendi: {s}. Pencere genişleyince geri gelir. | Dar pencere: {s} gizlendi. Pencereyi genişletince geri gelir. | `components/ds/data/DataTable.tsx` | panel (yalnız panel tablosu) |
| `sy.kaydet` | Kaydet | Şifreyi kaydet | `app/[lang]/(vitrin)/auth/_bilesen/auth-tipler.ts`, `app/[lang]/(vitrin)/auth/_bilesen/sifre-yenile-akisi.tsx` | **vitrin** (ziyaretçi/müşteri yüzeyi: şifre yenileme, metin değişmedi) |

Kodda kullanılmayanlar (varsayılan kural: panel değeri kalır; kullanılırsa K12 sınıfı o gün belirlenir): `bl.e-kabul`, `bl.e-kabul_taslak`, `bl.e-kayip`, `bl.e-sure_doldu`, `ca.ara-ipucu`, `ca.bos`, `go.e1-not-a`, `hp.kkeg-kdv-ac`, `ia.adim-aktar`, `ku.davetler-n`, `mak.h-gider`, `mak.yol`, `mua.butce-istisna-ac`, `pj.silinemez`, `pj.teklifler-alt`, `sk.alt`, `sk.bos`, `so.il`, `so.il-alt`, `sy.h-yok`, `ta.alt-kosul`, `ta.hatirlat-ac`, `ta.kosul-varsayilan-not`, `ta.kur-fark-metin`, `ta.rev-not`, `ta.su-alt`, `ta.varsayilan-kisa`, `tk.ara-ipucu`, `tk.h-satir-hata`, `tk.h-stok-yok`, `tk.s-gonderim`, `tk.tt-kar18`, `tk.tt-kar20`, `to.pesinat`.

K12 listesinde olup artık çakışmayan 17 anahtar: `bl.h-gider-yok`, `bu.rapor-alt`, `eb.sure-bitti-earsiv`, `ga.i-iade_taslak`, `ga.n-gib8`, `mf.alt`, `sa.sb-alt`, `sk.k-dis`, `sk.k-kullanici`, `sk.kadro-alt`, `sk.kaynak`, `sk.kullanici`, `sk.kullanici-ek`, `sk.kullanici-sec`, `ta.sb-alt`, `tk.e-oldu-iade`, `tk.h-iptal-sure` (güncel bölme vitrinle aynı metni taşıyor).

## 6. Site katmanları (elle yazılan) ile çakışma

- `site-ek.ts`: 95 TR / 95 EN anahtar artık üretilmiş sözlükte var (INV-YENI-SITE-SOZLUK-2); satırlar site-ek'ten silindi. Metni aynı: TR 91, EN 86. Metni FARKLI olanlar (prototip metni geçerli olur):

| Dil | Anahtar | Site-ek (eski) | Prototip (yeni) |
|---|---|---|---|
| tr | `sy.f-bitis` | Geçerlilik bitiş tarihi | Bitiş tarihi |
| tr | `sy.neden` | İşlem nedeni | Neden |
| tr | `sy.kupon-not` | Kod 3–50 karakter olmalı, büyük harfe çevrilir ve sonradan değişmez. Yüzde indirim en çok 100; sabit indirim sepet tutarını geçmez. | Kod 3–50 karakter, büyük harfe çevrilir ve sonradan değişmez. Yüzde indirim en çok 100; sabit indirim sepet tutarını geçmez. |
| tr | `sy.oldu-kupon` | Kupon kaydedildi. | {k} kaydedildi. |
| en | `pn.site-seo` | Search engine | Search engines |
| en | `sy.rol-viewer` | View only | Viewer |
| en | `sy.tur-percent` | Percent | Percentage |
| en | `sy.f-bitis` | Validity end date | End date |
| en | `sy.d-received` | Return received | Received |
| en | `sy.neden` | Reason for the action | Reason |
| en | `sy.kupon-not` | The code must be 3 to 50 characters, is converted to capitals and cannot be changed later. A percentage discount is at most 100; a fixed discount never exceeds the cart total. | The code is 3–50 characters, converted to upper case and cannot be changed later. A percentage discount is at most 100; a fixed discount never exceeds the basket total. |
| en | `sy.oldu-kupon` | Coupon saved. | {k} saved. |
| en | `ia.hata-indir` | Download {n} rows with errors (fix and upload again) | Download the {n} failed rows (fix and upload again) |

- `duzeltme.ts`: `tk.h-iptal-sure`, `eb.sure-bitti-earsiv`, `ga.n-gib8` prototipte Muhasebe düzeltmesiyle aynı metinle geldi, satırlar silindi (katman boşalır). `ga.n-iade` prototipte yeniden yazıldı; mevcut Muhasebe metni korundu, kaynak güncellendi (Muhasebe yeni prototip metnini değerlendirmeli). `sy.oldu-kupon`: yukarıdaki `{k}` nedeniyle önceki metin korunarak eklendi (çağıran Satış; yer tutucu doldurulunca satır silinir).

## 7. İstemci paketi

`tr.ts`: 572.060 → 651.801 bayt (+79.741), `en.ts`: 557.104 → 635.754 bayt (+78.650) kaynak metin. Tam sözlük istemci paketine girmez (INV-YENI-SITE-SOZLUK-3, `components/kabuk/sozluk-sizma.test.ts`; istemci yalnız `metin-dilden.ts` ile seçilen anahtar alt kümesini alır); bu ölçü sunucu tarafında kaynak büyümesidir. Alt küme anahtar listeleri değişmedi, istemciye giden bayt değişmez.

## 8. Açık PR çakışmaları

- #3932 `site-ek.ts`e `ku.g-deg` ekliyor; bu anahtar yeni üretimde var. #3933 dokuz `bk.*` anahtar ekliyor (`bk.talep-baslik`, `bk.k-talep-yeni`, `bk.k-talep-yeni-m`, `bk.k-site-satis`, `bk.k-site-satis-m`, `bk.k-site-satis-d`, `bk.k-teklif-yeni`, `bk.k-teklif-yeni-m`, `bk.k-teklif-yeni-d`); hepsi yeni üretimde var. Bu PR birleşince iki PR rebase'te site-ek'ten o satırları silmeli (INV-YENI-SITE-SOZLUK-2).
- #3955 `tr.ts`, `en.ts`, `kaynak-ozeti.json` ve `sozluk.test.ts` dosyalarına dokunuyor: üretilmiş dosya çakışması; sonra birleşen taraf `sozluk-birlestir.mjs`i yeniden koşar (elle çözülmez).

## 9. Yinelenen metin istisnaları (takip kartı ALT-480)

Prototip bazı metinleri artık kendi anahtarıyla taşıyor; site-ek'teki `hesap.durum.*` (4), `liste.*` (4), `sy.hata-yetkisiz` ve `pk.kayit-yapilamadi` aynı metni ayrıca taşıyor. Çağıranlar başka şeritlerde olduğu için `i18n/site-ek.test.ts` içinde ADIYLA istisna yazıldı (`ALT479_TR_YINELEMESI` 9, `ALT479_EN_YINELEMESI` 7; sayı testle sabit, liste büyümez). Çağıranları prototip anahtarına bağlama ve istisnaları kaldırma işi ALT-480.

Görünen yazı değişimi (testle doğrulandı): kupon geçmişi fark satırında "Geçerlilik bitiş tarihi" → "Bitiş tarihi" (`sy.f-bitis`, `kuponlar/page.test.tsx` güncellendi).
