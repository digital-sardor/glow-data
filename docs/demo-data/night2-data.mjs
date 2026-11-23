// Дополнение учебного кабинета. Историю контрольного примера Дилнозы оставляем как в docs/domain.md.
const passports = {
  's-biorev': { repeat: [21, 28], course: [4, 28], buffer: 15, control: 14, norm: 1000,
    before: 'Уточнить, как прошла предыдущая процедура.', after: 'Напомнить про SPF и согласовать следующий визит.' },
  's-botox': { repeat: [90, 120], buffer: 15, control: 14, norm: 1000,
    before: 'Уточнить дату предыдущей процедуры.', after: 'Согласовать контрольный визит.' },
  's-lips': { repeat: [180, 270], buffer: 15, control: 14, norm: 1000,
    before: 'Обсудить пожелания и записать их в карточку.', after: 'Написать, как связаться с кабинетом при вопросах.' },
  's-meso': { repeat: [14, 21], course: [4, 14], buffer: 15, control: 7, norm: 1000,
    before: 'Проверить номер процедуры в плане.', after: 'Уточнить удобную дату следующей процедуры.' },
  's-peel': { repeat: [21, 28], buffer: 10, control: 7, norm: 300,
    before: 'Уточнить реакцию после прошлого визита.', after: 'Передать памятку и напомнить про SPF.' },
  's-clean': { repeat: [28, 42], buffer: 10, control: 7,
    before: 'Уточнить уход дома.', after: 'Согласовать дату ухода.' },
  's-consult': { buffer: 5, after: 'Отправить согласованный план процедур.' },
};

const workingWeek = [
  { weekday: 1, start: '10:00', end: '19:30' },
  { weekday: 3, start: '10:00', end: '19:30' },
  { weekday: 5, start: '10:00', end: '19:30' },
];

function monthKeys(from, to) {
  const months = [];
  const cursor = new Date(from.slice(0, 7) + '-01T00:00:00Z');
  while (cursor.toISOString().slice(0, 7) <= to.slice(0, 7)) {
    months.push(cursor.toISOString().slice(0, 7));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return months;
}

export function addNight2Data(cabinet) {
  const { services, visits, stockMoves, batches, appointments, meta } = cabinet;
  const servicePassports = services.map(service => ({
    serviceId: service.id, productId: service.prep, coursePrice: service.coursePrice ?? null, ...passports[service.id],
  }));

  // Две разные дозы пилинг-состава из одной партии в один день.
  // Сумма списаний за день, остаток партии и итоги «Финансов» сохраняются.
  const sample = stockMoves.filter(move => move.batchId === 'b-0047' && move.date === '2026-11-17' && move.type === 'out');
  if (sample.length !== 2 || sample.some(move => move.qty !== 1)) throw new Error('Изменились два учебных списания пилинг-состава.');
  const batch = batches.find(item => item.id === sample[0].batchId);
  sample.forEach((move, index) => {
    const milli = [300, 1700][index];
    move.qty = milli / 1000;
    move.amount = batch.unitCost * milli / 1000;
    if (!Number.isSafeInteger(move.amount)) throw new Error('Дробное списание должно стоить целое число сумов.');
    const use = visits.find(visit => visit.id === move.visitId).batchUse.find(use => use.batchId === batch.id);
    Object.assign(use, { qty: move.qty, amount: move.amount });
  });

  // Уже записанные исторические и будущие визиты сохраняем. Для ближайших дат вне рабочего графика показываем разовый выход.
  const exceptions = [...new Set(appointments.map(a => a.date))]
    .filter(date => !workingWeek.some(row => row.weekday === (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7))
    .map(date => ({ date, kind: 'hours', start: '10:00', end: '19:30' }));
  const expenses = monthKeys(meta.period.from, meta.period.to).flatMap((month, index) => [
    { date: month + '-05', category: 'Аренда', amount: 1200000, fixed: true },
    { date: month + '-15', category: 'Материалы', amount: 180000 + 20000 * (index % 3), fixed: false },
  ]);
  // Деньги цели считаются на текущий учебный месяц, по годовому среднему начислений с запасом 10%.
  const revenue = cabinet.accruals.reduce((total, row) => total + row.amount, 0);
  const rentRule = { category: 'Аренда', amount: expenses[0].amount, fixed: true, cadence: 'monthly', starts: expenses[0].date };
  const goal = { month: meta.today.slice(0, 7), amount: Math.ceil(revenue / 12 * 1.1 / 100000) * 100000 };

  const returned = visits.find(v => v.clientId === 'c-01' && v.date === '2026-11-19');
  const booked = appointments.find(a => a.clientId === 'c-19' && a.date === '2026-11-26');
  if (!returned || !booked) throw new Error('Изменились учебные визит и запись для журнала касаний.');
  const contacts = [
    { id: 'touch-1', clientId: returned.clientId, date: '2026-11-18', channel: 'telegram', reason: 'control',
      outcome: 'visited', appointmentId: returned.id, appointmentDate: returned.date },
    { id: 'touch-2', clientId: booked.clientId, date: '2026-11-20', channel: 'telegram', reason: 'repeat',
      outcome: 'booked', appointmentId: booked.id, appointmentDate: booked.date },
    { id: 'touch-3', clientId: 'c-28', date: '2026-11-21', channel: 'whatsapp', reason: 'long', outcome: 'contacted' },
  ];
  return { servicePassports, workingWeek, exceptions, expenses, rentRule, goal, contacts };
}
