import { useState } from "react";
import { motion, useReducedMotion, AnimatePresence } from "framer-motion";
import { Plus, Minus } from "lucide-react";
import { faqItems } from "../../data/landingData";

function AccordionItem({
  item,
  isOpen,
  onToggle,
}: {
  item: { id: string; question: string; answer: string };
  isOpen: boolean;
  onToggle: () => void;
}) {
  const shouldReduce = useReducedMotion();

  return (
    <div className="wl-accordion-item">
      <button
        className="wl-accordion-trigger"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-controls={`faq-answer-${item.id}`}
        id={`faq-trigger-${item.id}`}
      >
        <span>{item.question}</span>
        <span
          style={{
            flexShrink: 0,
            color: isOpen ? "var(--wl-select-ink)" : "var(--wl-muted)",
            transition: "color 150ms ease",
          }}
        >
          {isOpen ? <Minus size={16} /> : <Plus size={16} />}
        </span>
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            id={`faq-answer-${item.id}`}
            role="region"
            aria-labelledby={`faq-trigger-${item.id}`}
            key="content"
            initial={shouldReduce ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={shouldReduce ? {} : { height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeInOut" }}
            style={{ overflow: "hidden" }}
          >
            <p className="wl-accordion-content">{item.answer}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function FAQ() {
  const [openId, setOpenId] = useState<string | null>(null);

  const toggle = (id: string) => setOpenId((prev) => (prev === id ? null : id));

  return (
    <section>
      <div>
        {faqItems.map((item) => (
          <AccordionItem key={item.id} item={item} isOpen={item.id === openId} onToggle={() => toggle(item.id)} />
        ))}
      </div>
    </section>
  );
}
