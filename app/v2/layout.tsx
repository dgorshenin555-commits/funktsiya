import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './v2.css';
import './fonts.css';
import './auth_panel.css';
import './stages_flow.css';
import './land.css';
import './land2.css';
import './land3.css';
import './signup.css';
import './client_intro.css';
import './client_work.css';
import './pro_work.css';
import './pro_home.css';
import './pro_profile.css';
import './client_profile.css';
import './work_extra.css';
/* Главная-концепт (выгрузка v3) выключена флагом HOME_CONCEPT в new_design.jsx.
   Её стили не подключаем: мобильный файл меняет шапку, отступы и панель входа
   на всех экранах. Включая концепт — раскомментировать обе строки.
import './home_concept.css';
import './home_concept_mobile.css';
*/
/* Последним: мобильные доводки перекрывают всё, что выше.
   Пишется руками, генераторами из design-handoff-v2 не затрагивается. */
import './mobile.css';

/* Вариант Б — второй дизайн платформы, живёт параллельно с основным.
   Свои стили и свои шрифты: v2.css целиком заскоуплен под класс .nd,
   поэтому со стилями варианта А не пересекается. */

// === Локальные оригиналы шрифтов: CI не зависит от ответов Google Fonts API. ===
const display = localFont({
  src: './_fonts/Unbounded-Variable.ttf',
  weight: '400 500',
  variable: '--font-display',
  display: 'swap',
});

const body = localFont({
  src: './_fonts/GolosText-Variable.ttf',
  weight: '400 600',
  variable: '--font-body',
  display: 'swap',
});

const mono = localFont({
  src: './_fonts/JetBrainsMono-Variable.ttf',
  weight: '400 500',
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Функция — вариант Б',
  description: 'Второй дизайн платформы проектно-изыскательских работ.',
};

/* Свой viewport только для варианта Б — вариант А остаётся как был.
   viewportFit: 'cover' пускает страницу под вырез и домашнюю полосу
   телефона, иначе сверху и снизу остаются поля цвета фона хоста
   (у платформы он почти чёрный) — сайт выглядит как окно в рамке.
   themeColor красит строку состояния в цвет бумаги варианта Б. */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#f1efe9',
};

export default function V2Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${display.variable} ${body.variable} ${mono.variable}`}>
      {children}
    </div>
  );
}
