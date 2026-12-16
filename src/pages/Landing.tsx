import { useEffect, useState } from "react";
import { Link } from "react-router";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import default_avatar from "@/assets/default_avatar.png";
import { useTheme } from "@/context/ThemeContext";
import { ApiError, authApi, getToken } from "@/services/api";
import type { ProfileProps } from "@/types/ProfileProps";

const defaultProfile: ProfileProps = {
    avatar: default_avatar,
    userName: "User",
    role: "Member",
};

function Landing() {
    const { theme, toggleTheme } = useTheme();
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
