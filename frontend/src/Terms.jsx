import { useEffect } from 'react'

const sections = [
  {
    id: 'term-1', title: 'بررسی کلی و تعاریف',
    body: <>
      <p>
          سامانه بازار کار فریلنسری یک پلتفرم آنلاین است که صرفاً به عنوان یک «واسطه مستقل و شخص ثالث» میان کارفرمایان (سفارش‌دهندگان پروژه) و فریلنسرها (متخصصان مجری) عمل می‌کند تا فرآیند برون‌سپاری، انعقاد توافق‌نامه و تسویه مالی پروژه‌ها در بستری امن و قابل اعتماد انجام پذیرد.
      </p>
      <div className="border-s-2 border-brand bg-pink-50/60 p-4">
          <strong>تعاریف اصلی:</strong>
          <ul className="list-disc space-y-2 ps-5 marker:text-brand">
              <li><strong>کارفرما:</strong> هر شخص حقیقی یا حقوقی که با ایجاد پروژه، نیازمندی کاری خود را مطرح می‌کند.</li>
              <li><strong>فریلنسر (پیمانکار):</strong> متخصصی که با ارسال پیشنهاد مالی و زمانی، آمادگی انجام پروژه را اعلام می‌نماید.</li>
              <li><strong>صندوق پرداخت امن (Escrow):</strong> حساب واسط امانی سامانه که مبالغ تا رضایت کامل کارفرما نزد آن نگهداری می‌شود.</li>
          </ul>
      </div>
    </>,
  },
  {
    id: 'term-2', title: 'شرایط ثبت‌نام و امنیت حساب کاربری',
    body: <>
      <ul className="list-disc space-y-2 ps-5 marker:text-brand">
          <li>استفاده از خدمات سامانه منوط به داشتن حداقل ۱۸ سال تمام خورشیدی است.</li>
          <li>هر فرد مجاز به ثبت و بهره‌برداری از <strong>تنها یک حساب کاربری</strong> در سامانه است. ایجاد چند حساب تخلف محسوب شده و منجر به مسدود شدن تمامی حساب‌ها می‌گردد.</li>
          <li>کاربر موظف به وارد کردن اطلاعات هویتی صحیح و به‌روز (ایمیل، نام و شماره موبایل) است.</li>
          <li>مسئولیت حفظ محرمانگی رمز عبور و هرگونه فعالیتی که از طریق حساب کاربری انجام می‌شود تماماً بر عهده خود کاربر است.</li>
      </ul>
    </>,
  },
  {
    id: 'term-3', title: 'روابط میان کارفرما، فریلنسر و سامانه',
    body: <>
      <p>
          کارفرما و فریلنسر به عنوان دو طرف تجاری مستقل عمل می‌کنند. انعقاد توافق یا پذیرش پیشنهاد در سامانه به هیچ وجه به معنای رابطه استخدامی، کارگری و کارفرمایی یا شراکت میان طرفین یا با سامانه نیست. سامانه ضامن کیفیت نهایی کار، زمان تحویل یا توان مالی طرفین نبوده اما به عنوان ناظر و بسترساز تبادل، از حقوق مشروع هر دو طرف حمایت می‌کند.
      </p>
    </>,
  },
  {
    id: 'term-4', title: 'سیستم پرداخت امن (صندوق امانی - Escrow)',
    body: <>
      <p>
          جهت تضمین امنیت مالی طرفین، تسویه هزینه‌ها منحصراً از مسیر پرداخت تضمین‌شده سامانه انجام می‌شود:
      </p>
      <ul className="list-disc space-y-2 ps-5 marker:text-brand">
          <li>کارفرما پیش از شروع کار فریلنسر، مبلغ توافق‌شده را در صندوق پرداخت امن سامانه واریز و قفل می‌نماید.</li>
          <li>فریلنسر با اطمینان از تأمین مالی پروژه، کار را آغاز و در موعد مقرر تحویل می‌دهد.</li>
          <li>پس از بررسی و رضایت کامل کارفرما از خروجی کار، وجه توسط کارفرما آزادسازی شده و به کیف پول فریلنسر منتقل می‌شود.</li>
          <li>آزادسازی وجه توسط کارفرما به معنای تایید نهایی کار بوده و پس از آن <strong>غیرقابل بازگشت</strong> خواهد بود.</li>
          <li>تلاش برای دور زدن پرداخت امن و معامله خارج از پلتفرم تخلف محسوب شده و سلب عضویت به همراه دارد.</li>
      </ul>
    </>,
  },
  {
    id: 'term-5', title: 'تعرفه‌ها و کارمزد خدمات',
    body: <>
      <p>
          استفاده از خدمات پلتفرم مشمول کسر کارمزد نظارتی به شرح زیر است:
      </p>
      <ul className="list-disc space-y-2 ps-5 marker:text-brand">
          <li><strong>کارمزد فریلنسر:</strong> ۱۰٪ از مبلغ پروژه هنگام آزادسازی وجه کسر می‌گردد.</li>
          <li><strong>هزینه خدمات کارفرما:</strong> ۵٪ هزینه خدمات فنی و میزبانی در زمان ایجاد پرداخت امن افزوده می‌شود.</li>
          <li>درخواست تسویه‌حساب بانکی پس از احراز هویت (کارت ملی و شبا) ظرف ۲ تا ۴ روز کاری پردازش می‌گردد.</li>
      </ul>
    </>,
  },
  {
    id: 'term-6', title: 'فرآیند حل اختلاف و داوری',
    body: <>
      <p>
          در صورتی که اختلافی در خصوص کیفیت یا عدم تحویل کار رخ دهد و وجه هنوز در صندوق پرداخت امن باشد:
      </p>
      <ul className="list-disc space-y-2 ps-5 marker:text-brand">
          <li>طرفین ابتدا ظرف ۵ روز کاری موظف به مذاکره در بخش پیام‌های پروژه هستند.</li>
          <li>در صورت عدم دستیابی به توافق، درخواست داوری به سامانه ارجاع می‌گردد.</li>
          <li>تیم داوری بر اساس فایل‌های ارسالی، توضیحات اولیه پروژه و تاریخچه گفتگوها تصمیم‌گیری نموده و رای صادرشده قطعی و لازم‌الاجرا خواهد بود.</li>
      </ul>
    </>,
  },
  {
    id: 'term-7', title: 'خاتمه دادن، تعلیق و مسدودسازی',
    body: <>
      <p>
          سامانه این حق را برای خود محفوظ می‌دارد که در صورت مشاهده هر یک از موارد زیر، بدون اخطار قبلی حساب کاربر را به صورت موقت یا دائم مسدود نماید:
      </p>
      <ul className="list-disc space-y-2 ps-5 marker:text-brand">
          <li>تلاش برای دور زدن سیستم پرداخت امن و تبادل شماره تماس جهت تسویه خارج از سایت.</li>
          <li>ارائه مدارک هویتی جعلی یا ثبت حساب‌های متعدد.</li>
          <li>رفتارهای غیرحرفه‌ای، توهین، کلاهبرداری یا عدم تحویل غیرموجه پروژه‌های پذیرفته‌شده.</li>
      </ul>
    </>,
  },
  {
    id: 'term-8', title: 'مالکیت معنوی و محرمانگی اطلاعات',
    body: <>
      <ul className="list-disc space-y-2 ps-5 marker:text-brand">
          <li>با تسویه و آزادسازی کامل وجه پروژه، تمامی حقوق مادی و معنوی خروجی کار به کارفرما منتقل می‌شود.</li>
          <li>فریلنسر متعهد می‌گردد کلیه اسرار تجاری، اسناد و اطلاعات پروژه کارفرما را کاملاً محرمانه نگه دارد.</li>
          <li>کاربران مسئول محتوای منتشره خویش هستند و حق نقض کپی‌رایت اشخاص ثالث را ندارند.</li>
      </ul>
    </>,
  },
  {
    id: 'term-9', title: 'محدودیت‌ها و سلب مسئولیت',
    body: <>
      <p>
          هرگونه استخراج خودکار داده‌ها (Scraping)، مهندسی معکوس، یا ارسال هرزنامه در پلتفرم اکیداً ممنوع است. خدمات سامانه به صورت «همان‌گونه که هست» ارائه شده و سامانه در خصوص خسارات احتمالی ناشی از توافقات خارج از چارچوب قوانین پلتفرم، هیچ‌گونه مسئولیتی نخواهد داشت.
      </p>
    </>,
  },
]
const number = index => (index + 1).toLocaleString('fa-IR')

export default function Terms() {
  useEffect(() => {
    const target = sections.find(item => '#' + item.id === location.hash)
    if (target) document.getElementById(target.id)?.scrollIntoView()
  }, [])

  return <main className="site-width py-8 sm:py-12">
    <header id="terms-top" className="scroll-mt-24 border-b border-slate-200 pb-7">
      <p className="mb-3 text-sm text-slate-600">آخرین به‌روزرسانی · پاییز ۱۴۰۵</p>
      <h1 className="text-2xl font-extrabold leading-relaxed sm:text-3xl">قوانین و مقررات سامانه فریلنسری</h1>
      <p className="mt-3 leading-8 text-slate-600">شرایط استفاده از سامانه، همکاری کارفرما و فریلنسر، پرداخت و حل اختلاف</p>
    </header>
    <div className="grid grid-cols-1 items-start gap-6 pt-7 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-14">
      <nav aria-label="فهرست بخش‌های قوانین" className="lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-auto">
        <h2 className="mb-3 font-extrabold">فهرست بخش‌های قوانین</h2>
        <ol className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-1">
          {sections.map(({ id, title }, index) => <li key={id}>
            <a href={'#' + id} className="flex items-baseline gap-2 py-2 text-sm leading-7 text-slate-700 hover:text-brand">
              <span className="min-w-5 font-bold text-brand">{number(index)}.</span>{title}
            </a>
          </li>)}
        </ol>
      </nav>
      <article className="min-w-0 divide-y divide-slate-200">
        {sections.map(({ id, title, body }, index) => <section key={id} id={id} aria-labelledby={id + '-title'}
          className="scroll-mt-24 space-y-4 py-7 leading-8 text-slate-700 first:pt-0 target:[&>h2]:text-brand">
          <h2 id={id + '-title'} className="text-lg font-extrabold leading-8 text-slate-950 sm:text-xl">
            <span className="me-2 text-brand">{number(index)}.</span>{title}
          </h2>
          {body}
        </section>)}
        <a className="account-link mt-4" href="#terms-top">بازگشت به فهرست ↑</a>
      </article>
    </div>
  </main>
}
