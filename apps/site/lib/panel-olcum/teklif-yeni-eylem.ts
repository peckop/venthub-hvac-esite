'use server'

import type { Okuma, YerOzeti, YetkiliOzeti } from '@/lib/panel/teklifler/musteri-okuma'
import type { UrunAramaSonucu } from '@/lib/panel/teklifler/urun-arama'

import { panelOlcumKapisi } from './ortam'
import { ornekUrunAra, ornekYerler, ornekYetkililer } from './teklif-yeni-ornek'

/**
 * Panel ölçüm yolu › Yeni teklif ÖRNEK okuma eylemleri (STS-169): ürün arama, yetkili ve yer zincirlerinin prototiple yan yana ölçülebilmesi için. HİÇBİR ŞEY YAZMAZ ve
 * veritabanına dokunmaz (üretim eylemleri `(panel)/panel/teklifler/eylemler.ts`, burada ÇAĞRILMAZ; taslak açma YOKTUR, ölçüm ekranında Kaydet devre dışıdır). İlk ifade ölçüm
 * kapısıdır (üretimde 404, yalnız yerel ana makine ve açık ortam anahtarı).
 */
export async function olcumYeniUrunAra(yazi: string): Promise<UrunAramaSonucu> {
  await panelOlcumKapisi()
  return { ok: true, urunler: ornekUrunAra(yazi) }
}

export async function olcumYeniYetkilileri(cariId: string): Promise<Okuma<readonly YetkiliOzeti[]>> {
  await panelOlcumKapisi()
  return ornekYetkililer(cariId)
}

export async function olcumYeniYerleri(projeId: string | null): Promise<Okuma<readonly YerOzeti[]>> {
  await panelOlcumKapisi()
  return ornekYerler(projeId)
}
