import type { Json } from '@db/database.types'

import type { Dil } from '@/lib/dil'
import { KART_SUTUN_KODLARI, kartDegerleri, type SutunKodu, sutunAnahtarlari } from '@/lib/katalog/sayfa/kart-ozellikleri'

import type { KartSozlugu } from './kart-sozluk'
import type { TeknikSatiri } from './kart-tipleri'

/** Genel sekmesi "Temel bilgiler" özetine eklenen teknik satır (şablon `ozetSatir` = Seri, Tür, Marka + `KT.degerler`). */
export interface OzetDegeri {
  anahtar: string
  ad: string
  deger: string
}

const EN_COK = 3

/**
 * Şablon `ozetSatir` (urun-mantik.js:75, katalog.js:427): türün liste sütunlarının (`kart_kolonlari`, teknik anahtarları, sıralı) dolu olan ilk üçü. Vitrin kartının sütun kodu
 * (`sutunAnahtarlari`) olan anahtar vitrinle AYNI biçimde yazılır (`kartDegerleri`: binlik ayraç "4.000 m³/h"; yeni biçim yazılmaz); vitrin sütunu olmayan anahtar (ör. `heating_power_w`)
 * çağıranın `yedek` biçimiyle yazılır. Adı sözlükte olmayan anahtar çizilmez (ham anahtar ekrana çıkmaz); değeri olmayan sütunun satırı yoktur.
 * Birim: değerin kendi birimi, yoksa sözlük birimi, yoksa vitrin sütununun birimi.
 */
export function ozetDegerleri(
  teknik: readonly TeknikSatiri[],
  kolonlar: readonly string[] | null,
  sozluk: KartSozlugu | null,
  dil: Dil,
  yedek: (satir: TeknikSatiri, sozlukBirimi: string | null) => string,
): readonly OzetDegeri[] {
  if (kolonlar === null || sozluk === null || teknik.length === 0) return []
  const satirlar = new Map(teknik.map((s) => [s.anahtar, s] as const))
  const sonuc: OzetDegeri[] = []
  const kullanilan = new Set<SutunKodu>()
  for (const anahtar of kolonlar) {
    if (sonuc.length >= EN_COK) break
    const satir = satirlar.get(anahtar)
    const alan = sozluk.alanlar.find((a) => a.anahtar === anahtar)
    if (satir === undefined || alan === undefined || satir.deger.tur === 'evet') continue
    const kod = KART_SUTUN_KODLARI.find((k) => sutunAnahtarlari(k).includes(anahtar))
    const sozlukBirimi = (alan.birim ?? '') !== '' ? alan.birim : null
    const ad = dil === 'en' && alan.etiketEn !== null && alan.etiketEn !== '' ? alan.etiketEn : alan.etiketTr
    if (kod === undefined) {
      sonuc.push({ anahtar, ad, deger: yedek(satir, sozlukBirimi) })
      continue
    }
    // Aynı sütun koduna giren iki anahtar (nominal ve en çok debi) tek satırdır: vitrin yalnız ilk dolu anahtarı yazar.
    if (kullanilan.has(kod)) continue
    const nesne: Record<string, Json> = { [anahtar]: satir.deger.tur === 'sayi' ? satir.deger.sayi : satir.deger.metin }
    const v = kartDegerleri(nesne, [kod], dil)[0]
    if (v === undefined) continue
    kullanilan.add(kod)
    const kendi = satir.deger.tur === 'sayi' && satir.deger.birim !== null && satir.deger.birim !== '' ? satir.deger.birim : null
    sonuc.push({ anahtar, ad, deger: `${v.v} ${kendi ?? sozlukBirimi ?? v.birim ?? ''}`.trim() })
  }
  return sonuc
}
