import { sozluk } from '@/i18n'
import { BulunamadiGovdesi, type BulunamadiMetin } from './bulunamadi-govdesi'

/** Bilinmeyen sayfa/grup/tür adresi: prototip dilinde başlık, mesaj ve çıkış düğmeleri (kabul ölçümü EK-1d). */
const ANAHTARLAR = [
  'sy.yok',
  'sy.yok-alt',
  'tx.e_anasayfa',
  'ds.konum-404',
  'tx.e_konumN',
  'ds.konum-gizli-seviyeler',
  'ds.bolumler',
  'ds.diger-n',
  'tx.e_anaDon',
  'ds.urunlere-don',
  'ds.model-yok-h1',
  'ds.model-yok',
  'ds.sayfa-yok-b',
  't.urunler',
] as const

function sec(dil: 'tr' | 'en'): Record<string, string> {
  const s = sozluk(dil) as Record<string, string>
  return Object.fromEntries(ANAHTARLAR.map((a) => [a, s[a] ?? '']))
}

export default function VitrinBulunamadi() {
  const metin: BulunamadiMetin = { tr: sec('tr'), en: sec('en') }
  return <BulunamadiGovdesi metin={metin} />
}
