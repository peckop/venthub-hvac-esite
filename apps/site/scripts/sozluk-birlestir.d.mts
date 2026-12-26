/** sozluk-birlestir.mjs için tip bildirimi (kapı testi ve ileride başka TS tüketicileri için). Betikle birlikte güncellenir. */

/** Kaynak JSON'un ham hâli: yapraklar dizgi, alt çizgi önekli anahtarlar damga (herhangi bir değer olabilir). */
export type HamSozluk = Readonly<Record<string, unknown>>

export interface Cakisma {
  anahtar: string
  panel: string
  vitrin: string
  /** Çıktıya hangi tarafın değeri girdi (k12-kararlar.json `vitrin` listesi). */
  kazanan: 'panel' | 'vitrin'
}

export interface CakismaKumesi {
  tr: Cakisma[]
  en: Cakisma[]
}

export interface K12Karari {
  /** Çakışmada vitrin değerinin kazandığı anahtarlar; her biri tr ve en listelerinde de bulunur. */
  vitrin: readonly string[]
  tr: readonly string[]
  en: readonly string[]
}

/** `cikarilan-anahtarlar.json` satırı: düşürülen anahtarın kaynak değeri, dayanağı ve kartı. */
export interface CikarilanSatiri {
  kaynak: { tr: string; en: string }
  dayanak: string
  kart: string
}

export interface CikarilanKaydi {
  aciklama: string
  anahtarlar: Record<string, CikarilanSatiri>
}

export interface BirlestirGirdisi {
  panelTr: readonly HamSozluk[]
  panelEn: readonly HamSozluk[]
  vitrinTr: readonly HamSozluk[]
  vitrinEn: readonly HamSozluk[]
  /** TSR-265: stok ek kümesi (önekle süzülmüş); yoksa boş. */
  stokTr?: readonly HamSozluk[]
  stokEn?: readonly HamSozluk[]
  /** ALT-463: servis ek kümesi (adlı sekiz anahtar); yoksa boş. */
  servisTr?: readonly HamSozluk[]
  servisEn?: readonly HamSozluk[]
}

export interface BirlestirSonucu {
  tr: ReadonlyMap<string, string>
  en: ReadonlyMap<string, string>
  cakisma: CakismaKumesi
  vitrineOzgu: { tr: string[]; en: string[] }
  stokEk: { tr: string[]; en: string[] }
  servisEk: { tr: string[]; en: string[] }
  sayim: { panelTr: number; panelEn: number; vitrinTr: number; vitrinEn: number }
}

export interface KaynakKaydi {
  dosya: string
  sha256: string
  ustAnahtar: number
  yaprak: number
  meta: string[]
}

export interface KaynakOzeti {
  aciklama: string
  kural: string
  kaynaklar: Record<string, KaynakKaydi>
  sayim: {
    panelTr: number
    panelEn: number
    vitrinTr: number
    vitrinEn: number
    vitrineOzgu: number
    stokEk: number
    servisEk: number
    cikarilan: number
    cikti: number
    cakismaTr: number
    cakismaEn: number
    trEsitEn: number
  }
  cakisma: { karar: 'sinif' } & CakismaKumesi
  vitrineOzgu: string[]
  stokOnekleri: string[]
  stokEk: string[]
  servisAnahtarlari: string[]
  servisEk: string[]
  cikarilan: string[]
  bosDeger: { olcumNotu: string; tr: string[]; en: string[] }
  cikti: Record<'tr.ts' | 'en.ts', { sha256: string; yaprak: number }>
}

export interface UretimSonucu {
  sonuc: BirlestirSonucu
  /** Çıkarılan anahtarlar düşürüldükten sonraki, dosyaya yazılan sözlük. */
  cikti: { tr: ReadonlyMap<string, string>; en: ReadonlyMap<string, string> }
  trMetin: string
  enMetin: string
  ozet: KaynakOzeti
  ozetMetin: string
}

export const KAYNAK_DOSYALARI: Readonly<Record<string, string>>
export const STOK_ONEKLERI: readonly string[]
export const SERVIS_ANAHTARLARI: readonly string[]
export function anahtarSec(nesne: HamSozluk, adlar: readonly string[], etiket: string): HamSozluk
export function onekFiltrele(nesne: HamSozluk, onekler: readonly string[]): HamSozluk
export const CIKTI_KLASORU: string
export const K12_DOSYASI: string
export const CIKARILAN_DOSYASI: string

export function satirSonuLF(metin: string): string
export function ozetle(metin: string): string
export function metaMi(anahtar: string): boolean
export function kodBirimiSirasi(a: string, b: string): -1 | 0 | 1
export function birlestir(girdi: BirlestirGirdisi, vitrinKazanan: readonly string[]): BirlestirSonucu
export function sozlukMetni(harita: ReadonlyMap<string, string>, ad: 'tr' | 'en'): string
export function bosDegerler(tr: ReadonlyMap<string, string>, en: ReadonlyMap<string, string>): { tr: string[]; en: string[] }
export function yalnizBosluk(tr: ReadonlyMap<string, string>, en: ReadonlyMap<string, string>): { tr: string[]; en: string[] }
export function trEsitEnSayisi(tr: ReadonlyMap<string, string>, en: ReadonlyMap<string, string>): number
export function k12Dogrula(cakisma: CakismaKumesi, k12: K12Karari): string[]
export function cikarmaSorunlari(sonuc: BirlestirSonucu, cikarilan: CikarilanKaydi): string[]
export function cikar(sonuc: BirlestirSonucu, cikarilan: CikarilanKaydi): { tr: Map<string, string>; en: Map<string, string> }
export function kaynaklariOku(klasor: string): Record<string, { dosya: string; metin: string; nesne: HamSozluk }>
export function uret(klasor: string, k12: K12Karari, cikarilan: CikarilanKaydi): UretimSonucu
