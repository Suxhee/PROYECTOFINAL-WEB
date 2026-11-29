# Frontend — Restaurante Orígenes SV

SPA con React 19, Vite, Reactstrap, Bootstrap y React Router.

## Requisitos y ejecución

Usa Node.js 20.19+ o 22.12+ y npm. Desde la raíz del monorepo:

```sh
npm run dev
```

El comando raíz inicia el frontend y el backend en paralelo. El frontend queda
en `http://127.0.0.1:5173` y Vite reenvía `/api` al backend. `npm run build`
genera `apps/frontend/dist/`; `npm run preview --workspace=origenes-sv-frontend`
permite previsualizar ese build.

## Variables de entorno

| Variable | Descripción | Valor inicial |
|---|---|---|
| `VITE_API_URL` | Prefijo del API consumido por el navegador | `/api` |
| `VITE_USE_MOCK` | Habilita datos de demostración en módulos que los implementen | `true` |

Las variables `VITE_*` se publican en el bundle del navegador: no guardar
secretos en ellas. Los mocks de cada módulo se muestran solo si
`VITE_USE_MOCK=true`.

En Caja y RRHH, `VITE_USE_MOCK=false` activa las peticiones HTTP mediante
`src/api/`. Los errores HTTP no activan automáticamente los mocks.

## Probar Caja y RRHH sin backend

Desde la raíz, después de `npm install` y de copiar `apps/frontend/.env.example`
a `apps/frontend/.env`, ejecutar:

```sh
npm run dev --workspace=origenes-sv-frontend
npm test --workspace=origenes-sv-frontend
```

Las pruebas automatizadas pueden ejecutarse en otra terminal sin iniciar el
servidor de desarrollo.

Mantener `VITE_USE_MOCK=true` para el modo de demostración. El modo real requiere
que el backend implemente los endpoints del contrato.

## Documentación

- [Manual de Caja](docs/manuales/caja.md)
- [Manual de RRHH](docs/manuales/rrhh.md)
- [Documentación de API](docs/api.md)
