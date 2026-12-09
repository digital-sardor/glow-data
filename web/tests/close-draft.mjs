import assert from "node:assert/strict";
import * as drafts from "../app/cabinet/appointments/close-draft.ts";

const values = new Map();
const storage = {
  get length() { return values.size; },
  key: index => [...values.keys()][index] ?? null,
  getItem: key => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, value),
  removeItem: key => values.delete(key),
};
const now = Date.now();
const day = 24 * 60 * 60 * 1000;
const draft = {
  serviceName: "Учебный приём", amounts: { price: "100000", discount: "", received: "" },
  batch: "", quantity: "", nextWindow: "", useAdvance: false, agreement: "", notes: "",
  from: "", to: "", freeOk: false,
};
const mine = drafts.draftKey("cabinet-a", "visit");
const other = drafts.draftKey("cabinet-b", "visit");
assert.notEqual(mine, other);
assert.notEqual(mine, drafts.draftKey("cabinet-a", "other-visit"));
const generation = drafts.draftGeneration(storage);
drafts.saveCloseDraft(storage, mine, draft, generation, now);
assert.deepEqual(drafts.restoreCloseDraft(storage, mine, now), draft);
assert.equal(drafts.restoreCloseDraft(storage, other, now), null);
drafts.saveCloseDraft(storage, mine, draft, generation, now + day - 1);
assert.deepEqual(drafts.restoreCloseDraft(storage, mine, now + day - 1), draft);
assert.equal(drafts.restoreCloseDraft(storage, mine, now + day), null);
storage.setItem("glow-close-draft:legacy", JSON.stringify(draft));
storage.setItem(mine, "{");
drafts.saveCloseDraft(storage, other, draft, generation, now);
storage.setItem("glow-theme", "dark");
drafts.removeExpiredCloseDrafts(storage, now);
assert.deepEqual([...values.keys()], [other, "glow-theme"]);
drafts.clearCloseDrafts(storage);
drafts.saveCloseDraft(storage, mine, draft, generation, now);
assert.equal(storage.getItem(other), null);
assert.equal(storage.getItem(mine), null);
assert.equal(storage.getItem("glow-theme"), "dark");
console.log("Черновики разделены по кабинетам, удаляются через 24 часа и при выходе, другая вкладка не восстанавливает удалённый черновик.");
