import { describe, expect, it } from "vitest";
import { renderTicket } from "./escpos";

describe("ESC/POS ticket renderer", () => {
  it.each([
    ["pending", "PAGO CONTRA ENTREGA"],
    ["paid", "PAGADO"],
    [undefined, "VERIFICAR PAGO"],
  ])("renders PedidosYa payment %s, instructions and extras", (paymentStatus, label) => {
    const output = new TextDecoder().decode(
      renderTicket({
        orderId: "delivery-1",
        source: "pedidosya",
        paymentStatus,
        notes: "PedidosYa #4567",
        items: [
          {
            name: "Pizza",
            quantity: 1,
            note: "Sin sal",
            options: [{ name: "Queso", quantity: 2 }],
          },
        ],
      }),
    );
    expect(output).toContain("PEDIDOSYA");
    expect(output).toContain("PedidosYa #4567");
    expect(output).toContain(label);
    expect(output).toContain("Sin sal");
    expect(output).toContain("2 x Queso");
    if (paymentStatus !== "paid") expect(output).not.toContain("PAGADO");
    expect(output).not.toContain("COBRAR EN CAJA");
  });

  it("renders the canonical order labels and cut command", () => {
    const output = new TextDecoder().decode(
      renderTicket({
        orderId: "order-1",
        purchaseNumber: "7",
        source: "admin_direct",
        customer: { name: "Ada" },
        items: [
          { name: "Burger", quantity: 1, options: [{ name: "Extra queso" }], lineTotal: "1000" },
        ],
        summary: { total: "1000" },
      }),
    );
    expect(output).toContain("Compra #7");
    expect(output).toContain("Extra queso");
    expect(output).toContain("\x1dV\x00");
  });
});
