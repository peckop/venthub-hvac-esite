import { csvUret, dosyaAdi, excelUret } from '@/lib/panel/liste/disa-aktar'
import type { ListeDili } from '@/lib/panel/liste/sayi'
import type { MotorSutunu } from '@/lib/panel/liste/tipler'

/**
 * Tarayıcıda dosya indirme (LK-9). Üretim saf kütüphanededir (`lib/panel/liste/disa-aktar.ts`); burada yalnız Blob ve bağlantı vardır.
 * Bu dosyayı yalnız dışa aktarmayı AÇIK bırakan listeler çağırır; talepler gibi kapatan ekranların kaynağında geçmez.
 */
export function dosyaIndir(ad: string, parca: string | Uint8Array, tur: string): void {
  const url = URL.createObjectURL(new Blob([typeof parca === 'string' ? parca : new Uint8Array(parca)], { type: tur }))
  const a = document.createElement('a')
  a.href = url
  a.download = ad
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function listeyiIndir<T>(tur: 'csv' | 'xlsx', liste: string, sutunlar: readonly MotorSutunu<T>[], kayitlar: readonly T[], dil: ListeDili): void {
  if (tur === 'csv') dosyaIndir(dosyaAdi(liste, 'csv'), csvUret(sutunlar, kayitlar, dil), 'text/csv;charset=utf-8')
  else dosyaIndir(dosyaAdi(liste, 'xlsx'), excelUret(sutunlar, kayitlar, liste, dil), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
}
