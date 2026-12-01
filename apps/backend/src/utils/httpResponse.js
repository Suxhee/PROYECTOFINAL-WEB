function success(res, data, status = 200) {
  return res.status(status).json({ success: true, data });
}

function paged(res, data, { page, limit }, total) {
  return res.status(200).json({
    success: true,
    data,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
}

module.exports = { success, paged };
