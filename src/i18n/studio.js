import { studioEnglish } from './studioEnglish';
import locales from './studioLocales.json';

const translatedCopy = Object.fromEntries(Object.entries(locales).map(([code, copy]) => [
  code,
  { ...studioEnglish, ...copy },
]));

export function studioCopy(code) {
  return translatedCopy[code] || studioEnglish;
}

export function message(text, values) {
  return Object.entries(values).reduce((output, [key, value]) => output.replaceAll('{' + key + '}', value), text);
}
