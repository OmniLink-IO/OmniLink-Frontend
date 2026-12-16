import { useState, type SyntheticEvent } from "react";
import { Link, useNavigate } from "react-router";
import { CiDark, CiLight } from "react-icons/ci";
import { ApiError, authApi } from "@/services/api";

const USERNAME_PATTERN = /^[A-Za-z0-9_.-]{3,64}$/;

function Register() {
    const navigate = useNavigate();
    const [theme, setTheme] = useState<"light" | "dark">("light");
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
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

        const trimmedUsername = username.trim();
        if (!USERNAME_PATTERN.test(trimmedUsername)) {
            setErrorMessage(
                "Username must be 3–64 characters using only letters, numbers, _, ., or -."
            );
            return;
        }

        const passwordBytes = new TextEncoder().encode(password).length;
        if (passwordBytes < 8 || passwordBytes > 72) {
            setErrorMessage("Password must be between 8 and 72 bytes.");
            return;
        }

        if (password !== confirmPassword) {
            setErrorMessage("Passwords do not match.");
            return;
        }

        setErrorMessage(null);
        setIsSubmitting(true);

        try {
            await authApi.register({
                username: trimmedUsername,
                password,
            });

            try {
                await authApi.login(
                    { username: trimmedUsername, password },
                    true
                );
                navigate("/dashboard");
            } catch {
                navigate("/login");
            }
        } catch (err) {
            if (err instanceof ApiError) {
                if (err.status === 409) {
                    setErrorMessage("This username is already taken.");
                } else if (err.status === 400) {
                    setErrorMessage(
                        err.message || "Invalid username or password format."
                    );
                } else if (err.status === 502) {
                    setErrorMessage(
                        "Backend service is temporarily unavailable."
                    );
                } else {
                    setErrorMessage(err.message);
                }
            } else {
                setErrorMessage("Unable to create account. Please try again.");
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
                    aria-label="Create an account"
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
                            <h1 className="login-title">Create account</h1>
                            <p className="login-subtitle">
                                Set up your OmniLink account with 5 GB of storage.
                            </p>
                        </div>

                        <form className="login-form" onSubmit={handleSubmit}>
                            <div className="login-field">
                                <label
                                    htmlFor="register-username"
                                    className="login-label"
                                >
                                    Username
                                </label>
                                <input
                                    id="register-username"
                                    name="username"
                                    type="text"
                                    className="input-field"
                                    placeholder="Choose a username"
                                    autoComplete="username"
                                    minLength={3}
                                    maxLength={64}
                                    required
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                />
                                <p className="login-hint">
                                    3–64 characters: letters, numbers, _, ., or -
                                </p>
                            </div>

                            <div className="login-field">
                                <label
                                    htmlFor="register-password"
                                    className="login-label"
                                >
                                    Password
                                </label>
                                <div className="login-password-wrap">
                                    <input
                                        id="register-password"
                                        name="password"
                                        type={showPassword ? "text" : "password"}
                                        className="input-field login-password-input"
                                        placeholder="Create a password"
                                        autoComplete="new-password"
                                        minLength={8}
                                        maxLength={72}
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
                                <p className="login-hint">
                                    At least 8 characters (max 72 bytes)
                                </p>
                            </div>

                            <div className="login-field">
                                <label
                                    htmlFor="register-confirm-password"
                                    className="login-label"
                                >
                                    Confirm password
                                </label>
                                <div className="login-password-wrap">
                                    <input
                                        id="register-confirm-password"
                                        name="confirmPassword"
                                        type={
                                            showConfirmPassword
                                                ? "text"
                                                : "password"
                                        }
                                        className="input-field login-password-input"
                                        placeholder="Re-enter your password"
                                        autoComplete="new-password"
                                        required
                                        value={confirmPassword}
                                        onChange={(e) =>
                                            setConfirmPassword(e.target.value)
                                        }
                                    />
                                    <button
                                        type="button"
                                        className="login-password-toggle"
                                        onClick={() =>
                                            setShowConfirmPassword(
                                                (prev) => !prev
                                            )
                                        }
                                        aria-label={
                                            showConfirmPassword
                                                ? "Hide confirm password"
                                                : "Show confirm password"
                                        }
                                    >
                                        {showConfirmPassword ? "Hide" : "Show"}
                                    </button>
                                </div>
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
                                {isSubmitting
                                    ? "Creating account..."
                                    : "Create account"}
                            </button>
                        </form>

                        <p className="login-footer-note">
                            Already have an account?{" "}
                            <Link to="/login" className="login-link">
                                Sign in
                            </Link>
                        </p>
                    </main>
                </section>
            </div>
        </div>
    );
}

export default Register;
