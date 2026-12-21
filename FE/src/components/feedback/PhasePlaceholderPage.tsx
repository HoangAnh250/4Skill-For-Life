import { Link } from 'react-router-dom'
import { ArrowRight, Construction } from 'lucide-react'
import { Badge, Button, Card } from '@/components/ui/Primitives'

export function PhasePlaceholderPage({
  title,
  phase,
  description,
  operations,
  quickLessonId,
  quickLessonLabel,
}: {
  title: string
  phase: 2 | 3
  description: string
  operations: string[]
  quickLessonId?: string
  quickLessonLabel?: string
}) {
  return (
    <div className="mx-auto max-w-2xl py-8">
      <Card className="p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]">
          <Construction className="h-6 w-6" />
        </div>
        <Badge tone="brand">Kế hoạch triển khai · Đợt {phase}</Badge>
        <h1 className="mt-3 text-xl font-bold text-[var(--text-primary)]">{title}</h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">{description}</p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-1.5">
          {operations.map((op) => (
            <Badge key={op} tone="neutral" className="font-mono-num text-[11px]">
              {op}
            </Badge>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <Link to="/courses">
            <Button variant="outline">Về Thư viện khóa học</Button>
          </Link>
          {quickLessonId && quickLessonLabel && (
            <Link to={`/lessons/${quickLessonId}`}>
              <Button>
                {quickLessonLabel}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          )}
        </div>
      </Card>
    </div>
  )
}

