import type { ReactNode } from 'react'

/**
 * Liste sayfası kalıbının süzgeç satırına YAN düğme yerleştirir (prototip PanelSite.dc.html:15): kısa hap süzgeç solda (`ListeSuzgecSatiri`, `eylem` verilmez),
 * yan düğmeler aynı satırda sağda. Kalıbın `eylem` yuvası yalnız dolu ana düğme çizer; çerçeveli (CSV) ve bağlantı (Personel ve roller) düğmeleri
 * prototipte ana düğme DEĞİLDİR, bu yüzden satır kalıbın dışında bu sarmalayıcıyla kurulur (kalıp dosyalarına dokunulmaz). Durumsuzdur, sunucuda çizilir.
 */
export function SuzgecUstSatiri({ suzgec, yan }: { suzgec: ReactNode; yan: ReactNode }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}>
      {suzgec}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)', marginInlineStart: suzgec === null ? 'auto' : undefined }}>{yan}</div>
    </div>
  )
}
