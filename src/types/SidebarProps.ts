import type { ProfileProps } from './ProfileProps'

export interface SidebarNavItem {
  key: string
  label: string
}

export default interface SidebarProps {
  profile: ProfileProps
  activeKey?: string
  onSelect?: (key: string) => void
  storageUsed?: string
  storageTotal?: string
  storagePercent?: number
  isAdmin?: boolean
}
