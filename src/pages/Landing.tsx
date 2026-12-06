import { useState } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import default_avatar from "@/assets/default_avatar.png";
import type { ProfileProps } from "@/types/ProfileProps";

const defaultProfile: ProfileProps = {
    avatar: default_avatar,
    userName: "User",
    role: "Member",
};


function Landing() {
    const [theme, setTheme] = useState<"light" | "dark">("light");

    function toggleTheme() {
        setTheme((prev) => (prev === "light" ? "dark" : "light"));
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
                            OmniDrop
                        </h1>
                        <p className="landing-intro">
                            Provides features for uploading and managing files, and allows you to share files with others.
                        </p>
                    </section>
                </main>

                <Footer />
            </div>
        </div>
    );
}

export default Landing;