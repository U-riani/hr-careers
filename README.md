# GTEX კარიერა

GTEX-ის კარიერის საიტი და HR-ის სამუშაო სივრცე. ინტერფეისი აგებულია React 19-ზე, Vite-ით. Node.js სერვერი აჩვენებს გვერდებს საწყისი HTML-ით და ამუშავებს განაცხადებსა და HR-ის API-ს. SQLite ინახავს კატალოგს, განაცხადებს, CV-ებსა და ცვლილებების ისტორიას.

## გაშვება

საჭიროა Node.js 24 ან უფრო ახალი ვერსია და npm.

```bash
npm ci
npm run build
npm start
```

გახსენი http://localhost:3000. პირველი გაშვებისას შეიქმნება `data/gtex.sqlite` და ჩაიტვირთება არსებული საიტის საწყისი კატალოგი. კოდის რედაქტირებისას გამოიყენე `npm run dev`.

## HR ანგარიშები

1. დააკოპირე `.env.example` ფაილი `.env`-ად. მიუთითე HR სივრცის მფლობელის სამუშაო ელფოსტა `GTEX_OWNER_EMAIL`-ში და სახელი `GTEX_OWNER_NAME`-ში.
2. ააწყვე პროექტი `npm run build`-ით და დააყენე მფლობელის პაროლი. ბრძანება პაროლს ინტერაქტიულად ითხოვს.
3. შედი `/admin` გვერდზე ელფოსტითა და პაროლით. დამატებითი თანამშრომლისთვის ჯერ HR პანელში დაამატე ელფოსტა და მიანიჭე როლი. მისი პაროლი იმავე ბრძანებით დააყენე.

```bash
npm run admin:password -- hr-owner@example.com
```

სუპერ ადმინისტრატორს, რეკრუტერსა და ფილიალის მენეჯერს განსხვავებული უფლებები აქვთ. ფილიალის მენეჯერი ხედავს მხოლოდ მისთვის მინიჭებულ ფილიალებზე განაწილებულ განაცხადებს. პაროლის შეცვლა ანგარიშის მიმდინარე სესიებს ასრულებს.

## არსებული საიტის მონაცემების გადატანა

ამ პაკეტში შედის საიტის კოდი და საწყისი კატალოგი. მოქმედი ბაზის გადასატანად საჭიროა მისი სრული D1 SQL ექსპორტი, რომელიც სქემასა და მონაცემებს შეიცავს, და R2-დან ჩამოტვირთული CV-ები, მათი ორიგინალი `cv/...` ბილიკებით. იმპორტი გაუშვი ახალი ვერსიის პირველი ჩართვის წინ, ცარიელ `GTEX_DATA_DIR`-ში.

```bash
npm run db:import -- /secure/export/gtex.sql /secure/export/r2
```

თუ ბაზაში CV-ის ჩანაწერები არ არის, მეორე არგუმენტი არასავალდებულოა. იმპორტი ამოწმებს ბაზის კავშირებს და CV-ების ზომებს. უკვე არსებულ ბაზას ბრძანება არ გადაწერს. იმპორტის შემდეგ განაცხადები, ვაკანსიები და HR როლები ძველი იდენტიფიკატორებით ინახება. ახალი HR პაროლები დააყენე იმავე სამუშაო ელფოსტებისთვის. იმპორტის შემდეგ გადაამოწმე მონაცემები კერძო გარემოში და საბოლოო გადართვისთვის გამოიყენე ერთდროულად აღებული ბაზისა და ფაილების ასლები.

## სერვერზე განთავსება

- გაუშვი `npm ci` და `npm run build`, შემდეგ `npm start`. შეინახე `db/` დირექტორია სერვერზეც, რადგან პირველ გაშვებას SQL მიგრაციები სჭირდება.
- მიუთითე საჯარო HTTPS მისამართი `PUBLIC_ORIGIN`-ში და მუდმივი საცავი `GTEX_DATA_DIR`-ში. თუ HTTPS-ს reverse proxy უზრუნველყოფს, `TRUSTED_PROXY_IPS`-ში მიუთითე მხოლოდ იმ პროქსის მისამართები, რომელიც კლიენტის IP-ს `X-Forwarded-For`-ში წერს.
- Node.js სერვერი ემსახურება ინტერფეისსაც და API-საც ერთ მისამართზე. CV-ები ინახება ბაზაში და ჩამოიტვირთება HR-ის ავტორიზებული API-ით. სარეზერვო ასლი შექმენი SQLite-ის backup ფუნქციით ან გაჩერებული სერვერის ბაზის ასლით.
- კანდიდატების ვერიფიკაციისა და HR-ის ელფოსტის გაგზავნისთვის გამოიყენება საერთო Gmail SMTP კონფიგურაცია: `GMAIL_USER` და `GMAIL_PASS` (Google App Password). SMS ვერიფიკაციისა და განაცხადის ბმულებისთვის გამოიყენება `GOSMS_API_KEY` და `GOSMS_SENDER`. ელფოსტისა და WhatsApp-ის შაბლონები და ხელით გაგზავნის აღრიცხვა ამ პარამეტრების გარეშეც მუშაობს.
- მონაცემთა ავტომატური გასუფთავება საწყისად გამორთულია. სუპერ ადმინისტრატორის მიერ ჩართვის შემდეგ სერვერი თბილისის დღეზე ერთხელ ამუშავებს მაქსიმუმ 50 ვადაგასულ განაცხადს. იგივე პროცედურა შეიძლება გაეშვას `npm run db:retention`-ით.

## შემოწმება

```bash
npm run check
npm test
npm run build
```

`node tests/smoke-api.mjs http://localhost:3000` სატესტო განაცხადს ქმნის. გამოიყენე ცალკე სატესტო ბაზა.

## Development and test environment

Use Node.js 24 and develop on the dev branch. Keep .env local; never commit secrets. The existing development testing options remain supported:

```dotenv
GTEX_ALLOW_REPEAT_TEST_APPLICATIONS=true
GTEX_DISABLE_TEST_RATE_LIMITS=true
GTEX_TEST_PHONE=+9955XXXXXXXX
GTEX_TEST_EMAIL=your-test-email@example.com
```

These options only relax repeat application and request quotas for the configured contacts on a direct loopback development server. Login protection, incorrect OTP attempt limits, contact verification, session permissions, and provider quotas remain active. Keep a separate local database directory and never migrate test data to production. If you change GTEX_DATA_DIR, the server opens a different database; your existing database remains in its previous directory.

Applications marked is_test=1 are visible and filterable in the local HR application list but excluded from dashboard statistics, recruitment analytics and CSV exports. Normal production application lists exclude test records. Older unmarked test data is not automatically reclassified or deleted.

Run npm ci, npm run verify and npm audit --audit-level=high before promoting a release. Investigate the affected packages before making dependency changes; do not use npm audit fix --force as a routine update.
