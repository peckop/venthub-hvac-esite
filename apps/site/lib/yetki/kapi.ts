import { dogrulanmisKimlik, type KimlikIstemcisi } from './oturum'
import { panelErisimi, type ErisimKarari } from './roller'

// Bilinen sınır 1 (bayat rol): rolü düşürülen kullanıcının belirteci süresi dolana dek eski rolü taşır; kapanış rls-yetki-karari-standard.md §9 seçenek A (oturum iptali prosedürü), kodda değişiklik yok.
// Bilinen sınır 2 (kiracı): kapı tenant_id'ye bakmaz; tek kiracı (Faz 2 PARK, REC-88), çok kiracı açılınca ayrı karar.

/** Panel kapısının kararı; Next'e ve çerezlere bağlı değildir, istemci DI ile gelir (kural 2). */
export async function panelKarari(supabase: KimlikIstemcisi): Promise<ErisimKarari> {
  return panelErisimi(await dogrulanmisKimlik(supabase))
}
