import { createHash } from "node:crypto";
import { maintenance } from "./admin-local.mjs";

const owners = ["Лола", "Сабина", "Малика", "Зарина", "Нигина", "Рано", "Зухра", "Севара"];
const families = ["Нурова", "Садикова", "Камолова", "Юсупова", "Алимова"];
const studios = ["Мята", "Линия", "Утро", "Свет", "Лён", "Луна", "Ветка", "Лист"];
const sources = ["Instagram", "Рекомендация", "Видеоурок", "Выставка"];
const methods = ["cash", "transfer", "payme", "click"];
const topics = ["Хочу показать коллеге свой кабинет.", "Как продлить пробный период?", "Спасибо за обновление расписания."];
const id = key => createHash("sha256").update("glow-admin-training-v1/"+key).digest("hex").slice(0,32)
  .replace(/^(........)(....)(....)(....)(............)$/, "$1-$2-$3-$4-$5");
const email = i => "studio-"+String(i).padStart(2,"0")+"@aa-demo.example.test";

export async function seedAdminDemo(database) {
  const db = maintenance(database);
  try {
    return await db.begin(async sql => {
      await sql`select pg_advisory_xact_lock(742167083)`;
      await sql`select set_config('admin.training_seed','on',true)`;
      await sql`update admin.tariffs set price_sum=case when tier='basic' then 90000 else 190000 end where price_sum is null`;
      await sql`update admin.tariffs set annual_price_sum=case when tier='basic' then 900000 else 1900000 end where annual_price_sum is null`;
      let created=0;
      for (let i=0;i<40;i++) {
        const cab=id("cab/"+i), label=owners[i%8]+" "+families[Math.floor(i/8)], address=email(i);
        const found=await sql`select c.id,a.email from glow.cabinets c left join glow.accounts a on a.cabinet_id=c.id
          where c.id=${cab} or a.email=${address}`;
        if (found.length) {
          if (found.length!==1 || found[0].id!==cab || found[0].email!==address) throw new Error("Совпадение с чужим кабинетом.");
          continue;
        }
        const age=2+Math.floor(i*178/39), silent=i%4===1, empty=i%11===0, tier=i%3===0?"basic":"pro";
        const last=empty?age:Math.min(age-1,silent?18+i%18:i%5);
        const trial=age<14 || i%9===0, expired=!trial && i%5===0, cancelled=!trial && i%13===0;
        const state=trial?"trial":cancelled?"cancelled":expired?"overdue":"active";
        const price=tier==="basic"?90000:190000;
        const lead=id("lead/"+i), invitation=id("invite/"+i), next=i%6===0?"Показать возможности Pro":"";
        await sql`insert into glow.cabinets(id,registered_at,panel_kind) values(${cab},now()-make_interval(days=>${age}),'training')`;
        // These display accounts cannot sign in. Their identifiers and emails are reserved solely for this seed.
        await sql`insert into glow.accounts(cabinet_id,email,password_hash) values(${cab},${address},${"locked:"+ "00".repeat(64)})`;
        if (!empty) {
          await sql`insert into glow.profiles(cabinet_id,owner_name,cabinet_title,named_at)
            values(${cab},${label},${"Студия «"+studios[i%8]+"» · "+(1+Math.floor(i/8))},now()-make_interval(days=>${age-1}))`;
          await sql`insert into glow.clients(cabinet_id,name,created_on)
            select ${cab},'Учебная клиентка '||n,glow.business_date()-${age}::int+1 from generate_series(1,${3+i%16}::int)n`;
          await sql`insert into glow.visits(cabinet_id,client_id,visited_on,created_at)
            select ${cab},c.id,d::date,d from glow.clients c cross join generate_series(
              glow.business_date()-${age}::int+1,glow.business_date()-${last}::int,interval '11 days') d where c.cabinet_id=${cab}`;
          await sql`insert into glow.visits(cabinet_id,client_id,visited_on,created_at)
            select ${cab},min(id::text)::uuid,glow.business_date()-${last}::int,now()-make_interval(days=>${last})
            from glow.clients where cabinet_id=${cab}`;
        }
        await sql`insert into admin.leads(id,name,contact,source,stage,cabinet_id,created_at)
          values(${lead},${label},${address},${sources[i%4]},${trial?"trial":"paid"},${cab},now()-make_interval(days=>${age+2}))`;
        await sql`insert into admin.invitations(id,tier,trial_days,lead_id,created_at,valid_until,used_by,used_at)
          values(${invitation},${tier},14,${lead},now()-make_interval(days=>${age+1}),glow.business_date()-${age}::int+7,${cab},now()-make_interval(days=>${age}))`;
        await sql`insert into admin.subscriptions(cabinet_id,tier,status,paid_until,trial_until,agreed_price_sum)
          values(${cab},${tier},${state},case when ${!trial} then glow.business_date()+${expired?-4:i%23+1}::int end,
            case when ${trial} then glow.business_date()+${i%8}::int end,${price})`;
        if (!trial) for (let days=expired?34:i%23+1;days<=age;days+=30) {
          await sql`insert into admin.payments(id,cabinet_id,amount_sum,method,paid_on)
            values(${id("pay/"+i+"/"+days)},${cab},${price},${methods[i%4]},glow.business_date()-${days}::int)`;
        }
        await sql`insert into admin.cabinet_notes(cabinet_id,note,source,contact,next_action,due_on)
          values(${cab},${"Учебный кабинет для показа"},${sources[i%4]},${address},${next},
            case when ${!!next} then glow.business_date()-1 end)`;
        if (!empty && !silent && i%3===0) {
          await sql`insert into glow.developer_feedback(cabinet_id,id,body,submitted_at)
            values(${cab},${id("feedback/"+i)},${topics[(i/3)%3]},now()-make_interval(days=>${last}))`;
        }
        created++;
      }
      for (let i=0;i<15;i++) {
        const stage=["new","demo","trial","paid","lost"][i%5];
        await sql`insert into admin.leads(id,name,contact,source,stage,next_action,due_on)
          values(${id("prospect/"+i)},${owners[i%8]+" "+families[i%5]},${"lead-"+i+"@aa-demo.example.test"},
          ${sources[i%4]},${stage},${i%5<3?"Назначить показ":""},
          case when ${i%5<3} then glow.business_date()+${i%4-1}::int end) on conflict(id) do nothing`;
      }
      // Follow-up examples are inserted once, even into the previously loaded training set.
      for (let i=0;i<15;i++) {
        if (i%5===0) continue;
        const lead=id("prospect/"+i);
        await sql`insert into admin.touches(id,lead_id,medium,note,created_at)
          values(${id("touch/lead/"+i)},${lead},'call',${i%5===4 ? "Отложили запуск на следующий сезон." :
            "Обсудили задачу кабинета и формат показа."},now()-make_interval(days=>${i%4+1})) on conflict(id) do nothing`;
      }
      for (let i=0;i<40;i++) {
        if (i%3!==0 || i%11===0 || i%4===1) continue;
        const cabinet=id("cab/"+i), feedback=id("feedback/"+i);
        const tag=["Рекомендации","Продление пробного","Расписание"][(i/3)%3];
        const status=["new","working","resolved"][(i/3)%3];
        await sql`insert into admin.inbox_states(cabinet_id,id,status,tag)
          select cabinet_id,id,${status},${tag} from glow.developer_feedback where cabinet_id=${cabinet} and id=${feedback}
          on conflict(cabinet_id,id) do nothing`;
        await sql`insert into admin.touches(id,cabinet_id,medium,note,created_at)
          values(${id("touch/cab/"+i)},${cabinet},'call','Обсудили первые шаги в кабинете.',now()-interval '2 days')
          on conflict(id) do nothing`;
      }
      return created;
    });
  } finally { await db.end(); }
}
if(import.meta.main) console.log("Создано учебных кабинетов: "+await seedAdminDemo()+". Всего в наборе: 40.");
