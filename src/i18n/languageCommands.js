import { SUPPORTED_LANGUAGES } from './languages.js';

const aliases = {
  en: ['अंग्रेजी', 'अंग्रेज़ी', 'इंग्लिश', 'इंग्रजी', 'ইংরেজি', 'Angrezi'],
  hi: ['हिंदी', 'हिंदीत', 'हिन्दीमा'],
  gu: ['ગુજરાતીમાં', 'गुजराती', 'गुजरातीत', 'Gujrati'],
  ta: ['தமிழில்', 'तमिल', 'तामिळ', 'Tamizh'],
  te: ['తెలుగులో', 'तेलुगु', 'तेलुगू'],
  bn: ['বাংলায়', 'Bangla', 'Bangali', 'বেঙ্গলি', 'बंगाली', 'बंगालीत'],
  mr: ['मराठीत', 'मराठीमध्ये'],
  kn: ['ಕನ್ನಡದಲ್ಲಿ', 'कन्नड़', 'कन्नड'],
  ml: ['മലയാളത്തിൽ', 'मलयालम', 'मल्याळम'],
  pa: ['ਪੰਜਾਬੀ ਵਿੱਚ', 'ਪੰਜਾਬੀ ਚ', 'पंजाबी'],
  or: ['Oriya', 'ଓଡ଼ିଆରେ', 'ओड़िया', 'ओडिया'],
  ur: ['اردو میں', 'उर्दू'],
  as: ['অসমীয়াত', 'অসমীয়াত', 'Asamiya', 'असमिया'],
  raj: ['Marwari', 'मारवाड़ी', 'मारवाड़ी में', 'राजस्थानी में'],
  ks: ['Koshur', 'कॉशुर', 'कॊशुर', 'کٲشُر', 'کشمیری'],
};

function normalize(text) {
  return text.normalize('NFKC').toLowerCase().replaceAll(/[\s\p{P}\p{Cf}]+/gu, ' ').trim();
}

const names = new Map(SUPPORTED_LANGUAGES.flatMap(({ code, name, nativeName }) =>
  [name, nativeName, ...aliases[code]].map((label) => [normalize(label), code]),
));

const politeStart = /^(?:(?:please|(?:can|could|would|will) (?:you|we)|i want you to|कृपया|प्लीज|प्लीज़|मुझसे|मेरे साथ|अब|आप) )+/u;
const politeEnd = /(?: (?:please|now|from now on|for me|with me|कृपया|प्लीज|प्लीज़|ना|न))+$/u;
const englishCommand = /^(?:talk|speak|chat|reply|respond|answer|switch|change|set|use)(?: (?:to|with) me)?(?: (?:(?:the|your|my|this) )?(?:(?:website|site|app|page|interface)(?: language)?|language))?(?: in| to| into)? (.+)$/;
const regionalCommand = /^(.+?)(?: (?:मध्ये|भाषेत|में ही|में|mein|me|mai|madhe|madhye|ma|la|le|lo))? (?:बात करो|बात करिए|बात कीजिए|बात करें|बोलो|बोलिए|बोला|बोल|बोलायला सुरुवात करा|स्विच करो|बदल दो|बदलें|மொழியில் பேசுங்கள்|பேசுங்கள்|பேசு|మాట్లాడండి|ಮಾತನಾಡಿ|സംസാരിക്കൂ|കഥ പറയൂ|কথা বলুন|কথা কওক|বলুন|ਗੱਲ ਕਰੋ|କଥା ହୁଅନ୍ତୁ|କଥା କୁହନ୍ତୁ|بات کرو|بات کریں|વાત કરો|બોલો|baat (?:karo|karen|kariye|kijiye)|bolo|boliye|bola|bol|pesu|pesunga|pesungal|matladandi|maatadi|samsarikkoo|bolun|gal karo|vaat karo)$/u;

export function requestedLanguage(query) {
  const text = normalize(query).replace(politeStart, '').replace(politeEnd, '');
  const target = englishCommand.exec(text)?.[1] || regionalCommand.exec(text)?.[1] || text;
  return names.get(target) || null;
}
