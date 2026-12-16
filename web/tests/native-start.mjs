import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {base,browserForTest,authenticate,localTLS} from "./local.mjs";
import {withTestCabinet} from "./helpers/n2-cabinet.mjs";
import {contactText} from "../features/growth/contact-file.ts";

assert.equal(contactText("Телефон;Имя;Город\r\n123456;Учебный;Тест"),"Учебный; 123456");
assert.equal(contactText('name,phone\n"А, Б","900000001"'),"А, Б; 900000001");
assert.equal(contactText("Имя\tТелефон\nТест\t900000002"),"Тест; 900000002");
assert.throws(()=>contactText("а,б,в"));
assert.throws(()=>contactText("Имя;Телефон\nУчебное;"));
assert.throws(()=>contactText(Array(102).fill("А;12345").join("\n")));
const shots=process.env.NATIVE_SHOTS;
if(shots)await mkdir(shots,{recursive:true});
const b=await browserForTest();
try {
 await withTestCabinet("native-start",async user=>{
  const p=await b.newPage({baseURL:base.href,...localTLS(base),isMobile:true,hasTouch:true,viewport:{width:402,height:874},locale:"ru-RU"});
  p.setDefaultTimeout(12000);
  await authenticate(p,user,false);
  await p.goto("/cabinet",{waitUntil:"networkidle"});
  const steps=p.getByTestId("first-steps");
  await steps.waitFor();
  const shot=async(name,el)=>{
    await el.evaluate(e=>e.scrollIntoView({block:"center",behavior:"instant"}));
    await p.waitForTimeout(300);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    if(shots)await p.screenshot({path:shots+"/"+name+"-402.png",scale:"css"});
  };
  assert.equal(await steps.locator('li[aria-current="step"]').first().locator(".first-steps-mark").innerText(),"1");
  await shot("start",steps);
  await steps.getByRole("link",{name:"Импорт клиентов"}).tap();
  const file=p.locator("input[type=file]");
  await file.setInputFiles({name:"example.csv",mimeType:"text/csv",buffer:Buffer.from("Имя,Телефон\nУчебная,900000001\nДубликат,900000001")});
  await p.getByRole("button",{name:"Предпросмотр"}).tap();
  const submit=p.getByRole("button",{name:"Добавить клиентов: 1"});
  await submit.waitFor();
  const count=()=>user.inCabinet(async sql=>(await sql`select count(*)::int as n from glow.clients`)[0].n);
  assert.equal(await count(),0);
  await submit.tap();
  await p.getByText(/Добавлено|добавлен/).first().waitFor();
  assert.equal(await count(),1);
  await p.goto("/cabinet",{waitUntil:"networkidle"});
  const next=steps.locator('li[aria-current="step"]');
  await next.getByRole("link",{name:"Создать запись"}).tap();
  await p.getByRole("dialog",{name:"Записать клиента"}).waitFor();
  await p.keyboard.press("Escape");
  const clientId=await user.inCabinet(async sql=>{
    const [client]=await sql`select id from glow.clients`;
    await sql`insert into glow.visits(client_id,visited_on) values(${client.id},glow.business_date())`;
    return client.id;
  });
  await p.goto("/cabinet",{waitUntil:"networkidle"});
  const follow=next.getByRole("link",{name:"Добавить напоминание"});
  assert.equal(await follow.getAttribute("href"),"/cabinet/clients/"+clientId+"#agreements");
  await follow.tap();
  await p.locator("#agreements").getByRole("button",{name:"Добавить договорённость"}).waitFor();
  await p.goto("/cabinet/settings",{waitUntil:"networkidle"});
  await p.getByText("Установить Glow Data",{exact:true}).tap();
  await shot("install",p.getByText("На iPhone",{exact:true}));
  console.log("PASS onboarding, 3 contact formats, duplicates, explicit save and install help");
  await p.close();
 });
}finally{await b.close()}
