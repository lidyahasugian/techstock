/* Manajemen produk dan stok. Semua data lewat Store (storage.js). */
$(function () {
  const PER_PAGE = 10;
  let page = 1,
    editId = null,
    openStock = null;
  const { esc, rupiah, number, status, statusLabel } = Utils;
  const form = $("#form")[0];

  // Selalu baca ulang agar perubahan dari tab lain tidak tertimpa.
  const all = () => Utils.list(Store.get("products", []));
  const hasHistory = (id) =>
    Utils.list(Store.get("transactions", [])).some((t) =>
      Utils.list(t.items).some((i) => i.productId === id),
    );
  const icons = () => lucide.createIcons();
  const notice = (text) => $("#notice").text(text);

  function save(list, message) {
    const ok = Store.set("products", list);
    notice(
      ok
        ? message
        : "Gagal menyimpan. Penyimpanan browser penuh atau diblokir.",
    );
    render();
    return ok;
  }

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

  function render() {
    const q = $("#search").val().trim().toLowerCase();
    const category = $("#f-category").val();
    const stock = $("#f-status").val();
    const archived = $("#f-archive").val() === "archived";
    const [key, dir] = $("#sort").val().split("-");

    const found = $.grep(
      all(),
      (p) =>
        !!p.archived === archived &&
        (!q || `${p.name} ${p.sku}`.toLowerCase().includes(q)) &&
        (!category || p.category === category) &&
        (!stock || status(p) === stock),
    ).sort(
      (a, b) =>
        (key === "name"
          ? a.name.localeCompare(b.name, "id")
          : a[key] - b[key]) * (dir === "asc" ? 1 : -1),
    );

    const pages = Math.max(1, Math.ceil(found.length / PER_PAGE));
    page = Math.min(page, pages);
    const action = (act, icon, label, p) =>
      `<button type="button" class="icon-btn" data-act="${act}" data-id="${esc(p.id)}" title="${label}" aria-label="${label} ${esc(p.name)}"><i data-lucide="${icon}"></i></button>`;

    $("#rows").html(
      found
        .slice((page - 1) * PER_PAGE, page * PER_PAGE)
        .map(
          (p) => `<tr>
      <td><b>${esc(p.name)}</b><small>${esc(p.sku)}${p.brand ? ", " + esc(p.brand) : ""}</small></td>
      <td>${esc(p.category)}</td>
      <td class="num">${rupiah(p.buyPrice)}</td>
      <td class="num">${rupiah(p.price)}</td>
      <td class="num">${number(p.stock)}<small>min. ${number(p.minStock)}</small></td>
      <td><span class="badge ${status(p)}">${statusLabel[status(p)]}</span></td>
      <td class="row-actions">${
        archived
          ? action("restore", "archive-restore", "Aktifkan kembali", p)
          : action("edit", "pencil", "Edit", p) +
            (hasHistory(p.id)
              ? action("delete", "archive", "Arsipkan", p)
              : action("delete", "trash-2", "Hapus", p))
      }</td>
    </tr>`,
        )
        .join("") ||
        '<tr><td colspan="7" class="none">Tidak ada produk yang cocok. Ubah pencarian atau filter.</td></tr>',
    );

    $("#count").text(`${found.length} produk`);
    $("#page").text(`${page} / ${pages}`);
    $("#prev").prop("disabled", page === 1);
    $("#next").prop("disabled", page === pages);
    icons();
  }

  function openForm(product) {
    editId = product ? product.id : null;
    openStock = product ? product.stock : null;
    form.reset();
    $(form).find("[data-error]").text("");
    $(form).find("[aria-invalid]").removeAttr("aria-invalid");
    $("#form-title").text(product ? "Edit produk" : "Tambah produk");
    if (product)
      $(form)
        .find("[name]")
        .each(function () {
          this.value = product[this.name] ?? "";
        });
    else
      form.minStock.value =
        (Store.get("settings", {}) || {}).lowStockLimit ?? 5;
    $("#form-dialog")[0].showModal();
  }

  function validate(data) {
    const errors = {};
    if (!data.name) errors.name = "Nama produk wajib diisi.";
    if (!data.sku) errors.sku = "SKU wajib diisi.";
    else if (
      all().some(
        (p) =>
          p.id !== editId &&
          String(p.sku).toLowerCase() === data.sku.toLowerCase(),
      )
    )
      errors.sku = "SKU sudah dipakai produk lain (termasuk arsip).";
    if (!data.category) errors.category = "Pilih kategori.";
    if (!data.brand) errors.brand = "Brand wajib diisi.";
    ["buyPrice", "price"].forEach((k) => {
      if (!(Number.isFinite(data[k]) && data[k] > 0))
        errors[k] = "Isi angka lebih dari 0.";
    });
    ["stock", "minStock"].forEach((k) => {
      if (!(Number.isInteger(data[k]) && data[k] >= 0))
        errors[k] = "Isi bilangan bulat, minimal 0.";
    });
    return errors;
  }

  $(form).on("submit", async (e) => {
    e.preventDefault();
    const data = {};
    $(form)
      .find("[name]")
      .each(function () {
        const value = this.value.trim();
        data[this.name] =
          this.type === "number" ? (value === "" ? NaN : Number(value)) : value;
      });
    const errors = validate(data);
    $(form)
      .find("[name]")
      .each(function () {
        $(this).attr("aria-invalid", errors[this.name] ? "true" : null);
        $(form)
          .find(`[data-error="${this.name}"]`)
          .text(errors[this.name] || "");
      });
    if (Object.keys(errors).length)
      return $(form).find("[aria-invalid]").first().trigger("focus");

    if (
      data.price < data.buyPrice &&
      !(await ask(
        "Harga jual di bawah harga beli",
        `Anda rugi ${rupiah(data.buyPrice - data.price)} per unit. Tetap simpan?`,
        "Tetap simpan",
      ))
    )
      return;

    const list = all();
    if (editId) {
      const index = list.findIndex((p) => p.id === editId);
      if (index < 0)
        return (
          notice("Produk sudah dihapus di tab lain."),
          $("#form-dialog")[0].close()
        );
      const latest = list[index].stock;
      if (data.stock === openStock) data.stock = latest;
      else if (latest !== openStock) {
        openStock = latest;
        form.stock.value = latest;
        return $(form)
          .find('[data-error="stock"]')
          .text(
            `Stok berubah menjadi ${latest} sejak form dibuka. Periksa lalu simpan lagi.`,
          );
      }
      list[index] = { ...list[index], ...data };
    } else {
      list.push({
        id: "PRD-" + Date.now().toString(36),
        ...data,
        archived: false,
      });
    }
    if (save(list, `${data.name} disimpan.`)) $("#form-dialog")[0].close();
    else
      $(form).find('[data-error="name"]').text("Gagal menyimpan ke browser.");
  });

  $("#rows").on("click", "[data-act]", async function () {
    const { act, id } = this.dataset;
    const product = all().find((p) => String(p.id) === id);
    if (!product) return render();
    if (act === "edit") return openForm(product);
    if (act === "restore")
      return save(
        all().map((p) => (p.id === product.id ? { ...p, archived: false } : p)),
        `${product.name} aktif kembali.`,
      );

    const history = hasHistory(product.id);
    const ok = await ask(
      history ? "Arsipkan produk?" : "Hapus produk?",
      history
        ? `${product.name} punya riwayat transaksi, jadi hanya bisa diarsipkan.`
        : `${product.name} akan dihapus permanen.`,
      history ? "Arsipkan" : "Hapus",
    );
    if (!ok) return;
    // Cek ulang riwayat: transaksi bisa masuk selagi dialog terbuka.
    const archive = hasHistory(product.id);
    save(
      archive
        ? all().map((p) => (p.id === product.id ? { ...p, archived: true } : p))
        : all().filter((p) => p.id !== product.id),
      `${product.name} ${archive ? "diarsipkan" : "dihapus"}.`,
    );
  });

  $("#add").on("click", () => openForm());
  $("[data-close]").on("click", () => $("#form-dialog")[0].close());
  // Pencarian dan filter dengan event jQuery.
  $("#search").on("input", () => {
    page = 1;
    render();
  });
  $(".toolbar select").on("change", () => {
    page = 1;
    render();
  });
  $("#prev").on("click", () => {
    page--;
    render();
  });
  $("#next").on("click", () => {
    page++;
    render();
  });
  $(window).on("storage", render);

  if (Array.isArray(Store.get("products", null))) render();
  else {
    $("#add").prop("disabled", true);
    notice(
      "Data produk di browser rusak atau tidak bisa dibaca. Tidak ada yang ditimpa.",
    );
  }
});
