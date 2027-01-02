import type { createFrameworkAreaResolver } from "./framework-area-matching";

type Observation = {
  id: string;
  observation?: string | null;
  learner_ids?: string[] | null;
  framework_matches?: Parameters<ReturnType<typeof createFrameworkAreaResolver>>[0][] | null;
};

type EnvironmentDefinition = {
  id: string;
  label: string;
  description: string;
  pattern: RegExp;
  enhancement: string;
};

const PREK_ENVIRONMENTS: EnvironmentDefinition[] = [
  {
    id: "construction",
    label: "Construction & blocks",
    description: "Building, joining, designing and testing ideas",
    pattern: /\b(blocks?|building|built|build|construction|tower|lego|duplo|bricks?)\b/i,
    enhancement:
      "Add photographs of previous structures, clipboards, pencils and a simple tape measure beside varied blocks and loose parts.",
  },
  {
    id: "creative",
    label: "Creative studio",
    description: "Drawing, painting, modelling and making",
    pattern: /\b(art|creative|paint|painting|draw|drawing|collage|clay|dough|scissors|glue|making|mark[- ]making)\b/i,
    enhancement:
      "Offer two contrasting materials, child-safe joining tools and a display photograph that invites children to revisit or adapt an idea.",
  },
  {
    id: "role-play",
    label: "Role play & small world",
    description: "Pretending, storytelling and social negotiation",
    pattern: /\b(role[- ]?play|pretend|imaginary|imaginative|home corner|kitchen|shop|cafe|restaurant|doctor|dolls?|small world|dress(?:ing)? up)\b/i,
    enhancement:
      "Add a small set of purposeful print—menus, appointment cards, labels or order pads—linked to the children’s current play.",
  },
  {
    id: "books",
    label: "Books & storytelling",
    description: "Stories, information books, songs and retelling",
    pattern: /\b(book|books|story|stories|read|reading|library|rhyme|poem|puppet|retell|storytelling)\b/i,
    enhancement:
      "Pair one familiar story with simple props or puppets and one related information book for children to revisit independently.",
  },
  {
    id: "maths",
    label: "Maths & manipulatives",
    description: "Counting, sorting, pattern, shape and measurement",
    pattern: /\b(count|counting|number|numeral|sort|sorting|pattern|puzzle|shape|measur|quantity|more|fewer|longer|shorter|taller)\b/i,
    enhancement:
      "Set out sortable loose parts, small trays, numeral cards and a real reason to compare or count, such as preparing materials for a group.",
  },
  {
    id: "sensory",
    label: "Sensory & discovery",
    description: "Water, sand, investigation and material exploration",
    pattern: /\b(sand|water|sensory|messy|mud|investigat|experiment|magnif|discover|pour|scoop|funnel|floating|sinking)\b/i,
    enhancement:
      "Introduce scoops, transparent containers, funnels and two picture prompts: “What do you notice?” and “What could we try?”",
  },
  {
    id: "outdoors",
    label: "Outdoors & nature",
    description: "Large-scale exploration and the natural world",
    pattern: /\b(outside|outdoor|garden|playground|nature|leaf|leaves|plant|tree|insect|bug|soil|forest)\b/i,
    enhancement:
      "Place collection baskets, magnifiers, weatherproof mark-making materials and a simple map near the outdoor entrance.",
  },
  {
    id: "movement",
    label: "Movement & physical play",
    description: "Climbing, balancing, travelling and coordination",
    pattern: /\b(run|running|jump|jumping|climb|climbing|balance|balancing|dance|movement|physical|ball|throw|catch|bike|bicycle|scooter)\b/i,
    enhancement:
      "Add route arrows, start-and-stop cards, chalk marks and simple tools for children to compare distance, speed or repetitions.",
  },
  {
    id: "gathering",
    label: "Circle & small group",
    description: "Shared talk, demonstrations and collaborative thinking",
    pattern: /\b(circle time|carpet|morning meeting|small group|whole group|group time|shared discussion)\b/i,
    enhancement:
      "Use one real object or photograph, a talking prop and one open question that children can revisit later in provision.",
  },
  {
    id: "routines",
    label: "Routines & transitions",
    description: "Everyday independence, responsibility and belonging",
    pattern: /\b(snack|lunch|arrival|tidy|tidying|transitions?|wash(?:ing)? hands|bathroom|toilet|lin(?:e|ing) up|self[- ]registration|routines?)\b/i,
    enhancement:
      "Add a short visual sequence and meaningful helper roles so children can anticipate, manage and explain the routine independently.",
  },
];

export function namedLearningEnvironments(text: string) {
  return PREK_ENVIRONMENTS.filter(({ pattern }) => pattern.test(text));
}

export function summariseLearningAreaCoverage(
  observations: Observation[],
  activeLearnerIds: ReadonlySet<string>,
  areas: string[],
  resolveArea: ReturnType<typeof createFrameworkAreaResolver>,
) {
  const recorded = new Map(areas.map((area) => [area, { learners: new Set<string>(), evidenceRecords: 0 }]));
  for (const observation of observations) {
    const learners = observation.learner_ids?.filter((id) => activeLearnerIds.has(id)) ?? [];
    if (!learners.length) continue;
    for (const area of new Set(observation.framework_matches?.map(resolveArea))) {
      const coverage = area ? recorded.get(area) : undefined;
      if (!coverage) continue;
      coverage.evidenceRecords++;
      learners.forEach((id) => coverage.learners.add(id));
    }
  }
  return [...recorded].map(([area, { learners, evidenceRecords }]) => ({ area, learnersObserved: learners.size, evidenceRecords }));
}

export function summariseLearningEnvironments(
  observations: Observation[],
  activeLearnerIds: ReadonlySet<string>,
  resolveArea: ReturnType<typeof createFrameworkAreaResolver>,
) {
  const observationsWithRecognisedEnvironment = new Set<string>();

  const environments = PREK_ENVIRONMENTS.map((environment) => {
    const learnerIds = new Set<string>();
    const areaCounts = new Map<string, number>();
    let evidenceRecords = 0;

    for (const entry of observations) {
      const text = entry.observation?.trim() ?? "";
      if (!text || !environment.pattern.test(text)) continue;

      observationsWithRecognisedEnvironment.add(entry.id);
      evidenceRecords += 1;

      for (const learnerId of entry.learner_ids ?? []) {
        if (activeLearnerIds.has(learnerId)) learnerIds.add(learnerId);
      }

      for (const match of entry.framework_matches ?? []) {
        const area = resolveArea(match);
        if (!area) continue;
        areaCounts.set(area, (areaCounts.get(area) ?? 0) + 1);
      }
    }

    return {
      ...environment,
      evidenceRecords,
      learnersObserved: learnerIds.size,
      learningAreas: [...areaCounts.entries()]
        .sort(
          (first, second) =>
            second[1] - first[1] || first[0].localeCompare(second[0])
        )
        .slice(0, 2)
        .map(([area]) => area),
    };
  });

  const maximumEvidence = Math.max(
    1,
    ...environments.map((environment) => environment.evidenceRecords)
  );
  const withIntensity = environments.map((environment) => ({
    ...environment,
    intensity:
      environment.evidenceRecords === 0
        ? 0
        : environment.evidenceRecords / maximumEvidence <= 0.34
          ? 1
          : environment.evidenceRecords / maximumEvidence <= 0.67
            ? 2
            : 3,
  }));

  return {
    environments: withIntensity,
    unidentifiedObservations: Math.max(
      0,
      observations.length - observationsWithRecognisedEnvironment.size
    ),
    suggestedEnhancements: [...withIntensity]
      .sort(
        (first, second) =>
          first.evidenceRecords - second.evidenceRecords ||
          first.label.localeCompare(second.label)
      )
      .slice(0, 2),
  };
}
