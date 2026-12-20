import { yasalSayfasi, yasalStatikParametreleri, yasalUstVerisi, type YasalParametreleri } from '../_bilesen/yasal'

/** Yasal sayfa (URN-208); gövde ve kurallar `../_bilesen/yasal.tsx`. Statik: çerez, başlık ve `searchParams` okunmaz. */
export const revalidate = 86400

export function generateStaticParams() {
  return yasalStatikParametreleri()
}

export function generateMetadata(ozellik: YasalParametreleri) {
  return yasalUstVerisi('kullanim', ozellik)
}

export default function Sayfa(ozellik: YasalParametreleri) {
  return yasalSayfasi('kullanim', ozellik)
}
