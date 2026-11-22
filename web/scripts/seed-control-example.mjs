import { seedControlExample } from "./control-example.mjs";

if (!process.argv[2]) {
  console.error("Зарегистрируйте пустой кабинет и укажите его вымышленную почту в example.test.");
  process.exitCode = 1;
} else {
  await seedControlExample(process.argv[2]);
  console.log("Дилноза записана на сегодня. Две процедуры уже завершены, аванс 2 000 000 сум.");
}
