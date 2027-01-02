/// <reference types="next/image-types/global" />
import onay from '../ds/varlik/belge/venthub-ui-onay-22.svg'
import ayar from './varlik/venthub-ui-ayar-22.svg'
import bildirim from './varlik/venthub-ui-bildirim-22.svg'
import duzenle from './varlik/venthub-ui-duzenle-22.svg'
import gorunumKart from './varlik/gecici-gorunum-kart-22.svg'
import gorunumPano from './varlik/gecici-gorunum-pano-22.svg'
import gorunumTablo from './varlik/gecici-gorunum-tablo-22.svg'
import gorunumTakvim from './varlik/gecici-gorunum-takvim-22.svg'
import ev from './varlik/venthub-ui-ev-22.svg'
import hesap from './varlik/venthub-ui-hesap-22.svg'
import iletisimUi from './varlik/venthub-ui-iletisim-22.svg'
import hesapla from './varlik/venthub-ui-hesapla-22.svg'
import isaret from './varlik/venthub-isaret-lacivert.svg'
import indir from './varlik/venthub-ui-indir-22.svg'
import kartSepet from './varlik/kart-sepet-22.svg'
import teklifListesi from './varlik/venthub-ui-teklif-listesi-22.svg'
import urunGrubu from './varlik/venthub-ui-urun-grubu-22.svg'
import urunTuru from './varlik/venthub-ui-urun-turu-22.svg'
import urunler from './varlik/venthub-ui-urunler-22.svg'
import kilit from './varlik/venthub-ui-kilit-22.svg'
import sirala from './varlik/venthub-ui-sirala-22.svg'
import yardim from './varlik/venthub-ui-yardim-22.svg'
import cikis from './varlik/venthub-ui-cikis-22.svg'
import siteSimgesi from './varlik/venthub-ui-site-22.svg'
import ui_arama from './varlik/venthub-ui-arama-22.svg'
import ui_arti from './varlik/venthub-ui-arti-22.svg'
import ui_asagi from './varlik/venthub-ui-asagi-22.svg'
import ui_dil from './varlik/venthub-ui-dil-22.svg'
import ui_eksi from './varlik/venthub-ui-eksi-22.svg'
import ui_favori from './varlik/venthub-ui-favori-22.svg'
import ui_geri from './varlik/venthub-ui-geri-22.svg'
import ui_ileri from './varlik/venthub-ui-ileri-22.svg'
import ui_indirPdf from './varlik/venthub-ui-indir-pdf-22.svg'
import ui_kaldir from './varlik/venthub-ui-kaldir-22.svg'
import ui_karsilastir from './varlik/venthub-ui-karsilastir-22.svg'
import ui_model from './varlik/venthub-ui-model-22.svg'
import ui_proje from './varlik/venthub-ui-proje-22.svg'
import ui_seri from './varlik/venthub-ui-seri-22.svg'
import ui_suzgec from './varlik/venthub-ui-suzgec-22.svg'
import ui_teklifIste from './varlik/venthub-ui-teklif-iste-22.svg'
import ui_urunAilesi from './varlik/venthub-ui-urun-ailesi-22.svg'
import ui_uyari from './varlik/venthub-ui-uyari-22.svg'

/*
 * Panel kabuğunun 22 px simgeleri (TSR-268). SUNUCU tarafıdır: rota düzeni `panelSimgeleri()`i `PanelModul.simgeler` olarak verir;
 * istemci kabuk SVG dosyası içe almaz (`sozluk-sizma.test.ts` kapanış kapısı). Dosyalar prototipten değiştirilmeden alındı
 * (`assets/icons/ui/*-22.svg`, Design K23: elle çizilmez; `onay` DS belge varlığıyla aynı bayt, ikinci kopya açılmadı).
 * Modül → simge eşleşmesi prototip `moduller.js` `MODULLER[].simge`, `ozet: 'ev'`, `ayarlar: 'ayar'`. Next içe aktarımı `{src}`,
 * vitest düz adres verir.
 */
const adres = (dosya: unknown): string => (typeof dosya === 'string' ? dosya : (dosya as { src: string }).src)

/** `PanelModul.simgeler` anahtarları: modül kimlikleri + telefon alt çubuğunun İşler sekmesi (`isler`), zili (`bildirim`) ve üst çubuğun marka işareti (`isaret`). */
export type PanelSimgeleri = Readonly<Record<string, string>>

export function panelSimgeleri(): PanelSimgeleri {
  return {
    masa: adres(ev),
    satis: adres(teklifListesi),
    cari: adres(hesap),
    stok: adres(urunGrubu),
    satinalma: adres(indir),
    servis: adres(duzenle),
    uretim: adres(urunTuru),
    muhasebe: adres(hesapla),
    magaza: adres(kartSepet),
    katalog: adres(urunler),
    ayarlar: adres(ayar),
    isler: adres(onay),
    bildirim: adres(bildirim),
    // Hesap menüsü satırları (STS-143; anahtarlar prototipin `SG` tablosundan, `hesapKurucu` kullanır): Abonelik kilit, Klavye kısayolları sirala, Yardım, Siteyi gör, Çıkış.
    kilit: adres(kilit),
    sirala: adres(sirala),
    yardim: adres(yardim),
    cikis: adres(cikis),
    site: adres(siteSimgesi),
    // 375 üst çubuğunun solundaki 44x44 marka işareti (prototip `isaret: K0 + '/' + R.logoIsaret`, `brand/logo/venthub-isaret-lacivert.svg`).
    isaret: adres(isaret),
    // Liste görünüm anahtarının (Tablo · Kart) 18 px simgeleri (prototip `gecici-gorunum-tablo-22.svg` / `-kart-22.svg`, değiştirilmeden).
    gorunumTablo: adres(gorunumTablo),
    gorunumKart: adres(gorunumKart),
    // Ek görünümler (Pano · Takvim; prototip `gecici-gorunum-pano-22.svg` / `-takvim-22.svg`, değiştirilmeden): Teklifler liste seçicisi.
    gorunumPano: adres(gorunumPano),
    gorunumTakvim: adres(gorunumTakvim),
    // Ad ile çözülen işlem simgeleri (`ui-<ad>`): istemci `islemSimge` tablosu; prototipteki `venthub-ui-<ad>-22.svg` kök adresinin yerini tutar.
    'ui-arama': adres(ui_arama),
    'ui-arti': adres(ui_arti),
    'ui-asagi': adres(ui_asagi),
    'ui-dil': adres(ui_dil),
    'ui-eksi': adres(ui_eksi),
    'ui-favori': adres(ui_favori),
    'ui-geri': adres(ui_geri),
    'ui-ileri': adres(ui_ileri),
    'ui-indir-pdf': adres(ui_indirPdf),
    'ui-kaldir': adres(ui_kaldir),
    'ui-karsilastir': adres(ui_karsilastir),
    'ui-model': adres(ui_model),
    'ui-proje': adres(ui_proje),
    'ui-seri': adres(ui_seri),
    'ui-suzgec': adres(ui_suzgec),
    'ui-teklif-iste': adres(ui_teklifIste),
    'ui-urun-ailesi': adres(ui_urunAilesi),
    'ui-uyari': adres(ui_uyari),
    'ui-ayar': adres(ayar),
    'ui-bildirim': adres(bildirim),
    'ui-cikis': adres(cikis),
    'ui-duzenle': adres(duzenle),
    'ui-ev': adres(ev),
    'ui-hesap': adres(hesap),
    'ui-hesapla': adres(hesapla),
    'ui-iletisim': adres(iletisimUi),
    'ui-indir': adres(indir),
    'ui-kilit': adres(kilit),
    'ui-sirala': adres(sirala),
    'ui-site': adres(siteSimgesi),
    'ui-teklif-listesi': adres(teklifListesi),
    'ui-urun-grubu': adres(urunGrubu),
    'ui-urun-turu': adres(urunTuru),
    'ui-urunler': adres(urunler),
    'ui-yardim': adres(yardim),
    'ui-onay': adres(onay),
  }
}
