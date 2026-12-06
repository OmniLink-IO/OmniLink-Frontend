import type NavbarProps from "@/types/NavbarProps"
import { CiLight } from "react-icons/ci";
import { CiDark } from "react-icons/ci";
import { Link } from "react-router";
import icon from '../../public/system-icon.png';

function Navbar({ profile, theme, toggleTheme }: NavbarProps) {

    return (
        <nav className="navbar">
            <div className="navbar-inner">
                <a href="/" className="navbar-brand">
                    <img src={icon} className="navbar-icon" />
                    OmniLink
                </a>

                <div className="navbar-actions">
                    <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={toggleTheme}
                    >
                        {theme === 'light' ? <CiDark /> : <CiLight />}
                    </button>
                    <Link to="/login" className="btn btn-primary">Sign In</Link>
                    <Link to="/login" className="btn btn-secondary">Sign Up</Link>
                </div>
            </div>
        </nav >
    );
}

export default Navbar;