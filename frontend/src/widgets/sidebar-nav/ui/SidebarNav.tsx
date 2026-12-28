import { NavLink, useLocation } from "react-router-dom";
import { LogoutButton } from "@features/auth-logout";
import { cn } from "@shared/lib";
import { Icon } from "@shared/ui";
import "./sidebar-nav.css";

export interface SidebarNavProps {
  onLoggedOut?: () => void;
  hideBrand?: boolean;
}

export function SidebarNav({ onLoggedOut, hideBrand = false }: SidebarNavProps) {
  const location = useLocation();
  const isVideosActive =
    location.pathname.startsWith("/videos") ||
    location.pathname.startsWith("/cameras");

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
          <Icon name="mapTrifold" size={24} className="va-sidebar-nav-icon" />
        </NavLink>

        <NavLink
          to="/videos"
          title="Видео"
          aria-label="Видео"
          className={({ isActive }) =>
            cn("va-sidebar-nav-link", (isActive || isVideosActive) && "is-active")
          }
        >
          <Icon name="video" size={24} className="va-sidebar-nav-icon" />
        </NavLink>
      </div>

      <div className="va-sidebar-nav-group va-sidebar-nav-actions">
        <NavLink
          to="/profile"
          title="Профиль"
          aria-label="Профиль"
          className={({ isActive }) =>
            cn("va-sidebar-nav-action", isActive && "is-active")
          }
        >
          <Icon name="user" size={18} />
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
