type DatedTransaction = { id: string; date: string };

export function mergeTransactions<T extends DatedTransaction>(local: T[], remote: T[]) {
  const byId = new Map(remote.map((transaction) => [transaction.id, transaction]));
  for (const transaction of local) byId.set(transaction.id, transaction);
  return Array.from(byId.values()).sort((left, right) => right.date.localeCompare(left.date));
}

export function transactionsForMonth<T extends DatedTransaction>(transactions: T[], date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const prefix = `${date.getFullYear()}-${month}-`;
  return transactions.filter((transaction) => transaction.date.startsWith(prefix));
}
