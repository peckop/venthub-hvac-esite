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
    // KS-14: faz "Trifaze/Monofaze", çap "Ø100 mm" (prototip Karsilastir `fv`).
    ...(s['t.monofaze'] === undefined || s['t.trifaze'] === undefined ? {} : { fazAdlari: { mono: s['t.monofaze'], tri: s['t.trifaze'] } }),
    capOnEki: '\u00D8',
    ...(['t.genel', 'js.Marka', 't.seri', 'ds.urun-turu', 'ds.olculer', 'karsilastir.diger-ozellikler'].some((k) => s[k] === undefined)
      ? {}
      : { karsilastirAdlari: { genel: s['t.genel'] ?? '', marka: s['js.Marka'] ?? '', urun: s['t.seri'] ?? '', tur: s['ds.urun-turu'] ?? '', olculer: s['ds.olculer'] ?? '', diger: s['karsilastir.diger-ozellikler'] ?? '', ...(s['t.gerilim-araligi'] === undefined ? {} : { gerilimAraligi: s['t.gerilim-araligi'] }) } }),
    // TR-67: tablodaki ses değeri 3 m ses basıncıdır (`noise_lpa_3m_db`); satır model sayfasıyla aynı anahtarla "Ses basıncı Lp" yazar.
    ...(s['ds.ses-basinci-lp'] === undefined ? {} : { sesAdi: s['ds.ses-basinci-lp'] }),
  }
}
