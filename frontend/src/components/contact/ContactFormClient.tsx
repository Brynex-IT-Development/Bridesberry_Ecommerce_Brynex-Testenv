"use client";

import React, { useState } from "react";
import { CheckCircle } from "lucide-react";

export default function ContactFormClient() {
  const [submitted, setSubmitted] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    eventDate: "",
    eventType: "Christian Wedding",
    message: "",
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="py-12 text-center space-y-3">
        <CheckCircle className="w-12 h-12 text-emerald-600 mx-auto" />
        <h4 className="font-raleway text-lg font-medium text-neutral-900">
          Consultation Request Received
        </h4>
        <p className="text-xs text-neutral-600 font-questrial max-w-sm mx-auto">
          Thank you, {formData.name}. Our bridal coordinator will contact you via WhatsApp or email shortly to confirm your slot.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 font-questrial text-xs">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-neutral-700 font-medium mb-1">
            Your Full Name <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            required
            placeholder="e.g. Anjali Nair"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            className="w-full px-3.5 py-2.5 border border-neutral-300 rounded-none focus:outline-none focus:border-[#310C13] transition-colors"
          />
        </div>

        <div>
          <label className="block text-neutral-700 font-medium mb-1">
            Email Address <span className="text-rose-500">*</span>
          </label>
          <input
            type="email"
            required
            placeholder="e.g. anjali@example.com"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            className="w-full px-3.5 py-2.5 border border-neutral-300 rounded-none focus:outline-none focus:border-[#310C13] transition-colors"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-neutral-700 font-medium mb-1">
            Phone / WhatsApp Number <span className="text-rose-500">*</span>
          </label>
          <input
            type="tel"
            required
            placeholder="+91 98765 43210"
            value={formData.phone}
            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
            className="w-full px-3.5 py-2.5 border border-neutral-300 rounded-none focus:outline-none focus:border-[#310C13] transition-colors"
          />
        </div>

        <div>
          <label className="block text-neutral-700 font-medium mb-1">
            Wedding / Event Date
          </label>
          <input
            type="date"
            value={formData.eventDate}
            onChange={(e) => setFormData({ ...formData, eventDate: e.target.value })}
            className="w-full px-3.5 py-2.5 border border-neutral-300 rounded-none focus:outline-none focus:border-[#310C13] transition-colors text-neutral-700 bg-white"
          />
        </div>
      </div>

      <div>
        <label className="block text-neutral-700 font-medium mb-1">
          Occasion / Wedding Ceremony Type
        </label>
        <select
          value={formData.eventType}
          onChange={(e) => setFormData({ ...formData, eventType: e.target.value })}
          className="w-full px-3.5 py-2.5 border border-neutral-300 rounded-none focus:outline-none focus:border-[#310C13] transition-colors text-neutral-700 bg-white"
        >
          <option value="Christian Wedding">Christian Wedding (Gown &amp; Veil)</option>
          <option value="Hindu Traditional Wedding">Hindu Traditional (Kasavu / Kanjeevaram Saree)</option>
          <option value="Nikah Ceremony">Nikah Ceremony &amp; Reception</option>
          <option value="Reception / Sangeet">Reception / Sangeet / Mehendi</option>
          <option value="Bridesmaid Accessories">Bridesmaid Accessories &amp; Gifting</option>
        </select>
      </div>

      <div>
        <label className="block text-neutral-700 font-medium mb-1">
          Special Requests or Questions
        </label>
        <textarea
          rows={4}
          placeholder="Tell us about your outfit neckline, preferred jewelry type, or any custom requirements..."
          value={formData.message}
          onChange={(e) => setFormData({ ...formData, message: e.target.value })}
          className="w-full px-3.5 py-2.5 border border-neutral-300 rounded-none focus:outline-none focus:border-[#310C13] transition-colors"
        />
      </div>

      <button
        type="submit"
        className="w-full py-3.5 bg-[#310C13] hover:bg-[#4a101a] text-white uppercase text-[11px] font-medium tracking-[0.16em] transition-colors cursor-pointer"
      >
        Submit Appointment Request
      </button>
    </form>
  );
}
