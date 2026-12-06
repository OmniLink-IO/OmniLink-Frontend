import type { ReactNode } from 'react'
import {
    CiFolderOn,
    CiSaveUp2,
    CiSettings,
    CiShare2,
} from 'react-icons/ci'
import type SidebarProps from '@/types/SidebarProps'

interface NavEntry {
    key: string
    label: string
    icon: ReactNode
}

const defaultItems: NavEntry[] = [
    { key: 'upload', label: 'Upload', icon: <CiSaveUp2 className="sidebar-icon" /> },
    { key: 'files', label: 'My Files', icon: <CiFolderOn className="sidebar-icon" /> },
    { key: 'shared', label: 'Shared', icon: <CiShare2 className="sidebar-icon" /> },
    { key: 'settings', label: 'Settings', icon: <CiSettings className="sidebar-icon" /> },
]

function Sidebar({
    profile,
    activeKey = 'upload',
    onSelect,
    storageUsed = '1.8 GB',
    storageTotal = '5 GB',
    storagePercent = 36,
}: SidebarProps) {
    return (
        <aside className="sidebar" aria-label="Sidebar navigation">
            <div className="sidebar-inner">
                <div>
                    <div className="sidebar-profile">
                        <img src={profile.avatar} alt={profile.userName} className="sidebar-avatar" />
                        <div className="sidebar-user">
                            <p className="sidebar-username">{profile.userName}</p>
                            <p className="sidebar-role">{profile.role}</p>
                        </div>
                    </div>

                    <nav aria-label="Primary">
                        <ul className="sidebar-nav">
                            {defaultItems.map((item) => {
                                const isActive = item.key === activeKey
                                return (
                                    <li key={item.key}>
                                        <button
                                            type="button"
                                            className={`sidebar-link ${isActive ? 'is-active' : ''}`}
                                            aria-current={isActive ? 'page' : undefined}
                                            onClick={() => onSelect?.(item.key)}
                                        >
                                            {item.icon}
                                            <span>{item.label}</span>
                                        </button>
                                    </li>
                                )
                            })}
                        </ul>
                    </nav>
                </div>

                <div className="sidebar-footer">
                    <div className="sidebar-storage-label">
                        <span>Storage</span>
                        <span className="text-mono">
                            {storageUsed} / {storageTotal}
                        </span>
                    </div>
                    <div className="progress-track">
                        <div
                            className="progress-fill"
                            style={{ width: `${Math.min(100, Math.max(0, storagePercent))}%` }}
                        />
                    </div>
                </div>
            </div>
        </aside>
    )
}

export default Sidebar
