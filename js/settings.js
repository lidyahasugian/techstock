/* Pengaturan, backup, dan reset. Semua data lewat Store. */
$(function () {
  const { list, day } = Utils;
  const CATEGORIES = [
    "Laptop",
    "Smartphone",
    "Tablet",
    "Monitor",
    "Accessories",
    "Printer",
    "Networking",
  ];
  const METHODS = ["Cash", "Bank Transfer", "E-Wallet"];
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    PHONE = /^\+?[0-9\s()-]{6,20}$/;
  const LOGO = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;
  const settings = () => Store.get("settings", {}) || {};
  const notice = (text) =>
    $("#notice").text(text)[0].scrollIntoView({ block: "nearest" });
  const locked = (fn) =>
    navigator.locks
      ? navigator.locks.request("techstock-checkout", fn)
      : Promise.resolve(fn());
  let logo = settings().logo || "";

  function ask(title, text, yes) {
    const dialog = $("#confirm")[0];
    $("#confirm h2").text(title);
    $("#confirm p").text(text);
    $("#confirm [value=yes]").text(yes);
    dialog.returnValue = "no";
    dialog.showModal();
    return new Promise((done) =>
      $(dialog).one("close", () => done(dialog.returnValue === "yes")),
    );
  }
  $("#confirm button").on("click", function () {
    $("#confirm")[0].close(this.value);
  });

  function fill() {
    const s = settings();
    $("#store-form, #admin-form, #stock-form")
      .find("input[name]")
      .each(function () {
        this.value = s[this.name] ?? "";
      });
    logo = s.logo || "";
    showLogo();
  }
  function showLogo() {
    $(".logo-row").prop("hidden", !logo);
    $("#logo-preview").attr("src", logo || null);
  }
  const error = (name, text) => {
    $(`[data-error="${name}"]`).text(text || "");
    $(`[name="${name}"]`).attr("aria-invalid", text ? "true" : null);
  };
  const save = (changes, message) =>
    notice(
      Store.set("settings", { ...settings(), ...changes })
        ? message
        : "Gagal menyimpan. Penyimpanan browser penuh atau diblokir.",
    );

  $("#store-form").on("submit", function (e) {
    e.preventDefault();
    const v = {};
    $(this)
      .find("input[name]")
      .each(function () {
        v[this.name] = this.value.trim();
      });
    const errors = {
      storeName: v.storeName ? "" : "Nama toko wajib diisi.",
      phone:
        !v.phone || PHONE.test(v.phone)
          ? ""
          : "Nomor telepon 6-20 karakter: angka, spasi, +, -, ().",
      email: !v.email || EMAIL.test(v.email) ? "" : "Format email tidak valid.",
    };
    $.each(errors, error);
    if (Object.values(errors).some(Boolean)) return;
    save({ ...v, logo }, "Informasi toko disimpan.");
  });

  // Logo diperkecil dan diubah ke PNG agar hemat penyimpanan dan bisa masuk PDF.
  $("#logo").on("change", function () {
    const file = this.files[0];
    this.value = "";
    if (!file) return;
    error("logo", "");
    if (
      !/^image\/(png|jpeg|webp)$/.test(file.type) ||
      file.size > 2 * 1024 * 1024
    )
      return error("logo", "Pilih PNG, JPG, atau WebP maksimal 2 MB.");
    const url = URL.createObjectURL(file),
      image = new Image();
    image.onload = () => {
      const scale = Math.min(1, 240 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas
        .getContext("2d")
        .drawImage(image, 0, 0, canvas.width, canvas.height);
      logo = canvas.toDataURL("image/png");
      URL.revokeObjectURL(url);
      showLogo();
      notice("Logo siap. Tekan Simpan pada Informasi toko.");
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      error("logo", "Gambar tidak bisa dibaca.");
    };
    image.src = url;
  });
  $("#logo-remove").on("click", () => {
    logo = "";
    showLogo();
    notice("Tekan Simpan untuk menghapus logo.");
  });

  $("#admin-form").on("submit", function (e) {
    e.preventDefault();
    const adminName = this.adminName.value.trim();
    error("adminName", adminName ? "" : "Nama admin wajib diisi.");
    if (adminName) save({ adminName }, "Profil admin disimpan.");
  });

  $("#stock-form").on("submit", async function (e) {
    e.preventDefault();
    const raw = this.lowStockLimit.value,
      limit = Number(raw);
    const valid =
      raw !== "" && Number.isInteger(limit) && limit >= 0 && limit <= 100000;
    error("lowStockLimit", valid ? "" : "Isi bilangan bulat 0 sampai 100000.");
    if (!valid) return;
    if ($("#apply-all").prop("checked")) {
      if (
        !(await ask(
          "Ubah semua produk?",
          `Minimum stok semua produk akan diganti menjadi ${limit}.`,
          "Terapkan",
        ))
      )
        return;
      const products = Store.get("products", null);
      if (
        !Array.isArray(products) ||
        !Store.set(
          "products",
          products.map((p) => ({ ...p, minStock: limit })),
        )
      )
        return notice("Gagal memperbarui produk.");
    }
    save({ lowStockLimit: limit }, "Konfigurasi stok disimpan.");
  });

  // Mengembalikan pesan kesalahan pertama, atau string kosong jika valid.
  function check(file) {
    const obj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
    const text = (x) => typeof x === "string" && x.trim() !== "";
    const money = (x) => Number.isFinite(x) && x >= 0;
    const count = (x) => Number.isInteger(x) && x >= 0;
    const optional = (x) => x === undefined || typeof x === "string";
    if (
      !obj(file) ||
      file.app !== "techstock" ||
      file.version !== 1 ||
      !obj(file.data)
    )
      return "Ini bukan file backup TECHSTOCK.";
    const { products, transactions, settings: s, theme } = file.data;
    if (!Array.isArray(products) || !Array.isArray(transactions) || !obj(s))
      return "Struktur data tidak lengkap.";
    if (theme != null && !["light", "dark"].includes(theme))
      return "Nilai tema tidak valid.";
    if (
      !text(s.storeName) ||
      !count(s.lowStockLimit) ||
      ![s.address, s.phone, s.email, s.adminName].every(optional) ||
      (s.email && !EMAIL.test(s.email)) ||
      (s.phone && !PHONE.test(s.phone)) ||
      (s.logo && !LOGO.test(s.logo))
    )
      return "Pengaturan tidak valid.";

    const ids = new Set(),
      skus = new Set();
    for (const [n, p] of products.entries()) {
      if (
        !obj(p) ||
        !text(p.id) ||
        !text(p.name) ||
        !text(p.sku) ||
        !CATEGORIES.includes(p.category) ||
        !optional(p.brand) ||
        !(money(p.price) && p.price > 0) ||
        !(money(p.buyPrice) && p.buyPrice > 0) ||
        !count(p.stock) ||
        !count(p.minStock) ||
        (p.archived !== undefined && typeof p.archived !== "boolean")
      )
        return `Produk ke-${n + 1} tidak valid.`;
      const sku = p.sku.toLowerCase();
      if (ids.has(p.id) || skus.has(sku))
        return `ID atau SKU ganda pada produk ${p.sku}.`;
      ids.add(p.id);
      skus.add(sku);
    }
    const invoices = new Set();
    for (const [n, t] of transactions.entries()) {
      const bad = `Transaksi ke-${n + 1} tidak valid.`;
      if (
        !obj(t) ||
        !text(t.id) ||
        t.invoice !== t.id ||
        invoices.has(t.id) ||
        !text(t.date) ||
        isNaN(Date.parse(t.date)) ||
        !METHODS.includes(t.method) ||
        ![undefined, "Completed", "Cancelled"].includes(t.status) ||
        !optional(t.storeName) ||
        (t.store !== undefined &&
          !(obj(t.store) && Object.values(t.store).every(optional))) ||
        ![t.subtotal, t.discount, t.total, t.paid, t.change].every(money) ||
        !Array.isArray(t.items) ||
        !t.items.length
      )
        return bad;
      invoices.add(t.id);
      if (
        !t.items.every(
          (i) =>
            obj(i) &&
            ids.has(i.productId) &&
            text(i.name) &&
            optional(i.sku) &&
            optional(i.category) &&
            money(i.price) &&
            money(i.buyPrice) &&
            Number.isInteger(i.qty) &&
            i.qty > 0 &&
            i.subtotal === i.price * i.qty,
        )
      )
        return bad;
      if (
        t.subtotal !== t.items.reduce((sum, i) => sum + i.subtotal, 0) ||
        t.total !== t.subtotal - t.discount ||
        t.change !== t.paid - t.total
      )
        return `Perhitungan ${t.id} tidak cocok.`;
    }
    return "";
  }

  const current = () => ({
    app: "techstock",
    version: 1,
    exportedAt: new Date().toISOString(),
    data: {
      products: Store.get("products", null),
      transactions: Store.get("transactions", null),
      settings: Store.get("settings", null),
      theme: Store.get("theme", null),
    },
  });

  $("#export").on("click", () => {
    const backup = current(),
      d = backup.data;
    if (
      !Array.isArray(d.products) ||
      !Array.isArray(d.transactions) ||
      !d.settings
    )
      return notice("Data di browser rusak, tidak bisa diexport.");
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }),
    );
    $("<a>")
      .attr({
        href: url,
        download: `techstock-backup-${day(new Date())}.json`,
      })[0]
      .click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notice(
      check(backup)
        ? `Backup dibuat, tetapi akan ditolak saat import: ${check(backup)}`
        : "Backup diunduh.",
    );
  });

  // Muat ulang setelah data diganti agar semua tampilan memakai data baru.
  async function apply(data, message) {
    if (!(await locked(() => Store.replace(data))))
      return notice("Gagal menyimpan. Data lama tidak diubah.");
    try {
      sessionStorage.setItem("techstock_notice", message);
    } catch (e) {}
    location.reload();
  }

  $("#import").on("click", () => $("#import-file").trigger("click"));
  $("#import-file").on("change", async function () {
    const file = this.files[0];
    this.value = "";
    if (!file) return;
    if (file.size > 5 * 1024 * 1024)
      return notice("File terlalu besar (maks. 5 MB).");
    let backup;
    try {
      backup = JSON.parse(await file.text());
    } catch (e) {
      return notice("File bukan JSON yang valid.");
    }
    const problem = check(backup);
    if (problem) return notice(`Import ditolak. ${problem}`);
    const { products, transactions, settings: s, theme } = backup.data;
    if (
      !(await ask(
        "Import backup?",
        `Data sekarang akan diganti dengan ${products.length} produk dan ${transactions.length} transaksi. Export dulu jika masih dibutuhkan.`,
        "Ganti data",
      ))
    )
      return;
    apply(
      { products, transactions, settings: { ...s, demoSeeded: true }, theme },
      "Backup berhasil diimport.",
    );
  });

  $("#reset").on("click", async () => {
    const total = list(Store.get("transactions", [])).length;
    if (
      !(await ask(
        "Reset semua data?",
        `Semua produk buatan Anda, ${total} transaksi, dan pengaturan akan hilang. Tindakan ini tidak bisa diurungkan.`,
        "Ya, reset",
      ))
    )
      return;
    // products null: storage.js membuat ulang produk demo saat halaman dimuat.
    apply(
      {
        products: null,
        transactions: [],
        theme: null,
        settings: {
          storeName: "TECHSTOCK",
          currency: "IDR",
          lowStockLimit: 5,
          demoSeeded: true,
        },
      },
      "Data sudah direset.",
    );
  });

  fill();
  try {
    const message = sessionStorage.getItem("techstock_notice");
    if (message) {
      sessionStorage.removeItem("techstock_notice");
      notice(message);
    }
  } catch (e) {}
});
