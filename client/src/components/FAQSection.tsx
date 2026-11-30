/*
 * SHWEETBREW FAQ SECTION
 * Design: "Braai Fire & Blue Star" — clean dark layout with red accents for questions
 * Accordion-style FAQ with smooth interactions
 */

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { getWhatsAppLink } from "@/config/site";
import { FAQ_ITEMS as faqItems } from "@/config/faq";

export default function FAQSection() {
  const { language } = useLanguage();
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

  return (
    <section
      id="faq"
      className="py-20 md:py-28"
    >
      <div className="container">
        {/* Section Header */}
        <div className="text-center mb-12">
          <h2 className="section-title mb-4">
            {language === "en" ? "Frequently Asked Questions" : "שאלות ותשובות"}
          </h2>
          <p className="text-lg max-w-2xl mx-auto text-muted-foreground">
            {language === "en"
              ? "Everything you need to know about our products and how to enjoy them."
              : "כל מה שצריך לדעת על המוצרים שלנו ואיך ליהנות מהם."}
          </p>
        </div>

        {/* FAQ Items */}
        <div className="max-w-3xl mx-auto space-y-4">
          {faqItems.map((item, index) => (
                        <div
              key={index}
              className="border border-border rounded-lg overflow-hidden transition-all duration-300 hover:border-accent/50"
            >
              {/* Question Button */}
              <h3 className="m-0">
                <button
                  type="button"
                  id={`faq-q-${index}`}
                  aria-expanded={expandedIndex === index}
                  aria-controls={`faq-a-${index}`}
                  onClick={() => setExpandedIndex(expandedIndex === index ? null : index)}
                  className={`w-full px-6 py-5 flex items-center justify-between text-start font-bold text-lg transition-colors hover:bg-accent/5 ${
                    expandedIndex === index ? "text-accent" : "text-foreground"
                  }`}
                >
                  {item.question[language]}
                  <ChevronDown
                    aria-hidden="true"
                    className={`w-5 h-5 transition-transform duration-300 flex-shrink-0 ms-4 ${
                      expandedIndex === index ? "rotate-180 text-accent" : "text-muted-foreground"
                    }`}
                  />
                </button>
              </h3>
              {/* Answer: always there, so it can slide open and closed (inert while closed) */}
              <div className={`faq-answer ${expandedIndex === index ? "is-open" : ""}`} inert={expandedIndex !== index}>
                <div id={`faq-a-${index}`} role="region" aria-labelledby={`faq-q-${index}`} aria-hidden={expandedIndex !== index}>
                  <p className="px-6 py-5 border-t border-border bg-card text-base leading-relaxed whitespace-pre-line text-card-foreground">
                    {item.answer[language]}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* CTA */}
        <div className="mt-16 text-center">
          <p className="text-base mb-4 text-muted-foreground">
            {language === "en"
              ? "Can't find your answer? Reach out to us on WhatsApp!"
              : "לא מצאתם תשובה? כתבו לנו ב-WhatsApp!"}
          </p>
          <a
            href={getWhatsAppLink("Hi Shweet Brew! I have a question")}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-6 py-3 rounded font-bold text-sm tracking-wide transition-all hover:scale-105"
            style={{
              backgroundColor: "#25D366",
              color: "#052b13",
              boxShadow: "0 0 15px rgba(37,211,102,0.35)",
            }}
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" xmlns="http://www.w3.org/2000/svg">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
            </svg>
            {language === "en" ? "Contact Us on WhatsApp" : "כתבו לנו ב-WhatsApp"}
          </a>
        </div>
      </div>
    </section>
  );
}
