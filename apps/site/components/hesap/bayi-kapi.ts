/**
 * Firma (cari bağlı) ve bayi hesabı kapısı (TSR-199, HB-2): menüdeki ek sekmeler hesabın türüne ve rolüne bağlıdır. Saf modül;
 * kural prototipten (`Hesap.dc.html` 178, 198; `_kart/cari.js` 20) okunmuştur:
 *   firma = bir cari kaydına bağlı oturum; bayi = firma ve carinin bayi bayrağı var.
 *   Hızlı sipariş = bayi ve `siparis`; Hesap durumu = bayi ve `hesap`; Belgelerim = bayi ve `belge`; Kişiler = firma ve `kisi`.
 * Rol → izin matrisi AYNEN prototipinkidir (OPS kararı 3: Satınalmacı'ya yeni izin AÇILMAZ, kodda yeni yetki yok; Satınalmacı bugün Hızlı
 * siparişi görmez, prototipteki gibi). Bu kapı YALNIZ ekranı gösterir ya da gizler: veri ve yazma yetkisi sunucuda (RLS, kural 12) ayrıca
 * doğrulanır. Yeni sitede carisi olan oturumu çözen kaynak henüz yok; sayfa kapıyı `null` verir ve bayi sekmeleri hiç çizilmez.
 */

export type FirmaRolu = 'yetkili' | 'onaylayici' | 'satinalma' | 'muhasebe'
export type FirmaIzni = 'siparis' | 'siparis_onay' | 'teklif_onay' | 'hesap' | 'belge' | 'kisi' | 'hazirla'

/** Prototip matrisi (`_kart/cari.js` 20). */
export const ROL_IZINLERI: Readonly<Record<FirmaRolu, readonly FirmaIzni[]>> = {
  yetkili: ['siparis', 'siparis_onay', 'teklif_onay', 'hesap', 'belge', 'kisi'],
  onaylayici: ['siparis', 'siparis_onay', 'teklif_onay', 'belge'],
  satinalma: ['hazirla', 'belge'],
  muhasebe: ['hesap', 'belge'],
}

export interface FirmaKapisi {
  /** Oturum bir cari kaydına bağlı. */
  firma: boolean
  /** Cari bayi bayrağı taşıyor (yalnız `firma` iken anlamlıdır). */
  bayi: boolean
  rol: FirmaRolu
  /** Firma (cari) unvanı: verilirse Teklif listem başlığının altında "{unvan} · {rol}" çizilir (prototip Hesap.dc 184/196, STS-82). Kaynak henüz yok: kapı null. */
  unvan?: string
}

/** Menüye eklenen sekmeler (HB-3..6). */
export const BAYI_SEKMELERI = ['hizli-siparis', 'hesap-durumu', 'belgelerim', 'kisiler'] as const
export type BayiSekmesi = (typeof BAYI_SEKMELERI)[number]

/** Rolün izni var mı; kapı yoksa (bireysel hesap) hiçbir izin yoktur. */
export function izinVarMi(kapi: FirmaKapisi | null, izin: FirmaIzni): boolean {
  return kapi !== null && kapi.firma && ROL_IZINLERI[kapi.rol].includes(izin)
}

/** Kapıdan geçen bayi sekmeleri, menü sırasıyla. Bireysel hesapta ve carisiz oturumda boştur. */
export function bayiSekmeleri(kapi: FirmaKapisi | null): readonly BayiSekmesi[] {
  if (kapi === null || !kapi.firma) return []
  const bayi = kapi.bayi
  return BAYI_SEKMELERI.filter((sekme) => {
    if (sekme === 'hizli-siparis') return bayi && izinVarMi(kapi, 'siparis')
    if (sekme === 'hesap-durumu') return bayi && izinVarMi(kapi, 'hesap')
    if (sekme === 'belgelerim') return bayi && izinVarMi(kapi, 'belge')
    return izinVarMi(kapi, 'kisi')
  })
}
