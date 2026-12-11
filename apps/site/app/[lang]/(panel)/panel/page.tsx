import { panelKapisi } from '@/lib/yetki'

/**
 * Panel ana ekranı: iskelette boş. Kapıyı yalnız layout'a bırakmaz, kendisi de çağırır: istemci gezinmesinde Next
 * ortak düzeni yeniden çizmez (Next-Router-State-Tree başlıklı RSC isteği), sayfa düzensiz çizilebilir.
 * Her panel `page.tsx` / `route.ts` / `'use server'` dosyası kapıyı ilk satırda çağırır (kaynak-kapisi.test.ts).
 */
export default async function PanelAnaEkran() {
  await panelKapisi()
  return <main id="icerik" />
}
