/// <reference types="next/image-types/global" />
import onay from '../ds/varlik/belge/venthub-ui-onay-22.svg'
import ayar from './varlik/venthub-ui-ayar-22.svg'
import bildirim from './varlik/venthub-ui-bildirim-22.svg'
import duzenle from './varlik/venthub-ui-duzenle-22.svg'
import gorunumKart from './varlik/gecici-gorunum-kart-22.svg'
import gorunumTablo from './varlik/gecici-gorunum-tablo-22.svg'
import ev from './varlik/venthub-ui-ev-22.svg'
import hesap from './varlik/venthub-ui-hesap-22.svg'
import hesapla from './varlik/venthub-ui-hesapla-22.svg'
import isaret from './varlik/venthub-isaret-lacivert.svg'
import indir from './varlik/venthub-ui-indir-22.svg'
import kartSepet from './varlik/kart-sepet-22.svg'
import teklifListesi from './varlik/venthub-ui-teklif-listesi-22.svg'
import urunGrubu from './varlik/venthub-ui-urun-grubu-22.svg'
import urunTuru from './varlik/venthub-ui-urun-turu-22.svg'
import urunler from './varlik/venthub-ui-urunler-22.svg'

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
    // 375 üst çubuğunun solundaki 44x44 marka işareti (prototip `isaret: K0 + '/' + R.logoIsaret`, `brand/logo/venthub-isaret-lacivert.svg`).
    isaret: adres(isaret),
    // Liste görünüm anahtarının (Tablo · Kart) 18 px simgeleri (prototip `gecici-gorunum-tablo-22.svg` / `-kart-22.svg`, değiştirilmeden).
    gorunumTablo: adres(gorunumTablo),
    gorunumKart: adres(gorunumKart),
  }
}
