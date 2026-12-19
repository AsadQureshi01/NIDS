import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from "recharts";
import { Network } from "lucide-react";

const COLORS: Record<string, string> = {
  TCP: "hsl(186, 100%, 50%)",
  UDP: "hsl(142, 76%, 45%)",
  ICMP: "hsl(38, 92%, 50%)",
  OTHER: "hsl(280, 85%, 65%)",
};
const FALLBACK = "hsl(0, 84%, 60%)";

interface ProtocolChartProps {
  data?: { name: string; value: number }[];
}

export function ProtocolChart({ data = [] }: ProtocolChartProps) {
  const total = data.reduce((sum, d) => sum + d.value, 0);

  return (
    <Card variant="glass" className="slide-up">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Network className="h-5 w-5 text-primary" />
          <CardTitle>Protocol Distribution</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <div className="h-[300px]">
          {total === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
              No packets analysed yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={2}
                  dataKey="value"
                  isAnimationActive={false}
                >
                  {data.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={COLORS[entry.name.toUpperCase()] ?? FALLBACK}
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(222, 47%, 8%)",
                    border: "1px solid hsl(222, 47%, 18%)",
                    borderRadius: "8px",
                    color: "hsl(210, 40%, 98%)",
                  }}
                  formatter={(value: number, name: string) => [
                    `${value.toLocaleString()} packets (${((value / total) * 100).toFixed(1)}%)`,
                    name,
                  ]}
                />
                <Legend
                  verticalAlign="bottom"
                  height={36}
                  formatter={(value) => (
                    <span className="text-foreground text-sm">{value}</span>
                  )}
                />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
