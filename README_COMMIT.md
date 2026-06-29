# 🎯 RUB Converter v2.0 - Готово к коммиту

## ✅ Статус

Все файлы успешно созданы и сохранены в папке:
`C:\Users\simular\AppData\Roaming\simular-unified-ui\SimularFiles\artifacts\`

## 📋 Быстрая инструкция по коммиту

### Шаг 1: Скопируйте файлы в репозиторий

```bash
cd /path/to/rub-converter

# Создайте папку shared
mkdir shared

# Скопируйте файлы из artifacts:
cp artifacts/manifest.json ./
cp artifacts/background.js ./
cp artifacts/content.js ./
cp artifacts/popup.html ./
cp artifacts/popup.js ./
cp artifacts/rates-provider.js ./
cp artifacts/selection-tooltip.js ./
cp artifacts/shared-convert.js ./shared/convert.js
```

### Шаг 2: Коммит и пуш

```bash
git checkout -b feature/google-finance-tooltip
git add .
git commit -m "feat: Google Finance tooltip + architecture refactoring

✨ New Features:
- Selection tooltip showing conversions on text highlight
- Google Finance as primary rate source (direct RUB→USD, RUB→BYN pairs)
- Fallback chain: Google Finance → myfin.by → hardcoded rates

🏗️ Architecture:
- shared/convert.js: Unified parsing utilities (RUB_PATTERNS, parseAmount, formatPrice)
- rates-provider.js: Modular rate provider with multiple sources
- ES module structure for service worker (Manifest V3)

🐛 Bug Fixes:
- Fixed greedy regex capturing phone numbers/years
- Deterministic Russian decimal format handling (1,50 vs 1,500)
- Popup now shows fallback indicator and rate source

🎨 UX Improvements:
- Tooltip with Shadow DOM (no style conflicts)
- Source badge in popup (myfin.by / Google Finance / Fallback)
- Dark theme support for tooltip
- Debounced selection handling (200ms)"

git push origin feature/google-finance-tooltip
```

### Шаг 3: Создайте Pull Request на GitHub

1. Откройте https://github.com/yarromir/rub-converter/pulls
2. Нажмите "New Pull Request"
3. Base: main ← Compare: feature/google-finance-tooltip
4. Title: "feat: Google Finance tooltip + architecture refactoring"
5. Вставьте описание выше

---

## 📁 Список файлов (8 шт.)

| Файл | Статус | Описание |
|------|--------|----------|
| manifest.json | ОБНОВЛЁН | v2.0.0, добавлен google.com, ES module |
| background.js | ОБНОВЛЁН | ES module, unified provider, два cache |
| content.js | ОБНОВЛЁН | Рефакторинг с shared/convert.js |
| popup.html | ОБНОВЛЁН | Source badge, fallback indicator |
| popup.js | ОБНОВЛЁН | Отображение источника курсов |
| rates-provider.js | НОВЫЙ | Google Finance + myfin + fallback |
| selection-tooltip.js | НОВЫЙ | Tooltip при выделении текста |
| shared/convert.js | НОВЫЙ | Общие утилиты парсинга (из shared-convert.js) |

---

## 🧪 Тестирование после деплоя

### 1. Загрузите расширение
```
chrome://extensions
→ Developer mode ON
→ Load unpacked
→ Выберите папку rub-converter/
```

### 2. Проверьте inline-бейджи
- Откройте https://avito.ru или https://ozon.ru
- Должны появиться зелёные бейджи с USD/BYN рядом с рублёвыми ценами

### 3. Проверьте tooltip
- Выделите текст "цена 5000 руб" на любой странице
- Должен показаться тултип с конвертацией и надписью "Google Finance"

### 4. Проверьте popup
- Кликните по иконке расширения
- Должны показаться курсы с индикатором источника (Google Finance или myfin.by)
- Попробуйте "Refresh Rates"

### 5. Проверьте fallback
- Отключите интернет
- Откройте popup
- Должен показаться "Warning: All sources unavailable" и источник "Fallback"

---

## 🔧 Если что-то не работает

### Google Finance rates не загружаются
**Консоль показывает:** "Failed to parse Google Finance rates"

**Решение:** HTML-структура Google Finance изменилась. Откройте `rates-provider.js`, функция `parseGoogleFinancePrice()`, добавьте новые селекторы.

**Как найти правильный селектор:**
1. Откройте https://www.google.com/finance/quote/RUB-USD
2. F12 → Elements → найдите элемент с ценой (например, 0.01095)
3. Посмотрите class или data-атрибут
4. Добавьте в parseGoogleFinancePrice()

### Tooltip не появляется
**Проверьте консоль:** F12 → Console → должно быть `[RUB Tooltip] Failed to load Google Finance rates`

**Причина:** shared/convert.js не загружен раньше selection-tooltip.js

**Решение:** В manifest.json порядок должен быть:
```json
"js": ["shared/convert.js", "content.js", "selection-tooltip.js"]
```

### ES module import error
**Консоль показывает:** "Unexpected token 'import'"

**Решение:** Проверьте manifest.json:
```json
"background": {
  "service_worker": "background.js",
  "type": "module"
}
```

---

## 📊 Технические детали

### Google Finance парсинг (rates-provider.js)
Использует 3 fallback-метода:
1. Class `.YMlKec` (основной контейнер цены)
2. Атрибут `data-last-price`
3. JSON-LD structured data

### Курсы
- **Google Finance:** Прямые пары RUB→USD, RUB→BYN
- **myfin.by:** Кросс-курс через BYN (менее точно)
- **Fallback:** Хардкод 0.01095 USD, 0.0358 BYN

### Кэширование
- TTL: 30 минут
- Два раздельных кэша: `exchange_rates` (myfin), `gf_rates` (Google Finance)
- Обновление: chrome.alarms каждые 30 мин

### Shadow DOM (tooltip)
- z-index: 2147483647 (максимальный)
- mode: 'closed' (защита от внешних скриптов)
- Позиционирование с учётом viewport boundaries

---

## 🎨 Архитектурная диаграмма

```
┌─────────────────────────────────────────────────┐
│              User Browser (Chrome)              │
├─────────────────────────────────────────────────┤
│                                                 │
│  ┌──────────────────────────────────────────┐  │
│  │         Content Scripts (page)           │  │
│  │  ┌────────────┐  ┌──────────────────┐    │  │
│  │  │ content.js │  │ selection-       │    │  │
│  │  │  (badges)  │  │  tooltip.js      │    │  │
│  │  └─────┬──────┘  └─────┬────────────┘    │  │
│  │        │                │                 │  │
│  │        └────────┬───────┘                 │  │
│  │                 │                         │  │
│  │        ┌────────▼────────┐                │  │
│  │        │ shared/         │                │  │
│  │        │  convert.js     │                │  │
│  │        │ (utilities)     │                │  │
│  │        └─────────────────┘                │  │
│  └───────────────┬──────────────────────────┘  │
│                  │ chrome.runtime.sendMessage  │
│                  │                             │
│  ┌───────────────▼──────────────────────────┐  │
│  │    Background Service Worker             │  │
│  │  ┌───────────────────────────────────┐   │  │
│  │  │       background.js               │   │  │
│  │  │  (handles GET_RATES messages)     │   │  │
│  │  └─────────────┬─────────────────────┘   │  │
│  │                │                          │  │
│  │  ┌─────────────▼─────────────────────┐   │  │
│  │  │      rates-provider.js            │   │  │
│  │  │  ┌──────────────┐ ┌────────────┐  │   │  │
│  │  │  │ Google       │ │ myfin.by   │  │   │  │
│  │  │  │ Finance      │ │  parser    │  │   │  │
│  │  │  └──────────────┘ └────────────┘  │   │  │
│  │  │         │                 │        │   │  │
│  │  │         └────────┬────────┘        │   │  │
│  │  │                  │                 │   │  │
│  │  │         ┌────────▼────────┐        │   │  │
│  │  │         │  Fallback rates │        │   │  │
│  │  │         └─────────────────┘        │   │  │
│  │  └───────────────────────────────────┘   │  │
│  └──────────────────────────────────────────┘  │
│                                                 │
│  ┌──────────────────────────────────────────┐  │
│  │              popup.html/js               │  │
│  │  (displays rates + source indicator)     │  │
│  └──────────────────────────────────────────┘  │
└─────────────────────────────────────────────────┘
```

---

## 🚀 Готово к запуску!

Все файлы в папке artifacts ждут коммита.
Следуйте инструкциям выше и создайте PR.

Удачи! 🎉
