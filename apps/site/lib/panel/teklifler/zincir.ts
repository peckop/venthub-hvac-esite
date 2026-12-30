import { doldur } from '@/lib/panel/teklifler/doldur'
import { durumAnahtari, type UiDurum } from '@/lib/panel/teklifler/durum'

/**
 * Belge zinciri (prototip belge.js `zincirNokta` + `zincir`, 1222-1260; liste durum hücresinde durum çipinin yanındaki beş nokta).
 * Zincir: Teklif → Müşteri siparişi → İrsaliye → Fatura → Tahsilat (`VHBelge.ZINCIR.satis`). Prototip kuralı: kesinleşmiş belge halkayı geçer (teklifte "Gönderildi", "Kabul edildi",
 * "Siparişe döndü"), geçilmemiş ilk halka "sırada", kalanlar "yok". Bu ekranda sipariş, irsaliye, fatura ve tahsilat belgeleri okunmaz; bu yüzden zincir yalnız Teklif halkasını geçilmiş sayar
 * ve sonrası hep "sırada" + "yok" olur; belgesi olmayan halka menüde kapalı satırdır ("Henüz belge yok", açacak sayfa yok).
 * Hangi durumda çizilir: Tasarım ölçümü (TSR-307) "Gönderildi" (4 satır), "Kabul edildi" ve "Siparişe döndü" satırında gösterdi (29 Aralık: Siparişe döndü satırında da düğme + 5 nokta); Taslak satırında prototipte de yoktur.
 * Süresi doldu (STS-156, prototip ölçüldü: durum hücresinde 6 işaretli düğme, başlık "Teklif: sırada · Müşteri siparişi: yok · İrsaliye: yok · Fatura: yok · Tahsilat: yok", hücre ipucu "Sıradaki: Teklif"): prototip
 * belge.js `zincirNokta` zinciri taslak, iptal, reddedilen, kayıp ve eski sürüm dışında her durumda çizer; Teklif halkası yalnız `KES.teklif` (gönderildi, kabul, siparişe döndü) ile geçilmiş sayılır, süresi dolan teklif geçilmemiştir: Teklif halkası "sırada", ötekiler "yok".
 * Ölçülmemiş durumlar (Onay bekliyor, Kısmi sipariş, İş emrine döndü ...) zincirsiz kalır; prototipte görüldükçe `ZINCIRLI_DURUMLAR`a eklenir.
 */
export const ZINCIRLI_DURUMLAR: readonly UiDurum[] = ['gonderildi', 'kabul', 'siparise_dondu', 'suresi_doldu']

/** Zincir halkaları, prototip sırasıyla. */
export const ZINCIR_HALKALARI = ['teklif', 'siparis', 'irsaliye', 'fatura', 'tahsilat'] as const
export type ZincirHalkasi = (typeof ZINCIR_HALKALARI)[number]

/** Halka adının sözlük anahtarı (prototip: belge halkası `bl.tur-<tür>`, tahsilat `pn.mu-tahsilat`). */
export const halkaAnahtari = (h: ZincirHalkasi): string => (h === 'tahsilat' ? 'pn.mu-tahsilat' : `bl.tur-${h}`)

/** DS `ZincirNoktalari` zincir adımıyla yapısal olarak uyumlu (kalıp tipi içe alınmaz: lib bileşene bağlanmaz). */
export interface ZincirAdimi {
  durum: 'tamam' | 'sirada' | 'bos'
  ad: string
  durumAd: string
  belgeler: { id: string; no: string; tarih?: string; tutar?: string; durumAd?: string; bu?: boolean; ac: () => void }[]
  baslat: null
  bekleAd: string
  /** Düğmenin erişilebilir adının son parçası; DS bileşeninde varsayılan yoktur, buradan sözlükle gelir. */
  belgeleriGosterAd: string
}

export interface ZincirBelgesi {
  id: string
  /** Yayımlanmış teklif numarası; yoksa belge adı yerine halka adı yazılır. */
  no: string | null
  /** Hazır yazılmış tarih ve tutar (yerel ve para biçimi çağıranda). */
  tarih: string
  tutar: string
}

/** Zincir bu durumda çizilir mi. */
export const zincirliMi = (durum: UiDurum): boolean => ZINCIRLI_DURUMLAR.includes(durum)

/**
 * Teklif durumundan zincir adımları ve "Sıradaki: …" ipucu. Zincirsiz durumda `null`.
 * Teklif halkasının tek belgesi kaydın kendisidir (`bu`: "bu kayıt"); açacak belge sayfası olmadığından `ac` boştur.
 */
export function teklifZinciri(durum: UiDurum, belge: ZincirBelgesi, M: (anahtar: string) => string, siparisBagli = false): { zincir: ZincirAdimi[]; ipucu: string } | null {
  if (!zincirliMi(durum)) return null
  // Teklif halkası süresi dolan dışındaki her zincirli durumda geçilmiştir (süresi dolan teklif kesinleşmiş sayılmaz, prototip `KES.teklif`). Siparişe dönmüş ve siparişe bağı okunan teklifte Müşteri siparişi halkası da geçilmiştir (prototip belge.js 1223: kesinleşmiş
  // sipariş halkayı geçer); sipariş numarası okunmadığından o halkaya belge ya da numara yazılmaz, yalnız halka adı. Bağ yoksa (ya da başka durumda) yalnız Teklif halkası.
  const gecilen = durum === 'suresi_doldu' ? 0 : durum === 'siparise_dondu' && siparisBagli ? 2 : 1
  const zincir: ZincirAdimi[] = ZINCIR_HALKALARI.map((h, i) => {
    const d: ZincirAdimi['durum'] = i < gecilen ? 'tamam' : i === gecilen ? 'sirada' : 'bos'
    const ad = M(halkaAnahtari(h))
    return {
      durum: d,
      ad,
      durumAd: M(d === 'tamam' ? 'tk.z-tamam' : d === 'sirada' ? 'tk.z-sirada' : 'tk.z-bos'),
      belgeler: h === 'teklif' ? [{ id: belge.id, no: belge.no ?? ad, tarih: belge.tarih, tutar: belge.tutar, durumAd: M(durumAnahtari(durum)), bu: true, ac: () => undefined }] : [],
      baslat: null,
      bekleAd: M('tk.z-henuz'),
      belgeleriGosterAd: M('tkl.belgeleri-goster'),
    }
  })
  const sirada = zincir.find((a) => a.durum === 'sirada')
  return { zincir, ipucu: sirada === undefined ? M('tk.z-bitti') : doldur(M('tk.z-bekliyor'), { t: sirada.ad }) }
}
