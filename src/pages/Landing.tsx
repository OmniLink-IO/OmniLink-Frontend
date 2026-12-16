import { useEffect, useState } from "react";
import { Link } from "react-router";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import default_avatar from "@/assets/default_avatar.png";
import { ApiError, authApi, getToken } from "@/services/api";
import type { ProfileProps } from "@/types/ProfileProps";

const defaultProfile: ProfileProps = {
    avatar: default_avatar,
    userName: "User",
    role: "Member",
};

const THEME_STORAGE_KEY = "omnilink_theme";

function Landing() {
    const [theme, setTheme] = useState<"light" | "dark">(() => {
        const saved = localStorage.getItem(THEME_STORAGE_KEY);
        return saved === "dark" ? "dark" : "light";
    });
    const [isLoggedIn, setIsLoggedIn] = useState<boolean>(() =>
        Boolean(getToken())
    );

    useEffect(() => {
        if (!getToken()) {
            setIsLoggedIn(false);
            return;
        }
        const controller = new AbortController();
        authApi
            .me(controller.signal)
            .then(() => setIsLoggedIn(true))
            .catch((err) => {
                if (err instanceof DOMException && err.name === "AbortError") {
                    return;
                }
                if (err instanceof ApiError && err.status === 401) {
                    setIsLoggedIn(false);
                }
            });
        return () => controller.abort();
    }, []);

    function toggleTheme() {
        setTheme((prev) => {
            const next = prev === "light" ? "dark" : "light";
            localStorage.setItem(THEME_STORAGE_KEY, next);
            return next;
        });
    }

    return (
        <div className="theme-bg" data-theme={theme}>
            <div className="theme-overlay landing-shell">
                <Navbar
                    profile={defaultProfile}
                    theme={theme}
                    toggleTheme={toggleTheme}
                />

                <main className="landing-main">
                    <section
                        className="landing-hero"
                        aria-labelledby="landing-heading"
                    >
                        <h1 id="landing-heading" className="landing-title">
                            OmniLink
                        </h1>
                        <p className="landing-intro">
                            Provides features for uploading and managing files, and allows you to share files with others.
                        </p>
                        <div className="landing-actions">
                            {isLoggedIn ? (
                                <Link to="/dashboard" className="btn btn-primary">
                                    Open Dashboard
                                </Link>
                            ) : (
                                <>
                                    <Link to="/login" className="btn btn-primary">
                                        Sign In
                                    </Link>
                                    <Link
                                        to="/register"
                                        className="btn btn-secondary"
                                    >
                                        Create Account
                                    </Link>
                                </>
                            )}
                        </div>
                    </section>
                </main>

                <Footer />
            </div>
        </div>
    );
}

export default Landing;
