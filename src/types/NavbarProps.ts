import type { ProfileProps } from "./ProfileProps";

export default interface NavbarProps {
    profile: ProfileProps;
    theme: 'light' | 'dark';
    toggleTheme: () => void;
}