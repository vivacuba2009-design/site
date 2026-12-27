/* Синапс · «Проектный контур» — демо-данные вымышленной компании «ПромВектор».
   Все организации, люди, суммы, даты и события вымышлены. Дата среза — 27.12.2026. */
window.DEMO_DATA = {
  meta: {
    product: 'Проектный контур',
    company: 'ПромВектор',
    companyNote: 'вымышленная инжиниринговая компания',
    today: '2026-12-27',
    prepared: '27.12.2026',
    week: '21–27 декабря 2026'
  },

  roles: {
    owner: {
      label: 'Собственник',
      name: 'Сергей Верещагин',
      note: 'Видит весь портфель, финансы, маржу, тендеры и отчёт.'
    },
    pm: {
      label: 'Руководитель проекта',
      name: 'Анна Ковалёва',
      note: 'Видит свои проекты, задачи, сроки и деньги. Маржа скрыта.'
    },
    manager: {
      label: 'Менеджер',
      name: 'Павел Тарасюк',
      note: 'Видит свои задачи, проекты с участием и документы. Без финансов, тендеров и отчёта.'
    }
  },

  landing: {
    roles: {
      owner: {
        label: 'Для собственника',
        note: 'Откроется роль «Собственник»',
        bullets: [
          'Портфель: договоры, освоено, получено, дебиторка и маржа',
          'Проекты под риском, ближайшие вехи и просроченные задачи',
          'Финансы, тендеры, контрагенты и отчёт для печати'
        ]
      },
      pm: {
        label: 'Для руководителя проекта',
        note: 'Откроется роль «Руководитель проекта» — Анна Ковалёва',
        bullets: [
          'Только свои проекты: котельная №2, вентиляция цеха №4, узел учёта газа',
          'Задачи и вехи своих проектов, сроки и статусы',
          'Смета и счета своих проектов — без маржи компании'
        ]
      },
      manager: {
        label: 'Для менеджера',
        note: 'Откроется роль «Менеджер» — Павел Тарасюк',
        bullets: [
          'Только свои задачи: 4 задачи, ни одной чужой',
          'Проекты, в которых участвует, и их документы',
          'Без финансов, тендеров, контрагентов и отчёта'
        ]
      }
    }
  },

  team: [
    { id: 'p1', name: 'Анна Ковалёва', position: 'Руководитель проекта', kind: 'pm' },
    { id: 'p2', name: 'Дмитрий Лещенко', position: 'Руководитель проекта', kind: 'pm' },
    { id: 'p3', name: 'Ольга Романюк', position: 'Руководитель проекта', kind: 'pm' },
    { id: 'e1', name: 'Игорь Мельник', position: 'Ведущий инженер', kind: 'member' },
    { id: 'e2', name: 'Марина Гурская', position: 'Инженер-электрик', kind: 'member' },
    { id: 'e3', name: 'Павел Тарасюк', position: 'Координатор проекта', kind: 'manager' },
    { id: 'e4', name: 'Светлана Жук', position: 'Сметчик', kind: 'member' }
  ],

  stages: [
    { id: 'design', label: 'Проектирование' },
    { id: 'realization', label: 'Реализация' },
    { id: 'acceptance', label: 'Приёмка' }
  ],

  counterparties: [
    { id: 'C-01', name: 'АО «Полесские Машины»', type: 'client', contact: 'Виктор Ковалёв', position: 'директор по развитию', city: 'Гомель' },
    { id: 'C-02', name: 'ООО «Северный Двор»', type: 'client', contact: 'Елена Гриневич', position: 'главный технолог', city: 'Минск' },
    { id: 'C-03', name: 'Завод «Орбита»', type: 'client', contact: 'Алексей Крук', position: 'главный инженер', city: 'Могилёв' },
    { id: 'C-04', name: 'ООО «Логистический парк „Запад“»', type: 'client', contact: 'Дарья Савич', position: 'директор по капстроительству', city: 'Брест' },
    { id: 'C-05', name: 'ООО «ТехноПласт»', type: 'client', contact: 'Игорь Лозовик', position: 'технический директор', city: 'Минск' },
    { id: 'C-06', name: 'ООО «АгроПарк „Вишнёвый“»', type: 'client', contact: 'Наталья Бартош', position: 'управляющая', city: 'Гродненская обл.' },
    { id: 'C-07', name: 'ООО «ЭлектроКомплект»', type: 'supplier', contact: 'Сергей Мельник', position: 'менеджер по продажам', city: 'Минск' },
    { id: 'C-08', name: 'ООО «ТеплоМонтаж»', type: 'contractor', contact: 'Павел Жук', position: 'начальник участка', city: 'Минск' }
  ],

  projects: [
    {
      id: 'P-01', name: 'Реконструкция котельной №2', clientId: 'C-01', pmId: 'p1', stage: 'realization',
      progress: 62, start: '2026-08-03', end: '2027-03-31', contract: 1840000, spent: 980000, received: 1100000,
      risk: 'mid', riskNote: 'Согласование схемы АВР занимает на 5 дней дольше плана.',
      team: ['p1', 'e1', 'e2', 'e3'],
      summary: 'Замена двух котлов, автоматика, шкафы управления и диспетчеризация котельной.'
    },
    {
      id: 'P-02', name: 'Автоматизация линии розлива', clientId: 'C-02', pmId: 'p2', stage: 'design',
      progress: 38, start: '2026-10-12', end: '2027-05-31', contract: 960000, spent: 310000, received: 288000,
      risk: 'low', riskNote: 'Рабочая документация выходит в срок.',
      team: ['p2', 'e1', 'e2'],
      summary: 'Проектирование АСУ линии розлива: датчики, шкафы, SCADA и пусконаладка.'
    },
    {
      id: 'P-03', name: 'Вентиляция цеха №4', clientId: 'C-03', pmId: 'p1', stage: 'realization',
      progress: 74, start: '2026-09-01', end: '2027-02-15', contract: 1250000, spent: 720000, received: 750000,
      risk: 'high', riskNote: 'Поставка вентустановки задержана на 4 дня; монтаж сдвинут.',
      team: ['p1', 'e1', 'e2', 'e3'],
      summary: 'Приточно-вытяжная вентиляция цеха: две вентустановки, воздуховоды, автоматика.'
    },
    {
      id: 'P-04', name: 'Энергоцентр логистического парка «Запад»', clientId: 'C-04', pmId: 'p3', stage: 'realization',
      progress: 51, start: '2026-06-15', end: '2027-04-30', contract: 2160000, spent: 1150000, received: 1080000,
      risk: 'mid', riskNote: 'ТУ на подключение к сети — ответ заказчика ожидается до 31.12.',
      team: ['p3', 'e1', 'e3', 'e4'],
      summary: 'Энергоцентр для логистического комплекса: распределение, резервное питание, учёт.'
    },
    {
      id: 'P-05', name: 'Узел учёта газа', clientId: 'C-05', pmId: 'p1', stage: 'acceptance',
      progress: 92, start: '2026-05-20', end: '2026-12-30', contract: 640000, spent: 430000, received: 576000,
      risk: 'low', riskNote: 'Осталась приёмка узла учёта; крайний срок 30.12.',
      team: ['p1', 'e2', 'e3'],
      summary: 'Проектирование, монтаж и приёмка узла коммерческого учёта газа.'
    },
    {
      id: 'P-06', name: 'Модернизация очистных сооружений', clientId: 'C-06', pmId: 'p2', stage: 'design',
      progress: 15, start: '2026-12-01', end: '2027-08-31', contract: 1320000, spent: 90000, received: 0,
      risk: 'low', riskNote: 'Проект на входе: исходные данные получены, концепция в работе.',
      team: ['p2', 'e1', 'e4'],
      summary: 'Предпроект и рабочая документация по модернизации очистных сооружений.'
    }
  ],

  tasks: [
    { id: 'T-101', projectId: 'P-01', title: 'Согласовать схему АВР с заказчиком', assigneeId: 'p1', due: '2026-12-24', status: 'doing', priority: 'high' },
    { id: 'T-102', projectId: 'P-01', title: 'Передать комплект рабочей документации', assigneeId: 'e1', due: '2026-12-29', status: 'doing', priority: 'high' },
    { id: 'T-103', projectId: 'P-01', title: 'Проверить спецификацию шкафов управления', assigneeId: 'e2', due: '2026-12-28', status: 'todo', priority: 'mid', parentId: 'T-102' },
    { id: 'T-104', projectId: 'P-01', title: 'Согласовать окна поставки оборудования', assigneeId: 'e3', due: '2026-12-27', status: 'doing', priority: 'high' },
    { id: 'T-105', projectId: 'P-01', title: 'Заказать кабельную продукцию', assigneeId: 'e1', due: '2027-01-12', status: 'todo', priority: 'mid' },
    { id: 'T-106', projectId: 'P-01', title: 'Смета по дополнительным работам', assigneeId: 'e4', due: '2026-12-30', status: 'todo', priority: 'mid' },
    { id: 'T-107', projectId: 'P-02', title: 'Получить исходные данные по линии розлива', assigneeId: 'p2', due: '2026-12-22', status: 'done', priority: 'mid' },
    { id: 'T-108', projectId: 'P-02', title: 'Собрать схему автоматизации', assigneeId: 'e1', due: '2027-01-09', status: 'doing', priority: 'high' },
    { id: 'T-109', projectId: 'P-02', title: 'Расчёт нагрузок по шкафам', assigneeId: 'e2', due: '2027-01-14', status: 'todo', priority: 'mid' },
    { id: 'T-110', projectId: 'P-02', title: 'Проверить планировку размещения датчиков', assigneeId: 'e1', due: '2026-12-31', status: 'todo', priority: 'mid', parentId: 'T-108' },
    { id: 'T-111', projectId: 'P-03', title: 'Согласовать замену вентустановки', assigneeId: 'p1', due: '2026-12-23', status: 'doing', priority: 'high' },
    { id: 'T-112', projectId: 'P-03', title: 'Монтаж воздуховодов, участок 2', assigneeId: 'e1', due: '2026-12-26', status: 'doing', priority: 'high' },
    { id: 'T-113', projectId: 'P-03', title: 'Проверить узлы крепления', assigneeId: 'e2', due: '2026-12-28', status: 'todo', priority: 'mid', parentId: 'T-112' },
    { id: 'T-114', projectId: 'P-03', title: 'Подготовить исполнительную схему', assigneeId: 'e2', due: '2027-01-10', status: 'todo', priority: 'mid' },
    { id: 'T-115', projectId: 'P-03', title: 'Закрыть акт скрытых работ', assigneeId: 'e3', due: '2026-12-28', status: 'todo', priority: 'mid' },
    { id: 'T-116', projectId: 'P-04', title: 'Согласовать подключение к сети', assigneeId: 'p3', due: '2026-12-29', status: 'doing', priority: 'high' },
    { id: 'T-117', projectId: 'P-04', title: 'Проверить проектную документацию', assigneeId: 'e1', due: '2027-01-08', status: 'doing', priority: 'mid' },
    { id: 'T-118', projectId: 'P-04', title: 'Обновить график поставок', assigneeId: 'e3', due: '2026-12-30', status: 'todo', priority: 'mid' },
    { id: 'T-119', projectId: 'P-04', title: 'Согласовать бюджет фазы 2', assigneeId: 'p3', due: '2027-01-15', status: 'todo', priority: 'low' },
    { id: 'T-120', projectId: 'P-05', title: 'Передать паспорт узла учёта', assigneeId: 'p1', due: '2026-12-25', status: 'done', priority: 'mid' },
    { id: 'T-121', projectId: 'P-05', title: 'Приёмка узла учёта с заказчиком', assigneeId: 'p1', due: '2026-12-29', status: 'doing', priority: 'high' },
    { id: 'T-122', projectId: 'P-05', title: 'Проверить акт приёмки', assigneeId: 'e3', due: '2026-12-31', status: 'todo', priority: 'mid', parentId: 'T-121' },
    { id: 'T-123', projectId: 'P-06', title: 'Собрать исходные данные по очистным', assigneeId: 'p2', due: '2026-12-27', status: 'doing', priority: 'high' },
    { id: 'T-124', projectId: 'P-06', title: 'Подготовить предпроектное решение', assigneeId: 'e1', due: '2027-01-20', status: 'todo', priority: 'mid' }
  ],

  milestones: [
    { id: 'M-01', projectId: 'P-01', title: 'Рабочая документация', date: '2026-12-20', done: true },
    { id: 'M-02', projectId: 'P-01', title: 'Поставка шкафов управления', date: '2027-01-25', done: false },
    { id: 'M-03', projectId: 'P-01', title: 'Пусконаладка', date: '2027-02-20', done: false },
    { id: 'M-04', projectId: 'P-01', title: 'Сдача объекта', date: '2027-03-31', done: false },
    { id: 'M-05', projectId: 'P-02', title: 'Согласование концепции', date: '2026-12-10', done: true },
    { id: 'M-06', projectId: 'P-02', title: 'Рабочий проект', date: '2027-01-30', done: false },
    { id: 'M-07', projectId: 'P-02', title: 'Закупка оборудования', date: '2027-03-10', done: false },
    { id: 'M-08', projectId: 'P-02', title: 'Сдача объекта', date: '2027-05-31', done: false },
    { id: 'M-09', projectId: 'P-03', title: 'Монтаж воздуховодов', date: '2026-12-28', done: false },
    { id: 'M-10', projectId: 'P-03', title: 'Пусконаладка', date: '2027-01-25', done: false },
    { id: 'M-11', projectId: 'P-03', title: 'Сдача объекта', date: '2027-02-15', done: false },
    { id: 'M-12', projectId: 'P-03', title: 'Рабочая документация', date: '2026-10-15', done: true },
    { id: 'M-13', projectId: 'P-04', title: 'Подключение к сети', date: '2026-12-31', done: false },
    { id: 'M-14', projectId: 'P-04', title: 'Монтаж силовых линий', date: '2027-02-10', done: false },
    { id: 'M-15', projectId: 'P-04', title: 'Пусконаладка', date: '2027-03-25', done: false },
    { id: 'M-16', projectId: 'P-04', title: 'Сдача объекта', date: '2027-04-30', done: false },
    { id: 'M-17', projectId: 'P-05', title: 'Монтаж узла учёта', date: '2026-11-30', done: true },
    { id: 'M-18', projectId: 'P-05', title: 'Приёмка заказчиком', date: '2026-12-29', done: false },
    { id: 'M-19', projectId: 'P-05', title: 'Подписание акта', date: '2026-12-30', done: false },
    { id: 'M-20', projectId: 'P-06', title: 'Исходные данные', date: '2026-12-20', done: true },
    { id: 'M-21', projectId: 'P-06', title: 'Предпроектное решение', date: '2027-01-23', done: false },
    { id: 'M-22', projectId: 'P-06', title: 'Защита концепции', date: '2027-02-10', done: false },
    { id: 'M-23', projectId: 'P-06', title: 'Договор на проектирование', date: '2027-03-05', done: false },
    { id: 'M-24', projectId: 'P-06', title: 'Рабочая документация', date: '2027-06-30', done: false }
  ],

  invoices: [
    { id: 'INV-038', projectId: 'P-03', amount: 400000, issued: '2026-09-20', due: '2026-10-05', paidOn: '2026-10-05' },
    { id: 'INV-039', projectId: 'P-04', amount: 480000, issued: '2026-08-01', due: '2026-08-20', paidOn: '2026-08-19' },
    { id: 'INV-041', projectId: 'P-01', amount: 520000, issued: '2026-10-01', due: '2026-10-15', paidOn: '2026-10-14' },
    { id: 'INV-042', projectId: 'P-04', amount: 600000, issued: '2026-10-10', due: '2026-10-30', paidOn: '2026-10-29' },
    { id: 'INV-044', projectId: 'P-02', amount: 288000, issued: '2026-11-25', due: '2026-12-10', paidOn: '2026-12-09' },
    { id: 'INV-045', projectId: 'P-03', amount: 350000, issued: '2026-11-01', due: '2026-11-15', paidOn: '2026-11-14' },
    { id: 'INV-046', projectId: 'P-01', amount: 580000, issued: '2026-11-05', due: '2026-11-20', paidOn: '2026-11-19' },
    { id: 'INV-047', projectId: 'P-05', amount: 576000, issued: '2026-12-02', due: '2026-12-15', paidOn: '2026-12-14' },
    { id: 'INV-049', projectId: 'P-03', amount: 300000, issued: '2026-12-01', due: '2026-12-25', paidOn: null },
    { id: 'INV-050', projectId: 'P-01', amount: 320000, issued: '2026-12-15', due: '2027-01-15', paidOn: null },
    { id: 'INV-051', projectId: 'P-02', amount: 240000, issued: '2026-12-20', due: '2027-01-05', paidOn: null },
    { id: 'INV-052', projectId: 'P-04', amount: 350000, issued: '2026-12-18', due: '2026-12-31', paidOn: null },
    { id: 'INV-053', projectId: 'P-05', amount: 64000, issued: '2026-12-20', due: '2027-01-20', paidOn: null }
  ],

  meetings: [
    { id: 'MT-01', projectId: 'P-03', date: '2026-12-28', time: '11:00', title: 'Согласование замены вентустановки', participants: ['p1', 'e1'] },
    { id: 'MT-02', projectId: 'P-05', date: '2026-12-29', time: '15:00', title: 'Приёмка узла учёта', participants: ['p1', 'e3'] },
    { id: 'MT-03', projectId: 'P-01', date: '2026-12-30', time: '10:00', title: 'Штаб проекта: готовность к поставке', participants: ['p1', 'e1', 'e3'] },
    { id: 'MT-04', projectId: 'P-01', date: '2027-01-12', time: '14:00', title: 'Согласование схемы АВР', participants: ['p1', 'e2'] },
    { id: 'MT-05', projectId: 'P-04', date: '2027-01-15', time: '11:30', title: 'Согласование подключения к сети', participants: ['p3', 'e1', 'e3'] },
    { id: 'MT-06', projectId: 'P-02', date: '2027-01-19', time: '16:00', title: 'Защита рабочей документации', participants: ['p2', 'e1'] }
  ],

  tenders: [
    { id: 'TN-01', title: 'Реконструкция насосной станции', clientId: 'C-04', amount: 780000, deadline: '2027-01-12', status: 'submitted', probability: 0.6, pmId: 'p1' },
    { id: 'TN-02', title: 'Автоматизация склада готовой продукции', clientId: 'C-02', amount: 1450000, deadline: '2027-01-20', status: 'preparing', probability: 0.35, pmId: 'p2' },
    { id: 'TN-03', title: 'Реконструкция системы аспирации', clientId: 'C-03', amount: 520000, deadline: '2027-01-08', status: 'preparing', probability: 0.5, pmId: 'p1' },
    { id: 'TN-04', title: 'Энергоснабжение цеха №2', clientId: 'C-05', amount: 900000, deadline: '2026-12-10', status: 'lost', probability: 0, pmId: 'p3' },
    { id: 'TN-05', title: 'Модернизация котельной', clientId: 'C-01', amount: 1100000, deadline: '2026-11-21', status: 'won', probability: 1, pmId: 'p2' }
  ],

  documents: [
    { id: 'DOC-01', projectId: 'P-01', title: 'Договор №14/26 — реконструкция котельной №2', type: 'Договор', status: 'signed', date: '2026-08-01', version: 'v1' },
    { id: 'DOC-02', projectId: 'P-01', title: 'Смета №3 — дополнительные работы', type: 'Смета', status: 'review', date: '2026-12-22', version: 'v2' },
    { id: 'DOC-03', projectId: 'P-01', title: 'Акт скрытых работ №7', type: 'Акт', status: 'draft', date: '2026-12-24', version: 'v1' },
    { id: 'DOC-04', projectId: 'P-02', title: 'Договор №18/26 — линия розлива', type: 'Договор', status: 'signed', date: '2026-10-05', version: 'v1' },
    { id: 'DOC-05', projectId: 'P-02', title: 'Рабочий проект линии розлива', type: 'Проект', status: 'review', date: '2026-12-19', version: 'v2' },
    { id: 'DOC-06', projectId: 'P-02', title: 'Опросный лист по датчикам', type: 'Опрос', status: 'draft', date: '2026-12-23', version: 'v1' },
    { id: 'DOC-07', projectId: 'P-03', title: 'Договор №16/26 — вентиляция цеха №4', type: 'Договор', status: 'signed', date: '2026-08-25', version: 'v1' },
    { id: 'DOC-08', projectId: 'P-03', title: 'Схема вентиляции — финальная версия', type: 'Схема', status: 'overdue', date: '2026-12-23', version: 'v3' },
    { id: 'DOC-09', projectId: 'P-03', title: 'Акт скрытых работ №5', type: 'Акт', status: 'signed', date: '2026-12-08', version: 'v1' },
    { id: 'DOC-10', projectId: 'P-04', title: 'Договор №09/26 — энергоцентр «Запад»', type: 'Договор', status: 'signed', date: '2026-06-01', version: 'v1' },
    { id: 'DOC-11', projectId: 'P-04', title: 'ТУ на подключение к сети', type: 'ТУ', status: 'review', date: '2026-12-25', version: 'v1' },
    { id: 'DOC-12', projectId: 'P-04', title: 'График поставок, фаза 2', type: 'График', status: 'draft', date: '2026-12-26', version: 'v1' },
    { id: 'DOC-13', projectId: 'P-05', title: 'Паспорт узла учёта газа', type: 'Паспорт', status: 'signed', date: '2026-12-18', version: 'v2' },
    { id: 'DOC-14', projectId: 'P-05', title: 'Акт приёмки узла учёта', type: 'Акт', status: 'review', date: '2026-12-26', version: 'v1' },
    { id: 'DOC-15', projectId: 'P-06', title: 'Договор №21/26 — очистные сооружения', type: 'Договор', status: 'signed', date: '2026-11-20', version: 'v1' },
    { id: 'DOC-16', projectId: 'P-06', title: 'Исходные данные по очистным', type: 'Опрос', status: 'draft', date: '2026-12-24', version: 'v1' }
  ],

  report: {
    actions: [
      { projectId: 'P-03', text: 'Согласовать замену вентустановки до 28.12 и закрыть просроченный счёт INV-049 на 300 000 BYN.' },
      { projectId: 'P-05', text: 'Принять узел учёта до 30.12 — от этого зависит финальный платёж 64 000 BYN.' },
      { projectId: 'P-04', text: 'Получить ответ по ТУ на подключение к сети до 31.12 и снять риск сдвига монтажа.' },
      { projectId: 'P-01', text: 'Ускорить согласование схемы АВР: срок сдвинулся на 5 дней, следующая веха — поставка шкафов 25.01.' }
    ]
  }
};
