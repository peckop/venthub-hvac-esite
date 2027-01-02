import type { UiDurum } from './durum'
import type { TeklifKaydi } from './okuma'

/**
 * Satır işlemleri (STS-141). Bu dilim YALNIZ OKUMADIR: aşağıdaki işlemlerin hepsi prototipteki yerinde çizilir ama KAPALIDIR ("Henüz açık değil"); hiçbiri veri yazmaz.
 * Hangi durumda hangi işlemin çizileceği prototip durum makinesindendir (belge.js:28-39); canlıda geçişi izin vermeyenler de (taslaktan doğrudan kabul) kapalıdır.
 */
export type SatirIslemi = 'gonder' | 'kabul' | 'siparise' | 'revize' | 'kayip' | 'iptal' | 'sil'

const DURUMA_GORE: Readonly<Partial<Record<UiDurum, readonly SatirIslemi[]>>> = {
  talep: ['kayip'],
  taslak: ['gonder', 'iptal'],
  gonderildi: ['kabul', 'revize', 'kayip', 'iptal'],
  kabul: ['siparise', 'revize'],
  siparise_dondu: ['revize'],
  suresi_doldu: ['revize'],
}

/** Teklif için çizilecek işlemler, sırayla. Sil yalnız numarasız ve siparişe bağsız teklifte (prototip `silinebilir`). */
export function satirIslemleri(t: TeklifKaydi): readonly SatirIslemi[] {
  const islemler = DURUMA_GORE[t.durum] ?? []
  return t.no === null && !t.siparisBagli ? [...islemler, 'sil'] : islemler
}

/** İşlem → sözlük anahtarı (üretilmiş sözlükte hazır). */
export const ISLEM_ANAHTARI: Readonly<Record<SatirIslemi, string>> = {
  gonder: 'bl.e-gonder',
  kabul: 'bl.e-kabul',
  siparise: 'bl.e-siparise',
  revize: 'bl.e-revize',
  kayip: 'bl.e-kayip',
  iptal: 'bl.e-iptal',
  sil: 'tk.sil',
}
