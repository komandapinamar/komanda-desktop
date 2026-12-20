export type TicketPayload = {
  tenant?: string;
  orderId: string;
  purchaseNumber?: string;
  source?: string;
  paymentStatus?: string;
  copies?: number;
  destinationLabel?: string;
  customer?: { name?: string; phone?: string };
  notes?: string;
  currency?: string;
  approvedAt?: string;
  items?: Array<{
    name: string;
    quantity: number;
    lineTotal?: string | number;
    note?: string;
    options?: Array<{ name: string; quantity?: number }>;
  }>;
  summary?: {
    subtotal?: string | number;
    discountTotal?: string | number;
    total?: string | number;
  };
};
const encoder = new TextEncoder();
const finite = (value: unknown, fallback: number) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};
const money = (value: unknown, currency = "ARS") => {
  const text = finite(value, 0).toLocaleString("es-AR", { maximumFractionDigits: 2 });
  return currency.toUpperCase() === "ARS" ? `$${text}` : `${currency.toUpperCase()} ${text}`;
};
function wrap(text: string, width: number) {
  const words = text.normalize("NFC").trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (word.length > width) {
      if (current) {
        lines.push(current);
        current = "";
      }
      for (let offset = 0; offset < word.length; offset += width)
        lines.push(word.slice(offset, offset + width));
      continue;
    }
    if (current && current.length + word.length + 1 > width) {
      lines.push(current);
      current = word;
    } else current = current ? `${current} ${word}` : word;
  }
  if (current) lines.push(current);
  return lines;
}
export function renderTicket(payload: TicketPayload, width: 58 | 80 = 58): Uint8Array {
  const columns = width === 80 ? 48 : 32;
  const chunks: Uint8Array[] = [Uint8Array.from([0x1b, 0x40])];
  const add = (text: string) => {
    for (const line of wrap(text, columns)) chunks.push(encoder.encode(`${line}\n`));
  };
  const rule = () => add("-".repeat(columns));
  const items = payload.items ?? [];
  const copies = Math.min(Math.max(Math.floor(finite(payload.copies, 1)), 1), 20);
  for (let copy = 0; copy < copies; copy++) {
    add((payload.tenant ?? "Komanda").toUpperCase());
    add(
      payload.source === "admin_direct"
        ? copy
          ? "CAJA / ENTREGA"
          : "COCINA"
        : copies > 1
          ? `COPIA ${copy + 1}/${copies}`
          : "COCINA",
    );
    if (payload.source === "pedidosya") {
      add("PEDIDOSYA");
      add(
        payload.paymentStatus === "paid"
          ? "PAGADO"
          : payload.paymentStatus === "pending"
            ? "PAGO CONTRA ENTREGA"
            : "VERIFICAR PAGO",
      );
    } else {
      add(payload.source === "admin_direct" ? "COBRAR EN CAJA" : "PAGADO");
    }
    add(payload.purchaseNumber ? `Compra #${payload.purchaseNumber}` : `Orden #${payload.orderId}`);
    if (payload.approvedAt) add(payload.approvedAt);
    rule();
    add("CLIENTE");
    add(payload.customer?.name ?? "Sin nombre");
    if (payload.customer?.phone) add(`Telefono: ${payload.customer.phone}`);
    if (payload.notes?.trim()) {
      rule();
      add("OBSERVACIONES");
      add(payload.notes);
    }
    rule();
    add("PEDIDO");
    for (const item of items) {
      add(`${finite(item.quantity, 0)} x ${item.name}`);
      if (item.note?.trim()) add("* " + item.note);
      for (const option of item.options ?? []) {
        const quantity = finite(option.quantity, 1);
        add("  + " + (quantity > 1 ? quantity + " x " : "") + option.name);
      }
      add(`    ${money(item.lineTotal, payload.currency)}`);
    }
    rule();
    add(`Lineas: ${items.length}`);
    add(
      `Unidades: ${items.reduce((sum, item) => sum + Math.max(Math.floor(finite(item.quantity, 0)), 0), 0)}`,
    );
    const summary = payload.summary ?? {};
    if (finite(summary.discountTotal, 0) > 0) {
      add(`Subtotal: ${money(summary.subtotal, payload.currency)}`);
      add(`Descuento: ${money(summary.discountTotal, payload.currency)}`);
    }
    add(`Total: ${money(summary.total, payload.currency)}`);
    rule();
    add(`Orden interna: ${payload.orderId}`);
    chunks.push(encoder.encode("\n\n\x1dV\x00"));
  }
  const output = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output;
}
