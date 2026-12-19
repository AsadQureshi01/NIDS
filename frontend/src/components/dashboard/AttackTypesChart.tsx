import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Target } from "lucide-react";

interface AttackTypesChartProps {
  data?: { name: string; count: number }[];
}

const shorten = (name: string) =>
  name.length > 22 ? `${name.slice(0, 21)}…` : name;

export function AttackTypesChart({ data = [] }: AttackTypesChartProps) {
  return (
    <Card variant="glass" className="slide-up">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Target className="h-5 w-5 text-destructive" />
          <CardTitle>Top Attack Types</CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <div className="h-[300px]">
          {data.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
              No attacks detected in this run.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} layout="vertical">
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="hsl(222, 47%, 18%)"
                  horizontal={true}
                  vertical={false}
                />
                <XAxis
                  type="number"
                  stroke="hsl(215, 20%, 55%)"
                  fontSize={12}
                  tickLine={false}
                  allowDecimals={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  stroke="hsl(215, 20%, 55%)"
                  fontSize={11}
                  tickLine={false}
                  width={130}
                  tickFormatter={shorten}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(222, 47%, 8%)",
                    border: "1px solid hsl(222, 47%, 18%)",
                    borderRadius: "8px",
                    color: "hsl(210, 40%, 98%)",
                  }}
                  cursor={{ fill: "hsl(222, 47%, 12%)" }}
                />
                <Bar
                  dataKey="count"
                  fill="hsl(0, 84%, 60%)"
                  radius={[0, 4, 4, 0]}
                  barSize={20}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
