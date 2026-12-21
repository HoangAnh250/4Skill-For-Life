import {
  BookOpen,
  CalendarRange,
  ClipboardList,
  Headphones,
  Layers,
  Sparkles,
  Target,
  type LucideIcon,
} from 'lucide-react'
import type { Course } from '@/api/types'

export interface CourseVisualTheme {
  gradient: string
  iconBg: string
  Icon: LucideIcon
  accentHex: string
}

/**
 * Cohesive pastel-to-luminous gradient palette inspired directly by Figma's
 * Aqua-Coral, Orchid-Violet, and Sky-Rose harmony — derived dynamically from `course.template`.
 */
export function getCourseVisualTheme(template?: Course['template']): CourseVisualTheme {
  switch (template) {
    case 'dayBased':
      return {
        gradient: 'linear-gradient(135deg, #6be0f4 0%, #a5bcf8 52%, #f18d8d 100%)',
        iconBg: 'linear-gradient(135deg, #56d4ef 0%, #8f9ef8 100%)',
        Icon: CalendarRange,
        accentHex: '#6355e8',
      }
    case 'skillBased':
      return {
        gradient: 'linear-gradient(135deg, #df89d6 0%, #9b7cf6 52%, #6c63ff 100%)',
        iconBg: 'linear-gradient(135deg, #d678d0 0%, #7163f8 100%)',
        Icon: Headphones,
        accentHex: '#6c63ff',
      }
    case 'practice':
      return {
        gradient: 'linear-gradient(135deg, #6fdce2 0%, #9abaf9 54%, #e583b8 100%)',
        iconBg: 'linear-gradient(135deg, #56d2dc 0%, #8e9df8 100%)',
        Icon: Target,
        accentHex: '#2cb5d8',
      }
    case 'examPreparation':
      return {
        gradient: 'linear-gradient(135deg, #f39ab3 0%, #b585f2 52%, #7678f5 100%)',
        iconBg: 'linear-gradient(135deg, #ec85a8 0%, #816bf5 100%)',
        Icon: ClipboardList,
        accentHex: '#8b5cf6',
      }
    case 'vocabulary':
      return {
        gradient: 'linear-gradient(135deg, #98a9fc 0%, #c084f5 50%, #f08cb8 100%)',
        iconBg: 'linear-gradient(135deg, #7c8cf8 0%, #d878c0 100%)',
        Icon: Layers,
        accentHex: '#7c5ce8',
      }
    case 'custom':
      return {
        gradient: 'linear-gradient(135deg, #86d8f7 0%, #b9a4f8 52%, #f3a4b6 100%)',
        iconBg: 'linear-gradient(135deg, #64ccf4 0%, #a58df6 100%)',
        Icon: Sparkles,
        accentHex: '#6355e8',
      }
    default:
      return {
        gradient: 'linear-gradient(135deg, #74d9f2 0%, #8896f7 100%)',
        iconBg: 'linear-gradient(135deg, #56ccf2 0%, #6355e8 100%)',
        Icon: BookOpen,
        accentHex: '#6355e8',
      }
  }
}

/** Builds a smooth Catmull-Rom cubic Bezier SVG path through data points */
export function buildSmoothSplinePath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return ''
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[Math.min(points.length - 1, i + 2)]

    const cp1x = p1.x + (p2.x - p0.x) / 6
    const cp1y = p1.y + (p2.y - p0.y) / 6
    const cp2x = p2.x - (p3.x - p1.x) / 6
    const cp2y = p2.y - (p3.y - p1.y) / 6

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`
  }
  return d
}
