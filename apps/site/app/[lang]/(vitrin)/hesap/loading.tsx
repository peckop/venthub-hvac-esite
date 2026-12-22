import { YukleniyorGovdesi } from '@/components/durum/yukleniyor-govdesi'

/**
 * Hesabım yüklenirken (şartname ALT-370 DR-11..13). `loading.tsx` YALNIZ dinamik, oturumlu segmentlerde bulunur: hesap sayfası
 * `force-dynamic`tir (statik HTML'i yok), bu yüzden Suspense sınırı bir şey itmez. Statik vitrin segmentlerinde yasaktır
 * (kural 5; kapı `components/durum/loading-kapsami.test.ts`).
 */
export default function HesapYukleniyor() {
  return <YukleniyorGovdesi />
}
