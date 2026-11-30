export function formatUsdPrice(
  amount: number | string | null | undefined,
  currency: string | null | undefined,
): string {
  if (amount === null || amount === undefined || amount === '') return 'Qiymət göstərilməyib'
  if (currency?.toUpperCase() !== 'USD') return 'USD çevrilməsi tələb olunur'

  const value = Number(amount)
  if (!Number.isFinite(value)) return 'Qiymət göstərilməyib'
  return `${value.toLocaleString('az-AZ')} USD`
}
