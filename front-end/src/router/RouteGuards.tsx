import { useEffect, useState, type ReactNode } from "react";
import { useDispatch } from "react-redux";
import { Navigate, useLocation } from "react-router-dom";
import Forbidden403 from "../components/layout/Forbidden403";
import HomePage from "../features/home/pages";
import { setUser } from "../store/slices/auth.slice";
import type { User } from "../types/auth.interface";
import { privateApi } from "../utils/axiosInstance";

type Role = "ADMIN" | "TEACHER" | "STUDENT";
const homePath = { ADMIN: "/admin", TEACHER: "/teacher", STUDENT: "/" };
const hasToken = () => Boolean(localStorage.getItem("accessToken") || localStorage.getItem("token"));

interface SessionProps {
  guest: ReactNode;
  children: (role: Role) => ReactNode;
}

// Trình duyệt chỉ lưu gợi ý về phiên. Vai trò do API xác nhận trước khi mở cổng nội bộ.
function Session({ guest, children }: SessionProps) {
  const dispatch = useDispatch();
  const [role, setRole] = useState<Role | "error" | null>(null);

  useEffect(() => {
    if (!hasToken()) return;
    const controller = new AbortController();
    privateApi.get<User>("/auth/me", { signal: controller.signal, timeout: 10000 })
      .then(({ data }) => {
        if (controller.signal.aborted || !hasToken()) return;
        const current = data.role === "USER" ? "STUDENT" : data.role;
        if (!data.id || (current !== "ADMIN" && current !== "TEACHER" && current !== "STUDENT")) {
          setRole("error");
          return;
        }
        dispatch(setUser({ ...data, role: current }));
        setRole(current);
      })
      .catch(() => {
        if (!controller.signal.aborted) setRole("error");
      });
    return () => controller.abort();
  }, [dispatch]);

  if (!hasToken()) return guest;
  if (role === null) return <p className="p-8 text-center" role="status">Đang xác nhận phiên đăng nhập…</p>;
  if (role === "error") {
    return (
      <div className="space-y-3 p-8 text-center" role="alert">
        <p>Không xác nhận được phiên đăng nhập. Vui lòng kiểm tra kết nối.</p>
        <button className="font-semibold underline" onClick={() => window.location.reload()}>Thử lại</button>
      </div>
    );
  }
  return children(role);
}

interface PrivateRouteProps {
  children: ReactNode;
  allowedRoles?: readonly Role[];
}

export function PrivateRoute({ children, allowedRoles }: PrivateRouteProps) {
  const { pathname, search } = useLocation();
  const params = new URLSearchParams({ redirect: pathname + search });
  return (
    <Session guest={<Navigate to={`/login?${params}`} replace />}>
      {(role) => allowedRoles && !allowedRoles.includes(role)
        ? <Forbidden403 currentRole={role} />
        : children}
    </Session>
  );
}

export function PublicOnlyRoute({ children }: { children: ReactNode }) {
  return (
    <Session guest={children}>
      {(role) => <Navigate to={homePath[role]} replace />}
    </Session>
  );
}

export function HomeRoute() {
  return (
    <Session guest={<HomePage />}>
      {(role) => role === "STUDENT" ? <HomePage /> : <Navigate to={homePath[role]} replace />}
    </Session>
  );
}
