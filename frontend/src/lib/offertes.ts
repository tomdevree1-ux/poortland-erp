/* Versiebeheer van offertes (TS-05 L13): het nummer is de offerte, de versie een
   herziening ervan. Lijsten tonen één lijn per nummer met de laatste versie; de
   oudere versies zitten in een uitklapper op die lijn. */
export interface OfferteGroep<T> { laatste: T; ouder: T[] }

export function groepeerVersies<T extends { nummer: string; versieOfferte: number }>(lijst: T[]): OfferteGroep<T>[] {
  const perNummer = new Map<string, T[]>()
  for (const o of lijst) perNummer.set(o.nummer, [...(perNummer.get(o.nummer) ?? []), o])
  return [...perNummer.values()]
    .map(v => [...v].sort((a, b) => b.versieOfferte - a.versieOfferte))
    .map(([laatste, ...ouder]) => ({ laatste, ouder }))
    .sort((a, b) => b.laatste.nummer.localeCompare(a.laatste.nummer))
}
