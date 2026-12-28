// Classifies a field or column name as a kind of personal data.
// Names only: the scanner never reads data values.

const snake = (name) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[\s\-.]+/g, '_')
    .toLowerCase();

// A table or context that is about people, where a bare "name" or "city" is personal.
const PERSON_CONTEXT =
  /(^|_)(user|profile|customer|client|lead|contact|employee|staff|member|patient|student|agent|applicant|subscriber|account|person|people|guest|visitor|tenant|owner|buyer|seller|driver|candidate|inquir(y|ies)|enquir(y|ies)|booking|reservation|order|signup|registration|newsletter|waitlist|broker|submission|message|request|appointment|viewing)s?(_|$)/;

const b = (alts) => new RegExp(`(^|_)(${alts})(_|$)`);

const NOT_A_VALUE =
  /_(enabled|disabled|sent|sent_at|count|verified|verified_at|confirmed_at|template|status|required|optional|label|placeholder|opt_in|notifications?|provider|settings|config|panel|content|section|wrapper|container|icon|error|hint|help)$/;

// Technical names that contain a personal-sounding word and are never about a person.
const ALWAYS_TECHNICAL =
  /(^|_)(minor|major)_(version|release|update)(_|$)|headphone|earphone|microphone|(^|_)age_(rating|limit|restriction)(_|$)|retina_(display|logo|icon)|health_?check_?(url|uri|endpoint|path|port|interval|timeout|route)|^health_?check$/;
// Names that are technical on a table about things (a product's retina image, a service's health
// check) and personal on a table about people (a patient's retina image, a user's health check).
const TECHNICAL_UNLESS_PERSON = /retina_(image|img|url|src)|health_?check(?!up)/;

// Ordered: first match wins. `sensitive` marks categories many laws treat as sensitive;
// the country pack decides what is actually sensitive under that law.
const RULES = [
  { kind: 'health', sensitive: true, re: /health|medical|diagnos|blood_type|disease|disabilit|allerg|medication|pregnan|insurance_(no|number)/ },
  { kind: 'religion', sensitive: true, re: b('religion|faith|sect') },
  { kind: 'ethnicity_political_criminal', sensitive: true, re: b('ethnicity|race|ethnic_origin|political|union_member|criminal|conviction|sexual_orientation') },
  { kind: 'biometric', sensitive: true, re: /biometric|face_id|faceprint|voiceprint|retina|(^|_)iris(_|$)|^finger_?print$/ },
  { kind: 'children', sensitive: true, re: b('guardian|guardian_name|parent_name|parent_phone|parent_email|child_name|child_age|children_count|number_of_children|kids|minor|is_minor') },
  { kind: 'financial', sensitive: true, re: b('iban|card_number|card_no|cvv|cvc|account_number|bank_account|bank_name|salary|income|credit_score|net_worth') },
  { kind: 'government_id', sensitive: false, re: b('national_id|nid|ssn|passport|passport_no|passport_number|iqama|civil_id|emirates_id|identity_number|id_number|id_card|tax_id|tin|driving_licen[cs]e|driver_licen[cs]e|residency_no|residency_number') },
  { kind: 'credentials', sensitive: false, re: b('password|passwd|pwd|password_hash|hashed_password|encrypted_password|otp|pin_code|security_answer') },
  { kind: 'email', sensitive: false, re: /(^|_)e?_?mail(_address)?(_|$)|email/ },
  { kind: 'phone', sensitive: false, re: /(^|_)(phone|msisdn|whatsapp|telephone|tel|cell_?phone|fax)(_|$)|phone|^mobile$|mobile_(no|number)/ },
  { kind: 'date_of_birth', sensitive: false, re: /(^|_)(dob|birthday|birthdate|date_of_birth|age)(_|$)|birth/ },
  { kind: 'gender', sensitive: false, re: b('gender|sex') },
  { kind: 'nationality', sensitive: false, re: b('nationality|citizenship') },
  { kind: 'marital_status', sensitive: false, re: b('marital|marital_status|spouse') },
  { kind: 'online_identifier', sensitive: false, re: b('ip|ip_address|user_agent|device_id|device_fingerprint|browser_fingerprint|advertising_id|cookie_id|fcm_token|push_token') },
  { kind: 'photo_or_signature', sensitive: false, re: b('avatar|avatar_url|selfie|profile_picture|profile_image|profile_photo|id_image|id_photo|photo_id|signature') },
  // An address is personal on a table about people; on a table about places or products it usually is not.
  { kind: 'address', sensitive: false, contextual: true, re: /(^|_)(address|street|zip|zip_code|postal_code|postcode|governorate|apartment)(_|$)|address/ },
  { kind: 'name', sensitive: false, re: b('first_name|last_name|full_name|middle_name|surname|family_name|given_name|display_name|fname|lname|username|nickname|customer_name|client_name|contact_name') },
];

// Only personal when the surrounding table or form is about people.
const CONTEXT_RULES = [
  { kind: 'name', re: /^name$/ },
  { kind: 'address', re: b('city|country|district|region') },
  { kind: 'location', re: b('lat|latitude|lng|lon|longitude|geo|geolocation|coordinates|gps') },
  { kind: 'photo_or_signature', re: b('photo|picture|image') },
  { kind: 'online_identifier', re: b('session_id') },
  { kind: 'free_text', re: b('notes?|message|comments?|bio|about|description|details|inquiry|enquiry|subject') },
  { kind: 'employment', re: b('job_title|occupation|employer|company|profession') },
];

/**
 * @param {string} name     column or field name
 * @param {string} context  table name, or 'form' for input fields
 * @returns {{kind: string, sensitive: boolean, confidence: 'high'|'medium'|'low'} | null}
 */
export function classify(name, context = '') {
  const n = snake(name);
  // Flags, counters and settings about a field are not the field's value (email_enabled, photo_count).
  if (NOT_A_VALUE.test(n)) return null;
  const personal = context === 'form' || PERSON_CONTEXT.test(snake(context));
  if (ALWAYS_TECHNICAL.test(n) || (!personal && TECHNICAL_UNLESS_PERSON.test(n))) return null;
  for (const rule of RULES) {
    if (!rule.re.test(n)) continue;
    const confidence = rule.contextual && !personal ? 'low' : 'high';
    return { kind: rule.kind, sensitive: rule.sensitive, confidence };
  }
  if (!personal) return null;
  for (const rule of CONTEXT_RULES) {
    if (rule.re.test(n)) {
      return { kind: rule.kind, sensitive: false, confidence: rule.kind === 'free_text' ? 'low' : 'medium' };
    }
  }
  return null;
}

export const KIND_LABELS = {
  name: { ar: 'اسم', en: 'Name' },
  email: { ar: 'بريد إلكتروني', en: 'Email' },
  phone: { ar: 'رقم هاتف', en: 'Phone number' },
  address: { ar: 'عنوان', en: 'Address' },
  location: { ar: 'موقع جغرافي', en: 'Location' },
  date_of_birth: { ar: 'تاريخ ميلاد أو عمر', en: 'Date of birth or age' },
  gender: { ar: 'النوع', en: 'Gender' },
  nationality: { ar: 'جنسية', en: 'Nationality' },
  marital_status: { ar: 'حالة اجتماعية', en: 'Marital status' },
  government_id: { ar: 'رقم هوية حكومي', en: 'Government ID number' },
  credentials: { ar: 'بيانات دخول', en: 'Login credentials' },
  online_identifier: { ar: 'معرّف إلكتروني (IP أو جهاز)', en: 'Online identifier (IP, device)' },
  photo_or_signature: { ar: 'صورة أو توقيع', en: 'Photo or signature' },
  financial: { ar: 'بيانات مالية', en: 'Financial data' },
  health: { ar: 'بيانات صحية', en: 'Health data' },
  religion: { ar: 'معتقد ديني', en: 'Religion' },
  ethnicity_political_criminal: { ar: 'أصل عرقي أو رأي سياسي أو سجل جنائي', en: 'Ethnicity, political opinion or criminal record' },
  biometric: { ar: 'بيانات حيوية', en: 'Biometric data' },
  children: { ar: 'بيانات قد تخص أطفالاً', en: 'Data that may relate to children' },
  employment: { ar: 'بيانات وظيفية', en: 'Employment data' },
  free_text: { ar: 'نص حر قد يحتوي بيانات شخصية', en: 'Free text that may contain personal data' },
};
