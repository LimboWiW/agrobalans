(() => {
  const form = document.querySelector('#balance-form');
  if (!form || !window.Agro) return;
  const { DEFAULTS, RULES, check, validate, calculate, toCSV } = window.Agro;
  const $ = (s) => document.querySelector(s);
  const fmt = (n, d = 2) => n.toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−');
  let last = null;

  const read = () => Object.fromEntries(Object.keys(RULES).map((k) => [k, form.elements[k].value]));

  // Сообщение об ошибке под каждым полем
  for (const name of Object.keys(RULES)) {
    const input = form.elements[name];
    const msg = document.createElement('span');
    msg.className = 'field-error';
    msg.id = `err-${name}`;
    input.setAttribute('aria-describedby', msg.id);
    input.closest('label').append(msg);
  }

  function showErrors(errors) {
    for (const name of Object.keys(RULES)) {
      const input = form.elements[name];
      const e = errors[name] || '';
      input.classList.toggle('invalid', !!e);
      input.setAttribute('aria-invalid', e ? 'true' : 'false');
      document.getElementById(`err-${name}`).textContent = e;
    }
  }

  function bar(id, value, max) {
    const el = document.getElementById(id);
    if (!el) return;
    el.style.width = `${max > 0 ? Math.min(100, Math.abs(value) / max * 100) : 0}%`;
    el.parentElement.nextElementSibling.textContent = `${fmt(value)} т`;
  }

  function render() {
    const input = read();
    const errors = validate(input);
    showErrors(errors);
    const n = Object.keys(errors).length;
    const card = $('.result-card');
    card.classList.toggle('stale', n > 0);
    $('#download-csv').disabled = n > 0;
    if (n > 0) {
      $('#status').textContent = `Исправьте ${n} ${n === 1 ? 'поле' : n < 5 ? 'поля' : 'полей'}: расчёт остановлен, чтобы не показать неверный итог.`;
      last = null;
      return;
    }
    const r = calculate(input);
    last = { input, r };
    $('#total').innerHTML = `${fmt(r.total)} <small>т CO₂-экв. за год · ${fmt(r.perHa)} т/га</small>`;
    $('#emissions').textContent = `${fmt(r.emissions)} т`;
    $('#removals').textContent = `${fmt(r.removals)} т`;
    $('#fieldNet').textContent = `${fmt(r.fieldNet)} т`;
    $('#orchardNet').textContent = `${fmt(r.orchardNet)} т`;
    $('#status').textContent = r.total < 0
      ? 'Поглощение превышает учтённые выбросы в границах модели.'
      : r.total > 0 ? 'Учтённые выбросы превышают поглощение в границах модели.' : 'Учтённые выбросы равны поглощению.';
    const parts = [r.fieldN2O, r.fieldFuel, r.fieldRemoval, r.orchardN2O, r.orchardFuel, r.orchardSoilRemoval, r.orchardBiomassRemoval];
    const max = Math.max(...parts.map(Math.abs));
    bar('b-fieldN2O', r.fieldN2O, max); bar('b-fieldFuel', r.fieldFuel, max); bar('b-fieldRemoval', r.fieldRemoval, max);
    bar('b-orchardN2O', r.orchardN2O, max); bar('b-orchardFuel', r.orchardFuel, max);
    bar('b-orchardSoil', r.orchardSoilRemoval, max); bar('b-orchardBio', r.orchardBiomassRemoval, max);
  }

  form.addEventListener('input', render);
  $('#reset-demo').addEventListener('click', () => {
    for (const [k, v] of Object.entries(DEFAULTS)) form.elements[k].value = v;
    render();
  });
  $('#download-csv').addEventListener('click', () => {
    if (!last) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([toCSV(last.input, last.r)], { type: 'text/csv;charset=utf-8' }));
    link.download = 'agrobalans-raschet.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });
  render();
})();
