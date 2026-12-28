// Known third-party services. A match means "this project appears to use this service",
// which usually means personal data is shared with it. It is never a verdict.
//
// patterns: regexes tested against each line of code.
// packages: dependency names (a trailing * matches a prefix).
// env: regexes tested against environment variable NAMES (values are never read).

const s = (id, name, category, { patterns = [], packages = [], env = [] } = {}) => ({
  id, name, category, patterns, packages, env,
});

export const SIGNATURES = [
  // Analytics
  s('google-analytics', 'Google Analytics', 'analytics', {
    patterns: [/googletagmanager\.com\/gtag/, /google-analytics\.com/, /\bgtag\s*\(/, /['"`]G-[A-Z0-9]{8,12}['"`]/],
    packages: ['react-ga', 'react-ga4', 'vue-gtag', '@next/third-parties'],
    env: [/GA4|GOOGLE_ANALYTICS|GA_MEASUREMENT|GTAG/],
  }),
  s('google-tag-manager', 'Google Tag Manager', 'tag_manager', {
    patterns: [/googletagmanager\.com\/gtm\.js/, /['"`]GTM-[A-Z0-9]{4,}['"`]/],
    packages: ['react-gtm-module', '@gtm-support/*'],
    env: [/(^|_)GTM(_|$)/],
  }),
  s('microsoft-clarity', 'Microsoft Clarity', 'session_recording', {
    patterns: [/clarity\.ms/, /\bclarity\s*\(\s*['"]/],
    packages: ['@microsoft/clarity', 'react-microsoft-clarity', 'clarity-js'],
    env: [/CLARITY/],
  }),
  s('hotjar', 'Hotjar', 'session_recording', {
    patterns: [/static\.hotjar\.com/, /\bhjid\b/, /_hjSettings/],
    packages: ['@hotjar/browser', 'react-hotjar'],
    env: [/HOTJAR/],
  }),
  s('mixpanel', 'Mixpanel', 'analytics', { patterns: [/api(-js)?\.mixpanel\.com/, /cdn\.mxpnl\.com/], packages: ['mixpanel', 'mixpanel-browser'], env: [/MIXPANEL/] }),
  s('segment', 'Segment', 'analytics', { patterns: [/cdn\.segment\.com/], packages: ['@segment/*', 'analytics-node'], env: [/SEGMENT_WRITE/] }),
  s('amplitude', 'Amplitude', 'analytics', { patterns: [/cdn\.amplitude\.com/, /api2?\.amplitude\.com/], packages: ['@amplitude/*', 'amplitude-js'], env: [/AMPLITUDE/] }),
  s('posthog', 'PostHog', 'analytics', { patterns: [/posthog\.com/], packages: ['posthog-js', 'posthog-node'], env: [/POSTHOG/] }),
  s('plausible', 'Plausible', 'analytics', { patterns: [/plausible\.io\/js/], packages: ['plausible-tracker', 'next-plausible'] }),
  s('vercel-analytics', 'Vercel Analytics', 'analytics', { packages: ['@vercel/analytics', '@vercel/speed-insights'] }),
  s('logrocket', 'LogRocket', 'session_recording', { patterns: [/cdn\.logrocket\.(io|com)/], packages: ['logrocket'] }),
  s('fullstory', 'FullStory', 'session_recording', { patterns: [/fullstory\.com\/s\/fs\.js/], packages: ['@fullstory/*'] }),

  // Advertising pixels
  s('meta-pixel', 'Meta (Facebook) Pixel', 'advertising', {
    patterns: [/connect\.facebook\.net/, /\bfbq\s*\(/, /facebook\.com\/tr\?/],
    packages: ['react-facebook-pixel'],
    env: [/(FB|FACEBOOK|META)_PIXEL/],
  }),
  s('tiktok-pixel', 'TikTok Pixel', 'advertising', { patterns: [/analytics\.tiktok\.com/, /\bttq\.(load|track|page)\b/], env: [/TIKTOK_PIXEL/] }),
  s('snap-pixel', 'Snapchat Pixel', 'advertising', { patterns: [/sc-static\.net\/scevent/, /\bsnaptr\s*\(/] }),
  s('google-ads', 'Google Ads', 'advertising', { patterns: [/googleadservices\.com/, /doubleclick\.net/, /['"`]AW-\d{6,}['"`]/], env: [/GOOGLE_ADS/] }),
  s('linkedin-insight', 'LinkedIn Insight Tag', 'advertising', { patterns: [/snap\.licdn\.com/] }),
  s('twitter-pixel', 'X (Twitter) Pixel', 'advertising', { patterns: [/static\.ads-twitter\.com/] }),

  // Error monitoring
  s('sentry', 'Sentry', 'error_monitoring', { patterns: [/ingest(\.[a-z]+)?\.sentry\.io/, /browser\.sentry-cdn\.com/], packages: ['@sentry/*'], env: [/SENTRY_DSN/] }),
  s('bugsnag', 'Bugsnag', 'error_monitoring', { packages: ['@bugsnag/*'] }),
  s('datadog', 'Datadog', 'error_monitoring', { patterns: [/datadoghq\.(com|eu)/], packages: ['@datadog/*', 'dd-trace'], env: [/DATADOG|DD_API_KEY/] }),

  // Support, chat, CRM
  s('intercom', 'Intercom', 'support_chat', { patterns: [/widget\.intercom\.io/], packages: ['react-use-intercom', '@intercom/*'], env: [/INTERCOM/] }),
  s('tawk', 'Tawk.to', 'support_chat', { patterns: [/embed\.tawk\.to/], packages: ['@tawk.to/*'] }),
  s('crisp', 'Crisp', 'support_chat', { patterns: [/client\.crisp\.chat/], packages: ['crisp-sdk-web'] }),
  s('zendesk', 'Zendesk', 'support_chat', { patterns: [/static\.zdassets\.com/, /\.zendesk\.com/], env: [/ZENDESK/] }),
  s('hubspot', 'HubSpot', 'crm', { patterns: [/js\.hs-scripts\.com/, /api\.hubapi\.com/, /js\.hsforms\.net/], packages: ['@hubspot/*'], env: [/HUBSPOT/] }),
  s('salesforce', 'Salesforce', 'crm', { patterns: [/\.salesforce\.com/, /\.force\.com/], packages: ['jsforce'], env: [/SALESFORCE/] }),
  s('zoho', 'Zoho', 'crm', { patterns: [/\.zoho\.(com|eu|sa)/, /salesiq\.zoho/], env: [/ZOHO/] }),
  s('google-sheets', 'Google Sheets / Workspace APIs', 'crm', { patterns: [/sheets\.googleapis\.com/, /script\.google\.com\/macros/], packages: ['googleapis', 'google-spreadsheet'], env: [/GOOGLE_SHEETS?|SPREADSHEET_ID/] }),

  // Hosted form and survey services: what a visitor types goes to them.
  s('formspree', 'Formspree', 'form_services', { patterns: [/formspree\.io\/f\//], packages: ['@formspree/*'] }),
  s('getform', 'Getform', 'form_services', { patterns: [/getform\.io\/f\//] }),
  s('web3forms', 'Web3Forms', 'form_services', { patterns: [/api\.web3forms\.com/] }),
  s('formsubmit', 'FormSubmit', 'form_services', { patterns: [/formsubmit\.co\//] }),
  s('google-forms', 'Google Forms', 'form_services', { patterns: [/docs\.google\.com\/forms\//, /forms\.gle\//] }),
  s('typeform', 'Typeform', 'form_services', { patterns: [/\.typeform\.com\/to\//, /embed\.typeform\.com/], packages: ['@typeform/*'] }),
  s('tally', 'Tally', 'form_services', { patterns: [/tally\.so\/(r|embed|widgets)\//] }),
  s('jotform', 'Jotform', 'form_services', { patterns: [/form\.jotform\.com/, /\.jotform\.com\/jsform/] }),

  // Payments
  s('stripe', 'Stripe', 'payments', { patterns: [/js\.stripe\.com/, /api\.stripe\.com/], packages: ['stripe', '@stripe/*'], env: [/STRIPE/] }),
  s('paypal', 'PayPal', 'payments', { patterns: [/paypal\.com\/sdk/, /api-m\.(sandbox\.)?paypal\.com/], packages: ['@paypal/*'], env: [/PAYPAL/] }),
  s('paymob', 'Paymob', 'payments', { patterns: [/accept\.paymob(solutions)?\.com/, /paymob\.com\/api/], env: [/PAYMOB/] }),
  s('kashier', 'Kashier', 'payments', { patterns: [/kashier\.io/], env: [/KASHIER/] }),
  s('fawry', 'Fawry', 'payments', { patterns: [/fawrystaging\.com/, /atfawry\.com/], env: [/FAWRY/] }),
  s('tap-payments', 'Tap Payments', 'payments', { patterns: [/api\.tap\.company/], env: [/(^|_)TAP_(SECRET|PUBLIC|API)/] }),
  s('paytabs', 'PayTabs', 'payments', { patterns: [/paytabs\.(com|sa)/], env: [/PAYTABS/] }),
  s('hyperpay', 'HyperPay', 'payments', { patterns: [/oppwa\.com/], env: [/HYPERPAY/] }),
  s('moyasar', 'Moyasar', 'payments', { patterns: [/api\.moyasar\.com/, /cdn\.moyasar\.com/], env: [/MOYASAR/] }),
  s('tabby-tamara', 'Tabby / Tamara (BNPL)', 'payments', { patterns: [/api\.tabby\.ai/, /checkout\.tabby\.ai/, /api(-sandbox)?\.tamara\.co/], env: [/TABBY|TAMARA/] }),

  // Email, SMS, messaging
  s('sendgrid', 'SendGrid', 'email_sms', { patterns: [/api\.sendgrid\.com/], packages: ['@sendgrid/*'], env: [/SENDGRID/] }),
  s('mailchimp', 'Mailchimp', 'email_sms', { patterns: [/api\.mailchimp\.com/, /list-manage\.com/], packages: ['@mailchimp/*'], env: [/MAILCHIMP/] }),
  s('mailgun', 'Mailgun', 'email_sms', { patterns: [/api\.mailgun\.net/], packages: ['mailgun.js', 'mailgun-js'], env: [/MAILGUN/] }),
  s('resend', 'Resend', 'email_sms', { patterns: [/api\.resend\.com/], packages: ['resend'], env: [/RESEND_API/] }),
  s('postmark', 'Postmark', 'email_sms', { patterns: [/api\.postmarkapp\.com/], packages: ['postmark'], env: [/POSTMARK/] }),
  s('brevo', 'Brevo (Sendinblue)', 'email_sms', { patterns: [/api\.(brevo|sendinblue)\.com/], packages: ['@getbrevo/*', 'sib-api-v3-sdk'], env: [/BREVO|SENDINBLUE/] }),
  s('aws-ses', 'Amazon SES', 'email_sms', { patterns: [/email(-smtp)?\.[a-z0-9-]+\.amazonaws\.com/], packages: ['@aws-sdk/client-ses', '@aws-sdk/client-sesv2'] }),
  s('smtp', 'SMTP mail server (provider not visible in code)', 'email_sms', { packages: ['nodemailer'], env: [/^SMTP_|MAIL_HOST|EMAIL_HOST/] }),
  s('twilio', 'Twilio', 'email_sms', { patterns: [/api\.twilio\.com/], packages: ['twilio'], env: [/TWILIO/] }),
  s('vonage', 'Vonage', 'email_sms', { packages: ['@vonage/*', 'nexmo'], env: [/VONAGE|NEXMO/] }),
  s('whatsapp-cloud', 'WhatsApp Business / Meta Graph API', 'email_sms', { patterns: [/graph\.facebook\.com/], env: [/WHATSAPP/] }),
  s('onesignal', 'OneSignal', 'email_sms', { patterns: [/cdn\.onesignal\.com/, /onesignal\.com\/api/], packages: ['react-onesignal', 'onesignal-node'], env: [/ONESIGNAL/] }),

  // Backend, database, storage, hosting
  s('supabase', 'Supabase', 'database_hosting', { patterns: [/(?<![a-z0-9])[a-z0-9]{15,}\.supabase\.(co|in)/], packages: ['@supabase/*'], env: [/SUPABASE/] }),
  s('firebase', 'Firebase / Google Cloud', 'database_hosting', { patterns: [/firebaseio\.com/, /firebaseapp\.com/, /firebasestorage\.googleapis\.com/], packages: ['firebase', 'firebase-admin', '@firebase/*'], env: [/FIREBASE/] }),
  s('aws', 'Amazon Web Services', 'database_hosting', { patterns: [/s3[.-][a-z0-9-]{0,40}\.?amazonaws\.com/, /\.rds\.amazonaws\.com/], packages: ['aws-sdk', '@aws-sdk/*'], env: [/^AWS_/] }),
  s('mongodb-atlas', 'MongoDB Atlas', 'database_hosting', { patterns: [/mongodb\+srv:\/\//, /\.mongodb\.net/], env: [/MONGO(DB)?_URI|MONGO_URL/] }),
  s('planetscale-neon', 'Hosted SQL (PlanetScale / Neon)', 'database_hosting', { patterns: [/\.psdb\.cloud/, /\.neon\.tech/], packages: ['@planetscale/*', '@neondatabase/*'] }),
  s('cloudflare', 'Cloudflare', 'storage_cdn', { patterns: [/r2\.cloudflarestorage\.com/, /workers\.dev/], packages: ['wrangler', '@cloudflare/*'], env: [/CLOUDFLARE|^CF_/] }),
  s('cloudinary', 'Cloudinary', 'storage_cdn', { patterns: [/res\.cloudinary\.com/, /api\.cloudinary\.com/], packages: ['cloudinary', 'next-cloudinary'], env: [/CLOUDINARY/] }),
  s('algolia', 'Algolia', 'search', { patterns: [/algolia\.net/, /algolianet\.com/], packages: ['algoliasearch', 'react-instantsearch'], env: [/ALGOLIA/] }),

  // Authentication and identity
  s('auth0', 'Auth0', 'auth', { patterns: [/\.auth0\.com/], packages: ['@auth0/*', 'auth0'], env: [/AUTH0/] }),
  s('clerk', 'Clerk', 'auth', { packages: ['@clerk/*'], env: [/CLERK/] }),
  s('google-signin', 'Google Sign-In', 'auth', { patterns: [/accounts\.google\.com\/gsi/, /apis\.google\.com\/js\/platform/], packages: ['@react-oauth/google'], env: [/GOOGLE_CLIENT_ID/] }),
  s('facebook-login', 'Facebook Login', 'auth', { patterns: [/facebook\.com\/v\d+\.\d+\/dialog\/oauth/], env: [/FACEBOOK_(APP|CLIENT)_ID/] }),

  // AI
  s('openai', 'OpenAI', 'ai', { patterns: [/api\.openai\.com/], packages: ['openai', '@ai-sdk/openai'], env: [/OPENAI/] }),
  s('anthropic', 'Anthropic', 'ai', { patterns: [/api\.anthropic\.com/], packages: ['@anthropic-ai/*', '@ai-sdk/anthropic'], env: [/ANTHROPIC/] }),
  s('google-ai', 'Google AI (Gemini)', 'ai', { patterns: [/generativelanguage\.googleapis\.com/], packages: ['@google/generative-ai', '@google/genai', '@ai-sdk/google'], env: [/GEMINI/] }),
  s('ai-other', 'Other hosted AI (Mistral, Cohere, Groq, OpenRouter)', 'ai', { patterns: [/api\.mistral\.ai/, /api\.cohere\.(ai|com)/, /api\.groq\.com/, /openrouter\.ai\/api/], packages: ['@mistralai/*', 'cohere-ai', 'groq-sdk'], env: [/MISTRAL|COHERE|GROQ|OPENROUTER/] }),

  // Maps, captcha, fonts, embeds
  s('google-maps', 'Google Maps', 'maps', { patterns: [/maps\.googleapis\.com/, /maps\.google\.com\/maps/], packages: ['@react-google-maps/api', '@googlemaps/*', 'google-map-react'], env: [/GOOGLE_MAPS|MAPS_API_KEY/] }),
  s('mapbox', 'Mapbox', 'maps', { patterns: [/api\.mapbox\.com/], packages: ['mapbox-gl', 'react-map-gl'], env: [/MAPBOX/] }),
  s('recaptcha', 'Google reCAPTCHA', 'captcha', { patterns: [/google\.com\/recaptcha/, /recaptcha\.net/], packages: ['react-google-recaptcha', 'react-google-recaptcha-v3'], env: [/RECAPTCHA/] }),
  s('hcaptcha', 'hCaptcha', 'captcha', { patterns: [/hcaptcha\.com\/1\/api/], packages: ['@hcaptcha/*'], env: [/HCAPTCHA/] }),
  s('turnstile', 'Cloudflare Turnstile', 'captcha', { patterns: [/challenges\.cloudflare\.com\/turnstile/], packages: ['@marsidev/react-turnstile', 'react-turnstile'], env: [/TURNSTILE/] }),
  s('google-fonts', 'Google Fonts (loaded from Google)', 'fonts', { patterns: [/fonts\.googleapis\.com/, /fonts\.gstatic\.com/] }),
  s('youtube-embed', 'YouTube embed', 'embeds', { patterns: [/youtube\.com\/embed/, /youtube-nocookie\.com\/embed/] }),
];

export const CATEGORY_LABELS = {
  analytics: { ar: 'تحليلات', en: 'Analytics' },
  tag_manager: { ar: 'مدير وسوم', en: 'Tag manager' },
  session_recording: { ar: 'تسجيل جلسات المستخدمين', en: 'Session recording' },
  advertising: { ar: 'إعلانات وتتبّع', en: 'Advertising and tracking' },
  error_monitoring: { ar: 'مراقبة الأخطاء', en: 'Error monitoring' },
  support_chat: { ar: 'دعم ومحادثة', en: 'Support and chat' },
  crm: { ar: 'إدارة عملاء وجداول', en: 'CRM and spreadsheets' },
  form_services: { ar: 'نماذج واستبيانات مستضافة', en: 'Hosted forms and surveys' },
  payments: { ar: 'مدفوعات', en: 'Payments' },
  email_sms: { ar: 'بريد ورسائل', en: 'Email and messaging' },
  database_hosting: { ar: 'قاعدة بيانات واستضافة', en: 'Database and hosting' },
  storage_cdn: { ar: 'تخزين وشبكة توزيع', en: 'Storage and CDN' },
  search: { ar: 'بحث', en: 'Search' },
  auth: { ar: 'تسجيل دخول وهوية', en: 'Authentication and identity' },
  ai: { ar: 'ذكاء اصطناعي', en: 'AI services' },
  maps: { ar: 'خرائط', en: 'Maps' },
  captcha: { ar: 'تحقق من الروبوتات', en: 'Captcha' },
  fonts: { ar: 'خطوط', en: 'Fonts' },
  embeds: { ar: 'محتوى مضمّن', en: 'Embeds' },
};

export function matchPackage(sig, dep) {
  return sig.packages.some((p) => (p.endsWith('*') ? dep.startsWith(p.slice(0, -1)) : dep === p));
}

/** One regex that is true whenever any signature pattern could match; used as a cheap prefilter. */
export const PREFILTER = new RegExp(
  SIGNATURES.flatMap((sig) => sig.patterns.map((p) => p.source)).join('|'),
);
