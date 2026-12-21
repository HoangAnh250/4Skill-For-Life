import type { Course, Permission, Profile } from '@/api/types'

export function isCourseOwner(course: Course | undefined | null, profile: Profile | undefined | null): boolean {
  if (!course || !profile) return false
  return course.owner.id === profile.id
}

export function hasPermission(course: Course | undefined | null, permission: Permission): boolean {
  if (!course) return false
  return course.permissions.includes(permission)
}

/** R42: Chỉ chủ khóa mới có quyền sắp xếp lại chương, bài, hoạt động */
export function canReorderCourse(course: Course | undefined | null, profile: Profile | undefined | null): boolean {
  return isCourseOwner(course, profile)
}

export function canEditCourse(course: Course | undefined | null, profile: Profile | undefined | null): boolean {
  return isCourseOwner(course, profile) || hasPermission(course, 'editor')
}

export function canDownloadAsset(course: Course | undefined | null, profile: Profile | undefined | null): boolean {
  return isCourseOwner(course, profile) || hasPermission(course, 'download')
}

export function formatPermissionLabel(permission: Permission): string {
  switch (permission) {
    case 'viewer':
      return 'Xem & học'
    case 'editor':
      return 'Biên soạn'
    case 'contributor':
      return 'Thêm tài liệu'
    case 'download':
      return 'Tải file'
    case 'duplicate':
      return 'Sao chép khóa'
  }
}

