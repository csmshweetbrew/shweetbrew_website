/*
 * The questions and answers in the FAQ section, in both languages. Also read at build time
 * (seo-build.ts) for the text crawlers see and for llms.txt, so keep it plain text.
 */

export interface FAQItem {
  question: { en: string; he: string };
  answer: { en: string; he: string };
}

export const FAQ_ITEMS: FAQItem[] = [
  {
    question: {
      en: "What is the difference between Biltong and Jerky?",
      he: "מה ההבדל בין בילטונג לג'רקי?",
    },
    answer: {
      en: `Biltong: In short, spiced and air dried. The meat is cured in a vinegar and spice bath (traditionally featuring coriander and black pepper) and then hung to air-dry naturally over several days.

Jerky: In short, marinated and slow cooked. The meat is usually marinated, then cooked or smoked at low temperatures to dehydrate it quickly, which gives it that classic tough, chewy bite.`,
      he: `בילטונג: בקיצור, מתובל ומיובש באוויר. הבשר נשרה בתערובת חומץ ותבלינים (בעיקר כוסברה ופלפל שחור) ולאחר מכן תלוי להתייבש באוויר הטבעי במשך מספר ימים.

ג'רקי: בקיצור, מתובל ומבושל לאט. הבשר בדרך כלל מתובל, ולאחר מכן מבושל או מעושן בטמפרטורות נמוכות כדי להתייבש במהירות, מה שמעניק לו את המרקם הקשיח והלעיס הקלאסי.`,
    },
  },
  {
    question: {
      en: "How should I store my Biltong and Jerky?",
      he: "איך לאחסן בילטונג וג'רקי?",
    },
    answer: {
      en: `Biltong and Jerky are delicious, healthy, protein-packed snacks. First prize is that they should be eaten, not stored. Shweet Brew Biltong and Jerky are fresh, preservative-free, and are made to be enjoyed. But, if you need to store them before eating:

Few days: Can be kept out of the fridge, unless it is extremely hot or humid.

More than a few days: Keep in fridge and take out a few minutes before to eat at room temperature.

Few weeks or months: They will freeze perfectly. Remove from freezer, thaw and eat at room temperature.`,
      he: `בילטונג וג'רקי הם חטיפים טעימים, בריאים ועשירים בחלבון. הכי טוב הוא לאכול אותם ולא לאחסן אותם. הבילטונג והג'רקי של Shweet Brew טריים, ללא חומרים משמרים, ועשויים כדי שתיהנו מהם. אבל אם אתם צריכים לאחסן אותם לפני האכילה:

כמה ימים: ניתן להשאיר מחוץ למקרר, אלא אם כן מזג האוויר חם או לח במיוחד.

יותר מכמה ימים: שמרו במקרר והוציאו כמה דקות לפני כדי לאכול בטמפרטורת החדר.

כמה שבועות או חודשים: הם קופאים מצוין. הוציאו מהמקפיא, הפשירו ואכלו בטמפרטורת החדר.`,
    },
  },
  {
    question: {
      en: "How should I cook the Boerewors?",
      he: "איך לבשל בוארווורס?",
    },
    answer: {
      en: `Boerewors is best eaten after cooking on the braai, aka BBQ aka grill.

Low and Slow: Best cooked on a low heat to reduce the chance of the casing splitting. To keep it juicy and not dried out, do not overcook and remove from the fire sooner rather than later.

Top Tips:

Medium Heat: Braai/BBQ over medium-hot coals. Too much heat will split the casing and dry out the meat.

Turn Frequently: Turn the boerewors every few minutes using tongs rather than a fork, which prevents the casing from puncturing and letting the juices leak.`,
      he: `הכי טוב לאכול בוארווורס אחרי צלייה על הברייי, כלומר על האש או על הגריל.

חום נמוך ולאט: הכי טוב לצלות בחום נמוך כדי להפחית את הסיכוי שהקרום יתבקע. כדי לשמור עליו עסיסי ולא יבש, אל תבשלו אותו יותר מדי זמן והורידו אותו מהאש מוקדם יחסית.

טיפים מובילים:

חום בינוני: צלו על גחלים בחום בינוני-גבוה. חום גבוה מדי יבקיע את הקרום וייבש את הבשר.

הפכו לעתים קרובות: הפכו את הבוארווורס כל כמה דקות באמצעות מלקחיים ולא מזלג, כדי למנוע ניקוב של הקרום ודליפת המיצים.`,
    },
  },
  {
    question: {
      en: "What is Boerewors?",
      he: "מה זה בוארווורס?",
    },
    answer: {
      en: `Boerewors is a legendary, coiled South African sausage. Meaning "farmer's sausage" in Afrikaans, it is famous for its signature spiral shape, chunky coarse texture, and rich blend of spices—with roasted coriander being the star of the show.`,
      he: `בוארווורס היא נקניקייה דרום אפריקאית אגדית ומסולסלת. פירוש השם באפריקאנס הוא "נקניקיית איכר", והיא ידועה בזכות צורתה הספירלית הייחודית, המרקם הגס והעשיר, ותערובת התבלינים העשירה - כשכוסברה קלויה היא כוכבת ההופעה.`,
    },
  },
  {
    question: {
      en: "How do I pronounce Boerewors?",
      he: "איך מבטאים בוארווורס?",
    },
    answer: {
      en: `Boerewors (pronounced Boo-Ruh-Vors). This isn't your average, run-of-the-mill hot dog. It is a South African culinary treasure that takes backyard barbecues (or as the locals call it, a braai) to a whole new level.`,
      he: `בוארווורס (מבטאים: בּוּ-רֶה-ווֹרְס). זו לא הנקניקייה הממוצעת שלכם. זהו אוצר קולינרי דרום אפריקאי שמעלה את הברביקיו בחצר האחורית (או כפי שהמקומיים קוראים לזה, ברייי) לרמה חדשה לגמרי.`,
    },
  },
];
