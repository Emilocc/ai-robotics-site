# ИИ в робототехнике — интерактивный одностраничный сайт (v2)

Одностраничный сайт уровня «Active Theory» по теме **«Искусственный интеллект в робототехнике»**.
Лабораторная работа № 8 (Web), курс «Информатика», **КНИТУ-КАИ, 2026**.

> ⚠️ Изображения и видеообразы роботов Boston Dynamics (Spot, Atlas) принадлежат
> © Boston Dynamics и используются здесь исключительно в **образовательных целях**
> (учебная лабораторная работа). Коммерческое использование запрещено.

---

## Быстрый старт (для проверки работы)

**Вариант 1 — одной кнопкой (рекомендуется):**

1. Дважды кликните `start.bat`
2. Откроется браузер на `http://127.0.0.1:8123/`

**Вариант 2 — вручную любым статическим сервером:**

```bash
cd dist
python -m http.server 8123
# или
npx serve dist
```

**Вариант 3 — режим разработки (Vite dev server, HMR):**

```bash
cd app
pnpm install
pnpm dev
```

**Пересборка production-версии:**

```bash
cd app
pnpm build      # результат появится в ../dist
```

---

## Технологический стек

| Слой                | Технология                                                   |
|---------------------|--------------------------------------------------------------|
| Сборка              | Vite 5 (ES-модули, base `./`)                                |
| Язык                | Vanilla JS, ES6-модули (без фреймворков)                     |
| 3D                  | Three.js 0.160 + OrbitControls, GLTFLoader, DRACOLoader      |
| Шейдеры             | GLSL (ShaderMaterial: частицы силуэта Spot)                  |
| Анимация            | GSAP 3 + ScrollTrigger + Lenis (плавный скролл)              |
| Формулы             | KaTeX (рендер из `data-tex` — не plain-текст!)               |
| Шрифты              | Space Grotesk (латиница) + Unbounded (кириллица) + Inter     |
| Палитра             | `#0a0e27` · `#000000` · `#ff4d00` · `#00d9ff`                |

## Структура секций

1. **HERO** — видеофон Spot + 1000+ GLSL-частиц, складывающихся в силуэт робота; заголовок «ИИ В РОБОТОТЕХНИКЕ»; CTA «Исследовать».
2. **INDUSTRIAL** — интерактивный 3D-манипулятор (двухзвенный IK) с OrbitControls; видео обучения роборуки; KaTeX-формула функции потерь; слайдер «хаос → попытки → мастерство».
3. **SERVICE** — полноэкранное видео Spot + LiDAR-развертка точек на canvas-оверлее; два уравнения фильтра Калмана (KaTeX).
4. **MEDICAL** — интерактив: трясущиеся «руки» против ИИ-стабилизации (слайдер силы тремора); видео хирургического робота; матрица Якобиана 3×3 как главный эффект (KaTeX).
5. **HRI** — кобот (RobotExpressive.glb через DRACO) физически отскакивает от курсора; зона безопасности; уравнение impedance-управления (KaTeX).
6. **FUTURE/FOOTER** — рой из 100 бойдс-дронов, собирающихся в слово «БУДУЩЕЕ»; уравнения boids (KaTeX); контрольные вопросы, источники, автор, дисклеймер.

## Структура проекта

```
Сайт ИИ в робототехнике/
├── start.bat              # запуск сайта двойным кликом
├── server.cjs             # мини-статический сервер для dist
├── dist/                  # ГОТОВАЯ СБОРКА (открывать через сервер)
│   ├── index.html
│   ├── assets/            # js/css-бандл + шрифты KaTeX
│   ├── media/             # видео и изображения
│   ├── models/            # RobotExpressive.glb
│   └── draco/             # DRACO-декодер (wasm)
├── app/                   # исходники Vite-проекта
│   ├── index.html         # разметка 6 секций
│   ├── vite.config.js
│   ├── package.json
│   ├── public/            # копируется в dist как есть
│   │   ├── media/
│   │   ├── models/
│   │   └── draco/
│   └── src/
│       ├── main.js        # точка входа, порядок инициализации
│       ├── styles/style.css
│       └── modules/
│           ├── preloader.js   # прелоадер + hero-интро
│           ├── smooth.js      # Lenis + ScrollTrigger sync
│           ├── cursor.js      # кастомный курсор
│           ├── hero.js        # GLSL-частицы силуэта Spot
│           ├── industrial.js  # 3D IK-манипулятор
│           ├── service.js     # LiDAR-оверлей
│           ├── medical.js     # тремор/стабилизация + Якобиан
│           ├── hri.js         # кобот + DRACO + пружина
│           ├── footer.js      # рой boids → «БУДУЩЕЕ»
│           ├── katex-render.js
│           └── common.js      # lazy-видео, rail, reveals
└── v1-archive/            # первая (классическая) версия сайта
```

## Медиа и лицензии

| Файл                    | Источник                        | Лицензия                    |
|-------------------------|---------------------------------|------------------------------|
| `spot-hero.webm`        | Wikimedia Commons               | CC BY-SA 4.0                 |
| `robot-arm-lab.webm`    | Wikimedia Commons               | CC BY 4.0                    |
| `surgical-robot.ogv`    | PLOS ONE / Wikimedia Commons    | CC BY 4.0                    |
| `spot-*.jpg`, `atlas-*` | bostondynamics.com (press)      | © Boston Dynamics (edu only) |
| `RobotExpressive.glb`   | three.js r160 examples          | CC0 / MIT (three.js)         |

Видео подключаются с `muted autoplay loop playsinline preload="metadata"`
и лениво запускаются через Intersection Observer (пауза вне вьюпорта).

## Примечания

- Шрифт Space Grotesk не содержит кириллицы — заголовки на русском автоматически
  рендерятся Unbounded (указан первым в fallback-цепочке `--font-display-ru`).
- Формулы набираются в HTML как `<span class="katex-formula" data-tex="...">` и
  рендерятся KaTeX на клиенте; исходники TeX видны прямо в разметке.
- При `prefers-reduced-motion` частицы, скролл-анимации и авто-видео отключаются.
