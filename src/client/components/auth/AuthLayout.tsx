import type { ReactNode } from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "../../context/ThemeContext";
import { BrandMark, IconButton } from "../ui";
import "./AuthLayout.scss";

interface AuthLayoutProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="auth-layout">
      <div className="auth-layout__backdrop" aria-hidden="true" />
      <div className="auth-layout__theme">
        <IconButton
          size="md"
          label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          icon={theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          onClick={toggleTheme}
        />
      </div>

      <main className="auth-layout__card">
        <div className="auth-layout__brand">
          <BrandMark size={38} />
          <div className="auth-layout__heading">
            <h1 className="auth-layout__title">{title}</h1>
            {subtitle && <p className="auth-layout__subtitle">{subtitle}</p>}
          </div>
        </div>
        {children}
      </main>
    </div>
  );
}
