import { YukleniyorGovdesi } from '@/components/durum/yukleniyor-govdesi'

/**
 * Panel (ERP) yüklenirken (şartname ALT-370 DR-11..13). Panel düzeni `force-dynamic`tir ve rol kapısı her istekte koşar; statik HTML
 * yoktur. Statik vitrin segmentlerinde `loading.tsx` yasaktır (kapı `components/durum/loading-kapsami.test.ts`).
 */
export default function PanelYukleniyor() {
  return <YukleniyorGovdesi />
}
