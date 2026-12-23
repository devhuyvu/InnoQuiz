import type { ComponentProps } from "react";
import { PrivateRoute } from "../../router/RouteGuards";

type RoleRouteProps = Required<ComponentProps<typeof PrivateRoute>>;

export function RoleRoute(props: RoleRouteProps) {
  return <PrivateRoute {...props} />;
}

export default RoleRoute;
