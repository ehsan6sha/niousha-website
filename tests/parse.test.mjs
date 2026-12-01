import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCaption } from '../scripts/lib/parse.mjs';

const CATS = [
  { key: 'poster', tags: ['poster', 'posters', 'پوستر'], en: 'Poster', fa: 'پوستر' },
  { key: 'logo', tags: ['logo', 'logos', 'لوگو'], en: 'Logo', fa: 'لوگو' },
  { key: 'card', tags: ['card', 'cards', 'کارت'], en: 'Card', fa: 'کارت' },
];
const opts = { categories: CATS };

// The sample the site owner wrote, typo in "Descripiton" included.
const OWNER_SAMPLE = `*تیتر: تست
*توضیحات: تست

##English##
*Title: english test
*Descripiton: english description

#portfolio #poster #festival #tehran_2024`;

test('owner sample: Farsi block comes first and has no header', () => {
  const r = parseCaption(OWNER_SAMPLE, opts);
  assert.equal(r.fa.title, 'تست');
  assert.equal(r.fa.description, 'تست');
});

test('owner sample: English block follows the ##English## marker', () => {
  const r = parseCaption(OWNER_SAMPLE, opts);
  assert.equal(r.en.title, 'english test');
});

test('a misspelt field name such as *Descripiton: is still read as the description', () => {
  const r = parseCaption(OWNER_SAMPLE, opts);
  assert.equal(r.en.description, 'english description');
});

test('owner sample: category comes from the hashtag found in the category list', () => {
  const r = parseCaption(OWNER_SAMPLE, opts);
  assert.equal(r.category, 'poster');
});

test('owner sample: remaining hashtags become chips, underscores shown as spaces', () => {
  const r = parseCaption(OWNER_SAMPLE, opts);
  assert.deepEqual(r.chips, ['Festival', 'Tehran 2024']);
});

test('the English marker is never mistaken for a chip, even written as ##English##', () => {
  const r = parseCaption(OWNER_SAMPLE, opts);
  assert.ok(!r.chips.some((c) => /english/i.test(c)));
});

test('owner sample counts as following the format and as a portfolio post', () => {
  const r = parseCaption(OWNER_SAMPLE, opts);
  assert.equal(r.formatOk, true);
  assert.equal(r.isPortfolio, true);
  assert.equal(r.isTop, false);
});

test('**English** works as the marker too', () => {
  const r = parseCaption('*تیتر: الف\n\n**English**\n*Title: A\n#portfolio', opts);
  assert.equal(r.fa.title, 'الف');
  assert.equal(r.en.title, 'A');
});

test('#topportfolio marks the post as top and as portfolio, in any letter case', () => {
  const r = parseCaption('*Title: A\n#TopPortfolio #logo', opts);
  assert.equal(r.isTop, true);
  assert.equal(r.isPortfolio, true);
});

test('control hashtags never appear as chips', () => {
  const r = parseCaption('*Title: A\n#portfolio #topportfolio #logo #mark', opts);
  assert.deepEqual(r.chips, ['Mark']);
});

test('a description runs over several lines until the next field', () => {
  const r = parseCaption('**English**\n*Description: line one\nline two\n\nline three\n*Title: T\n#portfolio', opts);
  assert.equal(r.en.description, 'line one\nline two\n\nline three');
  assert.equal(r.en.title, 'T');
});

test('a missing English block falls back to the Farsi text and says so', () => {
  const r = parseCaption('*تیتر: فقط فارسی\n*توضیحات: متن\n#portfolio', opts);
  assert.equal(r.en.title, 'فقط فارسی');
  assert.equal(r.en.description, 'متن');
  assert.equal(r.fallback.en, true);
  assert.equal(r.fallback.fa, false);
});

test('a missing Farsi block falls back to the English text and says so', () => {
  const r = parseCaption('**English**\n*Title: Only English\n*Description: text\n#portfolio', opts);
  assert.equal(r.fa.title, 'Only English');
  assert.equal(r.fallback.fa, true);
  assert.equal(r.fallback.en, false);
});

test('a caption that ignores the format uses its first line as the title', () => {
  const r = parseCaption('Spring festival poster\nPrinted in two colours.\nSecond paragraph.\n#portfolio #poster', opts);
  assert.equal(r.formatOk, false);
  assert.equal(r.en.title, 'Spring festival poster');
  assert.equal(r.en.description, 'Printed in two colours.\nSecond paragraph.');
});

test('any other *Key: value line is kept as a detail row with its label as written', () => {
  const r = parseCaption('*تیتر: الف\n*مشتری: کافه\n**English**\n*Title: A\n*Client: A cafe\n#portfolio', opts);
  assert.deepEqual(r.en.details, [{ key: 'Client', value: 'A cafe' }]);
  assert.deepEqual(r.fa.details, [{ key: 'مشتری', value: 'کافه' }]);
});

test('Arabic letter forms in field names are read like their Persian forms', () => {
  // "توضيحات" below is typed with the Arabic yeh (U+064A).
  const r = parseCaption('*تيتر: الف\n*توضيحات: متن\n#portfolio', opts);
  assert.equal(r.fa.title, 'الف');
  assert.equal(r.fa.description, 'متن');
});

test('*عنوان: is accepted as the Farsi title', () => {
  const r = parseCaption('*عنوان: الف\n#portfolio', opts);
  assert.equal(r.fa.title, 'الف');
});

test('without a marker, fields are sorted into languages by the script of their name', () => {
  const r = parseCaption('*تیتر: الف\n*Title: A\n*توضیحات: متن\n*Description: text\n#portfolio', opts);
  assert.equal(r.fa.title, 'الف');
  assert.equal(r.en.title, 'A');
  assert.equal(r.fa.description, 'متن');
  assert.equal(r.en.description, 'text');
});

test('a Persian category hashtag is recognised', () => {
  const r = parseCaption('*تیتر: الف\n#portfolio #پوستر', opts);
  assert.equal(r.category, 'poster');
  assert.deepEqual(r.chips, []);
});

test('a hashtag inside a sentence keeps its word in the text and still becomes a chip', () => {
  const r = parseCaption('**English**\n*Title: T\n*Description: Made for the #Nowruz festival.\n#portfolio', opts);
  assert.equal(r.en.description, 'Made for the Nowruz festival.');
  assert.deepEqual(r.chips, ['Nowruz']);
});

test('no category hashtag means no category', () => {
  const r = parseCaption('*Title: T\n#portfolio #misc', opts);
  assert.equal(r.category, null);
});

test('a caption without #portfolio or #topportfolio is not a portfolio post', () => {
  const r = parseCaption('*Title: Holiday photo\n#poster', opts);
  assert.equal(r.isPortfolio, false);
});

test('chips are de-duplicated without regard to letter case and capped at six', () => {
  const r = parseCaption('*Title: T\n#portfolio #a1 #A1 #b2 #c3 #d4 #e5 #f6 #g7', opts);
  assert.deepEqual(r.chips, ['A1', 'B2', 'C3', 'D4', 'E5', 'F6']);
});

test('a chip written with capitals keeps its own capitals', () => {
  const r = parseCaption('*Title: T\n#portfolio #Melino_Coffee', opts);
  assert.deepEqual(r.chips, ['Melino Coffee']);
});

test('Windows line endings and stray spaces around field names are tolerated', () => {
  const r = parseCaption('* Title : Spaced\r\n*Description:   padded  \r\n#portfolio', opts);
  assert.equal(r.en.title, 'Spaced');
  assert.equal(r.en.description, 'padded');
});

test('an empty or missing caption yields empty text and is not a portfolio post', () => {
  for (const input of ['', null, undefined]) {
    const r = parseCaption(input, opts);
    assert.equal(r.en.title, '');
    assert.equal(r.isPortfolio, false);
  }
});

test('a very long line of spaces after a star does not stall the parser', () => {
  const started = performance.now();
  parseCaption('*a' + ' '.repeat(6000) + '\n#portfolio', opts);
  assert.ok(performance.now() - started < 300, `took ${Math.round(performance.now() - started)} ms`);
});

test('a # inside a web address is not a hashtag', () => {
  const r = parseCaption('*Title: T\n*Description: See https://example.test/page#top for more.\n#portfolio', opts);
  assert.deepEqual(r.chips, []);
  assert.equal(r.en.description, 'See https://example.test/page#top for more.');
});

test('a number after # is not a hashtag', () => {
  const r = parseCaption('*Title: T\n*Description: Poster No. #1 of the series.\n#portfolio', opts);
  assert.deepEqual(r.chips, []);
  assert.equal(r.en.description, 'Poster No. #1 of the series.');
});

test('a hashtag made only of underscores yields no empty chip', () => {
  const r = parseCaption('*Title: T\n#portfolio #_ #__ #real', opts);
  assert.deepEqual(r.chips, ['Real']);
});

test('a Persian hashtag with a vowel mark is kept whole', () => {
  const r = parseCaption('*تیتر: الف\n#portfolio #خانهٔ_هنر', opts);
  assert.deepEqual(r.chips, ['خانهٔ هنر']);
});

test('invisible characters that reverse text direction are removed', () => {
  const r = parseCaption('*Title: Safe‮ title⁦⁩\n#portfolio', opts);
  assert.equal(r.en.title, 'Safe title');
});

test('a field name that merely resembles "description" stays a detail row', () => {
  const r = parseCaption('*Title: T\n*Inscription: Kufic\n#portfolio', opts);
  assert.equal(r.en.description, '');
  assert.deepEqual(r.en.details, [{ key: 'Inscription', value: 'Kufic' }]);
});

test('a line that is just the hashtag #english is a hashtag, not the English marker', () => {
  const r = parseCaption('*تیتر: الف\n*توضیحات: متن\n#english\n#portfolio #poster', opts);
  assert.equal(r.fa.title, 'الف');
  assert.equal(r.fa.description, 'متن');
  assert.equal(r.isPortfolio, true);
  assert.deepEqual(r.chips, ['English']);
});

test('hashtags written without spaces between them are all read', () => {
  const r = parseCaption('*Title: T\n#portfolio#poster#festival', opts);
  assert.equal(r.isPortfolio, true);
  assert.equal(r.category, 'poster');
  assert.deepEqual(r.chips, ['Festival']);
});

test('a # in the middle of a word is left alone', () => {
  const r = parseCaption('*Title: T\n*Description: Colour code abc#def and C# both stay.\n#portfolio', opts);
  assert.equal(r.en.description, 'Colour code abc#def and C# both stay.');
  assert.deepEqual(r.chips, []);
});

test('a chip typed with Arabic letter forms is shown with Persian ones', () => {
  // "#كتاب" below is typed with the Arabic kaf (U+0643).
  const r = parseCaption('*تیتر: الف\n#portfolio #كتاب', opts);
  assert.deepEqual(r.chips, ['کتاب']);
});

test('"tile" and "titel" are read as the title, as small slips of "title"', () => {
  assert.equal(parseCaption('*Tile: One\n#portfolio', opts).en.title, 'One');
  assert.equal(parseCaption('*Titel: Two\n#portfolio', opts).en.title, 'Two');
});

test('the list of hashtags that are neither control tags nor a category is reported', () => {
  const r = parseCaption('*Title: T\n#portfolio #brochure', opts);
  assert.deepEqual(r.unknownTags, ['brochure']);
});
