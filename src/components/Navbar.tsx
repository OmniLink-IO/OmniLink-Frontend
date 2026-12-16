import { useEffect, useRef, useState } from "react";
import { CiDark, CiLight } from "react-icons/ci";
import { Link, useLocation, useNavigate } from "react-router";
import { ApiError, authApi, getToken } from "@/services/api";
import type { AuthUser } from "@/types/api";
import type NavbarProps from "@/types/NavbarProps";
import icon from "../../public/system-icon.png";

function Navbar({ profile, theme, toggleTheme }: NavbarProps) {
    const location = useLocation();
    const navigate = useNavigate();
    const menuRef = useRef<HTMLDivElement>(null);

    const [isLoggedIn, setIsLoggedIn] = useState<boolean>(() =>
        Boolean(getToken())
    );
    const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const [isLoggingOut, setIsLoggingOut] = useState(false);

    useEffect(() => {
        if (!getToken()) {
            setIsLoggedIn(false);
            setCurrentUser(null);
            return;
        }

        const controller = new AbortController();
        setIsLoggedIn(true);

        authApi
            .me(controller.signal)
            .then((user) => {
                setCurrentUser(user);
            })
            .catch((err) => {
                if (err instanceof DOMException && err.name === "AbortError") {
                    return;
                }
                if (err instanceof ApiError && err.status === 401) {
                    setIsLoggedIn(false);
                    setCurrentUser(null);
                }
            });

        return () => controller.abort();
    }, [location.pathname]);

    useEffect(() => {
        if (!menuOpen) return;

        function handleClickOutside(event: MouseEvent) {
            if (
                menuRef.current &&
                !menuRef.current.contains(event.target as Node)
            ) {
                setMenuOpen(false);
            }
        }

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") {
                setMenuOpen(false);
            }
        }

        document.addEventListener("mousedown", handleClickOutside);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [menuOpen]);

    async function handleLogout() {
        if (isLoggingOut) return;
        setIsLoggingOut(true);
        try {
            await authApi.logout();
        } catch {
            // Token is already cleared in authApi.logout()'s finally block
        } finally {
            setIsLoggingOut(false);
            setMenuOpen(false);
            setIsLoggedIn(false);
            setCurrentUser(null);
            if (location.pathname !== "/") {
                navigate("/");
            }
        }
    }

    const displayName = currentUser?.username ?? profile.userName;
    const displayRole = currentUser?.role ?? profile.role;

    return (
        <nav className="navbar">
            <div className="navbar-inner">
                <Link to="/" className="navbar-brand">
                    <img src={icon} alt="" className="navbar-icon" />
                    OmniLink
                </Link>

                <div className="navbar-actions">
                    <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={toggleTheme}
                        aria-label={
                            theme === "light"
                                ? "Switch to dark mode"
                                : "Switch to light mode"
                        }
                    >
                        {theme === "light" ? <CiDark /> : <CiLight />}
                    </button>

                    {isLoggedIn ? (
                        <>
                            <Link to="/dashboard" className="btn btn-primary btn-sm">
                                Dashboard
                            </Link>
                            <div className="navbar-menu" ref={menuRef}>
                                <button
                                    type="button"
                                    className="navbar-avatar-btn"
                                    onClick={() => setMenuOpen((prev) => !prev)}
                                    aria-haspopup="menu"
                                    aria-expanded={menuOpen}
                                    aria-label="Account menu"
                                >
                                    <img
                                        src={profile.avatar}
                                        alt={displayName}
                                        className="navbar-avatar"
                                    />
                                </button>

                                {menuOpen && (
                                    <div className="navbar-dropdown" role="menu">
                                        <div className="navbar-dropdown-header">
                                            <p className="navbar-dropdown-name">
                                                {displayName}
                                            </p>
                                            <p className="navbar-dropdown-role">
                                                {displayRole}
                                            </p>
                                        </div>
                                        <Link
                                            to="/dashboard"
                                            role="menuitem"
                                            className="navbar-dropdown-item"
                                            onClick={() => setMenuOpen(false)}
                                        >
                                            Dashboard
                                        </Link>
                                        <button
                                            type="button"
                                            role="menuitem"
                                            className="navbar-dropdown-item is-danger"
                                            onClick={handleLogout}
                                            disabled={isLoggingOut}
                                        >
                                            {isLoggingOut
                                                ? "Signing out..."
                                                : "Sign out"}
                                        </button>
                                    </div>
                                )}
                            </div>
                        </>
                    ) : (
                        <>
                            <Link to="/login" className="btn btn-primary">
                                Sign In
                            </Link>
                            <Link to="/register" className="btn btn-secondary">
                                Sign Up
                            </Link>
                        </>
                    )}
                </div>
            </div>
        </nav>
    );
}

export default Navbar;
