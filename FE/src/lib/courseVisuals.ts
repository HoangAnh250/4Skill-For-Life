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
 * Minimalist Sakura & Dusty Rose monochrome-tonal palette — calm, airy,
 * and eye-friendly for extended study sessions (no loud rainbow gradients).
 */
export function getCourseVisualTheme(template?: Course['template']): CourseVisualTheme {
  switch (template) {
    case 'dayBased':
      return {
        gradient: 'linear-gradient(135deg, #f3bfd1 0%, #d87a9b 100%)',
        iconBg: 'linear-gradient(135deg, #e79ab5 0%, #c8527b 100%)',
        Icon: CalendarRange,
        accentHex: '#c43c6a',
      }
    case 'skillBased':
      return {
        gradient: 'linear-gradient(135deg, #e9b4c9 0%, #b96285 100%)',
        iconBg: 'linear-gradient(135deg, #db94b0 0%, #a4496f 100%)',
        Icon: Headphones,
        accentHex: '#a4496f',
      }
    case 'practice':
      return {
        gradient: 'linear-gradient(135deg, #f6c9d2 0%, #d48397 100%)',
        iconBg: 'linear-gradient(135deg, #eca7b6 0%, #c2627b 100%)',
        Icon: Target,
        accentHex: '#c2627b',
      }
    case 'examPreparation':
      return {
        gradient: 'linear-gradient(135deg, #dfb4c8 0%, #9e5476 100%)',
        iconBg: 'linear-gradient(135deg, #cd92ae 0%, #8a3f62 100%)',
        Icon: ClipboardList,
        accentHex: '#8a3f62',
      }
    case 'vocabulary':
      return {
        gradient: 'linear-gradient(135deg, #f0bfd5 0%, #c9688f 100%)',
        iconBg: 'linear-gradient(135deg, #e49cbd 0%, #b54d77 100%)',
        Icon: Layers,
        accentHex: '#b54d77',
      }
    case 'custom':
      return {
        gradient: 'linear-gradient(135deg, #f4c6cf 0%, #cf7b91 100%)',
        iconBg: 'linear-gradient(135deg, #e7a3b2 0%, #bc5e78 100%)',
        Icon: Sparkles,
        accentHex: '#bc5e78',
      }
    default:
      return {
        gradient: 'linear-gradient(135deg, #f1bdd0 0%, #cc6c8e 100%)',
        iconBg: 'linear-gradient(135deg, #e39bb5 0%, #b84b73 100%)',
        Icon: BookOpen,
        accentHex: '#c43c6a',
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
