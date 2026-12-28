import { Link } from "react-router-dom";
import { formatBytes, formatDateTime, formatDuration } from "@shared/lib";
import { EmptyState, Spinner } from "@shared/ui";
import { useMeQuery } from "@entities/user";
import { TimeOfDayBadge, TracingStatusBadge } from "@entities/video";
import { SidebarNav } from "@widgets/sidebar-nav";

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "П";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function ProfilePage() {
  const { data: me, isLoading, isError } = useMeQuery();

  return (
    <div className="va-shell">
      <SidebarNav hideBrand />

      <main className="va-profile-page">
        <div className="va-profile-container">
          <header className="va-page-header">
            <div>
              <h1 className="va-page-title">Профиль пользователя</h1>
              <p className="va-page-subtitle">
                Личные данные и история последних загрузок видео
              </p>
            </div>
          </header>

          {isLoading ? (
            <div className="va-page-center-loader">
              <Spinner size={28} />
            </div>
          ) : isError || !me ? (
            <EmptyState
              title="Не удалось загрузить профиль"
              description="Попробуйте обновить страницу позже."
            />
          ) : (
            <>
              <section className="va-profile-card" aria-label="Информация о пользователе">
                <div className="va-profile-identity">
                  <div className="va-profile-avatar" aria-hidden="true">
                    {getInitials(me.full_name)}
                  </div>
                  <div>
                    <h2 className="va-profile-name">{me.full_name}</h2>
                    <p className="va-profile-short-name">{me.short_name}</p>
                  </div>
                </div>

                <dl className="va-profile-grid">
                  <div className="va-profile-field">
                    <dt>Email</dt>
                    <dd>{me.email}</dd>
                  </div>
                  <div className="va-profile-field">
                    <dt>Краткое имя</dt>
                    <dd>{me.short_name}</dd>
                  </div>
                  <div className="va-profile-field">
                    <dt>Организация</dt>
                    <dd>{me.organization || "Не указана"}</dd>
                  </div>
                  <div className="va-profile-field">
                    <dt>Дата регистрации</dt>
                    <dd>{formatDateTime(me.created_at)}</dd>
                  </div>
                </dl>
              </section>

              <section className="va-profile-section" aria-labelledby="recent-uploads-title">
                <div className="va-profile-section-header">
                  <h2 id="recent-uploads-title" className="va-section-title">
                    Последние загрузки
                  </h2>
                  <span className="va-page-subtitle">
                    Показано последних записей: {me.recent_videos.length}
                  </span>
                </div>

                {me.recent_videos.length === 0 ? (
                  <div className="va-table-wrap">
                    <EmptyState
                      title="Загрузок пока нет"
                      description="Выберите камеру на карте и загрузите первое видео."
                      action={
                        <Link to="/" className="va-btn va-btn--primary va-btn--sm">
                          Перейти к карте
                        </Link>
                      }
                    />
                  </div>
                ) : (
                  <div className="va-table-wrap">
                    <table className="va-table">
                      <thead>
                        <tr>
                          <th>ID</th>
                          <th>Видео</th>
                          <th>Камера</th>
                          <th>Статус трасс</th>
                          <th>Время суток</th>
                          <th>Длительность</th>
                          <th>Расчёты</th>
                          <th>Размер</th>
                          <th>Дата загрузки</th>
                        </tr>
                      </thead>
                      <tbody>
                        {me.recent_videos.map((video) => (
                          <tr key={video.id}>
                            <td>#{video.id}</td>
                            <td title={video.name}>{video.name}</td>
                            <td>
                              <Link to={`/cameras/${video.camera.id}`}>
                                #{video.camera.camera_id} — {video.camera.camera_name}
                              </Link>
                            </td>
                            <td>
                              <TracingStatusBadge status={video.tracing_status} />
                            </td>
                            <td>
                              <TimeOfDayBadge timeOfDay={video.time_of_day} />
                            </td>
                            <td>{formatDuration(video.duration_sec)}</td>
                            <td>{video.counter}</td>
                            <td>{formatBytes(video.size_bytes)}</td>
                            <td>{formatDateTime(video.uploaded_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
