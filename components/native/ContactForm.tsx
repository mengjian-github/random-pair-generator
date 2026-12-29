"use client";

import { useEffect, useRef, useState } from "react";
import { uiStringsFor, type UiStrings } from "@/lib/ui-strings";

export default function ContactForm({
  language = "en",
}: {
  language?: string;
}) {
  const t: UiStrings = uiStringsFor(language);
  const [status, setStatus] = useState<string>("");
  const [pending, setPending] = useState(false);
  const topicRef = useRef<HTMLSelectElement | null>(null);
  useEffect(() => {
    const topic = new URLSearchParams(window.location.search).get("topic");
    if (topic && ["feedback", "bug", "other"].includes(topic) && topicRef.current) {
      topicRef.current.value = topic;
    }
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setPending(true);
    setStatus("");
    try {
      const res = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(data.get("name") ?? ""),
          email: String(data.get("email") ?? ""),
          topic: String(data.get("topic") ?? ""),
          message: String(data.get("message") ?? ""),
        }),
      });
      if (res.ok) {
        setStatus(t.contactStored);
        form.reset();
      } else {
        setStatus(t.contactFailed);
      }
    } catch {
      setStatus(t.contactFailed);
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="contact-form" data-shipsite-contact onSubmit={onSubmit} noValidate={false}>
      <div className="contact-form__row">
        <label className="field">
          <span className="field__label">{t.contactNameLabel}</span>
          <input type="text" name="name" autoComplete="name" />
        </label>
        <label className="field">
          <span className="field__label">{t.contactEmailLabel}</span>
          <input type="email" name="email" required autoComplete="email" />
        </label>
      </div>
      <label className="field">
        <span className="field__label">{t.contactTopicLabel}</span>
        <select name="topic" defaultValue="feedback" ref={topicRef}>
          <option value="feedback">{t.contactTopicFeedback}</option>
          <option value="bug">{t.contactTopicBug}</option>
          <option value="other">{t.contactTopicOther}</option>
        </select>
      </label>
      <label className="field">
        <span className="field__label">{t.contactMessageLabel}</span>
        <textarea name="message" rows={6} required />
      </label>
      <div className="contact-form__actions">
        <button type="submit" className="btn btn--primary" disabled={pending} aria-busy={pending}>
          {pending ? t.contactSending : t.contactSubmit}
        </button>
      </div>
      <p data-shipsite-status role="status" aria-live="polite" className="contact-form__status">
        {status}
      </p>
    </form>
  );
}
