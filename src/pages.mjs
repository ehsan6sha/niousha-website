// Where each language's page lives. The Farsi page is the one at the main address; the English
// page is one folder down, in en/. To make another language the main one, change MAIN_LANG: the
// pages, the links between them, what search engines are told and the publishing check all
// follow from here.
export const MAIN_LANG = 'fa';
export const LANGS = ['fa', 'en'];

/** The folder of a language's page inside the site, ending in "/" ('' for the main address). */
export const folderOf = (lang) => (lang === MAIN_LANG ? '' : `${lang}/`);

/** The page file of a language inside the site, e.g. "index.html" or "en/index.html". */
export const pageFileOf = (lang) => `${folderOf(lang)}index.html`;
