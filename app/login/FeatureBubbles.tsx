"use client";

import { useState } from "react";
import styles from "./feature-bubbles.module.css";

const features = [
  { label: "Your framework", text: "Your framework. A clearer picture." },
  { label: "Observations", text: "Small moments. Meaningful learning." },
  { label: "Planning", text: "Turn what you notice into what comes next." },
  { label: "Reports", text: "From classroom moments to report drafts." },
  { label: "Learner Insight", text: "See the learning behind the everyday." },
  { label: "Today’s Focus", text: "A little direction for the day ahead." },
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
