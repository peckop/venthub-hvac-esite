/**
 * Dil değiştirme: sayfanın EŞLENİK adresine gider (`/tr/hesapla` -> `/en/calculate`, rota tablosu `esDilAdresi`); tabloda olmayan ya da o dilde sayfası
 * çizilmeyen adreste (ve yol bilinmiyorsa) dilin ana sayfasına. Tablo (≈3000 adres) tıklanınca yüklenir, pakete girmez. Üst bandın tam menüsü ve
 * alt bilginin dil grubu AYNI işlevi kullanır (ALT-491: alt bilgi bağlantısı yalnız ana sayfaya gidiyordu).
 */
export function esDilaGit(sayfaYolu: string | null | undefined, hedefDil: 'tr' | 'en', git: (adres: string) => void = (a) => window.location.assign(a)): void {
  const anasayfa = `/${hedefDil}`
  if (!sayfaYolu) return git(anasayfa)
  import('@/lib/rota').then(
    ({ esDilAdresi }) => git(esDilAdresi(sayfaYolu, hedefDil) ?? anasayfa),
    () => git(anasayfa),
  )
}
