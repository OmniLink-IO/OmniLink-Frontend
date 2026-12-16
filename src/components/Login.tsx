import { useState, type SyntheticEvent } from "react";
import { Link, useNavigate } from "react-router";
import { CiDark, CiLight } from "react-icons/ci";
import { ApiError, authApi } from "@/services/api";

function Login() {
    const navigate = useNavigate();
    const [theme, setTheme] = useState<"light" | "dark">("light");
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [rememberMe, setRememberMe] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    function toggleTheme() {
        setTheme((prev) => (prev === "light" ? "dark" : "light"));
    }

    function handleBack() {
        if (window.history.length > 1) {
            navigate(-1);
        } else {
            navigate("/");
        }
    }

    async function handleSubmit(e: SyntheticEvent<HTMLFormElement>) {
        e.preventDefault();
        if (isSubmitting) return;

        setErrorMessage(null);
        setIsSubmitting(true);

        try {
            await authApi.login(
                { username: username.trim(), password },
                rememberMe
            );
            navigate("/dashboard");
        } catch (err) {
            if (err instanceof ApiError) {
                if (err.status === 401) {
                    setErrorMessage("Invalid username or password.");
                } else if (err.status === 403) {
                    setErrorMessage(
                        "Too many failed attempts. Please wait 15 minutes and try again."
                    );
                } else if (err.status === 502) {
                    setErrorMessage(
                        "Backend service is temporarily unavailable."
                    );
                } else {
                    setErrorMessage(err.message);
                }
            } else {
                setErrorMessage("Unable to sign in. Please try again.");
            }
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <div className="theme-bg" data-theme={theme}>
            <div className="theme-overlay login-page">
                <div className="login-backdrop" aria-hidden="true" />

                <section
                    className="login-panel glass-card"
                    aria-label="Sign in"
                >
                    <div className="login-topbar">
                        <button
                            type="button"
                            className="login-back-link"
                            onClick={handleBack}
                        >
                            <svg
                                width="15"
                                height="15"
                                viewBox="0 0 16 16"
                                fill="none"
                                aria-hidden="true"
                            >
                                <path
                                    d="M10 3.5L5.5 8L10 12.5"
                                    stroke="currentColor"
                                    strokeWidth="1.5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                />
                            </svg>
                            <span>Back</span>
                        </button>

                        <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={toggleTheme}
                            aria-label={
                                theme === "light"
                                    ? "Switch to dark mode"
                                    : "Switch to light mode"
                            }
                        >
                            {theme === "light" ? (
                                <CiDark size={18} />
                            ) : (
                                <CiLight size={18} />
                            )}
                        </button>
                    </div>

                    <main className="login-form-wrap">
                        <div className="login-header">
                            <h1 className="login-title">Sign in</h1>
                            <p className="login-subtitle">
                                Enter your account details to access your files.
                            </p>
                        </div>

                        <form className="login-form" onSubmit={handleSubmit}>
                            <div className="login-field">
                                <label
                                    htmlFor="login-username"
                                    className="login-label"
                                >
                                    Username
                                </label>
                                <input
                                    id="login-username"
                                    name="username"
                                    type="text"
                                    className="input-field"
                                    placeholder="Enter your username"
                                    autoComplete="username"
                                    required
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                />
                            </div>

                            <div className="login-field">
                                <label
                                    htmlFor="login-password"
                                    className="login-label"
                                >
                                    Password
                                </label>
                                <div className="login-password-wrap">
                                    <input
                                        id="login-password"
                                        name="password"
                                        type={showPassword ? "text" : "password"}
                                        className="input-field login-password-input"
                                        placeholder="Enter your password"
                                        autoComplete="current-password"
                                        required
                                        value={password}
                                        onChange={(e) =>
                                            setPassword(e.target.value)
                                        }
                                    />
                                    <button
                                        type="button"
                                        className="login-password-toggle"
                                        onClick={() =>
                                            setShowPassword((prev) => !prev)
                                        }
                                        aria-label={
                                            showPassword
                                                ? "Hide password"
                                                : "Show password"
                                        }
                                    >
                                        {showPassword ? "Hide" : "Show"}
                                    </button>
                                </div>
                            </div>

                            <div className="login-options">
                                <label className="login-checkbox">
                                    <input
                                        type="checkbox"
                                        checked={rememberMe}
                                        onChange={(e) =>
                                            setRememberMe(e.target.checked)
                                        }
                                    />
                                    <span>Remember me</span>
                                </label>
                                <a href="#forgot-password" className="login-link">
                                    Forgot password?
                                </a>
                            </div>

                            {errorMessage && (
                                <p className="login-error" role="alert">
                                    {errorMessage}
                                </p>
                            )}

                            <button
                                type="submit"
                                className="btn btn-primary login-submit"
                                disabled={isSubmitting}
                            >
                                {isSubmitting ? "Signing in..." : "Sign in"}
                            </button>
                        </form>

                        <p className="login-footer-note">
                            New here?{" "}
                            <Link to="/register" className="login-link">
                                Create an account
                            </Link>
                        </p>
                    </main>
                </section>
            </div>
        </div>
    );
}

export default Login;
