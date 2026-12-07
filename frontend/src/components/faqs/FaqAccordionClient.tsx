"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";

export interface FAQItem {
  question: string;
  answer: string;
  category:
    | "Materials & Plating"
    | "Ordering & Sizing"
    | "Shipping & Delivery"
    | "Care & Longevity";
}

interface FaqAccordionClientProps {
  faqs: FAQItem[];
  categories: readonly string[];
}

export default function FaqAccordionClient({ faqs, categories }: FaqAccordionClientProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [openIndices, setOpenIndices] = useState<number[]>([0]);

  const filteredFaqs =
    selectedCategory === "All"
      ? faqs
      : faqs.filter((f) => f.category === selectedCategory);

  const toggleIndex = (index: number) => {
    setOpenIndices((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index],
    );
  };

  return (
    <>
      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-2 pb-8 border-b border-neutral-100 font-questrial text-xs">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-4 py-2 transition-all cursor-pointer rounded-none uppercase tracking-wider text-[11px] ${
              selectedCategory === cat
                ? "bg-[#310C13] text-white"
                : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Accordion List */}
      <div className="max-w-4xl divide-y divide-neutral-200 pt-6">
        {filteredFaqs.map((faq, idx) => {
          const isOpen = openIndices.includes(idx);
          return (
            <div key={idx} className="py-5 sm:py-6">
              <button
                type="button"
                onClick={() => toggleIndex(idx)}
                className="w-full flex items-center justify-between text-left gap-4 cursor-pointer group"
              >
                <span
                  style={{ fontFamily: "'Raleway', sans-serif" }}
                  className="text-base sm:text-lg font-medium text-neutral-900 group-hover:text-[#B78924] transition-colors leading-snug"
                >
                  {faq.question}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-neutral-400 transition-transform duration-250 flex-shrink-0 ${
                    isOpen ? "rotate-180 text-[#310C13]" : ""
                  }`}
                />
              </button>

              {isOpen && (
                <div className="pt-3.5 pr-8">
                  <p className="text-xs sm:text-sm text-neutral-600 font-questrial leading-relaxed">
                    {faq.answer}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
