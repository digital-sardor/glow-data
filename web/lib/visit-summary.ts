/** Предварительный расчёт для формы. Движения записывает только сервер. */
export function visitSummary(advance: number, debt: number, due: number, received: number) {
  const fromAdvance = Math.min(advance, Math.max(due - received, 0));
  const balance = advance - debt + received - due;
  return { fromAdvance, debtAfter: Math.max(0, -balance), advanceAfter: Math.max(0, balance) };
}
