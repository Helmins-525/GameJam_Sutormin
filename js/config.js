/*
 * Конфигурация игры: координаты станций,
 * структура веток и параметры баланса.
 */
window.MetroConfig = (function () {
  'use strict';

  const MAP = { width: 988, height: 1607 };

  /*
   * Станции.
   *  label  — подпись 
   *  income — пассивный доход станции, ₽/сек
   *  lbl    — смещение подписи {dx, dy, align}; по умолчанию справа от точки
   *  pill   — смещение ценника {dx, dy}; по умолчанию под подписью
   */
  const STATIONS = {
    // ── Аэропортовская (красная с жёлтой полосой) ──
    aeroport:        { label: 'АЭРОПОРТ',        x: 180, y: 181, income: 8 },
    kamyshlovskaya:  { label: 'КАМЫШЛОВСКАЯ',    x: 180, y: 252 },
    goryachiy_klyuch:{ label: 'ГОРЯЧИЙ КЛЮЧ',    x: 180, y: 324 },
    druzhino:        { label: 'ДРУЖИНО',         x: 180, y: 396 },
    tyukalinskaya:   { label: 'ТЮКАЛИНСКАЯ',     x: 180, y: 468 },
    zakhlaminskaya:  { label: 'ЗАХЛАМИНСКАЯ',    x: 180, y: 539 },
    zapadnaya:       { label: 'ЗАПАДНАЯ',        x: 180, y: 611 },
    solnechnaya:     { label: 'СОЛНЕЧНАЯ',       x: 180, y: 684 },
    molodezhnaya:    { label: 'МОЛОДЕЖНАЯ',      x: 180, y: 755 },

    // ── Левобережная (розовая) ──
    rokossovskogo:   { label: 'РОКОССОВСКОГО',   x: 180, y: 826, income: 5 },
    sobornaya:       { label: 'СОБОРНАЯ',        x: 180, y: 898, income: 4 },
    kristall:        { label: 'КРИСТАЛЛ',        x: 180, y: 969 },
    zarechnaya:      { label: 'ЗАРЕЧНАЯ',        x: 270, y: 1058,
                       lbl: { dx: 18, dy: -23, align: 'center' }, pill: { dx: -72, dy: 28 } },
    biblioteka:      { label: 'БИБЛИОТЕКА\nим. А.С.ПУШКИНА', x: 342, y: 1058, income: 4,
                       lbl: { dx: 11, dy: 48, align: 'center' }, pill: { dx: -5, dy: -30 } },

    // ── Пересадочный узел ──
    torgovy_centr:   { label: 'ТОРГОВЫЙ\nЦЕНТР', x: 455, y: 1058, income: 6,
                       lbl: { dx: 20, dy: 48, align: 'left' }, pill: { dx: 16, dy: -28 } },

    // ── Центральная (зелёная) ──
    kombinatskaya:   { label: 'КОМБИНАТСКАЯ',    x: 455, y: 396, income: 5 },
    neftekombinat:   { label: 'НЕФТЕКОМБИНАТ',   x: 455, y: 467 },
    pl_litskevicha:  { label: 'ПЛОЩАДЬ\nЛИЦКЕВИЧА', x: 455, y: 539 },
    pr_kultury:      { label: 'ПРОСПЕКТ КУЛЬТУРЫ', x: 455, y: 610 },
    vuzovskaya:      { label: 'ВУЗОВСКАЯ',       x: 455, y: 683 },
    agrarny_univ:    { label: 'АГРАРНЫЙ\nУНИВЕРСИТЕТ', x: 455, y: 754 },
    starozag_roshcha:{ label: 'СТАРОЗАГОРОДНАЯ\nРОЩА', x: 455, y: 826 },
    zeleny_ostrov:   { label: 'ЗЕЛЕНЫЙ\nОСТРОВ', x: 455, y: 897 },
    kemerovskaya:    { label: 'КЕМЕРОВСКАЯ',     x: 455, y: 968 },
    ilyinskaya:      { label: 'ИЛЬИНСКАЯ',       x: 455, y: 1150, income: 4 },
    transp_akademiya:{ label: 'ТРАНСПОРТНАЯ\nАКАДЕМИЯ', x: 455, y: 1220 },
    tsirk:           { label: 'ЦИРК',            x: 455, y: 1292 },
    zhd_vokzal:      { label: 'Ж.Д. ВОКЗАЛ',     x: 455, y: 1362, income: 7 },
    trud:            { label: 'ТРУД',            x: 455, y: 1507 },

    // ── Восточная (красная) ──
    marshala_zhukova:{ label: 'МАРШАЛА\nЖУКОВА', x: 558, y: 1058,
                       lbl: { dx: 15, dy: -28, align: 'left' }, pill: { dx: -80, dy: -30 } },
    lermontovskaya:  { label: 'ЛЕРМОНТОВСКАЯ',   x: 648, y: 1147 },
    parkovaya:       { label: 'ПАРКОВАЯ',        x: 648, y: 1218 },
    tupolevskaya:    { label: 'ТУПОЛЕВСКАЯ',     x: 648, y: 1290 },
    rabochaya:       { label: 'РАБОЧАЯ',         x: 648, y: 1362 },
    moskovskaya:     { label: 'МОСКОВСКАЯ',      x: 648, y: 1435, income: 5 },
    sibirsky_pr:     { label: 'СИБИРСКИЙ\nПРОСПЕКТ', x: 648, y: 1505 },
  };

  /*
   * Ветки. Порядок станций — вдоль линии.
   *  color     — цвет линии; stripe — центральная полоса (как у аэропортовской на схеме)
   *  openFee   — доплата за открытие ветки (постройку её первого перегона)
   *  via       — скругления: 'a>b': [{ corner:[x,y], r }]
   */
  const LINES = [
    {
      id: 'green', name: 'Центральная линия', color: '#8ee04f', labelColor: '#9cf060',
      openFee: 500,
      stations: ['kombinatskaya', 'neftekombinat', 'pl_litskevicha', 'pr_kultury', 'vuzovskaya',
        'agrarny_univ', 'starozag_roshcha', 'zeleny_ostrov', 'kemerovskaya', 'torgovy_centr',
        'ilyinskaya', 'transp_akademiya', 'tsirk', 'zhd_vokzal', 'trud'],
    },
    {
      id: 'pink', name: 'Левобережная линия', color: '#f483e6', labelColor: '#ff96f2',
      openFee: 0,
      stations: ['rokossovskogo', 'sobornaya', 'kristall', 'zarechnaya', 'biblioteka', 'torgovy_centr'],
      via: { 'kristall>zarechnaya': [{ corner: [180, 1058], r: 75 }] },
    },
    {
      id: 'red', name: 'Восточная линия', color: '#ef3535', labelColor: '#ff4d4d',
      openFee: 900,
      stations: ['torgovy_centr', 'marshala_zhukova', 'lermontovskaya', 'parkovaya', 'tupolevskaya',
        'rabochaya', 'moskovskaya', 'sibirsky_pr'],
      via: { 'marshala_zhukova>lermontovskaya': [{ corner: [648, 1058], r: 70 }] },
    },
    {
      id: 'yellow', name: 'Аэропортовская линия', color: '#e8262b', stripe: '#ffd51c', labelColor: '#ff4d4d',
      openFee: 1500,
      stations: ['aeroport', 'kamyshlovskaya', 'goryachiy_klyuch', 'druzhino', 'tyukalinskaya',
        'zakhlaminskaya', 'zapadnaya', 'solnechnaya', 'molodezhnaya', 'rokossovskogo'],
    },
  ];

  /*
   * Раскладки карты. Выбирается автоматически под форму экрана:
   *  portrait  — как на референсе;
   *  landscape — та же схема, отражённая по диагонали (x↔y): ветки идут горизонтально,
   *              подписи наклонные, как на горизонтальных схемах метро.
   */
  const LAYOUTS = {
    portrait: {
      map: { width: 988, height: 1607 },
      title: { x: 74, y: 80 },
      logo: { x: 588, y: 205 },
      icons: [
        { type: 'plane', x: 135, y: 187 },
        { type: 'train', x: 455, y: 357 },
        { type: 'train', x: 418, y: 1364 },
        { type: 'train', x: 608, y: 1436 },
        { type: 'bus',   x: 130, y: 898 },
        { type: 'anchor',x: 420, y: 1152 },
      ],
    },
    landscape: {
      transpose: true,
      map: { width: 1660, height: 988 },
      title: { x: 60, y: 930 },
      logo: { x: 300, y: 770 },
      icons: [
        { type: 'plane', x: 132, y: 180 },
        { type: 'train', x: 355, y: 455 },
        { type: 'train', x: 1362, y: 512 },
        { type: 'train', x: 1436, y: 588 },
        { type: 'bus',   x: 898, y: 240 },
        { type: 'anchor',x: 1150, y: 505 },
      ],
      // направление наклонных подписей по веткам: up — вверх-вправо, down — вниз-вправо
      lineLabels: { yellow: 'up', pink: 'up', green: 'down', red: 'down' },
      stations: {
        ilyinskaya:       { lbl: { diag: 'up' } },
        transp_akademiya: { lbl: { diag: 'up' } },
        tsirk:            { lbl: { diag: 'up' } },
        zhd_vokzal:       { lbl: { diag: 'up' } },
        trud:             { lbl: { diag: 'up' } },
        zarechnaya:       { lbl: { dx: 18, dy: 0, align: 'left' }, pill: { dx: -16, dy: 0, align: 'right' } },
        biblioteka:       { lbl: { dx: 18, dy: 0, align: 'left' }, pill: { dx: -16, dy: 0, align: 'right' } },
        torgovy_centr:    { lbl: { dx: -14, dy: -30, align: 'right' }, pill: { dx: -14, dy: 22, align: 'right' } },
        marshala_zhukova: { lbl: { dx: 18, dy: 0, align: 'left', oneLine: true }, pill: { dx: 18, dy: 23, align: 'left' } },
      },
    },
  };

  /* ─────────────── Параметры баланса ─────────────── */
  const BALANCE = {
    startStation: 'biblioteka',   // единственная реально построенная станция Омского метро
    startMoney: 200,              // ₽

    baseStationCost: 150,         // ₽ — цена второй станции
    costGrowth: 1.17,             // множитель цены за каждую построенную станцию
    interchangeCostMult: 1.5,     // пересадочные станции дороже

    stationIncome: 3,             // ₽/сек по умолчанию для станции
    segmentIncome: 2,             // ₽/сек за каждый перегон
    lineLengthBonus: 0.08,        // +8% к доходу перегонов ветки за каждый перегон сверх первого

    incidents: {
      firstDelay: 45,             // сек игрового времени до первой поломки
      minInterval: 20,
      maxInterval: 45,
      maxActive: 3,               // одновременно активных происшествий не больше
      trainChance: 0.3,           // доля поломок поездов
      stationShare: 0.5,          // среди участков: доля станций (остальное — перегоны)
    },

    repair: {
      stationBase: 60,
      segmentBase: 40,
      trainBase: 120,
      networkGrowth: 0.06,        // ремонт дорожает на 6% за каждую построенную станцию
      lostIncomeSeconds: 20,      // + столько секунд потерянного дохода
      trainLostIncomeSeconds: 12,
    },

    trains: {
      speed: 80,                  // ед. карты в сек
      dwell: 1.5,                 // стоянка на станции, сек
      trackOffset: 3.6,           // смещение встречных путей от оси линии
      turnExtent: 12,             // вылет петли разворота за конечную
    },

    autosaveSeconds: 5,
  };

  // Приоритет цвета подписи для пересадочных станций
  const LABEL_PRIORITY = ['green', 'pink', 'red', 'yellow'];

  // Сплошной цвет фона карты
  const BACKGROUND = '#1a4c8f';

  return { MAP, STATIONS, LINES, LAYOUTS, BACKGROUND, BALANCE, LABEL_PRIORITY };
})();
