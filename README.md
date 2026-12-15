# Школьные события. Клиентская часть

## О проекте

В [приложении](https://school-events.ru) педагог выбирает повод, задает условия мероприятия, проверяет сценарий и скачивает материалы. Доступные разделы зависят от учетной записи и выбранной школы.

## Основные возможности интерфейса

- Календарь, карточки событий, собственные темы и традиции школы.
- Конструктор, наблюдение за генерацией, рецензия и редактор версий.
- Подтверждение и экспорт документов, музыкальная библиотека.
- Сравнение вариантов, приглашения и анкеты исследования.

## Технологический стек и требования к окружению

Nuxt 4, Vue 3, TypeScript, Pinia. Для воспроизводимой установки используйте Node.js 24.22.1 из [.node-version](.node-version) и npm. Для входа и работы с данными нужен запущенный [сервер](https://gitlab.com/Brossend2335/school-events-backend).

## Установка зависимостей

```sh
git clone https://gitlab.com/Brossend2335/school-events-frontend.git schoolFrontend
cd schoolFrontend
npm ci
cp .env.example .env
```

## Настройка подключения к серверной части

Задайте `NUXT_PUBLIC_API_ORIGIN=http://localhost:8000` без `/api/v1`. Используйте одно имя хоста для обеих частей. Разрешите `http://localhost:3000` в CORS и `localhost:3000` в настройках Sanctum на сервере. Ключи моделей клиенту не нужны.

## Локальный запуск

Выполните `npm run dev` и откройте [страницу входа](http://localhost:3000/login). Используйте локальную учетную запись или приглашение школы. При первом входе выберите школу, если доступны несколько организаций.

## Проверка типов и линтинг

```sh
npm run typecheck
npm run lint
```

## Тестирование

`npm test` запускает Vitest. Для HTTP-проверок подготовьте отдельное окружение по [инструкции](docs/testing.md).

## Сборка приложения

```sh
npm run build
npm run preview
```

Сборка создает `.output`. Освободите порт локального сервера перед предварительным просмотром.

## Развертывание

Для запуска сборки с Node.js выполните `node .output/server/index.mjs` с переменными процесса. Для контейнерного выпуска используйте [инструкцию по развертыванию](docs/deployment.md).

## Дополнительная документация

- [Возможности интерфейса](docs/features.md) и [архитектура](docs/architecture.md).
- [Подключение API](docs/api-integration.md) и [локальная разработка](docs/development.md).

## Связанные репозитории

- Серверная часть на [GitLab](https://gitlab.com/Brossend2335/school-events-backend) и [GitHub](https://github.com/Brossend/school-events-backend).
- Клиентская часть на [GitLab](https://gitlab.com/Brossend2335/school-events-frontend) и [GitHub](https://github.com/Brossend/school-events-frontend).

Основная ветка разработки находится в GitLab. При расхождении сверяйте версию с GitLab.
