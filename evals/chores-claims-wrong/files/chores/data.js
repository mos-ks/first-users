// The example household every new user starts with. Dates are relative to today.
const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const todayIso = () => day(0);

export function seed() {
  const late = [
    ["Pay the rent", "bills", -3], ["Return library books", "errands", -2], ["Descale the kettle", "kitchen", -5],
    ["Call the landlord about the heating", "home", -1], ["Sort the receipts", "bills", -4],
    ["Water the balcony plants", "balcony", -2], ["Fix the bike light", "cellar", -6],
  ];
  const now = [["Empty the dishwasher", "kitchen"], ["Take out the recycling", "home"], ["Buy oat milk", "errands"]];
  const done = [["Make the bed", "bedroom"], ["Feed the cat", "kitchen"], ["Hang the laundry", "bathroom"], ["Wipe the hob", "kitchen"]];
  let id = 1;
  return {
    chores: [
      ...late.map(([name, room, off]) => ({ id: id++, name, room, due: day(off), done: false })),
      ...now.map(([name, room]) => ({ id: id++, name, room, due: day(0), done: false })),
      ...done.map(([name, room]) => ({ id: id++, name, room, due: day(0), done: true })),
    ],
    budget: { limit: 1200, spent: [{ what: "Groceries", eur: 640 }, { what: "Energy bill", eur: 415 }, { what: "New washing machine", eur: 750 }] },
  };
}
