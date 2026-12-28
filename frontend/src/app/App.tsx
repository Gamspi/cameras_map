import { AuthProvider, LiveEventsProvider, QueryProvider } from "./providers";
import { AppRouter } from "./router";

export function App() {
  return (
    <QueryProvider>
      <AuthProvider>
        <LiveEventsProvider>
          <AppRouter />
        </LiveEventsProvider>
      </AuthProvider>
    </QueryProvider>
  );
}
