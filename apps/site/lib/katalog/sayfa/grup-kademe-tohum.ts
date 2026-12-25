/**
 * Ürün grubu sayfasındaki ara kademe başlıkları (URN-372/G3; prototip `UrunGrubu.dc.html:61`, "11-17b ara kademe": Aksesuarlar › Elektrik
 * Aksesuarları › türler). Veri kaynağı prototipin `assets/veri/katalog-grup-2026-11-24b.json` dosyasındaki `grup[kontrol].kademe[]`
 * kaydıdır (yalnız bu grupta kademe var). Canlı kategori ağacı DÜZDÜR (`kontrol` altında dört tür, ara düğüm yok; ölçüm 25 Aralık), bu yüzden
 * kademe burada sabittir; ağaca ara düğüm eklenirse (Katalog) bu dosya silinir. Migration açılmaz.
 */
export interface GrupKademesi {
  ad: { tr: string; en: string }
  /** Kademenin türleri (kategori kodu), kademe içi sıra bu sıradır. */
  turKodlari: readonly string[]
}

export const GRUP_KADEMELERI: Readonly<Record<string, readonly GrupKademesi[]>> = {
  kontrol: [
    { ad: { tr: 'Elektrik Aksesuarları', en: 'Electrical Accessories' }, turKodlari: ['frequency-converters', 'speed-controllers', 'spare-parts-sensors'] },
    { ad: { tr: 'Mekanik Aksesuarlar', en: 'Mechanical Accessories' }, turKodlari: ['mekanik-aksesuar'] },
  ],
}
