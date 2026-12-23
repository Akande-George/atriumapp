"use client";

import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/dates";

type TrendChartProps = { services: { serviceId: string; date: string; name: string; present: number; firstTimers: number }[] };

/** Children present at each service, with the same numbers in a table for anyone who cannot use the chart. */
export function TrendChart({ services }: TrendChartProps) {
  if (services.length === 0) return <p className="text-muted-foreground">Numbers appear here after the first service closes.</p>;
  const points = services.map((item) => ({ ...item, day: formatDate(item.date, "day").replace(/^\S+ /, "") }));
  return (
    <div className="grid grid-cols-1 gap-2 rounded-xl border p-4">
      <div aria-hidden className="print:hidden">
        <ChartContainer config={{ present: { label: "Present", color: "var(--chart-1)" } }} className="aspect-auto h-56 w-full">
          <BarChart accessibilityLayer={false} data={points} margin={{ top: 20, left: -16, right: 0 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="day" tickLine={false} axisLine={false} interval="preserveEnd" tickMargin={8} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Bar dataKey="present" fill="var(--color-present)" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false}>
              <LabelList dataKey="present" position="top" className="fill-foreground" fontSize={12} />
            </Bar>
          </BarChart>
        </ChartContainer>
      </div>
      <details className="text-sm">
        <summary className="flex min-h-11 w-fit cursor-pointer items-center font-medium underline underline-offset-4">Show as a table</summary>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Service</TableHead>
              <TableHead className="text-right">Present</TableHead>
              <TableHead className="text-right">First-timers</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {services.map((item) => (
              <TableRow key={item.serviceId}>
                <TableCell>
                  {formatDate(item.date)}, {item.name}
                </TableCell>
                <TableCell className="text-right tabular-nums">{item.present}</TableCell>
                <TableCell className="text-right tabular-nums">{item.firstTimers}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </details>
    </div>
  );
}
