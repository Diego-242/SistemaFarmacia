import prisma from "../db.js";

const productos = [
  { codigo: "DEMO-01", nombre: "Gasas estériles", precio: 1.2, stock: 24 },
  { codigo: "DEMO-02", nombre: "Vendas elásticas", precio: 2.5, stock: 4 },
  { codigo: "DEMO-03", nombre: "Suero fisiológico", precio: 1.8, stock: 18 },
];

try {
  await prisma.$transaction(async (tx) => {
    const nombre = "Material de demostración";
    const tipo = await tx.tipoProducto.findFirst({ where: { nombre } })
      ?? await tx.tipoProducto.create({ data: { nombre, es_perecible: false } });
    await tx.cliente.upsert({
      where: { cedula: "DEMO-CLIENTE" },
      update: {},
      create: {
        cedula: "DEMO-CLIENTE", nombre: "Cliente ficticio",
        direccion: "Dirección de ejemplo", telefono: "0000000000", plan: "BASICO", puntos: 15,
      },
    });

    for (const { codigo, nombre: nombreProducto, precio, stock } of productos) {
      const existente = await tx.producto.findUnique({ where: { codigo } });
      if (existente) {
        continue;
      }
      await tx.producto.create({
        data: {
          codigo, nombre: nombreProducto, tipo_id: tipo.id, umbral_minimo: 5,
          lotes: { create: { numero_lote: codigo, precio_venta: precio, stock_almacen: stock } },
        },
      });
    }
  });
  console.log("Datos ficticios de FarmaSys disponibles.");
} finally {
  await prisma.$disconnect();
}
