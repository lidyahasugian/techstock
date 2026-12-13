/* Penyimpanan terpusat. Dimuat di <head> agar tema dan dock diterapkan sebelum halaman digambar. */
const Store = (() => {
  const KEYS = {
    products: "techstock_products",
    transactions: "techstock_transactions",
    settings: "techstock_settings",
    theme: "techstock_theme",
  };

  const get = (name, fallback) => {
    try {
      const raw = localStorage.getItem(KEYS[name]);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  };
  const set = (name, value) => {
    try {
      localStorage.setItem(KEYS[name], JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  };
  // Ganti data sekaligus (import dan reset). Jika satu gagal, semua dikembalikan.
  const replace = (data) => {
    const names = ["products", "transactions", "settings", "theme"];
    try {
      const old = names.map((n) => localStorage.getItem(KEYS[n]));
      const write = (n, raw) =>
        raw === null
          ? localStorage.removeItem(KEYS[n])
          : localStorage.setItem(KEYS[n], raw);
      try {
        names.forEach((n) =>
          write(n, data[n] == null ? null : JSON.stringify(data[n])),
        );
        return true;
      } catch (e) {
        names.forEach((n) => localStorage.removeItem(KEYS[n]));
        names.forEach((n, i) => write(n, old[i]));
        return false;
      }
    } catch (e) {
      return false;
    }
  };
  // Hanya mengisi kunci yang belum ada, jadi data pengguna tidak pernah ditimpa.
  const seed = (name, value) => {
    try {
      if (localStorage.getItem(KEYS[name]) === null) set(name, value);
    } catch (e) {}
  };

  // [nama, kategori, harga (Rp), stok]
  const demo = [
    ["ASUS Vivobook 14", "Laptop", 8499000, 12],
    ["Lenovo IdeaPad Slim 3", "Laptop", 7299000, 9],
    ["Acer Aspire 5", "Laptop", 8999000, 4],
    ["MacBook Air 13 M2", "Laptop", 14999000, 6],
    ["Samsung Galaxy A55", "Smartphone", 5999000, 25],
    ["iPhone 15 128GB", "Smartphone", 12499000, 8],
    ["Xiaomi Redmi Note 13", "Smartphone", 2599000, 31],
    ["OPPO Reno11 F", "Smartphone", 4399000, 3],
    ["iPad 10th Gen", "Tablet", 6499000, 7],
    ["Samsung Galaxy Tab S9 FE", "Tablet", 6999000, 5],
    ["Xiaomi Pad 6", "Tablet", 4999000, 11],
    ["LG 24MP400 24 inci", "Monitor", 1599000, 14],
    ["Samsung Odyssey G3 24 inci", "Monitor", 2399000, 2],
    ["Dell P2724H 27 inci", "Monitor", 3299000, 6],
    ["Logitech M331 Silent", "Accessories", 229000, 48],
    ["Logitech K380", "Accessories", 499000, 22],
    ["Anker PowerCore 10000", "Accessories", 399000, 37],
    ["SanDisk Ultra 128GB", "Accessories", 169000, 60],
    ["Epson EcoTank L3250", "Printer", 2499000, 10],
    ["Canon PIXMA G2010", "Printer", 1899000, 4],
    ["Brother HL-L2375DW", "Printer", 2899000, 3],
    ["TP-Link Archer C6", "Networking", 449000, 18],
    ["MikroTik hAP ac2", "Networking", 1099000, 7],
    ["Ubiquiti UniFi U6 Lite", "Networking", 1999000, 5],
  ];

  seed(
    "products",
    demo.map(([name, category, price, stock], i) => ({
      id: "PRD-" + String(i + 1).padStart(3, "0"),
      name,
      category,
      price,
      stock,
    })),
  );
  seed("transactions", []); // bentuk: { id, date, items: [{ productId, qty, price }], total }
  seed("settings", {
    storeName: "TECHSTOCK",
    currency: "IDR",
    lowStockLimit: 5,
  });

  // Lengkapi data tahap 1 dengan field baru tanpa mengubah nilai yang sudah ada.
  const list = get("products", null);
  if (Array.isArray(list) && list.some((p) => p.sku === undefined)) {
    const apple = /^(MacBook|iPhone|iPad)/;
    set(
      "products",
      list.map((p) =>
        p.sku !== undefined
          ? p
          : {
              sku: p.id,
              brand: apple.test(p.name) ? "Apple" : p.name.split(" ")[0],
              buyPrice: Math.round((p.price * 0.85) / 1000) * 1000,
              minStock: 5,
              archived: false,
              ...p,
            },
      ),
    );
  }

  // Transaksi contoh, hanya sekali dan hanya jika riwayat masih kosong. Stok saat ini
  // dianggap sudah memperhitungkan penjualan ini, jadi stok tidak diubah.
  const settings = get("settings", null),
    history = get("transactions", null);
  if (
    settings &&
    !settings.demoSeeded &&
    Array.isArray(history) &&
    !history.length
  ) {
    const catalog = get("products", []);
    const now = new Date(),
      midnight = new Date(now).setHours(0, 0, 0, 0);
    // [hari lalu, metode, [[idProduk, qty]]]
    const sample = [
      [
        20,
        "Cash",
        [
          ["PRD-005", 1],
          ["PRD-015", 2],
        ],
      ],
      [12, "Bank Transfer", [["PRD-004", 1]]],
      [
        6,
        "E-Wallet",
        [
          ["PRD-022", 2],
          ["PRD-018", 3],
        ],
      ],
      [
        3,
        "Cash",
        [
          ["PRD-012", 2],
          ["PRD-016", 1],
        ],
      ],
      [
        1,
        "Bank Transfer",
        [
          ["PRD-019", 1],
          ["PRD-009", 1],
        ],
      ],
      [
        0,
        "Cash",
        [
          ["PRD-007", 2],
          ["PRD-017", 1],
        ],
      ],
    ];
    const demoSales = sample
      .map(([ago, method, picks]) => {
        const items = picks
          .map(([id, qty]) => {
            const p = catalog.find((x) => x.id === id && !x.archived);
            return (
              p && {
                productId: id,
                name: p.name,
                sku: p.sku,
                category: p.category,
                buyPrice: p.buyPrice,
                price: p.price,
                qty,
                subtotal: p.price * qty,
              }
            );
          })
          .filter(Boolean);
        const date = new Date(now);
        date.setDate(date.getDate() - ago);
        if (ago) date.setHours(14, 0, 0, 0);
        else date.setTime(Math.max(midnight, now - 36e5));
        const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
          .map((n) => String(n).padStart(2, "0"))
          .join("");
        const total = items.reduce((s, i) => s + i.subtotal, 0);
        const id = `INV-${day}-001`;
        return {
          id,
          invoice: id,
          date: date.toISOString(),
          storeName: settings.storeName || "TECHSTOCK",
          items,
          subtotal: total,
          discount: 0,
          total,
          method,
          paid: total,
          change: 0,
          demo: true,
        };
      })
      .filter((t) => t.items.length);
    if (demoSales.length && set("transactions", demoSales))
      set("settings", { ...settings, demoSeeded: true });
  }

  const prefersDark =
    window.matchMedia &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = get(
    "theme",
    prefersDark ? "dark" : "light",
  );
  const dock = {
    get: () => {
      try {
        return sessionStorage.getItem("techstock_dock") || "collapsed";
      } catch (e) {
        return "collapsed";
      }
    },
    set: (value) => {
      try {
        sessionStorage.setItem("techstock_dock", value);
      } catch (e) {}
    },
  };
  document.documentElement.dataset.dock = dock.get();

  return { get, set, replace, dock, KEYS };
})();
