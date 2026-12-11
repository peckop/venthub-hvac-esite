import { dogrulanmisKimlik, type KimlikIstemcisi } from './oturum'
import { panelErisimi, type ErisimKarari } from './roller'

/** Panel kapısının kararı; Next'e ve çerezlere bağlı değildir, istemci DI ile gelir (kural 2). */
export async function panelKarari(supabase: KimlikIstemcisi): Promise<ErisimKarari> {
  return panelErisimi(await dogrulanmisKimlik(supabase))
}
