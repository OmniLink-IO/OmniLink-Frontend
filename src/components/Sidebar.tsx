import type { ReactNode } from "react";
import { Link } from "react-router";
import {
    CiFolderOn,
    CiHome,
    CiSaveUp2,
    CiServer,
    CiSettings,
    CiShare2,
} from "react-icons/ci";
import type SidebarProps from "@/types/SidebarProps";

interface NavEntry {
    key: string;
    label: string;
    icon: ReactNode;
}

const defaultItems: NavEntry[] = [
    { key: "files", label: "My Files", icon: <CiFolderOn className="sidebar-icon" /> },
    { key: "upload", label: "Upload", icon: <CiSaveUp2 className="sidebar-icon" /> },
    { key: "shared", label: "Shared", icon: <CiShare2 className="sidebar-icon" /> },
    { key: "settings", label: "Settings", icon: <CiSettings className="sidebar-icon" /> },
];

const adminItem: NavEntry = {
    key: "admin",
    label: "Admin",
    icon: <CiServer className="sidebar-icon" />,
};

function Sidebar({
    profile,
    activeKey = "files",
    onSelect,
    storageUsed = "0 B",
    storageTotal = "5.0 GB",
    storagePercent = 0,
    isAdmin = false,
}: SidebarProps) {
    const navItems = isAdmin ? [...defaultItems, adminItem] : defaultItems;
    const clampedPercent = Math.min(100, Math.max(0, storagePercent));
    const fillModifier =
        clampedPercent >= 95
            ? "is-error"
            : clampedPercent >= 80
              ? "is-warning"
              : "";

    return (
        <aside className="sidebar" aria-label="Sidebar navigation">
            <div className="sidebar-inner">
                <div>
                    <Link to="/" className="sidebar-home-link">
                        <CiHome className="sidebar-icon" />
                        <span>Back to Home</span>
                    </Link>

                    <div className="sidebar-profile">
                        <img
                            src={profile.avatar}
                            alt={profile.userName}
                            className="sidebar-avatar"
                        />
                        <div className="sidebar-user">
                            <p className="sidebar-username">{profile.userName}</p>
                            <p className="sidebar-role">{profile.role}</p>
                        </div>
                    </div>

                    <nav aria-label="Primary">
                        <ul className="sidebar-nav">
                            {navItems.map((item) => {
                                const isActive = item.key === activeKey;
                                return (
                                    <li key={item.key}>
                                        <button
                                            type="button"
                                            className={`sidebar-link ${isActive ? "is-active" : ""}`}
                                            aria-current={isActive ? "page" : undefined}
                                            onClick={() => onSelect?.(item.key)}
                                        >
                                            {item.icon}
                                            <span>{item.label}</span>
                                        </button>
                                    </li>
                                );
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
                            className={`progress-fill ${fillModifier}`}
                            style={{ width: `${clampedPercent}%` }}
                        />
                    </div>
                </div>
            </div>
        </aside>
    );
}

export default Sidebar;
