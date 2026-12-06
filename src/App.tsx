import { useState } from "react"
import Sidebar from "@/components/Sidebar";
import default_avatar from "@/assets/default_avatar.png"
import type { ProfileProps } from "@/types/ProfileProps";
import Footer from "@/components/Footer";

function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light')

  const [profile, setProfile] = useState<ProfileProps>({
    avatar: default_avatar,
    userName: "User",
    role: "Member"
  });
  const [avatar, setAvatar] = useState<string>(default_avatar)

  function toggleTheme() {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
  }

  return (
    <div className="theme-bg" data-theme={theme}>
      <div className="theme-overlay">
        {/* <Navbar avatar={avatar} theme={theme} toggleTheme={toggleTheme} /> */}
        <Sidebar profile={profile} />
      </div>
      <Footer />
    </div>
  )
}

export default App
