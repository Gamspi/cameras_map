import { NavLink } from "react-router-dom";
import { LogoutButton } from "@features/auth-logout";
import { cn } from "@shared/lib";
import { Icon } from "@shared/ui";
import "./sidebar-nav.css";

export interface SidebarNavProps {
  onLoggedOut?: () => void;
  hideBrand?: boolean;
}

export function SidebarNav({ onLoggedOut, hideBrand = false }: SidebarNavProps) {
  return (
    <nav className="va-sidebar-nav" aria-label="Основная навигация">
      <div className="va-sidebar-nav-group">
        {!hideBrand && (
          <div className="va-sidebar-nav-brand" aria-hidden="true" title="Видеоаналитика">
            ВА
          </div>
        )}

        <NavLink
          to="/"
          end
          title="Карта"
          aria-label="Карта"
          className={({ isActive }) =>
            cn("va-sidebar-nav-link", isActive && "is-active")
          }
        >
          <Icon name="mapTrifold" size={20} className="va-sidebar-nav-icon" />
        </NavLink>

        <NavLink
          to="/videos"
          title="Видео"
          aria-label="Видео"
          className={({ isActive }) =>
            cn("va-sidebar-nav-link", isActive && "is-active")
          }
        >
          <Icon name="video" size={20} className="va-sidebar-nav-icon" />
        </NavLink>
      </div>

      <div className="va-sidebar-nav-group">
        <div className="va-sidebar-nav-divider" role="separator" />

        <NavLink
          to="/profile"
          title="Профиль"
          aria-label="Профиль"
          className={({ isActive }) =>
            cn("va-sidebar-nav-link", isActive && "is-active")
          }
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <circle cx="12" cy="8.25" r="3.75" stroke="currentColor" strokeWidth="1.8" />
            <path
              d="M5 19.25C5 15.9363 8.13401 13.25 12 13.25C15.866 13.25 19 15.9363 19 19.25"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </NavLink>

        <LogoutButton
          variant="icon"
          title="Выйти из аккаунта"
          className="va-sidebar-nav-logout"
          onLoggedOut={onLoggedOut}
        />
      </div>
    </nav>
  );
}
