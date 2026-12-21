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
  /** Solid flat editorial surface class (supports both Light & Dark cleanly — zero AI gradients!) */
  surfaceClass: string
  /** Icon color class for Light & Dark modes */
  iconClass: string
  /** Solid accent color for icon container & course badge */
  accentHex: string
  /** Soft pill background & text classes matching this course's skill color */
  badgeClass: string
  /** Kept for backwards compatibility with small icon badges */
  gradient: string
  Icon: LucideIcon
}

/**
 * FeV2 Palette — Deep Purple (#3B1D8F) & Soft Lavender (#CDBBFF) + Calm Skill Differentiation:
 * Primary/Foundation uses Deep Purple + Soft Lavender; other learning categories use restrained
 * low-saturation skill icon/badge accents so Deep Purple stays the unmistakable brand anchor.
 */
export function getCourseVisualTheme(template?: Course['template']): CourseVisualTheme {
  switch (template) {
    case 'dayBased':
      return {
        surfaceClass: 'bg-[#f0eaff] dark:bg-[#271d45]',
        iconClass: 'text-[#3b1d8f] dark:text-[#cdbbff]',
        accentHex: '#3b1d8f',
        badgeClass: 'bg-[#f0eaff] text-[#3b1d8f] border border-[#cdbbff]/70 dark:bg-[#332459] dark:text-[#cdbbff] dark:border-[#cdbbff]/30',
        gradient: '#3b1d8f',
        Icon: CalendarRange,
      }
    case 'skillBased':
      return {
        surfaceClass: 'bg-[#eaf4f0] dark:bg-[#192823]',
        iconClass: 'text-[#16795b] dark:text-[#7ad6bc]',
        accentHex: '#16795b',
        badgeClass: 'bg-[#e3f3ec] text-[#136049] dark:bg-[#1e3d33] dark:text-[#7ad6bc]',
        gradient: '#16795b',
        Icon: Headphones,
      }
    case 'practice':
      return {
        surfaceClass: 'bg-[#eaf3f6] dark:bg-[#18262b]',
        iconClass: 'text-[#1f687a] dark:text-[#84cedf]',
        accentHex: '#1f687a',
        badgeClass: 'bg-[#e0eff4] text-[#17505e] dark:bg-[#1e3840] dark:text-[#84cedf]',
        gradient: '#1f687a',
        Icon: Target,
      }
    case 'examPreparation':
      return {
        surfaceClass: 'bg-[#eef1fa] dark:bg-[#1d2238]',
        iconClass: 'text-[#3c5299] dark:text-[#a8bef8]',
        accentHex: '#3c5299',
        badgeClass: 'bg-[#e4e9f7] text-[#2b3f7a] dark:bg-[#262f52] dark:text-[#a8bef8]',
        gradient: '#3c5299',
        Icon: ClipboardList,
      }
    case 'vocabulary':
      return {
        surfaceClass: 'bg-[#fdf4e6] dark:bg-[#2b2318]',
        iconClass: 'text-[#b4690e] dark:text-[#f5c77c]',
        accentHex: '#b4690e',
        badgeClass: 'bg-[#f8e7cb] text-[#8a4d08] dark:bg-[#44331d] dark:text-[#f5c77c]',
        gradient: '#b4690e',
        Icon: Layers,
      }
    case 'custom':
      return {
        surfaceClass: 'bg-[#f2f0f8] dark:bg-[#242030]',
        iconClass: 'text-[#5a5368] dark:text-[#d4cee0]',
        accentHex: '#5a5368',
        badgeClass: 'bg-[#e8e5ef] text-[#3d3748] dark:bg-[#342e45] dark:text-[#d4cee0]',
        gradient: '#5a5368',
        Icon: Sparkles,
      }
    default:
      return {
        surfaceClass: 'bg-[#f0eaff] dark:bg-[#271d45]',
        iconClass: 'text-[#3b1d8f] dark:text-[#cdbbff]',
        accentHex: '#3b1d8f',
        badgeClass: 'bg-[#f0eaff] text-[#3b1d8f] border border-[#cdbbff]/70 dark:bg-[#332459] dark:text-[#cdbbff]',
        gradient: '#3b1d8f',
        Icon: BookOpen,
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
