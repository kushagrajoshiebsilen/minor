import { studioEnglish } from './studioEnglish';
import { experienceEnglish } from './experienceEnglish';
import locales from './studioLocales.json';

const baseCopy = { ...studioEnglish, ...experienceEnglish };
const translatedCopy = Object.fromEntries(Object.entries(locales).map(([code, copy]) => [
  code,
  { ...baseCopy, ...Object.fromEntries(Object.entries(copy).filter(([, label]) =>
    typeof label === 'string' && label.trim() && !/[\r\n]|\[\s*\p{Nd}{1,3}\s*\]/u.test(label),
  )) },
]));

export function studioCopy(code) {
  return translatedCopy[code] || baseCopy;
}

export function message(text, values) {
  return Object.entries(values).reduce((output, [key, value]) => output.replaceAll('{' + key + '}', value), text);
}
