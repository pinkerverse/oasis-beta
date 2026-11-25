"use client";

import { useState } from "react";
import styles from "./feature-bubbles.module.css";

const features = [
  { label: "Your framework", text: "Your framework. A clearer picture." },
  { label: "Observations", text: "Small moments. Meaningful learning." },
  { label: "Weekly planning", text: "Plan your week. Make room for discovery." },
  { label: "Reports", text: "From classroom moments to report drafts." },
  { label: "Learner Insight", text: "See the learning behind the everyday." },
  { label: "Today’s Focus", text: "A little direction for the day ahead." },
  { label: "Record observations", text: "Say what you noticed. Turn your voice into notes." },
  { label: "Classroom Intelligence", text: "See where learning happens with your classroom heatmap." },
  { label: "Flexible planning", text: "Plans change. Drag, swap and find your flow." },
  { label: "Teacher Notes", text: "Keep the little details that tell a bigger story." },
  { label: "Class Attainment", text: "Your class’s latest learning picture, at a glance." },
  { label: "Document uploads", text: "Bring your existing evidence into the picture." },
];

export default function FeatureBubbles() {
  const [paused, setPaused] = useState(false);

  return (
    <aside
      aria-label="Explore what OASIS can do"
      className={styles.scene}
      data-paused={paused}
    >
      <ul className={styles.bubbles}>
        {features.map((feature) => (
          <li key={feature.label} className={styles.bubble}>
            <span className={styles.label}>{feature.label}</span>
            <p className={styles.message}>{feature.text}</p>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className={styles.motionControl}
        aria-pressed={paused}
        onClick={() => setPaused((value) => !value)}
      >
        {paused ? "Resume motion" : "Pause motion"}
      </button>
    </aside>
  );
}
