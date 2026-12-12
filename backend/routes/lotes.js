import { Router } from 'express';
import prisma from '../db.js';

const router = Router();

// Endpoint GET: Ver todo el inventario físico
router.get('/', async (req, res) => {
  try {
    const lotes = await prisma.lote.findMany({
      include: {
        producto: true // Mágicamente trae los datos del producto (ej. Paracetamol)
      }
    });
    res.json(lotes);
  } catch (error) {
    res.status(500).json({ error: "Error al obtener los lotes" });
  }
});

// Endpoint POST: Ingresar un nuevo lote (cargamento) a la farmacia
router.post('/', async (req, res) => {
  try {
    const { producto_codigo, numero_lote, fecha_caducidad, precio_venta, cantidad_ingreso } = req.body;
    
    const nuevoLote = await prisma.lote.create({
      data: {
        producto_codigo,
        numero_lote,
        // Convertimos el texto de la fecha al formato especial que usa la base de datos
        fecha_caducidad: fecha_caducidad ? new Date(fecha_caducidad) : null,
        precio_venta,
        stock_bodega: cantidad_ingreso, // Por regla del proyecto, todo entra a bodega[cite: 1]
        stock_almacen: 0
      }
    });
    
    res.status(201).json(nuevoLote);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al registrar el lote" });
  }
});

// Endpoint PUT: Mover mercadería de Bodega a Almacén
router.put('/:id/mover', async (req, res) => {
  const loteId = Number(req.params.id);
  const { cantidad_a_mover } = req.body ?? {};
  if (!Number.isSafeInteger(loteId) || loteId <= 0 || loteId > 2_147_483_647
      || !Number.isSafeInteger(cantidad_a_mover) || cantidad_a_mover <= 0
      || cantidad_a_mover > 2_147_483_647) {
    return res.status(400).json({ error: "Indica un lote válido y una cantidad entera positiva." });
  }

  try {
    const loteActualizado = await prisma.lote.update({
      where: { id: loteId, stock_bodega: { gte: cantidad_a_mover } },
      data: {
        stock_bodega: { decrement: cantidad_a_mover },
        stock_almacen: { increment: cantidad_a_mover }
      }
    });

    res.json({ mensaje: "Movimiento exitoso", lote: loteActualizado });
  } catch (error) {
    if (error.code === 'P2025') {
      const lote = await prisma.lote.findUnique({ where: { id: loteId }, select: { id: true } });
      if (!lote) {
        return res.status(404).json({ error: "Lote no encontrado" });
      }
      return res.status(400).json({ error: "No hay suficiente stock en bodega para mover" });
    }
    console.error(error);
    res.status(500).json({ error: "Error al mover el stock" });
  }
});

export default router;
