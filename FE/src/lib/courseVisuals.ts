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
  /** Solid accent color for icon container & course badge */
  accentHex: string
  /** Soft pill background & text classes matching this course's skill color */
  badgeClass: string
  /** Kept for backwards compatibility with small icon badges */
  gradient: string
  Icon: LucideIcon
}

/**
 * Editorial Paper + Rose & Sage multi-color skill coding:
 * Each learning category gets a calm, natural, distinct stationery hue
 * (Rose, Sage Forest, Deep Teal, Academic Slate, Honey Amber) with ZERO glossy gradients.
 */
export function getCourseVisualTheme(template?: Course['template']): CourseVisualTheme {
  switch (template) {
    case 'dayBased':
      return {
        surfaceClass: 'bg-[#fceef2] dark:bg-[#2d1d23]',
        accentHex: '#c2365d',
        badgeClass: 'bg-[#f8dce4] text-[#9d2447] dark:bg-[#472632] dark:text-[#f6a6bc]',
        gradient: '#c2365d',
        Icon: CalendarRange,
      }
    case 'skillBased':
      return {
        surfaceClass: 'bg-[#eaf4f0] dark:bg-[#192823]',
        accentHex: '#1b735c',
        badgeClass: 'bg-[#d7ebe3] text-[#145846] dark:bg-[#1e3d33] dark:text-[#7ad6bc]',
        gradient: '#1b735c',
        Icon: Headphones,
      }
    case 'practice':
      return {
        surfaceClass: 'bg-[#eaf3f6] dark:bg-[#18262b]',
        accentHex: '#1f687a',
        badgeClass: 'bg-[#d5e8ee] text-[#17505e] dark:bg-[#1e3840] dark:text-[#84cedf]',
        gradient: '#1f687a',
        Icon: Target,
      }
    case 'examPreparation':
      return {
        surfaceClass: 'bg-[#edf2fa] dark:bg-[#1b2230]',
        accentHex: '#35548f',
        badgeClass: 'bg-[#dce5f5] text-[#284172] dark:bg-[#24324c] dark:text-[#9cbcf6]',
        gradient: '#35548f',
        Icon: ClipboardList,
      }
    case 'vocabulary':
      return {
        surfaceClass: 'bg-[#fdf4e6] dark:bg-[#2b2318]',
        accentHex: '#b4690e',
        badgeClass: 'bg-[#f8e5c6] text-[#8a4d08] dark:bg-[#44331d] dark:text-[#f5c77c]',
        gradient: '#b4690e',
        Icon: Layers,
      }
    case 'custom':
      return {
        surfaceClass: 'bg-[#f2f0eb] dark:bg-[#252420]',
        accentHex: '#57534a',
        badgeClass: 'bg-[#e4e1d9] text-[#3d3a34] dark:bg-[#37352f] dark:text-[#d5d2c8]',
        gradient: '#57534a',
        Icon: Sparkles,
      }
    default:
      return {
        surfaceClass: 'bg-[#f2f0eb] dark:bg-[#252420]',
        accentHex: '#c2365d',
        badgeClass: 'bg-[#fceef2] text-[#9d2447] dark:bg-[#472632] dark:text-[#f6a6bc]',
        gradient: '#c2365d',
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
