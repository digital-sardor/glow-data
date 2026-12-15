// CSV из таблиц. Ничего не отправляем, пока пользователь не запросит предпросмотр.
export function contactText(source:string) {
  const lines=source.replace(/^\uFEFF/,"").split(/\r\n?|\n/).filter(line=>line.trim());
  if (!lines.length) throw new Error("В файле нет контактов.");
  if (lines.length>101) throw new Error("Разделите файл на списки до 100 клиентов.");
  const header=lines[0];
  const sep=header.includes("\t")?"\t":header.includes(";")?";":",";
  function parse(line:string) {
    const fields:string[]=[];
    let value="",quoted=false;
    for(let i=0;i<line.length;i++){
      const c=line[i];
      if(c==='"'){
        if(quoted && line[i+1]==='"'){value+='"';i++;}
        else quoted=!quoted;
      }else if(!quoted && c===sep){fields.push(value.trim());value="";}
      else value+=c;
    }
    if(quoted)throw new Error("Проверьте кавычки. Каждый клиент должен занимать одну строку.");
    fields.push(value.trim());
    return fields;
  }
  const columns=parse(header).map(v=>v.toLowerCase());
  const name=columns.findIndex(v=>["имя","клиент","фио","name","full name"].includes(v));
  const phone=columns.findIndex(v=>["телефон","номер телефона","phone","mobile"].includes(v));
  const named=name>=0 && phone>=0;
  const contacts=lines.slice(named?1:0);
  if(!contacts.length || contacts.length>100)throw new Error("В файле должно быть от 1 до 100 клиентов.");
  return contacts.map(line=>{
    const fields=parse(line);
    if(!named && fields.length===1)return fields[0];
    if(!named && fields.length!==2)throw new Error("Добавьте заголовки «Имя» и «Телефон», чтобы выбрать нужные столбцы.");
    const client=fields[named?name:0], number=fields[named?phone:1];
    if(!client||!number)throw new Error("В строке пропущено имя или телефон. Проверьте файл.");
    return client+"; "+number;
  }).join("\n");
}
