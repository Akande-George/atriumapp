/** "Sparkling Stars 2" and "Sparkling Stars 3" become "Sparkling Stars 2 and 3". Expects class order. */
export function joinClassNames(names: string[]): string {
  const groups: { stem: string; numbers: string[] }[] = [];
  for (const name of names) {
    const [, stem = name, number] = /^(.+) (\d+)$/.exec(name) ?? [];
    const last = groups.at(-1);
    if (number && last?.stem === stem && last.numbers.length > 0) last.numbers.push(number);
    else groups.push({ stem, numbers: number ? [number] : [] });
  }
  const list = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : (items[0] ?? ""));
  return groups.map(({ stem, numbers }) => [stem, list(numbers)].filter(Boolean).join(" ")).join(", ");
}
