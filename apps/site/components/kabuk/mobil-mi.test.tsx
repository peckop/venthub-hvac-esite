import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { IlkMobilBaglam, useMobil } from './mobil-mi'

/**
 * ALT-375: sunucu ilk çıktısı `IlkMobilBaglam` değerini izler (telefon varyantında telefon düzeni, hidrasyon uyuşmazlığı yok);
 * bağlam yoksa eski davranış (masaüstü). Ayrıca `trm`/`enm` varyant parçası kaynakta yalnız izinli dosyalarda geçer (sızıntı kilidi).
 */
function Etiket() {
  return <span>{useMobil() ? 'telefon' : 'masaustu'}</span>
}

describe('useMobil sunucu anlığı', () => {
  it('bağlam yok → masaüstü', () => {
    expect(renderToString(<Etiket />)).toContain('masaustu')
  })
  it('IlkMobilBaglam true → telefon düzeniyle ilk çıktı', () => {
    expect(
      renderToString(
        <IlkMobilBaglam.Provider value={true}>
          <Etiket />
        </IlkMobilBaglam.Provider>,
      ),
    ).toContain('telefon')
  })
})

describe('varyant parçası sızıntı kilidi', () => {
  const KOK = join(__dirname, '..', '..')
  const IZINLI = new Set(['lib/dil.ts', 'lib/mobil-istek.ts', 'lib/dil-oneki.ts', 'lib/rota/ic-yazim.ts', 'proxy.ts'])
  const KLASORLER = ['app', 'components', 'lib']

  function dosyalar(dizin: string): string[] {
    return readdirSync(dizin).flatMap((ad) => {
      const yol = join(dizin, ad)
      if (statSync(yol).isDirectory()) return ad === 'node_modules' || ad === '.next' ? [] : dosyalar(yol)
      return /\.(ts|tsx)$/.test(ad) && !/\.test\./.test(ad) ? [yol] : []
    })
  }

  it('kaynakta "trm"/"enm" dil parçası yazımı yalnız varyant altyapısı dosyalarında geçer', () => {
    const ihlal = KLASORLER.flatMap((k) => dosyalar(join(KOK, k)))
      .map((f) => relative(KOK, f).replaceAll('\\', '/'))
      .filter((f) => !IZINLI.has(f))
      .filter((f) => {
        const kod = readFileSync(join(KOK, f), 'utf8')
          .split('\n')
          .filter((s) => !/^\s*(\*|\/\/|\/\*)/.test(s))
          .join('\n')
        return /['"`/](trm|enm)['"`/]/.test(kod)
      })
    expect(ihlal).toEqual([])
  })
})
