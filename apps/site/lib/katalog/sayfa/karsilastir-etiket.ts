import type { ModelEtiketleri } from './model-sayfasi'

/**
 * Karşılaştır tablosunun değer etiketleri (KS-21, 22 Aralık kabul ölçümü). Prototip `Karsilastir.dc.html` evet/hayır değerini "Var" / "Yok"
 * (EN: Yes / No) yazar (`t.var`, `t.yok`); model sayfasının "Evet / Hayır" etiketi (`t.evet`, `t.hayir`) bu tabloya girmez (ErP satırı "Hayır" yazıyordu).
 */
export function karsilastirEtiketleri(s: Readonly<Record<string, string>>): ModelEtiketleri {
  return {
    evet: s['t.var'] ?? '',
    hayir: s['t.yok'] ?? '',
    hiz: (n) => (s['ds.n-hiz'] ?? '').split('{n}').join(String(n)),
    // URN-387 (K5, faz): prototip tablosu faz değerini "3~" / "1~", çapı "315" (birim satır adının altında "mm") yazar: `fv` yalnız sayı gelirse "Trifaze" /
    // "Ø315 mm" üretir, oysa katalog değeri (teknik-degerler, dbD) hep metindir ("3~") ve sayı yolu hiç işlemez. `fazAdlari` ve `capOnEki` verilmez;
    // değerler model sayfasıyla aynı biçimde ("3~", "315 mm") gelir, `birimAyir` birimi satır adının altına alır.
    ...(['t.genel', 'js.Marka', 't.seri', 'ds.urun-turu', 'karsilastir.olcu-harf', 'karsilastir.diger-ozellikler'].some((k) => s[k] === undefined)
      ? {}
      : { karsilastirAdlari: { genel: s['t.genel'] ?? '', marka: s['js.Marka'] ?? '', urun: s['t.seri'] ?? '', tur: s['ds.urun-turu'] ?? '', olcuHarf: s['karsilastir.olcu-harf'] ?? '', diger: s['karsilastir.diger-ozellikler'] ?? '', ...(s['t.sensorler'] === undefined ? {} : { sensorler: s['t.sensorler'] }) } }),
    // TR-67: tablodaki ses değeri 3 m ses basıncıdır (`noise_lpa_3m_db`); satır model sayfasıyla aynı anahtarla "Ses basıncı Lp" yazar.
    ...(s['ds.ses-basinci-lp'] === undefined ? {} : { sesAdi: s['ds.ses-basinci-lp'] }),
  }
}
