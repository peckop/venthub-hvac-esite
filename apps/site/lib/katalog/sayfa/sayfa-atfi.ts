/**
 * Katalog sayfa atıflarını gösterirken ayıklar (URN-290; prototip `Urun.dc.html` `sayfaSil`): açıklama metinlerinde kataloğun sayfa göndermesi kalır
 * ("... elektronik ayarlayıcıyla seçilir (s.28, 37)"), sitede anlamsızdır. VERİYE DOKUNULMAZ: yalnız çizerken uygulanır.
 *
 * Kalıplar: "(s.10)", "(p.10)", "(s.28, 37)", "(s.10–12)", "(s.10-12)", "(s. 10)". Parantez içi başka sayı ya da metin ("(s.10 ve ekler)", "(100 s.)")
 * ayıklanmaz. Atıfın önündeki boşluk da gider; sonuç kırpılır.
 */
const SAYFA = String.raw`\d+(?:\s*[\u2013-]\s*\d+)?`
const ATIF = new RegExp(String.raw`\s*\((?:s|p|pp)\.\s*${SAYFA}(?:\s*,\s*${SAYFA})*\)`, 'g')

export function sayfaAtfiniAyikla(metin: string): string {
  return metin.replace(ATIF, '').trim()
}
