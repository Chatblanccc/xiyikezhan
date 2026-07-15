import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useSession } from '../providers/SessionProvider';

export function RequireSession(): JSX.Element {
  const { session } = useSession();
  const location = useLocation();

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}
