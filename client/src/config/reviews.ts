/*
 * Customer reviews, copied word for word from Shweet Brew's Google Maps page (spelling and line
 * breaks as written; reviews written in Hebrew stay in Hebrew, not Google's translation). Used by
 * the reviews section, the rating under the hero and the quote in the product panel (Round 1).
 *
 * Read on 2026-12-02, signed in: 25 reviews, all five stars. Left out: two with stars but no text
 * (Brenda Lauer, and Caleb Marks, who builds this site). Update the rating and count when Google changes.
 */

export const GOOGLE_REVIEWS_LINK =
  "https://www.google.com/maps/place/Shweet+Brew/@31.903635,34.993301,17z/data=!4m8!3m7!1s0x9658db83fe337bd:0x6a4c755c838010e9!8m2!3d31.903635!4d34.9958759!9m1!1b1!16s%2Fg%2F11kk14r7x7";

/** Opens Google's "write a review" form for Shweet Brew directly. Place ID from Google's Place ID
 *  Finder (2026-12-02), checked: it opens the form for Shweet Brew, Leshem St, Modi'in. */
export const GOOGLE_PLACE_ID = "ChIJvTfjP7iNZQkR6RCAg1x1TGo";
export const GOOGLE_WRITE_REVIEW_LINK = `https://search.google.com/local/writereview?placeid=${GOOGLE_PLACE_ID}`;

export const GOOGLE_RATING = { score: "5.0", count: 25, checked: "2026-12-02" };

export type Review = {
  id: string;
  name: string;
  rating: number;
  text: string;
  /** What it's about, for the small label on the card (none when the review doesn't say) */
  product?: string;
};

/** Newest first, as Google lists them */
export const REVIEWS: Review[] = [
  { id: "maxim", name: "Maxim Lankin", rating: 5, product: "Jerky & Drywors", text: "זה הג'רקי הכי טוב שאכלתי אי פעם, אני לא אשקר לא חשבתי שג'רקי יכול להיות כזה טעים, באמת חוויה.\n\nאני טעמתי את הטריאקי והקלאסי, שניהם מעולים ממש מלאי טעם בכל ביס, והדריוורס וואו וואו אין מילים לתאר כמה מטורף זה.\n\nכחובב בשר גדול מכתיר את זה כהג'רקי הכי טעים בארץ ובעולם." },
  { id: "rosy", name: "Rosy Hollander", rating: 5, product: "Biltong & Jerky", text: "Absolutely incredible biltong and jerky! We get it as a treat for Shabbat and Chag and there is nothing better." },
  { id: "dror", name: "Dror Gabriele", rating: 5, product: "Biltong & Jerky", text: "Sooooo delicious I finished a whole kg in 2 days.\nUri the owner of the brand was very informative about the flavors and the preparation, and also an extremely nice individual.\nTop quality biltong, I took some beef jerky as well that was phenomenal.\nI’m a happy customer, will buy again!" },
  { id: "adina", name: "Adina Nissel", rating: 5, product: "Biltong", text: "Uri makes the BEST biltong! We bought a batch for our Kiddush Club and to give as gifts, and they were a huge hit! The biltong was fresh and beautifully packaged, and Uri even went out of his way to arrange a special last-minute delivery for us. The people we gifted it to loved it so much that they came back and bought another bag from us! Highly recommend!" },
  { id: "shua", name: "Shua Myers", rating: 5, product: "Biltong, Jerky & Sauce", text: "Started working out recently and trying to eat more protein, so I was looking for something to snack on that wasn’t just another protein bar. Found these guys and ordered the biltong first, really liked it, then tried the jerky and now I’m already on my second order.\n\nMy daughter also discovered that she likes it, so now apparently I have to share 😂\n\nAlso got the sweet chili sauce last time and that stuff is seriously good. Has a nice kick to it. Definitely getting that again." },
  { id: "martine", name: "Martine Alperstein", rating: 5, product: "Biltong & Jerky", text: "Shweet Brew's biltong and jerky is another level delicious. It's the word \"lekker\" a whole new meaning!!" },
  { id: "chana", name: "Chana Levick", rating: 5, product: "Biltong, Jerky & Boerewors", text: "I highly recommend Shweet Brew. Delicious biltong, beef jerky and borrowers." },
  { id: "emunah", name: "Emunah Kelemen", rating: 5, product: "Jerky", text: "The flavor is fantastic, the texture is just right, and the quality really comes through!" },
  { id: "avim", name: "Avi Mechanic", rating: 5, text: "My kids love the product and Uri is an absolute professional delicious food and amazing service" },
  { id: "ben", name: "Ben Maron", rating: 5, product: "Biltong", text: "I can never get enough of the builtong… but I find myself finishing the bag very quickly" },
  { id: "hilton", name: "Hilton Giesenow", rating: 5, product: "Biltong", text: "I just finished a bag of Shweet Brew's delicious biltong and it was great, will definitely be buying again! Uri can also make different styles or order however you like it, so might try some different options out as well. Thanks for the great treat! The chilli was fantastic as well, by the way." },
  { id: "craig", name: "Craig Gerber", rating: 5, product: "Biltong & Sauce", text: "Best biltong in town.\nShweet brew chilli sauce is unbelievable and goes with everything" },
  { id: "shmuel", name: "Shmuel Shantall", rating: 5, product: "Biltong", text: "Shweet Brew totally enhanced our shabbat experience! Top quality taste and texture awakening the African in me! Look forward to my next biltong binge 🇿🇦🇮🇱😋" },
  { id: "avi", name: "Avi Ettinger", rating: 5, product: "South African Snacks", text: "First time trying these South African snacks - Amazing!! Thanks you Uri!! It was a pleasure meeting you and will definitely be back for more" },
  { id: "akiva", name: "Akiva Yach", rating: 5, product: "Biltong", text: "Amazing biltong, Uri is always full of energy and is dedicated to his art." },
  { id: "miriam", name: "Miriam Gozani", rating: 5, product: "Biltong", text: "Best biltong I have tasted in a long time. Totaly adictive." },
  { id: "moshe", name: "Moshe Sevitz", rating: 5, product: "Biltong", text: "Excellent service, even better biltong. If 10 stars was an option I'd choose 11." },
  { id: "avigdor", name: "Avigdor Book", rating: 5, text: "Great product! Tastes awesome and nothing like service with a smile :)" },
  { id: "robin", name: "Robin Bayhack", rating: 5, product: "Biltong", text: "Wish I could order a batch of your biltong!!!" },
  { id: "ryan", name: "Ryan Hollander", rating: 5, text: "Best billing in the northern hemisphere!" },
  { id: "or", name: "or", rating: 5, product: "Biltong", text: "Very delicious biltong" },
  { id: "martine2", name: "Martine Alperstein", rating: 5, text: "Absolutely delicious!" },
  { id: "tam", name: "Tam Kes", rating: 5, text: "Yummy" },
  { id: "itsik", name: "Itsik Francis", rating: 5, text: "Uri is Amazing! Service with a smile and great food. He also has great knowledge about the meat.\nאורי מדהים. שירות עם חיוך ואוכל נהדר. מאוד עזר עם הידע הנרחב שלו" },
];

/** The big quote at the top of the section: the opening line of Dror's review */
export const FEATURED = { id: "dror", quote: "Sooooo delicious I finished a whole kg in 2 days." };

/** One short line, word for word from a review, shown in the product panel for that range */
const PANEL_QUOTES: Record<string, { id: string; quote: string }> = {
  BILTONG: { id: "adina", quote: "Uri makes the BEST biltong!" },
  "HOLY LAND JERKY": { id: "dror", quote: "I took some beef jerky as well that was phenomenal." },
  DRYWORS: { id: "maxim", quote: "והדריוורס וואו וואו אין מילים לתאר כמה מטורף זה." },
  SAUCES: { id: "shua", quote: "Also got the sweet chili sauce last time and that stuff is seriously good." },
};

export function panelQuote(categoryName: string): { quote: string; name: string } | null {
  const q = PANEL_QUOTES[categoryName.toUpperCase()];
  const r = q && REVIEWS.find((x) => x.id === q.id);
  return q && r ? { quote: q.quote, name: r.name } : null;
}

export const PRODUCT_HE: Record<string, string> = {
  Biltong: "בילטונג",
  Jerky: "ג'רקי",
  "Biltong & Sauce": "בילטונג ורוטב",
  "Biltong & Jerky": "בילטונג וג'רקי",
  "Biltong, Jerky & Sauce": "בילטונג, ג'רקי ורוטב",
  "Biltong, Jerky & Boerewors": "בילטונג, ג'רקי ובוארווורס",
  "Jerky & Drywors": "ג'רקי ודרייוורס",
  "South African Snacks": "חטיפים דרום אפריקאיים",
};
