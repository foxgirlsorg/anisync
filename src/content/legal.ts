import type { Locale } from "@/i18n/config";

export type LegalSection = {
  heading: string;
  paragraphs?: string[];
  list?: string[];
  /** Short note shown under the list. */
  after?: string;
};

export type LegalDoc = {
  title: string;
  updatedLabel: string;
  updated: string;
  intro: string[];
  sections: LegalSection[];
};

/** Placeholders replaced at render time: {operator}, {contact}. */
export type LegalKind = "privacy" | "terms";

const UPDATED = "2026-12-01";

const privacyEn: LegalDoc = {
  title: "Privacy Policy",
  updatedLabel: "Last updated",
  updated: UPDATED,
  intro: [
    "AniSync is open-source software that keeps your anime and manga lists in sync between MyAnimeList, AniList, Shikimori and AniLiberty. This policy explains what personal data this AniSync instance collects, why, who it is shared with, how long it is kept, and what choices you have.",
    "This instance is run by {operator} (“we”, “us”, the “operator”), who decides how your data is used and is the data controller. You can reach us at {contact}.",
  ],
  sections: [
    {
      heading: "1. Data we collect",
      paragraphs: ["We collect only what is needed to run the service."],
      list: [
        "Account data: your email address (optional if you sign up through a connected service), a password hash (never the password itself), a nickname, your language preference, whether you are an administrator, and when the account was created or its password last changed.",
        "Connected service data: for every service you connect, the access token and refresh token issued by that service, when the token expires, your user id and username on that service, and your rating (score) format. Tokens are stored in our database and are never displayed to administrators or other users.",
        "Your lists, in transit: while a sync runs, AniSync reads your anime and manga list from the source service and writes the changes to your other connected services. This covers titles, status, progress, scores, start and finish dates, rewatch counts, notes, priority and custom lists, limited to the options you enable in your sync settings. List contents are processed in memory and are not kept in our database.",
        "Sync settings and history: your chosen source service, destinations and import options, and for each run its start and end time, trigger (manual or scheduled), outcome, counts of created, updated, unchanged and skipped entries, the titles that were skipped with the reason, and any error message.",
        "Password reset data: a hashed, single-use reset token with an expiry time. If email is configured on this instance, we send the reset link to the address on your account.",
        "Technical data: the web server and hosting infrastructure may record your IP address, browser user agent and the pages requested in access logs, and the application keeps short-lived counters for rate limiting and abuse prevention.",
      ],
      after: "We do not use analytics, advertising or tracking tools, and we do not collect payment data, precise location, contacts, or any data from Google services.",
    },
    {
      heading: "2. How we use your data",
      list: [
        "to create and secure your account, sign you in and keep you signed in;",
        "to connect to the services you choose and to copy your list changes between them, on demand or on the schedule you set;",
        "to show you your connections, sync settings and history;",
        "to send password reset emails you request;",
        "to keep the service reliable and secure, to investigate abuse and errors, and to comply with legal obligations.",
      ],
      paragraphs: [
        "Where the GDPR or similar laws apply, we rely on: performance of the service you asked for (contract), our legitimate interest in security and reliable operation, your consent when you connect a third-party account (you can withdraw it at any time by disconnecting), and legal obligations.",
      ],
    },
    {
      heading: "3. Third-party services and what they receive",
      paragraphs: [
        "AniSync works only with the services you connect. Connecting a service is always your choice and is started by you. Each service has its own privacy policy, which applies to the data it holds.",
      ],
      list: [
        "MyAnimeList (myanimelist.net): you authorize AniSync through MyAnimeList’s OAuth sign-in. AniSync reads your profile name and list, and writes list changes (status, progress, score, dates, notes). Privacy policy: https://myanimelist.net/about/privacy_policy.",
        "AniList (anilist.co): you authorize AniSync through AniList’s OAuth sign-in. AniSync reads your profile name, score format and lists, and writes list changes. Privacy policy: https://anilist.co/terms.",
        "Shikimori (shikimori.one): you authorize AniSync through Shikimori’s OAuth sign-in with the user_rates permission. AniSync reads your profile name and list, and writes list changes. Privacy policy: https://shikimori.one/terms.",
        "AniLiberty (aniliberty.top): you link your account with a one-time device code. AniSync reads your collection and writes list changes. Privacy information: https://aniliberty.top.",
        "Optional sign-in provider: if the operator enables an OpenID Connect identity provider for sign-in, that provider tells AniSync your account identifier and, if you allow it, your email address and name, and AniSync links them to your AniSync account.",
        "Email delivery: when password reset emails are enabled, the operator’s SMTP mail server receives your email address and the reset message.",
        "Hosting: the infrastructure the operator uses to host the database and the application processes the data described above on the operator’s behalf.",
      ],
      after: "Data you send to a service through AniSync is governed by that service’s terms. You can revoke AniSync’s access at any time in your account settings on that service.",
    },
    {
      heading: "4. How we handle data received from connected services",
      paragraphs: [
        "Data we receive from MyAnimeList, AniList, Shikimori, AniLiberty or any other connected service is used only to provide and improve the user-facing sync features you asked for. We do not sell it, we do not use or transfer it for advertising or profiling, we do not use it to train machine-learning or AI models, and we do not allow people to read it except where needed for security, to investigate abuse, to comply with law, or with your explicit consent.",
        "AniSync does not request or access data from Google or any Google service.",
      ],
    },
    {
      heading: "5. Who we share data with",
      paragraphs: [
        "We do not sell your personal data and we do not share it for advertising. We share it only with the services you connect (as described above), with infrastructure providers that process it on our behalf under confidentiality, and with authorities when the law requires it. If the project is transferred to another operator, you will be told before your data is handed over.",
      ],
    },
    {
      heading: "6. Cookies",
      paragraphs: ["AniSync uses only strictly necessary cookies, so no cookie banner is needed:"],
      list: [
        "anisync_session: a signed, HTTP-only cookie that keeps you signed in for up to 30 days;",
        "the language cookie: remembers the language you chose;",
        "short-lived sign-in flow cookies (for example while you connect a service or sign in through a provider): protect that flow against forgery and are removed when it finishes.",
      ],
      after: "We do not use advertising, analytics or cross-site tracking cookies.",
    },
    {
      heading: "7. Retention",
      list: [
        "Account data and service connections: kept until you delete your account or disconnect the service. Disconnecting removes the stored tokens.",
        "Sync history: deleted automatically after 90 days.",
        "Password reset tokens: removed after they expire or are used.",
        "Server logs and backups: kept for a limited time by the operator and then deleted. Backups may hold deleted data for a short period until they rotate out.",
      ],
    },
    {
      heading: "8. Security",
      paragraphs: [
        "Passwords are stored only as salted bcrypt hashes. Sessions are signed and HTTP-only, and sign-in sessions end when you change your password. Service tokens are stored in the operator’s database and never shown in the interface. We recommend that operators serve AniSync only over HTTPS. No system is perfectly secure, so if a breach affecting your data occurs, we will notify you and the authorities where the law requires.",
      ],
    },
    {
      heading: "9. Your rights and choices",
      list: [
        "Access and correct: view your data and change your nickname, email and password on the Account page.",
        "Export: download your lists from the Account page.",
        "Disconnect: remove any connected service at any time from the Dashboard; also revoke AniSync on the service’s own settings page.",
        "Delete: delete your account on the Account page, or ask us at {contact}. This permanently deletes your connections, sync settings and history.",
        "Where the GDPR, UK GDPR or similar laws apply you may also ask for restriction or portability of your data, object to processing, withdraw consent, and complain to your data protection authority. Where the CCPA/CPRA applies, you have the right to know, delete and correct your data; we do not sell or share personal data and do not discriminate against you for using these rights.",
      ],
    },
    {
      heading: "10. Children",
      paragraphs: [
        "AniSync is not intended for children under 13 (or under the age of digital consent in your country, if higher). We do not knowingly collect their data. If you believe a child has an account, contact us and we will delete it.",
      ],
    },
    {
      heading: "11. International processing",
      paragraphs: [
        "Your data is processed where the operator hosts this instance, and by the services you connect, which operate worldwide. By using AniSync you understand that your data may be transferred to those locations, and where required we rely on appropriate safeguards.",
      ],
    },
    {
      heading: "12. Changes to this policy",
      paragraphs: [
        "We may update this policy as the service changes. The date above shows the latest version; material changes will be announced in the app before they take effect.",
      ],
    },
    {
      heading: "13. Contact",
      paragraphs: ["Questions or requests about your data: {contact}."],
    },
  ],
};

const termsEn: LegalDoc = {
  title: "Terms of Service",
  updatedLabel: "Last updated",
  updated: UPDATED,
  intro: [
    "These terms govern your use of this AniSync instance, run by {operator} (“we”, “us”). By creating an account or using the service you agree to them. If you do not agree, please do not use it. Our Privacy Policy explains how we handle your data.",
  ],
  sections: [
    {
      heading: "1. What the service does",
      paragraphs: [
        "AniSync copies changes to your anime and manga lists between accounts you own on MyAnimeList, AniList, Shikimori and AniLiberty, and lets you export your lists. It is an independent, unofficial tool and is not affiliated with, endorsed by or sponsored by any of those services or their operators; their names and marks belong to their owners.",
      ],
    },
    {
      heading: "2. Your account",
      list: [
        "You must be at least 13 years old (or the age of digital consent where you live) and able to enter into this agreement.",
        "Give accurate information, keep your password secret, and tell us if you suspect unauthorized access. You are responsible for activity on your account.",
        "You may only connect accounts that belong to you.",
        "You can stop using the service and delete your account at any time.",
      ],
    },
    {
      heading: "3. Third-party services",
      paragraphs: [
        "To sync, you authorize AniSync to read and change your lists on the services you connect, and you must also follow each service’s own terms, rules and API limits. Those services may change or restrict their APIs, suspend your account there, or reject requests, and we are not responsible for that. You can revoke AniSync’s access at any time on each service.",
        "Syncing writes to your lists. With the “destructive” option enabled, AniSync can remove entries from a destination list so that it matches the source. Review your settings before running a sync and keep your own backups, for example by using the export feature.",
      ],
    },
    {
      heading: "4. Acceptable use",
      list: [
        "Do not break the law, infringe others’ rights, or use the service to harm others.",
        "Do not attempt to access other users’ data, bypass security or rate limits, overload the service, or reverse engineer it beyond what the open-source licence allows.",
        "Do not use automated means to create accounts or to abuse connected services’ APIs.",
      ],
      after: "We may suspend or remove accounts that break these rules or put the service or other users at risk.",
    },
    {
      heading: "5. Your content",
      paragraphs: [
        "Your lists and notes remain yours. You grant us only the limited permission needed to process them in order to run the sync you request. We claim no ownership of them.",
      ],
    },
    {
      heading: "6. Open-source software",
      paragraphs: [
        "The AniSync software is published under the MIT License. These terms govern your use of this hosted instance; the licence governs the source code.",
      ],
    },
    {
      heading: "7. Availability and changes",
      paragraphs: [
        "The service is provided on a best-effort basis. It may be interrupted, changed or discontinued, and automated syncs may run late or fail, for example when a connected service is unavailable. We may update these terms; if changes are material we will tell you in the app, and continued use after that means you accept them.",
      ],
    },
    {
      heading: "8. Disclaimer of warranties",
      paragraphs: [
        "The service is provided “as is” and “as available”, without warranties of any kind, express or implied, including merchantability, fitness for a particular purpose, accuracy and non-infringement. We do not guarantee that a sync will be error-free or that no list data will be altered or lost.",
      ],
    },
    {
      heading: "9. Limitation of liability",
      paragraphs: [
        "To the fullest extent permitted by law, we are not liable for indirect, incidental, special or consequential damages, or for loss of data, lists or profits, arising from your use of the service. Our total liability for any claim is limited to the amount you paid for the service, which is zero because it is free. Nothing in these terms limits liability that cannot be limited by law.",
      ],
    },
    {
      heading: "10. Termination",
      paragraphs: [
        "You may stop using the service and delete your account at any time. We may suspend or terminate access if you breach these terms or if we shut the service down. On termination your data is deleted as described in the Privacy Policy.",
      ],
    },
    {
      heading: "11. Governing law",
      paragraphs: [
        "These terms are governed by the laws of the operator’s country of residence, without regard to conflict-of-law rules, and mandatory consumer protections in your country continue to apply.",
      ],
    },
    {
      heading: "12. Contact",
      paragraphs: ["Questions about these terms: {contact}."],
    },
  ],
};

const privacyRu: LegalDoc = {
  title: "Политика конфиденциальности",
  updatedLabel: "Последнее обновление",
  updated: UPDATED,
  intro: [
    "AniSync — программа с открытым исходным кодом, которая синхронизирует ваши списки аниме и манги между MyAnimeList, AniList, Shikimori и AniLiberty. Эта политика объясняет, какие персональные данные собирает данный экземпляр AniSync, зачем, кому они передаются, как долго хранятся и какие у вас есть возможности.",
    "Данный экземпляр ведёт {operator} («мы», «оператор»). Оператор определяет, как используются ваши данные, и является их контролёром. Связаться с нами можно здесь: {contact}.",
  ],
  sections: [
    {
      heading: "1. Какие данные мы собираем",
      paragraphs: ["Мы собираем только то, что нужно для работы сервиса."],
      list: [
        "Данные аккаунта: адрес электронной почты (необязателен, если вы зарегистрировались через подключённый сервис), хеш пароля (сам пароль не хранится), никнейм, выбранный язык, признак администратора, дата создания аккаунта и последней смены пароля.",
        "Данные подключённых сервисов: для каждого подключённого сервиса — токен доступа и токен обновления, срок их действия, ваш идентификатор и имя пользователя в этом сервисе и формат оценок. Токены хранятся в нашей базе данных и никогда не показываются ни администраторам, ни другим пользователям.",
        "Ваши списки во время передачи: при синхронизации AniSync читает ваш список аниме и манги из сервиса-источника и записывает изменения в другие подключённые сервисы. Это названия, статус, прогресс, оценки, даты начала и окончания, число пересмотров, заметки, приоритет и пользовательские списки — только в рамках опций, включённых в настройках синхронизации. Содержимое списков обрабатывается в памяти и не хранится в нашей базе.",
        "Настройки и история синхронизации: выбранный источник, назначения и опции импорта, а также для каждого запуска — время начала и окончания, способ запуска (вручную или по расписанию), результат, число созданных, обновлённых, неизменённых и пропущенных записей, пропущенные названия с причиной и текст ошибки.",
        "Данные для сброса пароля: хешированный одноразовый токен со сроком действия. Если на этом экземпляре настроена почта, ссылка для сброса отправляется на адрес вашего аккаунта.",
        "Технические данные: веб-сервер и хостинг могут записывать IP-адрес, user agent браузера и запрошенные страницы в журналах доступа; приложение хранит краткоживущие счётчики для ограничения частоты запросов и защиты от злоупотреблений.",
      ],
      after: "Мы не используем аналитику, рекламу и средства слежения, не собираем платёжные данные, точное местоположение, контакты и какие-либо данные сервисов Google.",
    },
    {
      heading: "2. Как мы используем данные",
      list: [
        "чтобы создать и защитить аккаунт, выполнить вход и сохранять сессию;",
        "чтобы подключаться к выбранным вами сервисам и переносить изменения списков между ними — по запросу или по заданному вами расписанию;",
        "чтобы показывать подключения, настройки и историю синхронизации;",
        "чтобы отправлять письма для сброса пароля по вашему запросу;",
        "чтобы поддерживать надёжность и безопасность сервиса, расследовать злоупотребления и ошибки и выполнять требования закона.",
      ],
      paragraphs: [
        "Там, где применяется GDPR или аналогичное законодательство, основаниями служат: исполнение запрошенного вами сервиса (договор), наш законный интерес в безопасности и стабильной работе, ваше согласие при подключении стороннего аккаунта (его можно отозвать в любой момент, отключив сервис) и требования закона.",
      ],
    },
    {
      heading: "3. Сторонние сервисы и какие данные они получают",
      paragraphs: [
        "AniSync работает только с теми сервисами, которые вы подключили сами. Подключение всегда выполняется по вашей инициативе. У каждого сервиса своя политика конфиденциальности, она распространяется на данные, которые он хранит.",
      ],
      list: [
        "MyAnimeList (myanimelist.net): вы разрешаете доступ через вход OAuth MyAnimeList. AniSync читает имя профиля и список и записывает изменения (статус, прогресс, оценка, даты, заметки). Политика: https://myanimelist.net/about/privacy_policy.",
        "AniList (anilist.co): вы разрешаете доступ через вход OAuth AniList. AniSync читает имя профиля, формат оценок и списки и записывает изменения. Политика: https://anilist.co/terms.",
        "Shikimori (shikimori.one): вы разрешаете доступ через вход OAuth Shikimori с правом user_rates. AniSync читает имя профиля и список и записывает изменения. Политика: https://shikimori.one/terms.",
        "AniLiberty (aniliberty.top): вы привязываете аккаунт с помощью одноразового кода устройства. AniSync читает вашу коллекцию и записывает изменения. Информация: https://aniliberty.top.",
        "Необязательный сервис входа: если оператор включил провайдера OpenID Connect для входа, он сообщает AniSync идентификатор вашего аккаунта и, с вашего разрешения, адрес почты и имя; AniSync связывает их с вашим аккаунтом AniSync.",
        "Отправка почты: если включены письма для сброса пароля, почтовый SMTP-сервер оператора получает ваш адрес и текст письма.",
        "Хостинг: инфраструктура, на которой оператор размещает базу данных и приложение, обрабатывает перечисленные данные по поручению оператора.",
      ],
      after: "Данные, отправленные в сервис через AniSync, подчиняются правилам этого сервиса. Вы можете в любой момент отозвать доступ AniSync в настройках аккаунта на стороне сервиса.",
    },
    {
      heading: "4. Как мы обращаемся с данными, полученными от подключённых сервисов",
      paragraphs: [
        "Данные, полученные от MyAnimeList, AniList, Shikimori, AniLiberty или другого подключённого сервиса, используются только для работы и улучшения пользовательских функций синхронизации, которые вы запросили. Мы не продаём их, не используем и не передаём для рекламы или профилирования, не используем для обучения моделей машинного обучения и ИИ и не допускаем их просмотра людьми, кроме случаев, когда это нужно для безопасности, расследования злоупотреблений, выполнения закона или с вашего явного согласия.",
        "AniSync не запрашивает и не получает данные Google или сервисов Google.",
      ],
    },
    {
      heading: "5. Кому мы передаём данные",
      paragraphs: [
        "Мы не продаём персональные данные и не передаём их для рекламы. Мы передаём их только подключённым вами сервисам (как описано выше), поставщикам инфраструктуры, обрабатывающим данные по нашему поручению на условиях конфиденциальности, и государственным органам, если этого требует закон. При передаче проекта другому оператору мы сообщим вам до передачи данных.",
      ],
    },
    {
      heading: "6. Файлы cookie",
      paragraphs: ["AniSync использует только строго необходимые cookie, поэтому баннер согласия не требуется:"],
      list: [
        "anisync_session — подписанный HTTP-only cookie, который сохраняет вход на срок до 30 дней;",
        "cookie языка — запоминает выбранный язык;",
        "краткоживущие cookie процесса входа (например, при подключении сервиса или входе через провайдера) — защищают этот процесс от подделки и удаляются по его завершении.",
      ],
      after: "Мы не используем рекламные, аналитические и межсайтовые отслеживающие cookie.",
    },
    {
      heading: "7. Сроки хранения",
      list: [
        "Данные аккаунта и подключений — до удаления аккаунта или отключения сервиса. При отключении сохранённые токены удаляются.",
        "История синхронизации — автоматически удаляется через 90 дней.",
        "Токены сброса пароля — удаляются после истечения срока или использования.",
        "Журналы сервера и резервные копии — хранятся оператором ограниченное время, затем удаляются. Резервные копии могут некоторое время содержать удалённые данные, пока не будут заменены новыми.",
      ],
    },
    {
      heading: "8. Безопасность",
      paragraphs: [
        "Пароли хранятся только в виде хешей bcrypt с солью. Сессии подписаны и недоступны из JavaScript (HTTP-only); при смене пароля действующие сессии завершаются. Токены сервисов хранятся в базе оператора и не отображаются в интерфейсе. Операторам рекомендуется открывать AniSync только по HTTPS. Абсолютно защищённых систем не бывает: если произойдёт утечка, затрагивающая ваши данные, мы уведомим вас и органы власти в случаях, предусмотренных законом.",
      ],
    },
    {
      heading: "9. Ваши права и выбор",
      list: [
        "Доступ и исправление: просматривайте данные и меняйте никнейм, почту и пароль на странице «Аккаунт».",
        "Экспорт: скачивайте списки на странице «Аккаунт».",
        "Отключение: отключайте любой сервис в любое время на главной странице, а также отзывайте доступ AniSync в настройках самого сервиса.",
        "Удаление: удалите аккаунт на странице «Аккаунт» или обратитесь к нам: {contact}. Подключения, настройки и история будут удалены безвозвратно.",
        "Если применяется GDPR, UK GDPR или аналогичный закон, вы также вправе требовать ограничения обработки и переносимости данных, возражать против обработки, отозвать согласие и подать жалобу в орган по защите данных. Если применяется CCPA/CPRA, вы вправе знать, удалять и исправлять свои данные; мы не продаём и не передаём персональные данные для рекламы и не дискриминируем за использование этих прав.",
      ],
    },
    {
      heading: "10. Дети",
      paragraphs: [
        "AniSync не предназначен для детей младше 13 лет (или младше возраста цифрового согласия в вашей стране, если он выше). Мы сознательно не собираем их данные. Если вы считаете, что у ребёнка есть аккаунт, свяжитесь с нами — мы его удалим.",
      ],
    },
    {
      heading: "11. Международная обработка",
      paragraphs: [
        "Данные обрабатываются там, где оператор размещает этот экземпляр, а также подключёнными вами сервисами, работающими по всему миру. Используя AniSync, вы понимаете, что данные могут передаваться в эти места; при необходимости применяются надлежащие гарантии.",
      ],
    },
    {
      heading: "12. Изменения политики",
      paragraphs: [
        "Мы можем обновлять политику по мере развития сервиса. Дата выше показывает актуальную версию; о существенных изменениях мы сообщим в приложении до их вступления в силу.",
      ],
    },
    {
      heading: "13. Контакты",
      paragraphs: ["Вопросы и запросы по вашим данным: {contact}."],
    },
  ],
};

const termsRu: LegalDoc = {
  title: "Условия использования",
  updatedLabel: "Последнее обновление",
  updated: UPDATED,
  intro: [
    "Эти условия регулируют использование данного экземпляра AniSync, который ведёт {operator} («мы»). Создавая аккаунт или пользуясь сервисом, вы принимаете их. Если вы не согласны, не пользуйтесь сервисом. О том, как мы обращаемся с данными, сказано в Политике конфиденциальности.",
  ],
  sections: [
    {
      heading: "1. Что делает сервис",
      paragraphs: [
        "AniSync переносит изменения в списках аниме и манги между принадлежащими вам аккаунтами MyAnimeList, AniList, Shikimori и AniLiberty и позволяет экспортировать списки. Это независимый неофициальный инструмент; он не связан с этими сервисами и их владельцами, не одобрен и не спонсируется ими. Названия и знаки принадлежат их владельцам.",
      ],
    },
    {
      heading: "2. Ваш аккаунт",
      list: [
        "Вам должно быть не менее 13 лет (или возраста цифрового согласия в вашей стране), и вы должны быть вправе заключать это соглашение.",
        "Указывайте достоверные данные, храните пароль в тайне и сообщайте нам о подозрении на несанкционированный доступ. Вы отвечаете за действия в своём аккаунте.",
        "Подключать можно только принадлежащие вам аккаунты.",
        "Вы можете в любой момент прекратить пользоваться сервисом и удалить аккаунт.",
      ],
    },
    {
      heading: "3. Сторонние сервисы",
      paragraphs: [
        "Для синхронизации вы разрешаете AniSync читать и изменять ваши списки в подключённых сервисах и обязаны соблюдать правила, условия и лимиты API каждого из них. Эти сервисы могут менять или ограничивать API, блокировать ваш аккаунт у себя или отклонять запросы; мы за это не отвечаем. Доступ AniSync можно отозвать в любой момент на стороне каждого сервиса.",
        "Синхронизация изменяет ваши списки. При включённой «деструктивной» опции AniSync может удалять записи из целевого списка, чтобы он совпадал с источником. Проверяйте настройки перед запуском и храните собственные резервные копии, например с помощью экспорта.",
      ],
    },
    {
      heading: "4. Допустимое использование",
      list: [
        "Не нарушайте закон и права других лиц и не используйте сервис во вред другим.",
        "Не пытайтесь получить доступ к данным других пользователей, обойти защиту или ограничения частоты, перегрузить сервис или вскрывать его сверх того, что разрешает открытая лицензия.",
        "Не используйте автоматизацию для массового создания аккаунтов или злоупотребления API подключённых сервисов.",
      ],
      after: "Мы можем приостановить или удалить аккаунты, нарушающие эти правила или создающие риск для сервиса и других пользователей.",
    },
    {
      heading: "5. Ваши материалы",
      paragraphs: [
        "Ваши списки и заметки остаются вашими. Вы даёте нам лишь ограниченное разрешение обрабатывать их, чтобы выполнять запрошенную вами синхронизацию. Мы не претендуем на права на них.",
      ],
    },
    {
      heading: "6. Программа с открытым кодом",
      paragraphs: [
        "Программа AniSync распространяется по лицензии MIT. Эти условия регулируют использование данного размещённого экземпляра, а лицензия — исходный код.",
      ],
    },
    {
      heading: "7. Доступность и изменения",
      paragraphs: [
        "Сервис предоставляется по принципу «наилучших усилий». Он может прерываться, изменяться или быть закрыт, а автоматические синхронизации могут запаздывать или завершаться ошибкой, например когда подключённый сервис недоступен. Мы можем обновлять условия; о существенных изменениях сообщим в приложении, а продолжение использования означает согласие с ними.",
      ],
    },
    {
      heading: "8. Отказ от гарантий",
      paragraphs: [
        "Сервис предоставляется «как есть» и «по мере доступности» без каких-либо явных или подразумеваемых гарантий, включая пригодность для конкретной цели, точность и ненарушение прав. Мы не гарантируем, что синхронизация пройдёт без ошибок и что данные списков не будут изменены или потеряны.",
      ],
    },
    {
      heading: "9. Ограничение ответственности",
      paragraphs: [
        "В максимально допустимой законом степени мы не отвечаем за косвенный, случайный, особый или последующий ущерб, а также за потерю данных, списков или прибыли, возникшие из-за использования сервиса. Наша совокупная ответственность по любому требованию ограничена суммой, которую вы заплатили за сервис, то есть нулём, так как он бесплатен. Ничто в этих условиях не ограничивает ответственность, которую нельзя ограничить по закону.",
      ],
    },
    {
      heading: "10. Прекращение",
      paragraphs: [
        "Вы можете в любой момент прекратить пользоваться сервисом и удалить аккаунт. Мы можем приостановить или прекратить доступ при нарушении условий или закрытии сервиса. При прекращении данные удаляются так, как описано в Политике конфиденциальности.",
      ],
    },
    {
      heading: "11. Применимое право",
      paragraphs: [
        "Эти условия регулируются правом страны проживания оператора без учёта коллизионных норм; обязательные нормы защиты потребителей вашей страны продолжают действовать.",
      ],
    },
    {
      heading: "12. Контакты",
      paragraphs: ["Вопросы по этим условиям: {contact}."],
    },
  ],
};

const DOCS: Record<LegalKind, Record<Locale, LegalDoc>> = {
  privacy: { en: privacyEn, ru: privacyRu },
  terms: { en: termsEn, ru: termsRu },
};

export function getLegalDoc(kind: LegalKind, locale: Locale): LegalDoc {
  return DOCS[kind][locale] ?? DOCS[kind].en;
}
