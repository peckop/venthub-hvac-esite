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

/**
 * Kaydet SONRASI durumunu tarayıcıda ölçmek için SAHTE taslak eylemleri (STS-177; yalnız `?kayit=1` ile bağlanır). Veritabanına dokunmaz, HİÇBİR ŞEY YAZMAZ: sabit örnek kimlik ve
 * sahte sürüm metni döner (gerçek sürüm sözleşmesi gibi METİN). Ölçüm kapısı ilk ifadedir (üretimde 404).
 */
const ORNEK_TASLAK_KIMLIGI = '00000000-0000-4000-8000-0000000000a1'
const sahteSurum = (): string => `2027-01-02T12:00:00.${String(Date.now() % 1000000).padStart(6, '0')}+00:00`

export async function olcumYeniTaslakAc(): Promise<{ readonly ok: true; readonly id: string }> {
  await panelOlcumKapisi()
  return { ok: true, id: ORNEK_TASLAK_KIMLIGI }
}

export async function olcumYeniTaslakSurumu(): Promise<{ readonly ok: true; readonly surum: string }> {
  await panelOlcumKapisi()
  return { ok: true, surum: sahteSurum() }
}

export async function olcumYeniTaslakGuncelle(): Promise<{ readonly ok: true; readonly id: string; readonly surum: string }> {
  await panelOlcumKapisi()
  return { ok: true, id: ORNEK_TASLAK_KIMLIGI, surum: sahteSurum() }
}
