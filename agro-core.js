/* Расчётное ядро «Агробаланса»: чистые функции без обращения к странице.
   Подключается на сайте и в автотестах (Node.js). */
(function (root) {
  const DEFAULTS = {
    fieldArea: 10, fieldN: 120, fieldFuel: 45, fieldSOC: 0.20,
    orchardArea: 2, orchardN: 60, orchardFuel: 80,
    biomassC: 0.50, orchardSOC: 0.15,
    ef: 0.01, gwp: 273, dieselEF: 74.1, dieselNCV: 0.036,
  };

  // Допустимые диапазоны. Изменения запасов C могут быть отрицательными (потеря углерода).
  const RULES = {
    fieldArea:   { min: 0, max: 100000, label: 'Площадь пашни', unit: 'га' },
    fieldN:      { min: 0, max: 400, label: 'Азот на пашне', unit: 'кг N/га' },
    fieldFuel:   { min: 0, max: 300, label: 'Дизель на пашне', unit: 'л/га' },
    fieldSOC:    { min: -5, max: 5, label: 'ΔC почвы пашни', unit: 'т C/га' },
    orchardArea: { min: 0, max: 100000, label: 'Площадь сада', unit: 'га' },
    orchardN:    { min: 0, max: 400, label: 'Азот в саду', unit: 'кг N/га' },
    orchardFuel: { min: 0, max: 400, label: 'Дизель в саду', unit: 'л/га' },
    biomassC:    { min: -10, max: 10, label: 'ΔC биомассы сада', unit: 'т C/га' },
    orchardSOC:  { min: -5, max: 5, label: 'ΔC почвы сада', unit: 'т C/га' },
    ef:          { min: 0, max: 0.05, label: 'EF₁', unit: '' },
    gwp:         { min: 1, max: 400, label: 'GWP₁₀₀ N₂O', unit: '' },
    dieselEF:    { min: 50, max: 100, label: 'EF CO₂ дизеля', unit: 'кг CO₂/GJ' },
    dieselNCV:   { min: 0.02, max: 0.05, label: 'Теплота сгорания', unit: 'GJ/л' },
  };

  // Проверка одного значения: пустое поле и выход за диапазон считаются ошибкой.
  function check(name, raw) {
    const rule = RULES[name];
    const text = String(raw ?? '').trim().replace(',', '.');
    if (text === '') return 'Заполните поле';
    const v = Number(text);
    if (!Number.isFinite(v)) return 'Введите число';
    if (v < rule.min || v > rule.max) return `Допустимо от ${rule.min} до ${rule.max}`;
    return null;
  }

  function validate(input) {
    const errors = {};
    for (const name of Object.keys(RULES)) {
      const e = check(name, input[name]);
      if (e) errors[name] = e;
    }
    return errors;
  }

  function calculate(raw) {
    const v = {};
    for (const k of Object.keys(DEFAULTS)) v[k] = Number(String(raw[k]).replace(',', '.'));
    const n2o = (area, nPerHa) => area * nPerHa * v.ef * 44 / 28 * v.gwp / 1000;
    const fuel = (area, l) => area * l * v.dieselNCV * v.dieselEF / 1000;
    const r = {
      fieldN2O: n2o(v.fieldArea, v.fieldN),
      fieldFuel: fuel(v.fieldArea, v.fieldFuel),
      fieldRemoval: v.fieldArea * v.fieldSOC * 44 / 12,
      orchardN2O: n2o(v.orchardArea, v.orchardN),
      orchardFuel: fuel(v.orchardArea, v.orchardFuel),
      orchardSoilRemoval: v.orchardArea * v.orchardSOC * 44 / 12,
      orchardBiomassRemoval: v.orchardArea * v.biomassC * 44 / 12,
    };
    r.orchardRemoval = r.orchardSoilRemoval + r.orchardBiomassRemoval;
    r.emissions = r.fieldN2O + r.fieldFuel + r.orchardN2O + r.orchardFuel;
    r.removals = r.fieldRemoval + r.orchardRemoval;
    r.fieldNet = r.fieldN2O + r.fieldFuel - r.fieldRemoval;
    r.orchardNet = r.orchardN2O + r.orchardFuel - r.orchardRemoval;
    r.total = r.emissions - r.removals;
    const area = v.fieldArea + v.orchardArea;
    r.perHa = area > 0 ? r.total / area : 0;
    return r;
  }

  function toCSV(input, r) {
    const f = (x) => (Math.round(x * 1000) / 1000).toString().replace('.', ',');
    const rows = [['Раздел', 'Показатель', 'Значение', 'Единица']];
    for (const [k, rule] of Object.entries(RULES)) rows.push(['Исходные данные', rule.label, String(input[k]).replace('.', ','), rule.unit]);
    const out = [
      ['Пашня', 'Прямой N2O', r.fieldN2O, 'т CO2-экв./год'], ['Пашня', 'CO2 от дизеля', r.fieldFuel, 'т CO2/год'],
      ['Пашня', 'Поглощение почвой', r.fieldRemoval, 'т CO2/год'], ['Пашня', 'Баланс', r.fieldNet, 'т CO2-экв./год'],
      ['Сад', 'Прямой N2O', r.orchardN2O, 'т CO2-экв./год'], ['Сад', 'CO2 от дизеля', r.orchardFuel, 'т CO2/год'],
      ['Сад', 'Поглощение почвой', r.orchardSoilRemoval, 'т CO2/год'], ['Сад', 'Поглощение биомассой', r.orchardBiomassRemoval, 'т CO2/год'],
      ['Сад', 'Баланс', r.orchardNet, 'т CO2-экв./год'],
      ['Итого', 'Выбросы', r.emissions, 'т CO2-экв./год'], ['Итого', 'Поглощение', r.removals, 'т CO2/год'],
      ['Итого', 'Баланс', r.total, 'т CO2-экв./год'], ['Итого', 'Баланс на 1 га', r.perHa, 'т CO2-экв./га'],
    ];
    for (const [a, b, c, d] of out) rows.push([a, b, f(c), d]);
    return '﻿' + rows.map((row) => row.join(';')).join('\r\n');
  }

  const api = { DEFAULTS, RULES, check, validate, calculate, toCSV };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Agro = api;
})(this);
