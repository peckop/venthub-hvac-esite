import { formulKoru } from '@/lib/panel/liste/disa-aktar'

/**
 * Hücre içi formül koruması (hata dosyası CSV'si). `formulKoru` yalnız hücrenin BAŞINA bakar; virgül ya da noktalı virgül ayraçlı Excel'de hücre içindeki ayraç, sekme ya da satır sonu
 * hücreyi böler ve sonraki parça `=`, `+`, `-`, `@` ile başlıyorsa formül olur. Kural: ayraçtan (`, ; sekme CR LF`) sonra (baştaki boşluk, kontrol karakteri ve tırnak atlanarak) formül başlangıcı
 * gelirse `formulKoru`'nun öneki (`'`) formül başlangıcından HEMEN ÖNCEKİ ayraçtan sonra konur: atlanan dizi başka bir ayraç içeremez, böylece önek her zaman son ayraçtan sonra gelir.
 * Tersi `parcaliKorumayiGeriAl`dır (yeniden yüklemede).
 */
const ATLANAN = String.raw`(?:(?![,;\t\r\n])[\s\u0000-\u001F\uFEFF"])*`
const FORMUL_BASI = String.raw`[=+\-@＝＋－＠]`
const ICTE_FORMUL = new RegExp(String.raw`([,;\t\r\n])(${ATLANAN}${FORMUL_BASI})`, 'g')
const ICTE_KORUMA = new RegExp(String.raw`([,;\t\r\n])'(?=${ATLANAN}${FORMUL_BASI})`, 'g')

export const parcaliFormulKoru = (metin: string): string => formulKoru(metin).replace(ICTE_FORMUL, "$1'$2")

/** Ayraçtan sonraki koruma önekini kaldırır (`parcaliFormulKoru`'nun tersi); formül başlangıcı izlemeyen `'` olduğu gibi kalır. */
export const parcaliKorumayiGeriAl = (metin: string): string => metin.replace(ICTE_KORUMA, '$1')
