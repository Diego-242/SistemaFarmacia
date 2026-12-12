import { open } from "node:fs/promises";

// En Windows, Prisma puede fallar al crear la base de datos desde cero.
// Abrir en modo de anexado crea el archivo sin truncar una base existente.
const archivo = await open(new URL("./dev.db", import.meta.url), "a");
await archivo.close();
