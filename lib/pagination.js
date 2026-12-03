const PAGE_SIZE = 25;

function pagination(value, total, size = PAGE_SIZE) {
  const requested = /^\d+$/.test(String(value || '')) ? Number(value) : 1;
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(pages, Math.max(1, Number.isSafeInteger(requested) ? requested : 1));
  return { page, pages, total, size, offset: (page - 1) * size,
    from: total ? (page - 1) * size + 1 : 0, to: Math.min(page * size, total) };
}

module.exports = { PAGE_SIZE, pagination };
