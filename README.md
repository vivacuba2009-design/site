# Синапс — песочница synaps.bond

Демонстрационная страница турбота для турфирм.

## Структура

| Путь | Что |
|---|---|
| `public/index.html` | главная: hero, демо чата, выгоды, процесс, цены, вопросы |
| `public/style.css` | оформление, тёмная тема, адаптив |
| `public/app.js` | диалог демо: сценарий заявки, маска телефона, карточка, мок менеджера |
| `public/bot-engine.js` | движок: интенты + календарь («новый год», «31.12», «в январе») |
| `public/tours.json` | база демо: 11 вымышленных туров, новогодние даты |
| `public/privacy.html` | политика конфиденциальности |
| `public/404.html` | страница ошибки |
| `src/index.js` | воркер: статика + `POST /api/chat` (ИИ) + `/api/telegram/<hash>` (бот) |
| `src/ai.js` | один ИИ-слой для сайта и бота: модель формулирует, числа проверяются по `tours.json` |
| `src/telegram.js` | Telegram-бот: `/start`, кнопки направлений, туры, заявка в чат владельца |
| `wrangler.jsonc` | Cloudflare Workers: `main` + статика из `public` через ASSETS |

## Правки

Туры — в `public/tours.json`, тексты — в `public/index.html`, интенты — в `public/bot-engine.js`.
После правки: коммит и push, Cloudflare пересоберёт сам.

## ИИ-ответы (`/api/chat`)

Включаются, только когда движок не разобрал вопрос. Ключ живёт в секрете воркера:

- **на проде**: Cloudflare → Workers & Pages → `site` → Settings → Variables and Secrets → Add → Type **Secret**, Name `SYNAPS_DEEPSEEK_KEY`;
- **локально**: строка `SYNAPS_DEEPSEEK_KEY:` в `~/.dsh/.credentials.yaml` (файл вне репозитория);
- в код, `wrangler.jsonc` и `tours.json` ключ не кладём никогда.

Правила ответа: ИИ берёт факты только из `tours.json`; числа в ответе проверяются (цена/даты/длительность должны быть в базе), иначе ответ отбрасывается. При недоступном API демо отвечает обычным движком.

## Telegram-бот

Тот же воркер, вебхук Telegram. Токен — секрет `SYNAPS_TELEGRAM_TOKEN` (в дашборде, как и ключ ИИ).
Адрес вебхука содержит секретный путь: `https://synaps.bond/api/telegram/<первые 16 символов sha256(токен)>`. Без него — 403.
Заявки из бота уходят в чат `SYNAPS_TELEGRAM_CHAT_ID` (если не задан — в чат того, кто писал).
Поставить вебхук:

```powershell
$token = "<токен>"
$hash = (Get-FileHash -InputStream ([IO.MemoryStream]::new([Text.Encoding]::UTF8.GetBytes($token))) -Algorithm SHA256).Hash.ToLower().Substring(0,16)
Invoke-RestMethod "https://api.telegram.org/bot$token/setWebhook" -Method Post -Body @{ url = "https://synaps.bond/api/telegram/$hash" }
```

## Демо «ИИ-отдел продаж» — rop.synaps.bond

Отдельный воркер **`synaps-rop`** (конфиг `wrangler.rop.jsonc`, скрипт `src/rop.js`) отдаёт только статику из папки `rop/`. Это копия прототипа из ветки «Синапс — демо-кабинет» (`public/sales`): обложка, кабинет, демо-данные «ДомСтрой». Свои шрифты (woff2) лежат в `rop/fonts/`, CDN не используется.

- Поддомен `rop.synaps.bond` — кастомный домен воркера `synaps-rop` (Маршруты → Custom Domain), прописан в `routes` конфига.
- Старый путь `https://synaps.bond/sales` и `/sales/...` воркер `site` отдаёт **301** на `https://rop.synaps.bond/...` (см. `src/index.js`). В `public/sales` файлов нет намеренно.
- Главная `public/index.html` содержит карточку «ИИ-отдел продаж — демо» со ссылкой на поддомен.

После правки прототипа в `rop/` пересобрать и задеплоить только этот воркер (из папки `site`, нужен `CLOUDFLARE_API_TOKEN`):

```powershell
npx wrangler deploy --config wrangler.rop.jsonc
```

Основной сайт по-прежнему деплоится коммитом+push в `main` (или `npx wrangler deploy` из `site`).

## Демо «Проектный контур» — pm.synaps.bond

Отдельный воркер **`synaps-pm`** (конфиг `wrangler.pm.jsonc`, скрипт `src/pm.js`) отдаёт только статику из папки `pm/`. Это копия прототипа из ветки «Синапс — демо-кабинет» (`public/pm`): обложка и 9 разделов о вымышленной инжиниринговой компании «ПромВектор». Данные вымышленные, реальные данные Систехпрома не используются. Свои шрифты лежат в `pm/fonts/`.

- Поддомен `pm.synaps.bond` — кастомный домен воркера `synaps-pm` (DNS `AAAA 100::`, proxied; прописан в `routes` конфига).
- На основном `synaps.bond` ссылки на это демо пока нет — карточку/пункт меню нужно добавить ветке сайта.
- Деплой только воркера (из `site`, нужен `CLOUDFLARE_API_TOKEN`):

```powershell
npx wrangler deploy --config wrangler.pm.jsonc --no-bundle
```

Демо закрыто `noindex, nofollow`; в `sitemap` не добавлялось. Основной `site` и `/sales` → `rop` не затронуты.
