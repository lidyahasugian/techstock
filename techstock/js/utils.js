const Utils = {
  number: (n) => new Intl.NumberFormat("id-ID").format(n),
  list: (v) => (Array.isArray(v) ? v : []),
  rupiah: (n) => "Rp" + new Intl.NumberFormat("id-ID").format(n),
  esc: (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`),
  status: (p) =>
    p.stock <= 0 ? "out" : p.stock <= (p.minStock ?? 5) ? "low" : "in",
  day: (value) => {
    const d = new Date(value);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
      .map((n) => String(n).padStart(2, "0"))
      .join("-");
  },
  cancelled: (t) => t.status === "Cancelled",
  statusLabel: { in: "In Stock", low: "Low Stock", out: "Out of Stock" },
};
