/* Выгрузка таблиц дашборда в CSV и XLSX. Файлы собираются в браузере, данные никуда не отправляются. */
(function (global) {
  'use strict';

  // Ячейка: строка, число, null или { type: 'percent', value } (доля). CSV: UTF-8 с BOM, «;», десятичная запятая.
  function csvCell(cell) {
    var value = cell && typeof cell === 'object' ? cell.value : cell;
    var s = value == null ? '' : (typeof value === 'number' && Number.isFinite(value) ? String(value).replace('.', ',') : String(value));
    if (typeof value === 'string' && /^[\s\x00-\x1f]*[=+@\-\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function csv(rows) {
    return '\ufeff' + rows.map(function (row) { return row.map(csvCell).join(';'); }).join('\r\n');
  }
  function clean(cell) {
    if (cell === undefined) return null;
    if (typeof cell === 'number' && !Number.isFinite(cell)) return null;
    if (cell && typeof cell === 'object' && (typeof cell.value !== 'number' || !Number.isFinite(cell.value))) return null;
    return cell;
  }
  function safeName(name) {
    return String(name || 'table').replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 120) || 'table';
  }
  function download(kind, spec) {
    var rows = [spec.headers].concat(spec.rows.map(function (row) { return row.map(clean); }));
    var blob;
    if (kind === 'csv') {
      blob = new Blob([csv(rows)], { type: 'text/csv;charset=utf-8' });
    } else {
      if (!global.DashboardXlsx) throw new Error('XLSX unavailable');
      var bytes = global.DashboardXlsx.writeWorkbook([{ name: spec.sheet || 'Страницы', rows: rows, widths: spec.widths, freezeRows: 1, autoFilter: true }]);
      blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    }
    var url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = safeName(spec.filename) + '.' + kind;
    document.body.append(link); link.click(); link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
    return spec.rows.length;
  }
  // Кнопки «Скачать CSV» и «Скачать XLSX»; getSpec() вызывается в момент клика и отдаёт всю текущую выборку.
  function buttons(className, getSpec) {
    var box = document.createElement('div');
    box.className = 'table-export ' + (className || '');
    box.innerHTML = '<button type="button" data-export="csv">Скачать CSV</button><button type="button" data-export="xlsx">Скачать XLSX</button><span class="table-export-status" role="status" aria-live="polite"></span>';
    var status = box.querySelector('.table-export-status');
    box.addEventListener('click', function (event) {
      var button = event.target.closest('[data-export]');
      if (!button) return;
      event.stopPropagation();
      try {
        var spec = getSpec();
        if (!spec || !spec.rows.length) { status.textContent = 'Нет строк для выгрузки.'; return; }
        var count = download(button.dataset.export, spec);
        status.textContent = 'Выгружено строк: ' + new Intl.NumberFormat('ru-RU').format(count) + '.';
      } catch (_) { status.textContent = 'Не удалось сформировать файл.'; }
    });
    return box;
  }

  global.DashboardTableExport = { csv: csv, download: download, buttons: buttons };
})(typeof window !== 'undefined' ? window : globalThis);
