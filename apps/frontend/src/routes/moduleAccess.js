const rolesByRoute = {
  '/caja': ['admin', 'gerente', 'cajero'],
  '/rrhh': ['admin', 'rrhh'],
};

export function canAccessModule(route, user) {
  const roles = rolesByRoute[route];
  return !roles || roles.includes(String(user?.role ?? user?.rol ?? '').toLowerCase());
}
