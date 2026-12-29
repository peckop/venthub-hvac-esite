import { formulKoru } from '@/lib/panel/liste/disa-aktar'

/**
 * Hücre içi formül koruması (hata dosyası CSV'si). `formulKoru` yalnız hücrenin BAŞINA bakar; virgül ayraçlı Excel'de hücre içindeki `,` ya da sekme hücreyi böler ve sonraki
 * parça `=`, `+`, `-`, `@` ile başlıyorsa formül olur. Kural: virgül ya da sekmeden hemen sonra (baştaki boşluk ve kontrol karakterleri atlanarak) formül başlangıcı gelirse araya `'`
 * konur (`formulKoru`'nun öneki); böyle bir hücre `hucre()` içinde ayrıca tırnaklanır. Tersi `parcaliKorumayiGeriAl`dır (yeniden yüklemede).
 */
const ICTE_FORMUL = /([,;\t\r\n])([\s\u0000-\u001F\uFEFF"]*[=+\-@＝＋－＠])/g
const ICTE_KORUMA = /([,;\t\r\n])'(?=[\s\u0000-\u001F\uFEFF"]*[=+\-@＝＋－＠])/g

export const parcaliFormulKoru = (metin: string): string => formulKoru(metin).replace(ICTE_FORMUL, "$1'$2")

/** Virgül ya da sekmeden sonraki koruma önekini kaldırır (`parcaliFormulKoru`'nun tersi); formül başlangıcı izlemeyen `'` olduğu gibi kalır. */
export const parcaliKorumayiGeriAl = (metin: string): string => metin.replace(ICTE_KORUMA, '$1')
