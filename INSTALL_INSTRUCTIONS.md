# RUB Price Converter v2.0 - Полная инструкция по установке

## 📦 Список всех файлов для коммита

Все обновлённые файлы сохранены в папке artifacts. Структура репозитория после обновления:

```
rub-converter/
├── manifest.json (ОБНОВЛЁН)
├── background.js (ОБНОВЛЁН - теперь ES module)
├── content.js (ОБНОВЛЁН - рефакторинг)
├── popup.html (ОБНОВЛЁН - индикатор источника)
├── popup.js (ОБНОВЛЁН)
├── rates-provider.js (НОВЫЙ - unified provider)
├── selection-tooltip.js (НОВЫЙ - тултип при выделении)
├── shared/
│   └── convert.js (НОВЫЙ - общие утилиты)
└── icons/ (без изменений)
```

## 🚀 Как закоммитить в GitHub

### Вариант 1: Через Git CLI (рекомендуется)

```bash
# 1. Клонируйте репозиторий (если ещё не клонирован)
git clone https://github.com/yarromir/rub-converter.git
cd rub-converter

# 2. Создайте ветку для новой фичи
git checkout -b feature/google-finance-tooltip

# 3. Скопируйте файлы из artifacts в корень репозитория:
# - manifest.json
# - background.js
# - content.js
# - popup.html
# - popup.js
# - rates-provider.js
# - selection-tooltip.js

# 4. Создайте папку shared/ и скопируйте туда:
mkdir shared
# - shared-convert.js → переименовать в shared/convert.js

# 5. Добавьте все изменения
git add .

# 6. Закоммитьте
git commit -m "feat: Google Finance tooltip + refactoring

- Add selection tooltip with Google Finance rates
- Refactor shared utilities (convert.js)
- Unified rates provider (myfin + google-finance + fallback)
- Fixed regex bugs (greedy matching, RU decimal format)
- Popup now shows rate source indicator
- ES module structure for service worker"

# 7. Запушьте ветку
git push origin feature/google-finance-tooltip

# 8. Создайте Pull Request на GitHub
```

### Вариант 2: Через GitHub Web UI

1. Откройте https://github.com/yarromir/rub-converter
2. Нажмите "Add file" → "Upload files"
3. Перетащите все файлы из artifacts (переименуйте shared-convert.js в convert.js и положите в папку shared/)
4. Commit message: `feat: Google Finance tooltip + refactoring`
5. Выберите "Create a new branch" → назовите `feature/google-finance-tooltip`
6. Создайте Pull Request

## 📝 Что изменилось (для commit message / PR description)

### ✨ Новая фича: Selection Tooltip
- При выделении текста с рублёвыми суммами показывается тултип с конвертацией
- Источник курсов — Google Finance (публичная страница /finance/quote/)
- Shadow DOM для изоляции стилей
- Debounce 200ms, скрытие при скролле/клике
- Поддержка тёмной темы

### 🏗️ Архитектурный рефакторинг
- **shared/convert.js** — общие утилиты (RUB_PATTERNS, parseAmount, formatPrice)
- **rates-provider.js** — unified provider с fallback-цепочкой:
  1. Google Finance (прямые пары RUB→USD, RUB→BYN)
  2. myfin.by (legacy)
  3. Hardcoded fallback
- **background.js** — ES module (type: "module"), новый handler GET_RATES_GOOGLEFINANCE

### 🐛 Исправленные баги
- Жадный regex больше не захватывает телефоны/года (ограничение на группы по 3 цифры)
- Детерминированное правило для RU-формата: "1,50" = 1.50₽ (копейки), "1,500" = 1500₽
- Popup показывает fallback-индикатор (Warning + источник курса)

### 🎨 UX улучшения
- Popup: бейдж источника курса (myfin.by / Google Finance / Fallback)
- Inline-бейджи: переиспользуют formatPrice из shared/convert.js
- Тултип: компактный дизайн, timestamp курсов

## 🧪 Тестирование после установки

### Чек-лист:
1. ✅ Загрузить расширение в Chrome (chrome://extensions → Developer mode → Load unpacked)
2. ✅ Открыть avito.ru или ozon.ru — должны появиться inline-бейджи с USD/BYN
3. ✅ Выделить текст "цена 5000 руб" — должен показаться тултип с Google Finance
4. ✅ Открыть popup — проверить, что источник курса отображается (myfin.by или Google Finance)
5. ✅ Проверить fallback: отключить интернет → popup должен показать "Using fallback rates"

### Тестовые страницы:
- avito.ru (множество цен, разные форматы)
- ozon.ru (SPA, динамическая подгрузка)
- Wikipedia RU (текст с вкраплениями сумм)

## 📊 Структура файлов (детали)

### manifest.json
- Версия: 2.0.0
- Добавлен host_permissions для `https://www.google.com/*`
- background.service_worker: type="module"
- content_scripts: подключены shared/convert.js, selection-tooltip.js

### shared/convert.js
- RUB_PATTERNS (улучшенные regex с ограничением на группы)
- parseAmount() — RU-формат с детерминированным правилом для запятой
- formatPrice() — Intl.NumberFormat
- findRubAmount() — находит первую RUB-сумму в тексте

### rates-provider.js (ES module)
- fetchGoogleFinanceRates() — парсит HTML Google Finance (3 fallback-метода)
- fetchMyfinRates() — legacy myfin.by
- getRates(provider) — unified interface с fallback-цепочкой
- export { getRates, CACHE_DURATION_MS }

### background.js
- import { getRates } из rates-provider.js
- Два cache keys: MYFIN_CACHE_KEY, GFINANCE_CACHE_KEY
- Handlers: GET_RATES, GET_RATES_GOOGLEFINANCE, REFRESH_RATES
- chrome.alarms: обновление обоих провайдеров каждые 30 мин

### content.js
- Использует window.RubConverter из shared/convert.js
- Inline-бейджи как раньше, но с рефакторингом parseAmount/formatPrice
- MutationObserver + debounce

### selection-tooltip.js
- Слушает mouseup + selectionchange
- Shadow DOM (z-index 2147483647)
- Показывает курсы из GET_RATES_GOOGLEFINANCE
- Позиционирование с учётом viewport boundaries

### popup.html / popup.js
- Отображение source badge (myfin.by / Google Finance / Fallback)
- Warning-индикатор при fallback
- Кнопка Refresh Rates

## 🔧 Возможные проблемы и решения

### Google Finance парсинг не работает
- **Симптом:** source всегда "myfin" или "fallback"
- **Причина:** HTML-структура Google Finance изменилась
- **Решение:** Обновить parseGoogleFinancePrice() в rates-provider.js (добавить новые селекторы)

### ES module import не работает в background.js
- **Симптом:** "Unexpected token 'import'" в консоли
- **Причина:** manifest.json не содержит `"type": "module"` в background
- **Решение:** Проверить, что manifest.json содержит:
  ```json
  "background": {
    "service_worker": "background.js",
    "type": "module"
  }
  ```

### Тултип не появляется
- **Симптом:** Выделение текста не показывает тултип
- **Причина:** shared/convert.js не загружен раньше selection-tooltip.js
- **Решение:** В manifest.json порядок должен быть: ["shared/convert.js", "content.js", "selection-tooltip.js"]

## 📞 Контакты

Вопросы / баги → GitHub Issues: https://github.com/yarromir/rub-converter/issues
