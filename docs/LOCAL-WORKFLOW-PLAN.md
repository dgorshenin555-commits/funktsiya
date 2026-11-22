# Локальный рабочий цикл — план 22.11.2026

Основание: согласованная в чате матрица редактирования и приёмка командной заявки по разделам.
Используем writing-plans/executing-plans; работа в текущем checkout, отдельная ветка feat/local-workflow.

## Архитектура
Существующий AppProvider сохраняет API входа, сессию переносим в sessionStorage (id пользователя на вкладку). Основной интерфейс /v2 использует IndexedDB как единый источник заявок, откликов, команды, сообщений, результатов, изменений и файлов. Миграция читает прежний pm_state один раз. Демо-заявки сохранены. IndexedDB-транзакция читает актуальное состояние, применяет команду и сохраняет атомарно. BroadcastChannel сообщает другим вкладкам об обновлении; сообщения события не содержат пользовательской сессии. Blob сохраняется отдельно, метаданные в состоянии. Старые экраны остаются архивным интерфейсом; новые рабочие экраны читают одну базу.

## Задачи и проверки
- [x] Изоляция сессий: вкладка A заказчик и B исполнитель; выход A не меняет B; перезагрузка сохраняет каждый вход.
- [x] Модель/репозиторий: создание и отклик для всех категорий; приглашение в команду, согласие, уникальное закрепление разделов; атомарные команды не теряют одновременные сообщения.
- [x] Файлы: выбор настоящего файла, хранение Blob, скачивание байт в другой вкладке, ошибки квоты видны. Исходники/версии сохраняются.
- [x] Цикл раздела: назначен → сдача версии → возврат с причиной (повторяемо) → приёмка; общий completed только после всех обязательных разделов.
- [x] Матрица: название/регион/контакт с историей; существенные условия через предложение и согласие затронутых исполнителей; пауза/отмена с причиной; архив; удаление только черновика без откликов.
- [x] Реальные кабинеты, каталог зарегистрированных исполнителей, профили; демо-карточки явно обозначены.
- [x] CRM-структура едина в мастере, настройках и каталоге; специализация direction+objectType+section, регион необязателен.
- [x] Сквозной прогон двумя вкладками, юнит-тесты правил, tsc и production build; документация/реестр оставшихся ограничений.

## Рабочие интерфейсы
lib/workspace-domain.ts: WorkspaceData и applyCommand(data, actor, command), чистая проверяемая логика.
lib/workspace-db.ts: readWorkspace(), commitWorkspace(actor, command), uploadWorkspace(actor, orderId, file, scope), downloadWorkspace(actor, id), seed/migrate, subscribe.
lib/workspace-context.tsx: useWorkspace() → {data,ready,error,run(command):Promise,upload(orderId,file,scope):Promise<metadata>,download(id)}. Провайдер оборачивает /v2; actor берётся из useApp().user.
Состояние: orders, responses, members, messages, submissions, changes, attachments, events. Все записи связаны orderId. Члены команды: id, orderId, userId, userName, sections[], status(invited|active|declined|removed), budget?,deadline?. Сдачи: id,orderId,section,authorId,text,attachmentIds[],version,status(submitted|revision|accepted),reviewComment?.
Команды type: createOrder{order},respond{orderId,message,sections,budget?,deadline?},invite{orderId,userId,sections,budget?,deadline?},acceptInvite{memberId},declineInvite{memberId},assignResponse{responseId,sections},message{orderId,text,attachmentIds?},submit{orderId,section,text,attachmentIds},review{orderId,submissionId,decision(accept|revision),comment},editOrder{orderId,patch,reason?},proposeChange{orderId,patch,reason},voteChange{changeId,accept},pauseOrder{orderId,reason},resumeOrder{orderId},cancelOrder{orderId,reason},archiveOrder{orderId},deleteDraft{orderId},removeMember{memberId,reason},addAttachment{attachment},hideAttachment{attachmentId}. Передаваемые id создания можно генерировать в UI или движке. Ошибки правил — Error с русским текстом.

## Фактическая проверка 22.11.2026
26 автоматических тестов; две вкладки: регистрация, команда, файлы с проверкой байт, два возврата АР, приёмка АР/КР, согласование бюджета, одновременные сообщения, независимый выход/перезагрузка. tsc/build прошли. UI личных условий проверен статически; отдельного браузерного прогона этой формы и принудительного исчерпания квоты не было. Полный регресс архивных экранов не входил в этап. Подробный отчёт в соседней QA-папке.
