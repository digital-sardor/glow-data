import {test} from 'node:test';
import assert from 'node:assert/strict';
import {data,expectedExpenses} from '../scripts/demo-cabinet-data.mjs';

test('после границы эталона добавляется только наступившая аренда до проверенной даты',()=>{
  const before=structuredClone(data);
  const n=data.night2.expenses.length;
  assert.equal(expectedExpenses(data,null).length,n);
  assert.equal(expectedExpenses(data,"2026-12-04").length,n);
  assert.deepEqual(expectedExpenses(data,"2026-12-05").slice(n),[
    ["2026-12-05","Аренда",1200000,true,true,false],
  ]);
  assert.deepEqual(expectedExpenses(data,"2027-02-04").slice(n).map(r=>r[0]),["2026-12-05","2027-01-05"]);
  assert.deepEqual(data,before);
});
test('срок аренды в последний день месяца учитывает високосный год',()=>{
  const sample=structuredClone(data);
  sample.night2.rentRule.starts="2027-12-31";
  sample.night2.expenses=[{date:"2027-12-31",fixed:true,category:"Аренда",amount:1200000}];
  assert.deepEqual(expectedExpenses(sample,"2028-03-31").map(r=>r[0]),["2027-12-31","2028-01-31","2028-02-29","2028-03-31"]);
});
