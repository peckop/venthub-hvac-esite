'use server'

import type { AdayOkumasi, SorumluSonucu } from '@/lib/panel/teklifler/sorumlu-yazma'
import { panelOlcumKapisi } from './ortam'

/**
 * Panel ölçüm yolu › Teklifler "Sorumlu değiştir" ÖRNEK eylemleri (STS-154): atama panelinin prototiple yan yana ölçülebilmesi için. HİÇBİR ŞEY YAZMAZ ve veritabanına dokunmaz
 * (üretim eylemi `(panel)/panel/teklifler/eylemler.ts`, burada ÇAĞRILMAZ); kişi listesi sabit örnektir (prototipin kullanıcı örneği: Örnek satış, Örnek depo). İlk ifade ölçüm kapısıdır
 * (üretimde 404, yalnız yerel ana makine ve açık ortam anahtarı). Rota dosyası değil, kapı dosyalarının yanında durur (rota taraması yalnız `page.tsx` ve `layout.tsx` bekler).
 */
const ORNEK_KISILER: AdayOkumasi = {
  durum: 'tamam',
  adaylar: [
    { id: '00000000-0000-4000-8000-0000000000a2', ad: 'Örnek satış' },
    { id: '00000000-0000-4000-8000-0000000000a3', ad: 'Örnek depo' },
  ],
}

export async function olcumSorumluAdaylari(): Promise<AdayOkumasi> {
  await panelOlcumKapisi()
  return ORNEK_KISILER
}

export async function olcumSorumluAta(teklifler: readonly string[], kullanici: string): Promise<SorumluSonucu> {
  await panelOlcumKapisi()
  return { ok: true, atanan: kullanici === '' ? 0 : teklifler.length }
}
