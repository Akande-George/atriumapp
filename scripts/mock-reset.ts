import { getMockStore } from "../src/data/mock";

async function main() {
  await getMockStore().reset();
  console.log("Demo data restored. Dates are set around today.");
}

void main();
