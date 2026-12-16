import { Router } from "express";
import prisma from "../db.js";

const router = Router();

class ErrorDeVenta extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function enteroPrisma(valor, minimo) {
  return Number.isInteger(valor) && valor >= minimo && valor <= 2_147_483_647;
}

// Endpoint POST: Generar una nueva venta
router.post("/", async (req, res) => {
  const { cliente_cedula, articulos, puntos_a_usar: puntosAUsar = 0 } = req.body ?? {};
  if (typeof cliente_cedula !== "string" || !cliente_cedula
      || !Array.isArray(articulos) || articulos.length === 0 || !enteroPrisma(puntosAUsar, 0)) {
    return res.status(400).json({ error: "Indica el cliente, los artículos y una cantidad válida de puntos." });
  }

  const cantidadesPorLote = new Map();
  for (const articulo of articulos) {
    if (!enteroPrisma(articulo?.lote_id, 1) || !enteroPrisma(articulo?.cantidad, 1)) {
      return res.status(400).json({ error: "Cada artículo debe indicar un lote y una cantidad entera positiva." });
    }
    const cantidadTotal = (cantidadesPorLote.get(articulo.lote_id) ?? 0) + articulo.cantidad;
    if (!enteroPrisma(cantidadTotal, 1)) {
      return res.status(400).json({ error: "La cantidad total del lote supera el límite admitido." });
    }
    cantidadesPorLote.set(articulo.lote_id, cantidadTotal);
  }

  try {
    let subtotal = 0;
    const detallesParaGuardar = [];

    // 1. Verificamos que haya stock en el almacén para cada producto
    for (const [lote_id, cantidad] of cantidadesPorLote) {
      const lote = await prisma.lote.findUnique({
        where: { id: lote_id },
      });

      if (!lote) {
        return res
          .status(404)
          .json({ error: `El lote ${lote_id} no existe.` });
      }

      // Si no hay suficiente en el almacén (vitrina)
      if (lote.stock_almacen < cantidad) {
        // Verificamos si hay en bodega para "salvar" la venta
        if (lote.stock_bodega > 0) {
          return res.status(400).json({
            error: `Falta stock en Almacén. Tienes ${lote.stock_almacen} en vitrina, pero hay ${lote.stock_bodega} guardados en Bodega. ¡Traslada la mercadería primero!`,
          });
        } else {
          // No hay en almacén y la bodega también está vacía
          return res.status(400).json({
            error: `Existencias insuficientes para el lote ${lote_id}.`,
          });
        }
      }

      // Calculamos cuánto cuesta llevar x cantidad de este producto
      const totalLinea = lote.precio_venta * cantidad;
      subtotal += totalLinea;

      // Preparamos el detalle para la factura
      detallesParaGuardar.push({
        lote_id: lote.id,
        cantidad,
        precio_unitario: lote.precio_venta,
      });
    }

    // 2. Calculamos los impuestos (15% de IVA) y el total inicial
    const tasaIVA = 0.15;
    const impuestos = subtotal * tasaIVA;
    let total = subtotal + impuestos;

    // --- NUEVO: LÓGICA DE CANJE DE PUNTOS ---
    // Si el frontend envía 'puntos_a_usar', los convertimos en dinero (Ej: 10 puntos = $1.00)
    let descuento_puntos = 0;

    if (puntosAUsar > 0) {
      descuento_puntos = puntosAUsar * 0.1; // Cada punto vale 10 centavos
      total = total - descuento_puntos; // Restamos el canje del total a pagar

      if (total < 0) total = 0; // El total no puede ser negativo
    }

    // 3. LA TRANSACCIÓN: Guardamos todo junto
    const nuevaFactura = await prisma.$transaction(async (tx) => {
      // A. Buscar al cliente para saber qué plan tiene
      const cliente = await tx.cliente.findUnique({
        where: { cedula: cliente_cedula, deletedAt: null },
      });
      if (!cliente) {
        throw new ErrorDeVenta(404, "Cliente no encontrado.");
      }
      if (puntosAUsar > 0 && (cliente.plan === "NINGUNO" || puntosAUsar > cliente.puntos)) {
        throw new ErrorDeVenta(400, "El cliente no dispone de esos puntos.");
      }

      // B. Crear la factura (ahora incluimos el descuento por puntos)
      const factura = await tx.factura.create({
        data: {
          cliente_cedula,
          subtotal,
          impuestos,
          descuento_puntos,
          total,
          detalles: { create: detallesParaGuardar },
        },
      });

      // C. Descontar el stock del almacén
      for (const det of detallesParaGuardar) {

        const loteVendido = await tx.lote.update({
          where: { id: det.lote_id, stock_almacen: { gte: det.cantidad } },
          data: { stock_almacen: { decrement: det.cantidad } },
        });

        // Si el lote que se está vendiendo pertenece al producto de Membresía...
        if (loteVendido.producto_codigo === "MEMB-001") {
          await tx.cliente.update({
            where: { cedula: cliente_cedula },
            data: { plan: "PREMIUM" }, // ¡Se afilia automáticamente!
          });
        }
      }

      // D. NUEVO: LÓGICA DE PUNTOS Y PUNTOS DORADOS
      // Si el cliente no tiene plan, no gana nada.
      if (cliente.plan !== "NINGUNO") {
        let puntosGanados = 0;
        let puntosDoradosGanados = 0;

        // REGLA DE NEGOCIO: Solo gana puntos nuevos si NO usó puntos para pagar
        if (puntosAUsar === 0) {
          puntosGanados = Math.floor(total); // 1 punto por cada dólar gastado

          if (cliente.plan === "PREMIUM") {
            puntosDoradosGanados = Math.floor(total / 10); // 1 punto dorado por cada $10
          }
        }

        // Actualizamos el perfil: sumamos los ganados (serán 0 si hubo canje) y restamos los usados
        await tx.cliente.update({
          where: { cedula: cliente_cedula },
          data: {
            puntos: { increment: puntosGanados - puntosAUsar },
            puntos_dorados: { increment: puntosDoradosGanados },
          },
        });
      }

      return factura;
    });

    res.status(201).json(nuevaFactura);
  } catch (error) {
    if (error instanceof ErrorDeVenta) {
      return res.status(error.status).json({ error: error.message });
    }
    if (["P1008", "P2025", "P2028", "P2034"].includes(error.code)) {
      return res.status(409).json({ error: "El inventario pudo cambiar mientras procesabas la venta. Actualiza e inténtalo de nuevo." });
    }
    console.error(error);
    res.status(500).json({ error: "Error al procesar la factura" });
  }
});

export default router;
