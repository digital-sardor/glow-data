import { cache } from "react";
import type { TransactionSql } from "postgres";

// React discards the memo table after rendering. Key on the transaction first:
// no results shared between connections, requests, or subsequent actions.
// Only for side-effect-free reads with primitive arguments.
export function pageRead<Args extends unknown[], T>(
  read: (sql: TransactionSql, ...args: Args) => Promise<T>,
) {
  return cache(read);
}
