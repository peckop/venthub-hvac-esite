import { sozluk } from '@/i18n'
import { metinFonksiyonu, type Metin } from './metin'

/** Test yardımcısı: gerçek sözlükten `Metin` (TR ve EN). */
export const trMetin: Metin = metinFonksiyonu(sozluk('tr'))
export const enMetin: Metin = metinFonksiyonu(sozluk('en'))
