// Модульные тесты расчётного ядра. Запуск: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../agro-core.js');

const near = (a, b, eps = 0.005) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);
const demo = () => ({ ...A.DEFAULTS });

test('демонстрационный пример совпадает с таблицей 14', () => {
  const r = A.calculate(demo());
  near(r.fieldN2O, 5.148); near(r.fieldFuel, 1.200); near(r.fieldRemoval, 7.333);
  near(r.orchardN2O, 0.515); near(r.orchardFuel, 0.427);
  near(r.emissions, 7.290); near(r.removals, 12.100); near(r.total, -4.810);
  near(r.fieldNet, -0.985); near(r.orchardNet, -3.825);
});

test('итог равен сумме участков', () => {
  const r = A.calculate(demo());
  near(r.total, r.fieldNet + r.orchardNet, 1e-9);
});

test('нулевая площадь сада обнуляет его вклад', () => {
  const r = A.calculate({ ...demo(), orchardArea: 0 });
  assert.equal(r.orchardNet, 0);
  near(r.total, r.fieldNet, 1e-9);
});

test('N2O растёт линейно по азоту', () => {
  const a = A.calculate({ ...demo(), fieldN: 100 }).fieldN2O;
  const b = A.calculate({ ...demo(), fieldN: 200 }).fieldN2O;
  near(b, 2 * a, 1e-9);
});

test('потеря почвенного углерода увеличивает баланс', () => {
  const plus = A.calculate(demo()).total;
  const minus = A.calculate({ ...demo(), fieldSOC: -0.2 }).total;
  near(minus - plus, 2 * 10 * 0.2 * 44 / 12, 1e-9);
});

test('пустое поле считается ошибкой, а не нулём', () => {
  assert.equal(A.check('fieldN', ''), 'Заполните поле');
  assert.equal(A.check('fieldN', '   '), 'Заполните поле');
});

test('отрицательный азот и выход за диапазон отклоняются', () => {
  assert.match(A.check('fieldN', -5), /Допустимо/);
  assert.match(A.check('gwp', 0), /Допустимо/);
  assert.match(A.check('dieselNCV', 1), /Допустимо/);
});

test('отрицательное ΔC допустимо, запятая принимается', () => {
  assert.equal(A.check('fieldSOC', '-0,3'), null);
  assert.equal(A.check('biomassC', '0,5'), null);
});

test('нечисловой ввод отклоняется', () => {
  assert.equal(A.check('fieldArea', 'abc'), 'Введите число');
});

test('демо-значения проходят проверку целиком', () => {
  assert.deepEqual(A.validate(demo()), {});
});

test('CSV содержит исходные данные и итог', () => {
  const csv = A.toCSV(demo(), A.calculate(demo()));
  assert.ok(csv.startsWith('﻿Раздел;Показатель;Значение;Единица'));
  assert.ok(csv.includes('Исходные данные;Площадь пашни;10;га'));
  assert.ok(csv.includes('Итого;Баланс;-4,81;т CO2-экв./год'));
  assert.equal(csv.split('\r\n').length, 1 + 13 + 13);
});
