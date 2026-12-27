export interface LanguageMeta {
  code: string;
  nativeName: string;
  englishName: string;
  dir: 'ltr' | 'rtl';
  script?: string;
}

export const RTL_CODES = new Set(['ar', 'he', 'ur', 'fa']);

/**
 * Exact 83 languages requested by the user, with native script names
 * and separate regional variants (en-GB/en-US, es-ES/es-419, fr-CA/fr-FR, zh-HK/zh-CN/zh-TW).
 */
export const LANGUAGES: LanguageMeta[] = [
  { code: 'be', nativeName: 'беларуская', englishName: 'Belarusian', dir: 'ltr' },
  { code: 'bg', nativeName: 'български', englishName: 'Bulgarian', dir: 'ltr' },
  { code: 'ky', nativeName: 'кыргызча', englishName: 'Kyrgyz', dir: 'ltr' },
  { code: 'kk', nativeName: 'қазақ тілі', englishName: 'Kazakh', dir: 'ltr' },
  { code: 'mk', nativeName: 'македонски', englishName: 'Macedonian', dir: 'ltr' },
  { code: 'mn', nativeName: 'монгол', englishName: 'Mongolian', dir: 'ltr' },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian', dir: 'ltr' },
  { code: 'sr-Cyrl', nativeName: 'српски (ћирилица)', englishName: 'Serbian (Cyrillic)', dir: 'ltr' },
  { code: 'uk', nativeName: 'Українська', englishName: 'Ukrainian', dir: 'ltr' },
  { code: 'af', nativeName: 'Afrikaans', englishName: 'Afrikaans', dir: 'ltr' },
  { code: 'az', nativeName: 'azərbaycan', englishName: 'Azerbaijani', dir: 'ltr' },
  { code: 'bs', nativeName: 'bosanski', englishName: 'Bosnian', dir: 'ltr' },
  { code: 'ca', nativeName: 'català', englishName: 'Catalan', dir: 'ltr' },
  { code: 'cs', nativeName: 'Čeština', englishName: 'Czech', dir: 'ltr' },
  { code: 'cy', nativeName: 'Cymraeg', englishName: 'Welsh', dir: 'ltr' },
  { code: 'da', nativeName: 'Dansk', englishName: 'Danish', dir: 'ltr' },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German', dir: 'ltr' },
  { code: 'et', nativeName: 'eesti', englishName: 'Estonian', dir: 'ltr' },
  { code: 'en-GB', nativeName: 'English (United Kingdom)', englishName: 'English (UK)', dir: 'ltr' },
  { code: 'en-US', nativeName: 'English (United States)', englishName: 'English (US)', dir: 'ltr' },
  { code: 'es-ES', nativeName: 'Español (España)', englishName: 'Spanish (Spain)', dir: 'ltr' },
  { code: 'es-419', nativeName: 'Español (Latinoamérica)', englishName: 'Spanish (Latin America)', dir: 'ltr' },
  { code: 'eu', nativeName: 'euskara', englishName: 'Basque', dir: 'ltr' },
  { code: 'fil', nativeName: 'Filipino', englishName: 'Filipino', dir: 'ltr' },
  { code: 'fr-CA', nativeName: 'Français (Canada)', englishName: 'French (Canada)', dir: 'ltr' },
  { code: 'fr-FR', nativeName: 'Français (France)', englishName: 'French (France)', dir: 'ltr' },
  { code: 'ga', nativeName: 'Gaeilge', englishName: 'Irish', dir: 'ltr' },
  { code: 'gl', nativeName: 'galego', englishName: 'Galician', dir: 'ltr' },
  { code: 'hr', nativeName: 'Hrvatski', englishName: 'Croatian', dir: 'ltr' },
  { code: 'id', nativeName: 'Indonesia', englishName: 'Indonesian', dir: 'ltr' },
  { code: 'zu', nativeName: 'isiZulu', englishName: 'Zulu', dir: 'ltr' },
  { code: 'is', nativeName: 'íslenska', englishName: 'Icelandic', dir: 'ltr' },
  { code: 'it', nativeName: 'Italiano', englishName: 'Italian', dir: 'ltr' },
  { code: 'sw', nativeName: 'Kiswahili', englishName: 'Swahili', dir: 'ltr' },
  { code: 'lv', nativeName: 'latviešu', englishName: 'Latvian', dir: 'ltr' },
  { code: 'lt', nativeName: 'lietuvių', englishName: 'Lithuanian', dir: 'ltr' },
  { code: 'hu', nativeName: 'magyar', englishName: 'Hungarian', dir: 'ltr' },
  { code: 'ms', nativeName: 'Melayu', englishName: 'Malay', dir: 'ltr' },
  { code: 'nl', nativeName: 'Nederlands', englishName: 'Dutch', dir: 'ltr' },
  { code: 'nb', nativeName: 'norsk', englishName: 'Norwegian', dir: 'ltr' },
  { code: 'uz', nativeName: 'o‘zbek', englishName: 'Uzbek', dir: 'ltr' },
  { code: 'pl', nativeName: 'polski', englishName: 'Polish', dir: 'ltr' },
  { code: 'pt-BR', nativeName: 'Português (Brasil)', englishName: 'Portuguese (Brazil)', dir: 'ltr' },
  { code: 'pt-PT', nativeName: 'Português (Portugal)', englishName: 'Portuguese (Portugal)', dir: 'ltr' },
  { code: 'ro', nativeName: 'română', englishName: 'Romanian', dir: 'ltr' },
  { code: 'sq', nativeName: 'shqip', englishName: 'Albanian', dir: 'ltr' },
  { code: 'sk', nativeName: 'Slovenčina', englishName: 'Slovak', dir: 'ltr' },
  { code: 'sl', nativeName: 'slovenščina', englishName: 'Slovenian', dir: 'ltr' },
  { code: 'sr-Latn', nativeName: 'srpski (latinica)', englishName: 'Serbian (Latin)', dir: 'ltr' },
  { code: 'fi', nativeName: 'Suomi', englishName: 'Finnish', dir: 'ltr' },
  { code: 'sv', nativeName: 'Svenska', englishName: 'Swedish', dir: 'ltr' },
  { code: 'vi', nativeName: 'Tiếng Việt', englishName: 'Vietnamese', dir: 'ltr' },
  { code: 'tr', nativeName: 'Türkçe', englishName: 'Turkish', dir: 'ltr' },
  { code: 'el', nativeName: 'Ελληνικά', englishName: 'Greek', dir: 'ltr' },
  { code: 'ka', nativeName: 'ქართული', englishName: 'Georgian', dir: 'ltr' },
  { code: 'hy', nativeName: 'հայերեն', englishName: 'Armenian', dir: 'ltr' },
  { code: 'he', nativeName: 'עברית', englishName: 'Hebrew', dir: 'rtl' },
  { code: 'ur', nativeName: 'اردو', englishName: 'Urdu', dir: 'rtl' },
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', dir: 'rtl' },
  { code: 'fa', nativeName: 'فارسی', englishName: 'Persian', dir: 'rtl' },
  { code: 'am', nativeName: 'አማርኛ', englishName: 'Amharic', dir: 'ltr' },
  { code: 'ne', nativeName: 'नेपाली', englishName: 'Nepali', dir: 'ltr' },
  { code: 'mr', nativeName: 'मराठी', englishName: 'Marathi', dir: 'ltr' },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', dir: 'ltr' },
  { code: 'as', nativeName: 'অসমীয়া', englishName: 'Assamese', dir: 'ltr' },
  { code: 'bn', nativeName: 'বাংলা', englishName: 'Bengali', dir: 'ltr' },
  { code: 'pa', nativeName: 'ਪੰਜਾਬੀ', englishName: 'Punjabi', dir: 'ltr' },
  { code: 'gu', nativeName: 'ગુજરાતી', englishName: 'Gujarati', dir: 'ltr' },
  { code: 'or', nativeName: 'ଓଡ଼ିଆ', englishName: 'Odia', dir: 'ltr' },
  { code: 'ta', nativeName: 'தமிழ்', englishName: 'Tamil', dir: 'ltr' },
  { code: 'te', nativeName: 'తెలుగు', englishName: 'Telugu', dir: 'ltr' },
  { code: 'kn', nativeName: 'ಕನ್ನಡ', englishName: 'Kannada', dir: 'ltr' },
  { code: 'ml', nativeName: 'മലയാളം', englishName: 'Malayalam', dir: 'ltr' },
  { code: 'si', nativeName: 'සිංහල', englishName: 'Sinhala', dir: 'ltr' },
  { code: 'th', nativeName: 'ไทย', englishName: 'Thai', dir: 'ltr' },
  { code: 'lo', nativeName: 'ລາວ', englishName: 'Lao', dir: 'ltr' },
  { code: 'my', nativeName: 'မြန်မာ', englishName: 'Burmese', dir: 'ltr' },
  { code: 'km', nativeName: 'ខ្មែរ', englishName: 'Khmer', dir: 'ltr' },
  { code: 'ko', nativeName: '한국어', englishName: 'Korean', dir: 'ltr' },
  { code: 'zh-HK', nativeName: '中文（香港）', englishName: 'Chinese (Hong Kong)', dir: 'ltr' },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese', dir: 'ltr' },
  { code: 'zh-CN', nativeName: '简体中文', englishName: 'Chinese (Simplified)', dir: 'ltr' },
  { code: 'zh-TW', nativeName: '繁體中文', englishName: 'Chinese (Traditional)', dir: 'ltr' },
];

export const LANGUAGES_BY_CODE: Record<string, LanguageMeta> = Object.fromEntries(
  LANGUAGES.map((lang) => [lang.code, lang]),
);

export const SORTED_LANGUAGES: LanguageMeta[] = [...LANGUAGES].sort((a, b) =>
  a.nativeName.localeCompare(b.nativeName, undefined, { sensitivity: 'base' }),
);

export const DEFAULT_LANGUAGE = 'uz';
