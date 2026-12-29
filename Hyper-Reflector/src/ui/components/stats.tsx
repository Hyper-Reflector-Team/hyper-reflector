import styled from '@emotion/styled'
import { useTheme } from '@emotion/react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { Row, Stack } from './layout'
import { Text } from './text'

const Card = styled(Stack)`
  background: ${({ theme }) => theme.colors.panel};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.lg};
`

export function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <Card pad="md" gap="none">
      <Text size="sm" tone="muted">{label}</Text>
      <Text size="xl" bold>{value}</Text>
    </Card>
  )
}

const Dot = styled.span`
  width: 10px;
  height: 10px;
  flex-shrink: 0;
  border-radius: 50%;
`

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <Row wrap gap="lg">
      {items.map(({ label, color }) => (
        <Row key={label}>
          <Dot style={{ background: color }} />
          <Text size="sm" tone="muted">{label}</Text>
        </Row>
      ))}
    </Row>
  )
}

type DonutProps = {
  data: { name: string; value: number; color: string }[]
  size: number
  /** Writes each name and value beside the chart. */
  labelled?: boolean
}

export function Donut({ data, size, labelled }: DonutProps) {
  const { colors, font } = useTheme()
  const outer = labelled ? size * 0.32 : size * 0.45
  return (
    <div style={{ width: labelled ? '100%' : size, height: size }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Tooltip
            contentStyle={{
              background: colors.panel,
              border: `1px solid ${colors.border}`,
              borderRadius: 6,
              fontSize: font.size.xs,
            }}
            itemStyle={{ color: colors.text }}
            cursor={false}
          />
          <Pie
            data={data}
            dataKey="value"
            innerRadius={outer * 0.7}
            outerRadius={outer}
            stroke={colors.panel}
            isAnimationActive={false}
            label={labelled ? ({ name, value }) => `${name}: ${value.toLocaleString()}` : undefined}
            labelLine={labelled ? { strokeWidth: 1, stroke: colors.muted } : false}
          >
            {data.map((item) => <Cell key={item.name} fill={item.color} />)}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}
