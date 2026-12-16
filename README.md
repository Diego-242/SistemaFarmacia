# FarmaSys

Prototipo web de gestión de una farmacia. Agrupa el catálogo, inventario por lotes, compras, pedidos, clientes y ventas. El inventario distingue el stock de bodega del stock disponible para vender en almacén.

## Qué resuelve

- **Ventas consistentes:** la factura y el descuento de existencias se confirman en una misma transacción. Si no alcanza el stock de almacén, la venta se rechaza.
- **Inventario por lotes:** cada lote guarda su caducidad, precio y existencias en bodega y almacén.
- **Puntos de fidelidad:** el canje valida que el cliente tenga plan y saldo suficiente.
- **Historial conservado:** clientes, productos y proveedores usan borrado lógico.

| Componente | Tecnología | Carpeta |
| --- | --- | --- |
| Interfaz web | Astro, Tailwind CSS, adaptador Node | `frontend/` |
| API REST | Express y Prisma | `backend/` |
| Datos | SQLite | `backend/prisma/` |

## Ejecutar en local

Requiere Node.js 22.12 o posterior y pnpm 12. Abre dos terminales en la raíz del repositorio.

En la primera terminal, instala y arranca la API:

```sh
cd backend
pnpm install --frozen-lockfile
pnpm run db:setup
pnpm run demo:seed
pnpm start
```

`db:setup` genera Prisma Client y prepara la base SQLite local en `backend/prisma/dev.db`. Ejecuta `demo:seed` en una base de prueba para agregar artículos y un cliente ficticios. Puedes repetir la carga sin duplicar esos registros.

En la segunda terminal, arranca la interfaz:

```sh
cd frontend
pnpm install --frozen-lockfile
pnpm dev
```

Abre [la interfaz local](http://localhost:4321). En desarrollo usa la API en `http://localhost:3000`. Si la API se ejecuta en otra dirección, configura `PUBLIC_API_URL` antes de iniciar o compilar la interfaz. Para usar un archivo `.env` en el backend, cópialo de `.env.example` y arranca con `node --env-file=.env index.js`.

## Recorrido de prueba

1. Abre **Inventario** y comprueba los tres lotes ficticios. El catálogo incluye un producto con stock bajo.
2. Ve a **Punto de venta**, selecciona el cliente ficticio y registra una venta.
3. Vuelve a **Inventario** y revisa el stock de almacén. La venta y el descuento de existencias se confirman juntos.

## Despliegue

La interfaz usa renderizado en servidor. Compílala con `pnpm build` y arráncala con `pnpm start` en su carpeta. La API se ejecuta como un servicio Node independiente. Monta almacenamiento persistente para SQLite si necesitas conservar el inventario entre reinicios, o utiliza una base administrada después de adaptar la capa de datos.

El prototipo funciona en un entorno de demostración con datos ficticios. Para un entorno que maneje datos reales harían falta autenticación, permisos y copias de seguridad.
