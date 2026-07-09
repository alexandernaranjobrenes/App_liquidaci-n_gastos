// Función de servidor (Vercel) — lee la factura con la IA usando la clave guardada en secreto.
// El vendedor NUNCA ve la clave: vive solo aquí, en la variable de entorno ANTHROPIC_API_KEY.

const CATS = ["Combustible","Mantenimiento de vehículo","Teléfono","Hospedaje","Viáticos","Gastos en charlas","Tipos personales","Diversos"];

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método no permitido." });
  }

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) {
    return res.status(500).json({ error: "Falta configurar ANTHROPIC_API_KEY en Vercel (Settings → Environment Variables)." });
  }

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
  const image = body && body.image;
  const mediaType = (body && body.mediaType) || "image/jpeg";
  if (!image) {
    return res.status(400).json({ error: "No se recibió la imagen." });
  }

  const prompt = `Eres asistente contable en Costa Rica. Analiza la factura y responde SOLO con JSON: {"fecha":"YYYY-MM-DD|null","numFactura":"string|null","proveedor":"string|null","total":number|null,"categoria":"una de la lista","formaPago":"Tarjeta|Efectivo","revisar":[]}. Categoría exacta de: ${CATS.join(", ")}. Reglas de categoría: anotación a mano de charla→"Gastos en charlas"; anotación a mano personal→"Tipos personales"; restaurante/soda/cafetería/comida/bebida/servicio de alimentación→"Viáticos"; gasolinera→"Combustible"; taller/repuestos→"Mantenimiento de vehículo"; ICE/Kölbi/Claro/Movistar/Liberty/internet→"Teléfono"; hotel/cabinas→"Hospedaje"; si no encaja→"Diversos". "Viáticos" es SOLO para alimentación. FORMA DE PAGO: por defecto SIEMPRE "Tarjeta". Solo pon "Efectivo" si ves la palabra "efectivo" escrita a mano (lápiz o lapicero) sobre la factura.`;

  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-5",
        max_tokens: 1000,
        messages: [{
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mediaType, data: image } },
            { type: "text", text: prompt },
          ],
        }],
      }),
    });

    if (!r.ok) {
      const t = await r.text();
      return res.status(502).json({ error: "La IA devolvió un error.", detail: t.slice(0, 300) });
    }

    const data = await r.json();
    const text = (data.content || [])
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("")
      .replace(/```json|```/g, "")
      .trim();

    return res.status(200).json({ text });
  } catch (e) {
    return res.status(500).json({ error: String((e && e.message) || e) });
  }
}
